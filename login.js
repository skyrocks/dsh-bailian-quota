// 控制台一键登录：本地起一个 127.0.0.1 回调口，把控制台登录页回传的令牌接住。
//
// 流程（实测自 bailian-cli 2.14.0，2026-12-01 验证过整条链路）：
//   1. 打开 https://bailian.console.aliyun.com/console-login?notice=127.0.0.1:<port>?state=<state>
//   2. 页面展示当前阿里云账号，用户点「同意授权 CLI 登录」
//   3. 页面从 https://bailian.console.aliyun.com 用 fetch POST 到本机端口，
//      body 形如 {"access_token":"…","console_site":"domestic","console_region":"cn-beijing",
//                 "console_switch_agent":"…","workspace_id":"…"}
//   4. 跨源 + 私有网络访问会先发 OPTIONS 预检，所以必须回 CORS / PNA 头。
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { LOGIN_ORIGIN, buildLoginUrl, normalizeCallback } from "./config.js";

const MAX_BODY = 64 * 1024;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": LOGIN_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, authorization",
    "Access-Control-Allow-Private-Network": "true",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("body-too-large"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function parseBody(text, contentType) {
  const type = String(contentType ?? "").toLowerCase();
  const attemptJson = () => {
    try {
      const parsed = JSON.parse(text);
      return parsed !== null && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  };
  const attemptForm = () => {
    try {
      return Object.fromEntries(new URLSearchParams(text));
    } catch {
      return {};
    }
  };
  const merge = (...parts) => {
    const out = {};
    for (const part of parts) {
      for (const [key, value] of Object.entries(part)) {
        if (value !== null && value !== undefined && value !== "") out[key] = value;
      }
    }
    return out;
  };
  if (type.includes("urlencoded")) return merge(attemptForm(), attemptJson());
  return merge(attemptJson(), attemptForm());
}

export class LoginSession {
  /**
   * @param {{loginPage?: string, timeoutMs?: number}} options
   */
  constructor(options) {
    this.loginPage = options?.loginPage;
    this.timeoutMs =
      typeof options?.timeoutMs === "number" && options.timeoutMs > 0 ? options.timeoutMs : 300000;
    this.state = randomBytes(16).toString("hex");
    this.status = "idle";
    this.url = null;
    this.port = null;
    this.error = null;
    this.server = null;
    this.timer = null;
    this.payload = null;
    this.capture = new Promise((resolve, reject) => {
      this.resolveCapture = resolve;
      this.rejectCapture = reject;
    });
    // 没有消费方时也不要变成未处理的 rejection。
    this.capture.catch(() => {});
  }

  get snapshot() {
    return {
      state: this.status,
      url: this.url,
      stateToken: this.state,
      expiresAt: Date.now() + this.timeoutMs,
      error: this.error,
    };
  }

  async start() {
    if (this.status === "waiting") return this.snapshot;
    this.server = createServer((request, response) => {
      void this.handle(request, response);
    });
    await new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(0, "127.0.0.1", () => {
        this.server.removeListener("error", reject);
        resolve();
      });
    });
    const address = this.server.address();
    this.port = typeof address === "object" && address !== null ? address.port : null;
    this.url = buildLoginUrl(this.loginPage, this.port, this.state);
    this.status = "waiting";
    this.timer = setTimeout(() => {
      if (this.status !== "waiting") return;
      this.status = "expired";
      this.error = "login-timeout";
      this.close();
      this.rejectCapture(new Error("login-timeout"));
    }, this.timeoutMs);
    this.timer.unref?.();
    return this.snapshot;
  }

  async handle(request, response) {
    const origin = request.headers.origin;
    const headers = {
      ...corsHeaders(),
      ...(typeof origin === "string" && origin !== "" ? { "Access-Control-Allow-Origin": origin } : {}),
    };
    if (request.method === "OPTIONS") {
      response.writeHead(204, headers);
      response.end();
      return;
    }
    const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
    const state = requestUrl.searchParams.get("state");
    if (state !== this.state) {
      response.writeHead(403, { ...headers, "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false, error: "state-mismatch" }));
      return;
    }
    if (request.method !== "POST") {
      response.writeHead(405, { ...headers, "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false, error: "method-not-allowed" }));
      return;
    }
    let text = "";
    try {
      text = await readBody(request);
    } catch {
      response.writeHead(413, { ...headers, "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false, error: "body-too-large" }));
      return;
    }
    const payload = normalizeCallback(parseBody(text, request.headers["content-type"]));
    response.writeHead(200, { ...headers, "Content-Type": "application/json" });
    response.end(JSON.stringify({ success: true, code: 200 }));
    if (payload === null) {
      // 页面还会在别的时机打回调（例如没登录就点授权），不当作失败。
      return;
    }
    if (this.status === "captured") return;
    this.status = "captured";
    this.payload = payload;
    this.clearTimer();
    this.close();
    this.resolveCapture(payload);
  }

  clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  close() {
    this.clearTimer();
    if (this.server !== null) {
      const server = this.server;
      this.server = null;
      try {
        server.close();
      } catch {
        // 关不上不影响结果。
      }
      server.closeAllConnections?.();
    }
  }

  /** 主动取消（用户换一种方式登录 / 关掉设置页）。 */
  cancel() {
    if (this.status === "waiting") {
      this.status = "cancelled";
      this.error = "cancelled";
      this.rejectCapture(new Error("cancelled"));
    }
    this.close();
  }

  get result() {
    return this.payload;
  }
}

export default LoginSession;