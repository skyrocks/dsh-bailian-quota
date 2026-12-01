// 纯逻辑回归：不依赖 DSH 运行时，直接 `node test/smoke.mjs`。
// index.js 会 import @deepseek-ai/*（peer 依赖，目录直装时不装），所以这里不加载它。
import assert from "node:assert/strict";
import {
  API,
  LOGIN_ORIGIN,
  buildGatewayUrl,
  buildLoginUrl,
  buildParams,
  cornerstoneParam,
  isTokenPlanBaseUrl,
  normalizeCallback,
  regionOf,
  tokenPlanIdsFromEditor,
  tokenPlanIdsFromForms,
} from "../config.js";
import {
  classifyGatewayError,
  formatDuration,
  normalizeCredits,
  normalizeSession,
  normalizeSubscription,
  normalizeUsage,
  toNumber,
  unwrapGateway,
} from "../normalize.js";
import { readFileSync } from "node:fs";
import { LoginSession } from "../login.js";
import { TYPERT } from "../typert.host.js";

let passed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------- config ----------
test("cornerstoneParam 默认值", () => {
  const param = cornerstoneParam();
  assert.equal(param.protocol, "V2");
  assert.equal(param.console, "ONE_CONSOLE");
  assert.equal(param.productCode, "p_efm");
  assert.equal(param.switchUserType, 3);
  assert.equal(param.consoleSite, "BAILIAN_ALIYUN");
  assert.equal(param.switchAgent, undefined);
});

test("cornerstoneParam 原样带上 switchAgent", () => {
  // 控制台回传的 console_switch_agent 是字符串，网关接受字符串原值。
  assert.equal(cornerstoneParam({ switchAgent: "10936714" }).switchAgent, "10936714");
  assert.equal(cornerstoneParam({}).switchAgent, undefined);
});

test("buildParams 产出 Api/V/Data 结构", () => {
  const payload = JSON.parse(buildParams(API.usage, { page: 1 }, { switchAgent: "1" }));
  assert.equal(payload.Api, API.usage);
  assert.equal(payload.V, "1.0");
  assert.equal(payload.Data.page, 1);
  assert.equal(payload.Data.cornerstoneParam.switchAgent, "1");
  assert.equal(payload.Data.cornerstoneParam.productCode, "p_efm");
});

test("buildGatewayUrl 拼 BroadScopeAspnGateway 参数", () => {
  const url = new URL(buildGatewayUrl("https://host.example/cli/api.json", API.subscription));
  assert.equal(url.pathname, "/cli/api.json");
  assert.equal(url.searchParams.get("action"), "BroadScopeAspnGateway");
  assert.equal(url.searchParams.get("product"), "sfm_bailian");
  assert.equal(url.searchParams.get("api"), API.subscription);
  assert.equal(url.searchParams.has("_v"), true);
});

test("buildLoginUrl 形态与控制台一致", () => {
  const url = buildLoginUrl("https://bailian.console.aliyun.com/console-login", 59852, "abc123");
  assert.equal(url, "https://bailian.console.aliyun.com/console-login?notice=127.0.0.1:59852?state=abc123");
});

test("regionOf 缺省 cn-beijing", () => {
  assert.equal(regionOf({}), "cn-beijing");
  assert.equal(regionOf({ consoleRegion: "cn-shanghai" }), "cn-shanghai");
});

test("normalizeCallback 只收有 token 的回调", () => {
  assert.equal(normalizeCallback({ console_switch_agent: "1" }), null);
  const payload = normalizeCallback({
    access_token: "  tok  ",
    console_site: "domestic",
    console_region: "cn-beijing",
    console_switch_agent: "10936714",
    workspace_id: "llm-x",
  });
  assert.equal(payload.accessToken, "tok");
  assert.equal(payload.consoleSite, "domestic");
  assert.equal(payload.consoleRegion, "cn-beijing");
  assert.equal(payload.switchAgent, "10936714");
  assert.equal(payload.workspaceId, "llm-x");
  assert.equal(typeof payload.capturedAt, "number");
});

