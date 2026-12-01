// Host 半：用「控制台登录令牌」读阿里云百炼 Token Plan 的套餐额度。
//
// 为什么不是 API Key：套餐专属 Key（sk-sp-…）只绑定推理通道
// （token-plan.<region>.maas.aliyuncs.com），实测用它打控制台网关只会得到
// BailianGateway.Login.NotLogined；额度只存在于控制台网关，而网关要控制台登录态。
//
// 令牌来源两条，都不依赖安装 bailian-cli：
//   1. 插件内一键登录（默认）：本地 127.0.0.1 回调 + 控制台登录页授权；
//   2. 手动粘贴令牌（兜底）。
// 令牌存进 DSH 凭据服务的 plugin record，不出本机、不进浏览器。
import z from "@deepseek-ai/schemastery";
import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { credentialKey } from "@deepseek-ai/dsh-credentials";
import { writeFile } from "node:fs/promises";
import {
  API,
  DEFAULT_CACHE_MS,
  DEFAULT_GATEWAY_URL,
  DEFAULT_LOGIN_PAGE,
  DEFAULT_LOGIN_TIMEOUT_MS,
  DEFAULT_TIMEOUT_MS,
  SUBSCRIPTION_PAGE,
  buildGatewayUrl,
  buildParams,
  regionOf,
  tokenPlanIdsFromEditor,
  tokenPlanIdsFromForms,
} from "./config.js";
import { LoginSession } from "./login.js";
import {
  classifyGatewayError,
  normalizeCredits,
  normalizeSession,
  normalizeSubscription,
  normalizeUsage,
  unwrapGateway,
} from "./normalize.js";

const USER_AGENT = "dsh-bailian-quota/0.1.5 (+https://github.com/skyrocks/dsh-bailian-quota)";
const DEBUG_FILE = "/tmp/dsh-bailian-quota-debug.json";
const STORE_SCOPE = "dsh-bailian-quota";
const STORE_ID = "console-token";
const STORE_KEY = credentialKey(STORE_SCOPE, STORE_ID);
/** provider 名单的缓存时长：settings 变化不频繁，没必要每次 RPC 都 describe 一遍。 */
const PROVIDER_IDS_CACHE_MS = 60 * 1000;

async function writeDebug(data) {
  try {
    await writeFile(DEBUG_FILE, `${JSON.stringify(data, null, 2)}\n`);
  } catch {
    // 诊断写盘失败不影响读取。
  }
}

export const Config = z.object({
  gatewayUrl: z.string().default(DEFAULT_GATEWAY_URL),
  loginPage: z.string().default(DEFAULT_LOGIN_PAGE),
  consoleRegion: z.string().default("cn-beijing"),
  consoleSite: z.string().default("domestic"),
  timeoutMs: z.number().default(DEFAULT_TIMEOUT_MS),
  cacheMs: z.number().default(DEFAULT_CACHE_MS),
  loginTimeoutMs: z.number().default(DEFAULT_LOGIN_TIMEOUT_MS),
  /** 额外算作「百炼套餐」的 provider id（正常情况不用填：按 baseURL 自动识别）。 */
  providerIds: z.array(z.string()).default([]),
});

function numberOr(value, fallback) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

export class BailianQuotaGateway extends TypertRemoteService {
  static inject = ["credentials"];
  static Config = Config;

  constructor(ctx, config) {
    super(ctx, "bailianQuota");
    this.config = config ?? {};
    this.cache = null;
    this.inflight = null;
    this.session = null;
    this.store = null;
    this.idsCache = null;
  }

  /** 凭据服务；不可用时返回 null（此时只能手动粘贴到配置里）。 */
  credentials() {
    if (this.store !== null) return this.store;
    try {
      const service = typeof this.ctx.get === "function" ? this.ctx.get("credentials") : undefined;
      if (service !== undefined && typeof service.modifyRecord === "function") {
        this.store = service;
        return service;
      }
    } catch {
      // 凭据服务未挂载。
    }
    return null;
  }

