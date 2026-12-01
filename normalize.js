// 纯函数：把百炼控制台网关的返回值归一成前端直接渲染的模型。
// 真实信封（2026-12-01 实测）：
//   { code:"200", data:{ DataV2:{ ret:["SUCCESS::接口调用成功"], data:{ <业务体> } },
//                        success:true, errorCode:"", api:"…" }, requestId:"…" }
// 其中 <业务体> 有两种：直接字段，或再包一层 { msg, code:"SUCCESS", data:{…} }。

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** 数字或数字字符串 → 有限数字；其余一律 null。 */
export function toNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function clampPercent(value) {
  const number = toNumber(value);
  if (number === null) return null;
  return Math.min(100, Math.max(0, number));
}

/**
 * 拆网关信封。
 * @returns {{body: object, errorCode: string|null, requestId: string|null}}
 */
export function unwrapGateway(payload) {
  const requestId = isRecord(payload) && typeof payload.requestId === "string" ? payload.requestId : null;
  if (!isRecord(payload)) return { body: {}, errorCode: "bad-json", requestId };
  const outer = isRecord(payload.data) ? payload.data : {};
  const errorCode =
    (typeof outer.errorCode === "string" && outer.errorCode !== "" ? outer.errorCode : null) ??
    (typeof payload.errorCode === "string" && payload.errorCode !== "" ? payload.errorCode : null) ??
    (typeof payload.code === "string" && payload.code !== "200" && payload.code !== "0" ? payload.code : null);
  const v2 = isRecord(outer.DataV2) ? outer.DataV2 : {};
  const mid = isRecord(v2.data) ? v2.data : {};
  const innerError =
    typeof mid.errorCode === "string" && mid.errorCode !== "" ? mid.errorCode : null;
  const inner = isRecord(mid.data) ? mid.data : mid;
  // 再包一层 { msg, code:"SUCCESS", data:{…} } 的接口（apikeyMgr 系列）。
  const nested = isRecord(inner.data) && (inner.code === "SUCCESS" || inner.success === true) ? inner.data : inner;
  return { body: nested, errorCode: errorCode ?? innerError, requestId };
}

/** 网关错误码 → 插件错误码。 */
export function classifyGatewayError(errorCode) {
  if (typeof errorCode !== "string" || errorCode === "") return null;
  const text = errorCode.toLowerCase();
  if (
    text.includes("notlogined") ||
    text.includes("needlogin") ||
    text.includes("not login") ||
    text.includes("invalidaccesstoken") ||
    text.includes("accesstokenexpired") ||
    text.includes("tokenexpired") ||
    text.includes("sessionexpired") ||
    text.includes("loginexpired") ||
    text.includes("unauthorized")
  ) {
    return "token-expired";
  }
  if (text.includes("bad request")) return "bad-request";
  return errorCode;
}

export function normalizeSubscription(body) {
  const record = isRecord(body) ? body : {};
  const instanceCode = typeof record.instanceCode === "string" && record.instanceCode !== "" ? record.instanceCode : null;
  if (instanceCode === null) return null;
  return {
    instanceCode,
    specCode: typeof record.specCode === "string" && record.specCode !== "" ? record.specCode : null,
    status: typeof record.status === "string" && record.status !== "" ? record.status : null,
    remainingDays: toNumber(record.remainingDays),
    startsAt: toNumber(record.startTime),
    endsAt: toNumber(record.endTime),
    autoRenew: typeof record.autoRenewFlag === "boolean" ? record.autoRenewFlag : null,
  };
}

export function normalizeUsage(body) {
  const record = isRecord(body) ? body : {};
  const fraction = toNumber(record.per1MonthPercentage);
  return {
    // 控制台给的是 0~1 的比例（0.0035 = 0.35%），这里统一成百分数。
    usedPercent: fraction === null ? null : clampPercent(fraction * 100),
    resetAt: toNumber(record.per1MonthResetTime),
  };
}

export function normalizeCredits(body) {
  const record = isRecord(body) ? body : {};
  return {
    total: toNumber(record.totalCredits),
    remaining: toNumber(record.remainingCredits),
    activeCount: toNumber(record.activeCount),
  };
}

/** loginInfo 的 sessionInfo 是一段 JSON 字符串，里面才有登录态到期时间。 */
export function normalizeSession(body) {
  const record = isRecord(body) ? body : {};
  const aliyun = isRecord(record.aliyun) ? record.aliyun : {};
  let session = {};
  const raw = aliyun.sessionInfo;
  if (typeof raw === "string" && raw.trim() !== "") {
    try {
      const parsed = JSON.parse(raw);
      if (isRecord(parsed)) session = parsed;
    } catch {
      session = {};
    }
  } else if (isRecord(raw)) {
    session = raw;
  }
  const uid =
    (typeof aliyun.aliyunPK === "string" && aliyun.aliyunPK !== "" ? aliyun.aliyunPK : null) ??
    (typeof aliyun.parentUid === "string" && aliyun.parentUid !== "" ? aliyun.parentUid : null) ??
    (typeof session.havanaId === "string" && session.havanaId !== "" ? session.havanaId : null);
  return {
    uid,
    loggedIn: record.loginStatus === "ALIYUN_LOGINED" || isRecord(record.aliyun),
    expiresAt: toNumber(session.sessionExpireTimeStamp),
  };
}

/** 起止时间都在毫秒；控制台偶尔给字符串。 */
export function formatDuration(deltaMs) {
  const value = toNumber(deltaMs);
  if (value === null) return "";
  const abs = Math.abs(value);
  const minutes = Math.floor(abs / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const unit = value < 0 ? "前" : "后";
  if (days > 0) return `${days} 天${unit}`;
  if (hours > 0) return `${hours} 小时${unit}`;
  return `${Math.max(1, minutes)} 分钟${unit}`;
}