test("tokenPlanIdsFromEditor 从原始 config 取（override + inherited）", () => {
  const rows = [
    { entry: { id: "llm-pi-ai" }, inherited: { apiKeyEnv: "X" }, override: {} },
    {
      entry: { id: "llm-pi-ai" },
      inherited: {},
      override: {
        providers: {
          "al-token-plan": { baseURL: "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1" },
          "opencode-go": { baseURL: "https://opencode.ai/zen/v1" },
        },
      },
    },
    {
      entry: { id: "other" },
      inherited: { providers: { "我起的名字": { baseURL: "https://token-plan.eu-west-1.maas.aliyuncs.com/v1" } } },
      override: {},
    },
    null,
  ];
  assert.deepEqual(tokenPlanIdsFromEditor(rows), ["al-token-plan", "我起的名字"]);
  assert.deepEqual(tokenPlanIdsFromEditor(undefined), []);
});

test("tokenPlanIdsFromForms 只收 token-plan 端点的 provider", () => {
  const forms = [
    { ns: "ui-chat", value: { transcriptView: "detailed" } },
    {
      ns: "llm-pi-ai",
      value: {
        providers: {
          "al-token-plan": { baseURL: "https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1" },
          "自起的名字": { baseURL: "https://token-plan.us-east-1.maas.aliyuncs.com/v1" },
          "opencode-go": { baseURL: "https://opencode.ai/zen/v1" },
          "deepseek-official": { baseURL: "https://api.deepseek.com" },
          broken: null,
        },
      },
    },
    { ns: "llm-legacy", value: null },
    null,
  ];
  assert.deepEqual(tokenPlanIdsFromForms(forms), ["al-token-plan", "自起的名字"]);
});

test("tokenPlanIdsFromForms 兼容非数组/空输入", () => {
  assert.deepEqual(tokenPlanIdsFromForms(undefined), []);
  assert.deepEqual(tokenPlanIdsFromForms([]), []);
  assert.deepEqual(tokenPlanIdsFromForms([{ ns: "llm-pi-ai", value: { providers: {} } }]), []);
});

// ---------- normalize ----------
test("toNumber 容忍字符串", () => {
  assert.equal(toNumber("12.5"), 12.5);
  assert.equal(toNumber(undefined), null);
  assert.equal(toNumber("  "), null);
  assert.equal(toNumber(Infinity), null);
});

test("unwrapGateway 解 DataV2 信封", () => {
  const { body, errorCode } = unwrapGateway({
    code: "200",
    data: { DataV2: { ret: ["SUCCESS::接口调用成功"], data: { instanceCode: "sfm_x" } } },
    httpStatusCode: "200",
    successResponse: true,
  });
  assert.equal(errorCode, null);
  assert.equal(body.instanceCode, "sfm_x");
});

test("unwrapGateway 透出错误码（HTTP 200 但业务失败）", () => {
  const { errorCode } = unwrapGateway({ code: "200", data: { success: false, errorCode: "BailianGateway.Login.NotLogined" } });
  assert.equal(errorCode, "BailianGateway.Login.NotLogined");
});

test("unwrapGateway 兼容 apikeyMgr 再包一层", () => {
  const { body, errorCode } = unwrapGateway({
    code: "200",
    data: { DataV2: { ret: ["SUCCESS::ok"], data: { msg: "Success.", code: "SUCCESS", data: { per1MonthPercentage: 0.5 }, success: true } } },
  });
  assert.equal(errorCode, null);
  assert.equal(body.per1MonthPercentage, 0.5);
});

test("classifyGatewayError 识别登录态失效", () => {
  assert.equal(classifyGatewayError("BailianGateway.Login.NotLogined"), "token-expired");
  assert.equal(classifyGatewayError("InvalidAccessToken"), "token-expired");
  // 未识别的错误码原样透出，前端直接显示原始 code 便于报障。
  assert.equal(classifyGatewayError("SomeOtherError"), "SomeOtherError");
  assert.equal(classifyGatewayError(null), null);
});

test("normalizeSubscription 映射套餐字段", () => {
  const plan = normalizeSubscription({
    instanceCode: "sfm_tokenplansolo_public_cn-cwg52ht3u13",
    specCode: "essential",
    remainingDays: 29,
    startTime: 1796028205000,
    endTime: 1798646400000,
    autoRenewFlag: false,
    status: "VALID",
  });
  assert.equal(plan.instanceCode, "sfm_tokenplansolo_public_cn-cwg52ht3u13");
  assert.equal(plan.specCode, "essential");
  assert.equal(plan.remainingDays, 29);
  assert.equal(plan.autoRenew, false);
  assert.equal(plan.endsAt, 1798646400000);
  assert.equal(normalizeSubscription({}), null);
});

