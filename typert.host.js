// Typert Host 清单：声明 bailianQuota 的 8 个 direct 调用。
// strict codec 必须是 `{ mode, typeSymbol, create() }`；缺少 create 会让 typert
// gateway 撤回全部 strict 定义，进而拖垮整个客户端连接。
//
// 不依赖 zod：目录方式安装（粘贴本地目录）不会装插件自己的 dependencies，
// 用内置校验保证两种安装方式都不缺包。typeSymbol 必须和 client.js 的
// REMOTE 描述符逐字一致，否则表现为「调用成功但返回 undefined」。
const PACKAGE = "@skyrocks/dsh-bailian-quota";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function fail(field, expected) {
  throw new Error(`${PACKAGE} ${field}: 需要 ${expected}`);
}

function nullableString(field, value) {
  if (value !== null && typeof value !== "string") fail(field, "字符串或 null");
}

function nullableNumber(field, value) {
  if (value !== null && (typeof value !== "number" || !Number.isFinite(value))) fail(field, "有限数字或 null");
}

function codec(typeSymbol, parse) {
  return { mode: "strict", typeSymbol, create: () => ({ parse }) };
}

const result = (name, parse) => codec(`${PACKAGE}#Bailian${name}Result`, parse);
const parameter = (name, parse) => ({
  name,
  wire: name,
  source: "json",
  codec: codec(`${PACKAGE}#${name}`, parse),
});

function parsePlan(value) {
  if (value === null) return null;
  if (!isRecord(value)) fail("plan", "对象或 null");
  nullableString("plan.instanceCode", value.instanceCode);
  nullableString("plan.specCode", value.specCode);
  nullableString("plan.status", value.status);
  nullableNumber("plan.remainingDays", value.remainingDays);
  nullableNumber("plan.startsAt", value.startsAt);
  nullableNumber("plan.endsAt", value.endsAt);
  if (typeof value.autoRenew !== "boolean") fail("plan.autoRenew", "布尔");
  return value;
}

function parseUsage(value) {
  if (value === null) return null;
  if (!isRecord(value)) fail("usage", "对象或 null");
  nullableNumber("usage.usedPercent", value.usedPercent);
  nullableNumber("usage.resetAt", value.resetAt);
  return value;
}

function parseCredits(value) {
  if (value === null) return null;
  if (!isRecord(value)) fail("credits", "对象或 null");
  nullableNumber("credits.total", value.total);
  nullableNumber("credits.remaining", value.remaining);
  nullableNumber("credits.activeCount", value.activeCount);
  return value;
}

/** `read` / `refresh` 的返回：面板要的全部内容。 */
function parsePayload(value) {
  if (!isRecord(value)) fail("result", "对象");
  if (typeof value.fetchedAt !== "number" || !Number.isFinite(value.fetchedAt)) fail("fetchedAt", "有限数字");
  nullableString("error", value.error);
  nullableString("link", value.link);
  nullableString("region", value.region);
  parsePlan(value.plan === undefined ? null : value.plan);
  parseUsage(value.usage === undefined ? null : value.usage);
  parseCredits(value.credits === undefined ? null : value.credits);
  if (value.account !== undefined && value.account !== null) {
    if (!isRecord(value.account)) fail("account", "对象或 null");
    nullableString("account.uid", value.account.uid ?? null);
    nullableNumber("account.expiresAt", value.account.expiresAt ?? null);
  }
  return value;
}

function parseLoginInfo(value) {
  if (!isRecord(value)) fail("login", "对象");
  nullableString("login.state", value.state ?? null);
  nullableString("login.url", value.url ?? null);
  nullableString("login.stateToken", value.stateToken ?? null);
  nullableNumber("login.expiresAt", value.expiresAt ?? null);
  nullableString("login.error", value.error ?? null);
  return value;
}

function parseProviderList(value) {
  if (!isRecord(value)) fail("providers", "对象");
  if (typeof value.fetchedAt !== "number" || !Number.isFinite(value.fetchedAt)) fail("providers.fetchedAt", "有限数字");
  if (!Array.isArray(value.ids)) fail("providers.ids", "字符串数组");
  for (const id of value.ids) if (typeof id !== "string") fail("providers.ids[]", "字符串");
  return value;
}

function parseTokenResult(value) {
  if (!isRecord(value)) fail("token", "对象");
  if (typeof value.ok !== "boolean") fail("token.ok", "布尔");
  return value;
}

const invocation = (method, parameters, resultCodec) => ({
  id: `${PACKAGE}#bailianQuota/${method}`,
  service: "bailianQuota",
  namespace: "bailianQuota",
  method,
  invocation: { kind: "direct" },
  parameters,
  result: resultCodec,
});

export const TYPERT = {
  package: PACKAGE,
  face: "host",
  schemas: [],
  invocations: [
    invocation("read", [], result("Read", parsePayload)),
    invocation("refresh", [], result("Read", parsePayload)),
    invocation("providerIds", [], result("Providers", parseProviderList)),
    invocation("beginLogin", [], result("Login", parseLoginInfo)),
    invocation("loginStatus", [], result("Login", parseLoginInfo)),
    invocation("cancelLogin", [], result("Login", parseLoginInfo)),
    invocation("setToken", [parameter("request", (value) => {
      if (!isRecord(value)) fail("request", "对象");
      if (typeof value.token !== "string") fail("request.token", "字符串");
      return value;
    })], result("Token", parseTokenResult)),
    invocation("clearToken", [], result("Token", parseTokenResult)),
  ],
  model: { services: [], events: [], objects: [] },
};