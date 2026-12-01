// 纯函数与常量：网关地址、控制台接口名、请求体拼装、回调体解析。
// 这里不碰网络也不碰 DSH 运行时，方便 test/smoke.mjs 直接跑。

/** 百炼控制台网关。CLI 登录令牌只在 /cli/api.json 上认，/data/api.json 认的是浏览器 cookie。 */
export const DEFAULT_GATEWAY_URL = "https://bailian-cs.console.aliyun.com/cli/api.json";

/** 控制台一键登录页：notice=<host:port>?state=<state>，点「同意授权」后回传令牌。 */
export const DEFAULT_LOGIN_PAGE = "https://bailian.console.aliyun.com/console-login";

/** 我的订阅页，用量条点开可以跳过去核对。 */
export const SUBSCRIPTION_PAGE = "https://bailian.console.aliyun.com/cn-beijing/subscription/token-plan/personal";

/** 控制台内网接口（走 BroadScopeAspnGateway 代理）。 */
export const API = {
  subscription: "zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/subscription",
  usage: "zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/usage",
  credits: "zeldaHttp.apikeyMgr./tokenplan/personal/api/v2/addon/summary",
  session: "zeldaEasy.cornerstone-portal.cs-console.loginInfo",
};

export const DEFAULT_TIMEOUT_MS = 15000;
export const DEFAULT_CACHE_MS = 60000;
export const DEFAULT_LOGIN_TIMEOUT_MS = 300000;

/** 回传给控制台的 Origin：登录页从这个源上用 fetch 打 127.0.0.1。 */
export const LOGIN_ORIGIN = "https://bailian.console.aliyun.com";

/** cornerstoneParam 是网关的固定信封参数，缺了会被判成未登录或 Bad Request。 */
export function cornerstoneParam(extra) {
  const agent = extra?.switchAgent;
  return {
    protocol: "V2",
    console: "ONE_CONSOLE",
    productCode: "p_efm",
    switchUserType: 3,
    consoleSite: "BAILIAN_ALIYUN",
    ...(typeof agent === "string" && agent !== "" ? { switchAgent: agent } : {}),
  };
}

/** 网关要求 params=<JSON>&region=<region> 的表单体。 */
export function buildParams(api, data, options) {
  const site = options?.consoleSite === "global" ? "GLOBAL" : "BAILIAN_ALIYUN";
  return JSON.stringify({
    Api: api,
    V: "1.0",
    Data: {
      ...(data ?? {}),
      cornerstoneParam: { ...cornerstoneParam(options), consoleSite: site },
    },
  });
}

export function buildGatewayUrl(gatewayUrl, api) {
  const base = typeof gatewayUrl === "string" && gatewayUrl !== "" ? gatewayUrl : DEFAULT_GATEWAY_URL;
  const url = new URL(base);
  url.searchParams.set("action", "BroadScopeAspnGateway");
  url.searchParams.set("product", "sfm_bailian");
  url.searchParams.set("api", api);
  url.searchParams.set("_v", "");
  return url.toString();
}