test("normalizeUsage 把 0-1 比例换成百分比", () => {
  const usage = normalizeUsage({ per1MonthPercentage: 0.0035349552, per1MonthResetTime: 1798646400000 });
  assert.equal(Math.round(usage.usedPercent * 100) / 100, 0.35);
  assert.equal(usage.resetAt, 1798646400000);
  assert.equal(normalizeUsage({}).usedPercent, null);
});

test("normalizeUsage 百分比超过 1 时按契约不变", () => {
  assert.equal(normalizeUsage({ per1MonthPercentage: 1 }).usedPercent, 100);
  assert.equal(normalizeUsage({ per1MonthPercentage: 0 }).usedPercent, 0);
});

test("normalizeCredits 加购额度", () => {
  const credits = normalizeCredits({ totalCredits: 1000, remainingCredits: 250, activeCount: 1 });
  assert.deepEqual(credits, { total: 1000, remaining: 250, activeCount: 1 });
  assert.deepEqual(normalizeCredits({}), { total: null, remaining: null, activeCount: null });
});

test("normalizeSession 解析 sessionInfo 字符串", () => {
  const sessionInfo = JSON.stringify({ sessionExpireTimeStamp: 1796198203869 });
  const info = normalizeSession({
    loginStatus: "ALIYUN_LOGINED",
    aliyun: { parentUid: "1389524909693206", aliyunPK: "1389524909693206", sessionInfo },
  });
  assert.equal(info.uid, "1389524909693206");
  assert.equal(info.loggedIn, true);
  assert.equal(info.expiresAt, 1796198203869);
});

test("normalizeSession 未登录时标 loggedIn=false", () => {
  const info = normalizeSession({ loginStatus: "NOT_LOGIN" });
  assert.equal(info.loggedIn, false);
  assert.equal(info.expiresAt, null);
});

test("formatDuration 粗粒度", () => {
  assert.equal(formatDuration(null), "");
  assert.equal(formatDuration(29 * 24 * 3600 * 1000), "29 天后");
  assert.equal(formatDuration(5 * 3600 * 1000), "5 小时后");
});