  async loadToken() {
    const service = this.credentials();
    if (service === null) return { token: null, error: "no-credentials" };
    try {
      const record = await service.readRecord(STORE_KEY);
      const payload = record !== null && typeof record === "object" ? record.payload : null;
      const accessToken =
        payload !== null && typeof payload === "object" && typeof payload.accessToken === "string"
          ? payload.accessToken.trim()
          : "";
      if (accessToken === "") return { token: null, error: "no-token" };
      return { token: accessToken, meta: payload, error: null };
    } catch {
      return { token: null, error: "no-token" };
    }
  }

  async saveToken(payload) {
    const service = this.credentials();
    if (service === null) throw new Error("no-credentials");
    await service.modifyRecord(STORE_KEY, async () => ({ kind: "grant", payload }));
    this.cache = null;
  }

  async dropToken() {
    const service = this.credentials();
    if (service === null) return;
    try {
      await service.modifyRecord(STORE_KEY, async () => undefined);
    } catch {
      // 删除失败时下次读到旧令牌，错误态会提示重新登录。
    }
    this.cache = null;
  }

  /** 打一个控制台内网接口，统一成 {body, error}。 */
  async callApi(api, token, meta) {
    const gatewayUrl = typeof this.config.gatewayUrl === "string" ? this.config.gatewayUrl : DEFAULT_GATEWAY_URL;
    const timeoutMs = numberOr(this.config.timeoutMs, DEFAULT_TIMEOUT_MS);
    const url = buildGatewayUrl(gatewayUrl, api);
    const body = new URLSearchParams({
      params: buildParams(api, {}, { ...meta, consoleRegion: regionOf(this.config), consoleSite: this.config.consoleSite }),
      region: regionOf(this.config),
    });
    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Bearer ${token}`,
          Accept: "*/*",
          "User-Agent": USER_AGENT,
        },
        body: body.toString(),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { body: {}, error: "network" };
    }
    if (response.status === 401 || response.status === 403) {
      return { body: {}, error: response.status === 401 ? "token-expired" : `http-${response.status}` };
    }
    if (!response.ok) return { body: {}, error: `http-${response.status}` };
    let payload;
    try {
      payload = await response.json();
    } catch {
      return { body: {}, error: "bad-json" };
    }
    const { body: unwrapped, errorCode } = unwrapGateway(payload);
    const mapped = classifyGatewayError(errorCode);
    if (mapped !== null) return { body: unwrapped, error: mapped };
    return { body: unwrapped, error: null };
  }

  /**
   * 哪些 provider 指向百炼 Token Plan 端点。
   *
   * provider 的 id 是用户添加供应商时自己起的名字（比如 al-token-plan），
   * 不能当常量用；真正的判别依据是 profile 里这个 provider 的 baseURL。
   * 读不到 llm-pi-ai 设置时退回 Config.providerIds。
   */
  async providerIds() {
    const now = Date.now();
    if (this.idsCache !== null && now - this.idsCache.at < PROVIDER_IDS_CACHE_MS) return this.idsCache.value;
    try {
      return await this.collectProviderIds(now);
    } catch (error) {
      // 这个方法只用于「要不要显示」，任何失败都不该让客户端抛错——返回空名单即可。
      const value = { fetchedAt: now, ids: [...(this.config.providerIds ?? [])] };
      this.idsCache = { at: now, value };
      await writeDebug({ at: new Date().toISOString(), call: "providerIds-error", error: String((error && error.message) || error) }).catch(() => {});
      return value;
    }
  }

  async collectProviderIds(now) {

    const ids = new Set(
      Array.isArray(this.config.providerIds)
        ? this.config.providerIds.filter((id) => typeof id === "string" && id.trim() !== "")
        : [],
    );
    let settings;
    try {
      settings = typeof this.ctx.get === "function" ? this.ctx.get("settings") : undefined;
    } catch {
      settings = undefined;
    }
    // 首选 configEditor：它给的是 profile patch 里的原始 config，一定带 baseURL。
    const diag = { editor: null, editorError: null, forms: null, formsError: null };
    let editor;
    try {
      editor = typeof this.ctx.get === "function" ? this.ctx.get("configEditor") : undefined;
    } catch {
      editor = undefined;
    }
    if (editor !== undefined && typeof editor.configuration === "function") {
      try {
        const rows = editor.configuration();
        diag.editor = Array.isArray(rows) ? rows.length : -1;
        for (const id of tokenPlanIdsFromEditor(rows)) ids.add(id);
      } catch (error) {
        diag.editorError = String((error && error.message) || error);
      }
    }
    // 次选 settings.describe()：只含 volatile 字段，某些插件根本没有表单。
    if (settings !== undefined && typeof settings.describe === "function") {
      try {
        const forms = settings.describe();
        diag.forms = Array.isArray(forms) ? forms.map((row) => row.ns) : -1;
        for (const id of tokenPlanIdsFromForms(forms)) ids.add(id);
      } catch (error) {
        diag.formsError = String((error && error.message) || error);
      }
    }
    await writeDebug({ at: new Date().toISOString(), call: "providerIds", ids: [...ids], ...diag }).catch(() => {});
    const value = { fetchedAt: now, ids: [...ids] };
    this.idsCache = { at: now, value };
    return value;
  }

  async read() {
    const cacheMs =
      typeof this.config.cacheMs === "number" && this.config.cacheMs >= 0
        ? this.config.cacheMs
        : DEFAULT_CACHE_MS;
    if (this.cache !== null && Date.now() - this.cache.at < cacheMs) return this.cache.payload;
    if (this.inflight !== null) return this.inflight;
    this.inflight = this.collect()
      .then((payload) => {
        this.cache = { at: Date.now(), payload };
        return payload;
      })
      .finally(() => {
        this.inflight = null;
      });
    return this.inflight;
  }

  async refresh() {
    this.cache = null;
    return this.read();
  }

  /** 四个接口并发取；订阅/用量/加购各自容错，登录态只用来显示到期时间。 */
  async collect() {
    const { token, meta, error } = await this.loadToken();
    const base = {
      fetchedAt: Date.now(),
      error: null,
      plan: null,
      usage: null,
      credits: null,
      account: null,
      link: SUBSCRIPTION_PAGE,
      region: regionOf(this.config),
    };
    if (token === null) {
      await writeDebug({ at: new Date().toISOString(), error, hasToken: false });
      return { ...base, error: error === "no-credentials" ? "no-credentials" : "no-token" };
    }
    const metaForCall = {
      consoleSite: meta?.consoleSite ?? this.config.consoleSite,
      switchAgent: meta?.switchAgent ?? null,
    };
    const needsSession = !(typeof meta?.expiresAt === "number" && meta.expiresAt - Date.now() > 300000);
    const [subscription, usage, credits, session] = await Promise.all([
      this.callApi(API.subscription, token, metaForCall),
      this.callApi(API.usage, token, metaForCall),
      this.callApi(API.credits, token, metaForCall),
      needsSession ? this.callApi(API.session, token, metaForCall) : Promise.resolve({ body: {}, error: null }),
    ]);
    const errors = [subscription, usage, credits, session].map((item) => item.error).filter(Boolean);
    const loginError = errors.find((item) => item === "token-expired") ?? null;
    const sessionInfo = needsSession ? normalizeSession(session.body) : null;
    if (sessionInfo !== null && typeof sessionInfo.expiresAt === "number" && meta !== null) {
      try {
        await this.saveToken({ ...meta, expiresAt: sessionInfo.expiresAt });
      } catch {
        // 写回到期时间失败不影响本次展示。
      }
    }
    const plan = normalizeSubscription(subscription.body);
    const usageInfo = normalizeUsage(usage.body);
    const creditsInfo = normalizeCredits(credits.body);
    const account = {
      uid: sessionInfo?.uid ?? null,
      expiresAt: sessionInfo?.expiresAt ?? (typeof meta?.expiresAt === "number" ? meta.expiresAt : null),
      workspaceId: typeof meta?.workspaceId === "string" ? meta.workspaceId : null,
      site: typeof meta?.consoleSite === "string" ? meta.consoleSite : null,
    };
    let finalError = loginError;
    if (finalError === null && errors.length > 0) finalError = errors[0];
    if (finalError === null && plan === null) finalError = "no-plan";
    if (finalError === null && usageInfo.usedPercent === null) finalError = "empty";
    const payload = {
      ...base,
      error: finalError,
      plan,
      usage: finalError === null || finalError !== "token-expired" ? usageInfo : null,
      credits: creditsInfo.total === null && creditsInfo.remaining === null ? null : creditsInfo,
      account,
    };
    await writeDebug({
      at: new Date().toISOString(),
      hasToken: true,
      tokenLength: token.length,
      expiresAt: account.expiresAt,
      errors,
      planCode: plan?.instanceCode ?? null,
      usedPercent: usageInfo.usedPercent,
    });
    return payload;
  }

  /**
   * 开始一键登录：起本地回调口 → 返回浏览器要打开的地址。
   * 拿到令牌后落库并清缓存，前端轮询 loginStatus() 即可看到 captured。
   */
  async beginLogin() {
    if (this.session !== null && this.session.status === "waiting") {
      return this.session.snapshot;
    }
    const session = new LoginSession({
      loginPage: typeof this.config.loginPage === "string" ? this.config.loginPage : DEFAULT_LOGIN_PAGE,
      timeoutMs: numberOr(this.config.loginTimeoutMs, DEFAULT_LOGIN_TIMEOUT_MS),
    });
    this.session = session;
    const snapshot = await session.start();
    session.capture.then(
      async (payload) => {
        try {
          await this.saveToken({
            accessToken: payload.accessToken,
            consoleSite: payload.consoleSite,
            consoleRegion: payload.consoleRegion,
            switchAgent: payload.switchAgent,
            workspaceId: payload.workspaceId,
            capturedAt: payload.capturedAt,
          });
          // 立刻取一次登录态，把到期时间一起存进去。
          const info = await this.callApi(API.session, payload.accessToken, {
            consoleSite: payload.consoleSite,
            switchAgent: payload.switchAgent,
          });
          const sessionInfo = normalizeSession(info.body);
          if (typeof sessionInfo.expiresAt === "number") {
            await this.saveToken({
              accessToken: payload.accessToken,
              consoleSite: payload.consoleSite,
              consoleRegion: payload.consoleRegion,
              switchAgent: payload.switchAgent,
              workspaceId: payload.workspaceId,
              capturedAt: payload.capturedAt,
              expiresAt: sessionInfo.expiresAt,
            });
          }
        } catch (error) {
          session.error = error instanceof Error ? error.message : String(error);
        }
        this.cache = null;
      },
      () => {
        // 超时/取消：状态已经在 session 里。
      },
    );
    return snapshot;
  }

  loginStatus() {
    const session = this.session;
    if (session === null) return { state: "idle", url: null, stateToken: null, expiresAt: null, error: null };
    return session.snapshot;
  }

  cancelLogin() {
    if (this.session !== null) this.session.cancel();
    this.session = null;
    return { state: "idle", url: null, stateToken: null, expiresAt: null, error: null };
  }

  /** 手动粘贴令牌（不开浏览器时用）。先打一次 loginInfo 验证，再落库。 */
  async setToken(token) {
    const value = typeof token === "string" ? token.trim() : "";
    if (value === "") return { ok: false, error: "empty-token" };
    const info = await this.callApi(API.session, value, { consoleSite: this.config.consoleSite, switchAgent: null });
    if (info.error !== null) return { ok: false, error: info.error };
    const sessionInfo = normalizeSession(info.body);
    await this.saveToken({
      accessToken: value,
      consoleSite: this.config.consoleSite ?? "domestic",
      consoleRegion: regionOf(this.config),
      switchAgent: null,
      workspaceId: null,
      capturedAt: Date.now(),
      expiresAt: sessionInfo.expiresAt,
    });
    this.cache = null;
    return { ok: true, error: null, expiresAt: sessionInfo.expiresAt };
  }

  async clearToken() {
    await this.dropToken();
    return { ok: true };
  }
}

export default BailianQuotaGateway;