export function buildLoginUrl(loginPage, port, state) {
  const base = typeof loginPage === "string" && loginPage !== "" ? loginPage : DEFAULT_LOGIN_PAGE;
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}notice=127.0.0.1:${port}?state=${encodeURIComponent(state)}`;
}

/** 控制台回调体：JSON 为主，兼容未知大小写/下划线写法；空值不覆盖已有值。 */
export function normalizeCallback(payload) {
  const record = payload !== null && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
  const pick = (...keys) => {
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.trim() !== "") return value.trim();
    }
    return null;
  };
  const token = pick("access_token", "accessToken");
  if (token === null) return null;
  const switchAgent = pick("console_switch_agent", "consoleSwitchAgent", "switchAgent");
  const workspaceId = pick("workspace_id", "workspaceId");
  return {
    accessToken: token,
    consoleSite: pick("console_site", "consoleSite") ?? "domestic",
    consoleRegion: pick("console_region", "consoleRegion") ?? "cn-beijing",
    switchAgent,
    workspaceId,
    capturedAt: Date.now(),
  };
}

/** 拼接 region 表单值；控制台国内站固定 cn-beijing。 */
// 百炼 Token Plan 的套餐专属端点：https://token-plan.<region>.maas.aliyuncs.com/...
// 只认端点、不认名字：provider 的 id 是用户自己在「添加供应商」时随手写的。
const TOKEN_PLAN_HOST = /^token-plan(\.[a-z0-9-]+)?\.maas\.aliyuncs\.com$/i;

/** 这个 baseURL 是不是百炼 Token Plan 的套餐端点。 */
export function isTokenPlanBaseUrl(url) {
  if (typeof url !== "string" || url.trim() === "") return false;
  try {
    return TOKEN_PLAN_HOST.test(new URL(url.trim()).host);
  } catch {
    return false;
  }
}

/**
 * 从一个 Config 形状的对象里挑出「指向百炼套餐端点」的 provider id。
 *
 * @param {unknown} value - 任意含 `providers.<id>.baseURL` 的对象。
 * @returns {string[]} 命中的 provider id。
 */
export function tokenPlanIdsFromConfig(value) {
  const providers =
    value !== null && typeof value === "object" && value.providers !== null && typeof value.providers === "object"
      ? value.providers
      : null;
  if (providers === null) return [];
  const ids = [];
  for (const [id, profile] of Object.entries(providers)) {
    if (profile !== null && typeof profile === "object" && isTokenPlanBaseUrl(profile.baseURL)) ids.push(id);
  }
  return ids;
}

/**
 * 从 configEditor.configuration() 的行里挑出百炼套餐 provider id。
 *
 * 这是首选来源：`override`/`inherited` 是 profile patch 里的**原始 config**，
 * 不经 settings 表单投影，所以一定带着 baseURL。
 *
 * @param {unknown} rows - configuration() 的返回值 `[{entry, inherited, override}]`。
 * @returns {string[]} 命中的 provider id（去重、保持出现顺序）。
 */
export function tokenPlanIdsFromEditor(rows) {
  const ids = [];
  const push = (list) => {
    for (const id of list) if (!ids.includes(id)) ids.push(id);
  };
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row === null || typeof row !== "object") continue;
    push(tokenPlanIdsFromConfig(row.override));
    push(tokenPlanIdsFromConfig(row.inherited));
  }
  return ids;
}

/**
 * 从 settings.describe() 的表单里挑出「指向百炼套餐端点」的 provider id。
 *
 * DSH 0.2 的 settings 服务按 profile 里每个插件的 Config 提供表单：
 * `[{ns, value, ...}]`。这里不写死某一节的 ns，而是按形状扫
 * `value.providers.<id>.baseURL`，只认 token-plan 端点。
 *
 * @param {unknown} forms - settings.describe() 的返回值。
 * @returns {string[]} 命中的 provider id（去重、保持出现顺序）。
 */
export function tokenPlanIdsFromForms(forms) {
  const ids = [];
  for (const row of Array.isArray(forms) ? forms : []) {
    const value = row !== null && typeof row === "object" && row.value !== null && typeof row.value === "object" ? row.value : null;
    const providers = value !== null && value.providers !== null && typeof value.providers === "object" ? value.providers : null;
    if (providers === null) continue;
    for (const [id, profile] of Object.entries(providers)) {
      if (profile !== null && typeof profile === "object" && isTokenPlanBaseUrl(profile.baseURL) && !ids.includes(id)) {
        ids.push(id);
      }
    }
  }
  return ids;
}

export function regionOf(options) {
  const region = typeof options?.consoleRegion === "string" ? options.consoleRegion.trim() : "";
  return region === "" ? "cn-beijing" : region;
}