// ---------- 登录回调口 ----------
test("LoginSession 收下浏览器回调并解出令牌", async () => {
  const session = new LoginSession({ loginPage: "https://example.test/console-login", timeoutMs: 5000 });
  const started = await session.start();
  assert.equal(started.state, "waiting");
  assert.match(started.url, /^https:\/\/example\.test\/console-login\?notice=127\.0\.0\.1:\d+\?state=[0-9a-f]{32}$/);
  // notice 的值里还嵌着 ?state=…，所以直接从 URL 文本里取端口。
  const port = Number(/127\.0\.0\.1:(\d+)/.exec(started.url)[1]);

  // 预检要过：跨源 + 私有网络
  const preflight = await fetch(`http://127.0.0.1:${port}/?state=${started.stateToken}`, {
    method: "OPTIONS",
    headers: { Origin: LOGIN_ORIGIN, "Access-Control-Request-Method": "POST" },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), LOGIN_ORIGIN);
  assert.equal(preflight.headers.get("access-control-allow-private-network"), "true");

  // state 不对要拒
  const wrong = await fetch(`http://127.0.0.1:${port}/?state=deadbeef`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: LOGIN_ORIGIN },
    body: JSON.stringify({ access_token: "nope" }),
  });
  assert.equal(wrong.status, 403);

  const response = await fetch(`http://127.0.0.1:${port}/?state=${started.stateToken}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: LOGIN_ORIGIN },
    body: JSON.stringify({
      access_token: "test0123456789abcdef0123456789abcdef",
      console_site: "domestic",
      console_region: "cn-beijing",
      console_switch_agent: "10936714",
      workspace_id: "llm-bapyu25581th35m9",
    }),
  });
  assert.equal(response.status, 200);
  const payload = await session.capture;
  assert.equal(payload.accessToken, "test0123456789abcdef0123456789abcdef");
  assert.equal(payload.switchAgent, "10936714");
  assert.equal(session.status, "captured");
});

test("LoginSession 超时后 reject 且状态为 expired", async () => {
  const session = new LoginSession({ timeoutMs: 40 });
  await session.start();
  await assert.rejects(() => session.capture);
  assert.equal(session.snapshot.state, "expired");
  assert.equal(session.snapshot.error, "login-timeout");
});

// ---------- 回归防护 ----------
test("index.js 构造器把实例字段都初始化了（0.1.3 事故回归）", () => {
  const source = readFileSync(new URL("../index.js", import.meta.url), "utf8");
  const start = source.indexOf("constructor(ctx, config) {");
  assert.ok(start > 0, "没找到 constructor");
  const body = source.slice(start, source.indexOf("\n  }", start));
  for (const field of ["config", "cache", "inflight", "session", "store"]) {
    assert.ok(
      body.includes(`this.${field} =`),
      `构造器漏了 this.${field}：服务一半是 undefined 会让整个插件失效`,
    );
  }
});

// ---------- typert 清单 ----------
test("isTokenPlanBaseUrl 只认百炼套餐端点", () => {
  assert.equal(isTokenPlanBaseUrl("https://token-plan.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"), true);
  assert.equal(isTokenPlanBaseUrl("https://token-plan.maas.aliyuncs.com"), true);
  assert.equal(isTokenPlanBaseUrl("https://dashscope.aliyuncs.com/compatible-mode/v1"), false);
  assert.equal(isTokenPlanBaseUrl("https://token-plan.cn-beijing.maas.aliyuncs.com.evil.example/"), false);
  assert.equal(isTokenPlanBaseUrl(""), false);
  assert.equal(isTokenPlanBaseUrl(undefined), false);
});

test("TYPERT 声明了 8 个 direct 调用", () => {
  assert.equal(TYPERT.package, "@skyrocks/dsh-bailian-quota");
  assert.equal(TYPERT.face, "host");
  assert.equal(TYPERT.invocations.length, 8);
  for (const invocation of TYPERT.invocations) {
    assert.equal(invocation.invocation.kind, "direct");
    assert.equal(invocation.service, "bailianQuota");
    assert.equal(invocation.id, `@skyrocks/dsh-bailian-quota#bailianQuota/${invocation.method}`);
    // strict codec 必须带 create()，否则网关会撤回全部 strict 定义
    assert.equal(invocation.result.mode, "strict");
    assert.equal(typeof invocation.result.create, "function");
    assert.equal(typeof invocation.result.create().parse, "function");
    assert.match(invocation.result.typeSymbol, /^@skyrocks\/dsh-bailian-quota#Bailian\w+Result$/);
  }
});

test("TYPERT 的 read 结果校验器接受真实形状", () => {
  const read = TYPERT.invocations.find((item) => item.method === "read");
  const payload = {
    fetchedAt: Date.now(),
    error: null,
    link: "https://bailian.console.aliyun.com/",
    region: "cn-beijing",
    plan: {
      instanceCode: "sfm_tokenplansolo_public_cn-cwg52ht3u13",
      specCode: "essential",
      status: "VALID",
      remainingDays: 29,
      startsAt: 1796028205000,
      endsAt: 1798646400000,
      autoRenew: false,
    },
    usage: { usedPercent: 0.35, resetAt: 1798646400000 },
    credits: { total: 0, remaining: 0, activeCount: 0 },
    account: { uid: "1389524909693206", expiresAt: 1796198203869 },
  };
  assert.equal(read.result.create().parse(payload), payload);
  assert.throws(() => read.result.create().parse({ fetchedAt: "x" }), /fetchedAt/);
});

test("TYPERT 的 setToken 参数校验", () => {
  const setToken = TYPERT.invocations.find((item) => item.method === "setToken");
  assert.equal(setToken.parameters.length, 1);
  assert.equal(setToken.parameters[0].name, "request");
  assert.equal(setToken.parameters[0].codec.create().parse({ token: "abc" }).token, "abc");
  assert.throws(() => setToken.parameters[0].codec.create().parse({}), /request\.token/);
});

for (const [name, fn] of tests) {
  await fn();
  passed += 1;
  console.log(`ok   ${name}`);
}
console.log(`\n${passed}/${tests.length} passed`);