// Client 半：输入框下方常驻显示百炼 Token Plan 月额度，设置页负责「一键登录 / 粘贴令牌」。
// 手写 lazy-CJS bundle：脚本执行时只注册 factory，模块体在 materialize 时才运行。
window.__ModuleLoader__.load({
  id: "@skyrocks/dsh-bailian-quota",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    const React = require("react");

    const POLL_MS = 600000;
    const LOGIN_POLL_MS = 1200;
    // provider 的 id 是用户「添加供应商」时自己起的名字，不能写死；
    // 是否百炼套餐由 Host 按 profile 里的 baseURL（token-plan.*.maas.aliyuncs.com）判定。
    const PACKAGE = "@skyrocks/dsh-bailian-quota";

    // 客户端只声明调用形状；结果校验在 Host 侧完成，这里直通即可。
    // 0.2.x 要求 strict codec 带 create() 工厂。
    const passThrough = () => ({ parse: (value) => value });
    const strict = (typeSymbol) => ({ mode: "strict", typeSymbol, create: passThrough });
    const descriptor = (method, parameters, typeSymbol) => ({
      id: `${PACKAGE}#bailianQuota/${method}`,
      service: "bailianQuota",
      namespace: "bailianQuota",
      method,
      invocation: { kind: "direct" },
      parameters,
      result: strict(typeSymbol),
    });
    const request = (typeSymbol) => ({
      name: "request",
      wire: "request",
      source: "json",
      codec: strict(typeSymbol),
    });
    const REMOTE = {
      package: PACKAGE,
      descriptors: [
        descriptor("read", [], `${PACKAGE}#BailianReadResult`),
        descriptor("refresh", [], `${PACKAGE}#BailianReadResult`),
        descriptor("providerIds", [], `${PACKAGE}#BailianProvidersResult`),
        descriptor("beginLogin", [], `${PACKAGE}#BailianLoginResult`),
        descriptor("loginStatus", [], `${PACKAGE}#BailianLoginResult`),
        descriptor("cancelLogin", [], `${PACKAGE}#BailianLoginResult`),
        descriptor("setToken", [request(`${PACKAGE}#request`)], `${PACKAGE}#BailianTokenResult`),
        descriptor("clearToken", [], `${PACKAGE}#BailianTokenResult`),
      ],
    };

    const CSS = [
      ".dsh-bq-dock{position:relative;display:inline-flex;align-items:center;gap:10px;height:18px;font-size:11px;line-height:1;color:var(--dsw-alias-label-tertiary,#8a8f98);cursor:pointer;user-select:none;font-variant-numeric:tabular-nums;outline:none;}",
      "[data-composer-dock] .dsh-bq-dock,[data-composer-dock] > :has(> .dsh-bq-dock){order:98;}",
      ".dsh-bq-dock:focus-visible{outline:1px solid var(--dsw-alias-state-business-primary,#4d6bfe);outline-offset:3px;border-radius:4px;}",
      ".dsh-bq-brand{font-size:10px;font-weight:600;letter-spacing:.04em;color:var(--dsw-alias-label-secondary,#6b7280);opacity:.85;}",
      ".dsh-bq-item{display:inline-flex;align-items:center;gap:5px;}",
      ".dsh-bq-label{opacity:.75;font-size:10px;}",
      ".dsh-bq-track{position:relative;width:40px;height:4px;border-radius:999px;background:var(--dsw-bq-track,rgba(127,127,127,.25));overflow:hidden;flex:none;}",
      ".dsh-bq-fill{display:block;height:100%;border-radius:inherit;transition:width .35s ease,background-color .2s ease;}",
      ".dsh-bq-pct{min-width:32px;text-align:right;font-size:10.5px;}",
      ".dsh-bq-status{opacity:.7;font-size:10.5px;white-space:nowrap;}",
      ".dsh-bq-dock.is-busy .dsh-bq-status{animation:dsh-bq-pulse 1.1s ease-in-out infinite;}",
      "@keyframes dsh-bq-pulse{0%,100%{opacity:.35}50%{opacity:.9}}",
      ".dsh-bq-pop{position:absolute;left:0;bottom:calc(100% + 8px);z-index:40;width:268px;padding:10px 12px 11px;border-radius:10px;background:var(--dsw-alias-bg-module-platform,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));box-shadow:0 8px 24px rgba(0,0,0,.14);color:var(--dsw-alias-label-primary,#1f2329);cursor:default;}",
      ".dsh-bq-pop-note{margin:6px 0 2px;font-size:10.5px;line-height:1.55;color:var(--dsw-alias-label-secondary,#6b7280);word-break:break-all;}",
      ".dsh-bq-diag{font-size:10px;line-height:1;color:#ff6a00;font-family:ui-monospace,monospace;white-space:nowrap;}",
      ".dsh-bq-pop-actions{display:flex;align-items:center;gap:8px;margin-top:9px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(127,127,127,.22));}",
      ".dsh-bq-pop-head{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:7px;}",
      ".dsh-bq-pop-title{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-weight:600;color:inherit;text-decoration:none;cursor:pointer;}",
      ".dsh-bq-pop-title:hover{color:var(--dsw-alias-state-business-primary,#4d6bfe);}",
      ".dsh-bq-pop-jump{font-size:9.5px;opacity:.55;}",
      ".dsh-bq-pop-meta{font-size:10px;color:var(--dsw-alias-label-tertiary,#8a8f98);white-space:nowrap;}",
      ".dsh-bq-row{display:grid;grid-template-columns:52px 1fr 52px;align-items:center;gap:8px;margin-top:6px;font-size:10.5px;}",
      ".dsh-bq-row-name{color:var(--dsw-alias-label-secondary,#6b7280);}",
      ".dsh-bq-row-track{height:5px;border-radius:999px;background:var(--dsw-bq-track,rgba(127,127,127,.25));overflow:hidden;}",
      ".dsh-bq-row-fill{display:block;height:100%;border-radius:inherit;transition:width .35s ease,background-color .2s ease;}",
      ".dsh-bq-row-pct{text-align:right;}",
      ".dsh-bq-facts{margin-top:8px;padding-top:7px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(127,127,127,.22));display:grid;gap:3px;font-size:10px;color:var(--dsw-alias-label-tertiary,#8a8f98);}",
      ".dsh-bq-fact{display:flex;justify-content:space-between;gap:10px;}",
      ".dsh-bq-fact b{font-weight:500;color:var(--dsw-alias-label-secondary,#6b7280);}",
      ".dsh-bq-section{display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;font-size:12px;color:var(--dsw-alias-label-primary,#1f2329);}",
      ".dsh-bq-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}",
      ".dsh-bq-title{font-size:13px;font-weight:600;}",
      ".dsh-bq-card{display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.2));background:var(--dsw-alias-bg-module-platform,#fff);}",
      ".dsh-bq-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:600;}",
      ".dsh-bq-inline{display:flex;align-items:center;flex-wrap:wrap;gap:8px;}",
      ".dsh-bq-hint{font-size:11px;line-height:1.6;color:var(--dsw-alias-label-tertiary,#8a8f98);}",
      ".dsh-bq-hint code{font-size:10.5px;padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-l2,rgba(127,127,127,.12));}",
      ".dsh-bq-error{font-size:11px;color:var(--dsw-alias-state-error-primary,#e5484d);}",
      ".dsh-bq-ok{font-size:11px;color:var(--dsw-alias-state-success-primary,#3aa76d);}",
      ".dsh-bq-btn{appearance:none;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));background:var(--dsw-alias-bg-module-platform,#fff);color:inherit;font-size:11.5px;line-height:1;padding:6px 10px;border-radius:7px;cursor:pointer;}",
      ".dsh-bq-btn:hover{background:var(--dsw-alias-bg-l2,rgba(127,127,127,.1));}",
      ".dsh-bq-btn:disabled{opacity:.5;cursor:default;}",
      ".dsh-bq-btn.is-primary{background:var(--dsw-alias-state-business-primary,#4d6bfe);border-color:transparent;color:#fff;}",
      ".dsh-bq-input{width:100%;box-sizing:border-box;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:7px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.28));background:var(--dsw-alias-bg-l1,#fff);color:inherit;}",
      ".dsh-bq-link{font-size:11px;color:var(--dsw-alias-state-business-primary,#4d6bfe);text-decoration:none;word-break:break-all;}",
      ".dsh-bq-empty{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#8a8f98);}",
    ].join("");

    let ctxRef = null;
    let mountReady = null;

    async function api() {
      await mountReady;
      const remote = ctxRef === null ? undefined : ctxRef.get("remote.bailianQuota");
      if (remote === undefined) throw new Error("remote-unavailable");
      return remote;
    }

    async function unwrap(operation) {
      const result = await operation();
      if (!result || result.ok === false) {
        const reason = result && result.error ? result.error.message || String(result.error) : "remote-failed";
        throw new Error(reason);
      }
      return result.value;
    }

    const readQuota = (force) =>
      unwrap(async () => {
        const remote = await api();
        if (force) {
          try {
            await remote.refresh();
          } catch {
            // 刷新失败时仍尝试读缓存。
          }
        }
        return remote.read();
      });

    const fetchProviderIds = () =>
      unwrap(async () => {
        const remote = await api();
        return remote.providerIds();
      });
    const beginLogin = () => unwrap(async () => (await api()).beginLogin());
    const loginStatus = () => unwrap(async () => (await api()).loginStatus());

    /** 起登录口并打开控制台授权页；返回 {ok, info, error, url}。点按手势里调用才不会被拦弹窗。 */
    async function openBrowserLogin() {
      const info = await beginLogin();
      const url = info && typeof info.url === "string" ? info.url : "";
      if (url === "") return { ok: false, info, url: "", error: "no-url" };
      let opened = null;
      try {
        opened = window.open(url, "dsh-bailian-login", "width=520,height=680");
      } catch {
        opened = null;
      }
      return { ok: opened !== null && opened !== undefined, info, url, error: opened ? null : "popup-blocked" };
    }

    // 已用部分的颜色：<80% 绿；≥80% 琥珀；≥90% 红。
    function barColor(percent) {
      if (percent === null) return "transparent";
      if (percent >= 90) return "var(--dsw-alias-state-error-primary,#e5484d)";
      if (percent >= 80) return "#e6a23c";
      return "#6bd586";
    }

    function textColor(percent) {
      if (percent === null) return "var(--dsw-alias-label-tertiary,#8a8f98)";
      if (percent >= 90) return "var(--dsw-alias-state-error-primary,#e5484d)";
      if (percent >= 80) return "#b45309";
      return "var(--dsw-alias-label-secondary,#6b7280)";
    }

    function formatPercent(value) {
      if (typeof value !== "number" || !Number.isFinite(value)) return "—";
      if (value === 0) return "0%";
      if (value < 0.1) return "<0.1%";
      if (value < 10) return `${value.toFixed(1)}%`;
      return `${Math.round(value)}%`;
    }

    function formatTime(ms) {
      if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) return "";
      const date = new Date(ms);
      const pad = (value) => String(value).padStart(2, "0");
      return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    function formatCountdown(ms) {
      if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
      const delta = ms - Date.now();
      if (delta <= 0) return "已到期";
      const hours = Math.floor(delta / 3600000);
      const days = Math.floor(hours / 24);
      if (days > 0) return `${days} 天 ${hours % 24} 小时后`;
      const minutes = Math.floor(delta / 60000) % 60;
      return `${hours} 小时 ${minutes} 分钟后`;
    }

    function describeError(error) {
      if (error === "no-token") return "未登录";
      if (error === "no-credentials") return "凭据服务不可用";
      if (error === "token-expired") return "登录已过期";
      if (error === "no-plan") return "未找到套餐";
      if (error === "network") return "网络失败";
      if (error === "bad-json") return "返回无法解析";
      if (error === "empty") return "无额度数据";
      if (typeof error === "string" && error.startsWith("http-")) return `接口 ${error.slice(5)}`;
      return error ? String(error) : "读取失败";
    }

    const needsLogin = (error) => error === "no-token" || error === "token-expired" || error === "no-credentials";

    function Popup(props) {
      const quota = props.quota || {};
      const plan = quota.plan;
      const usage = quota.usage;
      const error = props.error;
      const percent = usage && typeof usage.usedPercent === "number" ? usage.usedPercent : null;
      const updated = quota.fetchedAt ? new Date(quota.fetchedAt).toLocaleTimeString() : "";
      const facts = [];
      if (plan) {
        facts.push(["套餐", plan.specCode ? String(plan.specCode).toUpperCase() : plan.instanceCode || "—"]);
        if (typeof plan.remainingDays === "number") facts.push(["剩余", `${plan.remainingDays} 天`]);
        if (plan.autoRenew === true) facts.push(["续费", "自动续费"]);
      }
      if (usage && usage.resetAt) facts.push(["重置", formatTime(usage.resetAt)]);
      if (quota.credits && (quota.credits.total || quota.credits.activeCount)) {
        facts.push(["加购额度", `${quota.credits.remaining ?? 0} / ${quota.credits.total ?? 0}`]);
      }
      if (quota.account && quota.account.expiresAt) {
        facts.push(["登录态", `${formatCountdown(quota.account.expiresAt)}过期`]);
      }

      const body = error
        ? React.createElement(
            "div",
            { className: "dsh-bq-pop-note" },
            needsLogin(error)
              ? "还没有授权控制台登录，点下面的「一键登录」在浏览器里确认一次即可。"
              : `暂时读不到额度：${describeError(error)}`,
          )
        : [
            React.createElement(
              "div",
              { className: "dsh-bq-row", key: "month" },
              React.createElement("span", { className: "dsh-bq-row-name" }, "本月已用"),
              React.createElement(
                "span",
                { className: "dsh-bq-row-track" },
                React.createElement("span", {
                  className: "dsh-bq-row-fill",
                  style: { width: `${percent === null ? 0 : Math.min(100, Math.max(0, percent))}%`, backgroundColor: barColor(percent) },
                }),
              ),
              React.createElement(
                "span",
                { className: "dsh-bq-row-pct", style: { color: textColor(percent) } },
                formatPercent(percent),
              ),
            ),
            facts.length === 0
              ? null
              : React.createElement(
                  "div",
                  { className: "dsh-bq-facts", key: "facts" },
                  facts.map(([label, value]) =>
                    React.createElement(
                      "span",
                      { className: "dsh-bq-fact", key: label },
                      React.createElement("b", null, label),
                      React.createElement("span", null, value),
                    ),
                  ),
                ),
          ];

      // 只有没授权/过期时才出现按钮；刷新改为点 dock，控制台改为点标题。
      const footer = needsLogin(error)
        ? [
            React.createElement(
              "button",
              { type: "button", className: "dsh-bq-btn is-primary", key: "login", disabled: props.busy || props.loginBusy, onClick: props.onLogin },
              props.loginBusy ? "等待授权…" : "一键登录",
            ),
          ]
        : [];

      return React.createElement(
        "div",
        {
          className: "dsh-bq-pop",
          // 面板是 dock 的 DOM 子节点，但仍显式挡住冒泡/悬停事件，避免被父级收起。
          onClick: (event) => event.stopPropagation(),
          onMouseEnter: (event) => event.stopPropagation(),
        },
        React.createElement(
          "div",
          { className: "dsh-bq-pop-head" },
          React.createElement(
            "a",
            {
              className: "dsh-bq-pop-title",
              href: quota.link || "https://bailian.console.aliyun.com/",
              target: "_blank",
              rel: "noreferrer",
              title: "打开百炼控制台",
              onClick: (event) => event.stopPropagation(),
            },
            "百炼 Token Plan",
            React.createElement("span", { className: "dsh-bq-pop-jump", "aria-hidden": "true" }, "↗"),
          ),
          updated ? React.createElement("span", { className: "dsh-bq-pop-meta" }, `更新 ${updated}`) : null,
        ),
        error === null && !quota.plan ? React.createElement("div", { className: "dsh-bq-pop-note" }, "正在读取…") : body,
        props.notice ? React.createElement("div", { className: "dsh-bq-pop-note" }, props.notice) : null,
        footer.length === 0 ? null : React.createElement("div", { className: "dsh-bq-pop-actions" }, footer),
      );
    }

    function Dock(props) {
      // composer.dock 的 props 是 zone: { session, input }；会话 id 在 session.sessionId 上。
      const session = props && props.session;
      const sessionId = (props && props.sessionId) || (session && (session.sessionId || session.id));
      const [quota, setQuota] = React.useState(null);
      const [status, setStatus] = React.useState("idle");
      const [error, setError] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [open, setOpen] = React.useState(false);
      const [loginBusy, setLoginBusy] = React.useState(false);
      const [notice, setNotice] = React.useState(null);
      // provider 属于「某个会话」：连着会话 id 一起存，切会话时旧结论立即失效。
      const [model, setModel] = React.useState(null);
      // null = 还没问到；[] = 问到了但没有一个 provider 指向百炼套餐。
      const [aliIds, setAliIds] = React.useState(null);
      // TEMP-DIAG：provider 名单取失败时把错误原文记下来。
      const [idsError, setIdsError] = React.useState(null);
      const alive = React.useRef(true);
      const generation = React.useRef(0);
      // 只在「鼠标离开 dock 和弹框」后延时收起：两区之间有 8px 空隙，直接收起会闪。
      const hideTimer = React.useRef(null);

      const load = React.useCallback(async (force) => {
        const id = generation.current + 1;
        generation.current = id;
        setStatus((current) => (current === "ready" ? current : "loading"));
        try {
          const value = await readQuota(force);
          if (!alive.current || generation.current !== id) return;
          // 打上会话戳：切到别的会话后，这份数据不再算数。
          setQuota(value && typeof value === "object" ? { ...value, sessionId } : value);
          if (value && value.error) {
            setStatus("error");
            setError(value.error);
          } else {
            setStatus("ready");
            setError(null);
          }
        } catch (failure) {
          if (!alive.current || generation.current !== id) return;
          setStatus("error");
          setError(failure && failure.message ? failure.message : String(failure));
        }
      }, [sessionId]);

      React.useEffect(() => {
        return () => {
          alive.current = false;
          if (hideTimer.current !== null) {
            clearTimeout(hideTimer.current);
            hideTimer.current = null;
          }
        };
      }, []);

      // 当前会话选中的模型 provider：非百炼套餐时整条隐藏，也不轮询。
      // dirStatus 说明「判断依据可不可信」：ready=拿到目录、loading=目录还没好、unavailable=拿不到服务。
      React.useEffect(() => {
        if (!sessionId) {
          setModel(null);
          return;
        }
        let directories;
        try {
          directories = ctxRef === null ? undefined : ctxRef.get("modelDirectories");
        } catch {
          directories = undefined;
        }
        if (directories === undefined) {
          setModel({ sessionId, provider: undefined, dirStatus: "unavailable" });
          return;
        }
        let directory = null;
        try {
          directory = directories.directoryFor(sessionId);
        } catch {
          directory = null;
        }
        const store = directory === null ? null : directory.store;
        if (!store) {
          setModel({ sessionId, provider: undefined, dirStatus: "loading" });
          return;
        }
        // 目录可能是懒加载的：快照里 current 还是 null 时主动拉一次（失败就等订阅回调）。
        if (typeof directory.load === "function") {
          try {
            const pending = directory.load();
            if (pending && typeof pending.catch === "function") pending.catch(() => {});
          } catch {
            // 忽略：订阅回调会在拿到目录后重读
          }
        }
        const read = () => {
          try {
            const snapshot = store.getSnapshot();
            const current = snapshot && snapshot.current;
            setModel({
              sessionId,
              provider: current && typeof current.provider === "string" ? current.provider : undefined,
              dirStatus: "ready",
            });
          } catch {
            setModel({ sessionId, provider: undefined, dirStatus: "loading" });
          }
        };
        read();
        const dispose = typeof store.subscribe === "function" ? store.subscribe(read) : undefined;
        return () => {
          if (typeof dispose === "function") dispose();
        };
      }, [sessionId]);

      // 问 Host 要「哪些 provider 指向百炼套餐端点」。
      React.useEffect(() => {
        let cancelled = false;
        const fetchIds = async () => {
          try {
            const value = await fetchProviderIds();
            if (cancelled) return;
            setAliIds(Array.isArray(value && value.ids) ? value.ids : []);
          } catch (error) {
            // 问不到就保持「未知」：这种情况一律不显示（宁可少显示）。
            if (!cancelled) {
              setAliIds(null);
              setIdsError(String((error && error.message) || error));
            }
          }
        };
        fetchIds();
        return () => {
          cancelled = true;
        };
      }, [sessionId]);

      const activeModel = model !== null && model.sessionId === sessionId ? model : null;
      const provider = activeModel === null ? undefined : activeModel.provider;
      const dirStatus = activeModel === null ? "loading" : activeModel.dirStatus;
      const isAli = provider !== undefined && provider !== null && aliIds !== null && aliIds.includes(provider);
      // 只有「模型目录服务整个不存在」时才放行：那种环境根本判断不了 provider，关掉面板等于插件失效。
      const visible = isAli || dirStatus === "unavailable";

      React.useEffect(() => {
        if (!visible) return;
        load(false);
        const timer = ctxRef === null ? undefined : ctxRef.get("timer");
        let stop;
        if (timer !== undefined && typeof timer.interval === "function") {
          stop = timer.interval(() => {
            load(false);
          }, POLL_MS);
        } else {
          const handle = setInterval(() => {
            load(false);
          }, POLL_MS);
          stop = () => clearInterval(handle);
        }
        return () => {
          if (typeof stop === "function") stop();
        };
      }, [load, visible]);

      // 登录中：轮询 Host 的回调状态，授权完成后自动刷新一次。
      React.useEffect(() => {
        if (!loginBusy) return;
        let stopped = false;
        const timer = setInterval(async () => {
          try {
            const info = await loginStatus();
            if (stopped || !alive.current) return;
            if (info.state === "captured") {
              setLoginBusy(false);
              setNotice("登录成功");
              load(true);
            } else if (info.state === "expired" || info.state === "failed") {
              setLoginBusy(false);
              setNotice("授权等待超时，请重试");
            }
          } catch {
            // 下一轮继续轮询
          }
        }, LOGIN_POLL_MS);
        return () => {
          stopped = true;
          clearInterval(timer);
        };
      }, [loginBusy, load]);

      const cancelHide = () => {
        if (hideTimer.current !== null) {
          clearTimeout(hideTimer.current);
          hideTimer.current = null;
        }
      };

      const showOnHover = () => {
        cancelHide();
        setOpen(true);
      };

      const hideOnLeave = () => {
        cancelHide();
        hideTimer.current = setTimeout(() => {
          hideTimer.current = null;
          if (alive.current) setOpen(false);
        }, 180);
      };

      const refresh = () => {
        if (busy) return;
        setBusy(true);
        setNotice(null);
        load(true).finally(() => {
          if (alive.current) setBusy(false);
        });
      };

      const login = async () => {
        if (loginBusy) return;
        setLoginBusy(true);
        setNotice(null);
        try {
          const result = await openBrowserLogin();
          if (!alive.current) return;
          if (result.error === "popup-blocked") {
            setLoginBusy(false);
            setNotice(
              React.createElement(
                "span",
                null,
                "浏览器拦了弹窗，",
                React.createElement(
                  "a",
                  { className: "dsh-bq-link", href: result.url, target: "_blank", rel: "noreferrer", onClick: (event) => event.stopPropagation() },
                  "点这里手动打开授权页",
                ),
              ),
            );
          }
        } catch (failure) {
          if (!alive.current) return;
          setLoginBusy(false);
          setNotice(`登录启动失败：${failure && failure.message ? failure.message : String(failure)}`);
        }
      };

      // 判断不出「当前会话是不是百炼套餐」时就当作不属于：宁可少显示，也不要串到别的会话。
      const hidden = !visible;
      // 渲染期间不写 state：切到别的模型后由这个 effect 清掉残留数字。
      React.useEffect(() => {
        if (!hidden) return;
        setQuota((current) => (current === null ? current : null));
        setOpen(false);
      }, [hidden]);
      if (hidden) {
        // TEMP-DIAG：定位「不显示」用，确认后删除。
        const diag = [
          "bq",
          String(sessionId || "nosid").slice(-6),
          String(provider),
          aliIds === null ? "ids?" : `ids${aliIds.length}:${aliIds.join("~")}`,
          dirStatus,
          idsError === null ? (error === null ? "-" : String(error)) : `E:${idsError}`,
        ].join("|");
        return React.createElement("span", { className: "dsh-bq-diag" }, diag);
      }

      const plan = quota && quota.plan ? quota.plan : null;
      const usage = quota && quota.usage ? quota.usage : null;
      const percent = usage && typeof usage.usedPercent === "number" ? usage.usedPercent : null;
      const days = plan && typeof plan.remainingDays === "number" ? plan.remainingDays : null;

      const title =
        status === "ready"
          ? `百炼本月已用 ${formatPercent(percent)}${days === null ? "" : ` · 套餐还剩 ${days} 天`}（悬停看详情，点击刷新）`
          : status === "error"
            ? `${describeError(error)}（悬停登录授权）`
            : "百炼 Token Plan 额度";

      const content = [];
      content.push(React.createElement("span", { className: "dsh-bq-brand", key: "brand" }, "百炼"));
      if (status === "ready") {
        content.push(
          React.createElement(
            "span",
            { className: "dsh-bq-item", key: "month" },
            React.createElement("span", { className: "dsh-bq-label" }, "月"),
            React.createElement(
              "span",
              { className: "dsh-bq-track", "aria-hidden": "true" },
              React.createElement("span", {
                className: "dsh-bq-fill",
                style: {
                  width: `${percent === null ? 0 : Math.min(100, Math.max(0, percent))}%`,
                  backgroundColor: barColor(percent),
                },
              }),
            ),
            React.createElement(
              "span",
              { className: "dsh-bq-pct", style: { color: textColor(percent) } },
              formatPercent(percent),
            ),
          ),
        );
        if (days !== null) {
          content.push(
            React.createElement("span", { className: "dsh-bq-status", key: "days" }, `${days} 天`),
          );
        }
      } else if (status === "error") {
        content.push(
          React.createElement(
            "span",
            { className: "dsh-bq-status", key: "status" },
            needsLogin(error) ? "未登录授权" : busy ? "刷新中…" : describeError(error),
          ),
        );
      } else {
        content.push(
          React.createElement("span", { className: "dsh-bq-status", key: "status" }, busy ? "刷新中…" : "读取中…"),
        );
      }
      if (open) {
        content.push(
          React.createElement(Popup, {
            key: "popup",
            quota,
            error: error,
            busy: busy,
            loginBusy: loginBusy,
            notice: notice,
            onRefresh: refresh,
            onLogin: login,
          }),
        );
      }

      return React.createElement(
        "div",
        {
          className: busy ? "dsh-bq-dock is-busy" : "dsh-bq-dock",
          role: "button",
          tabIndex: 0,
          title,
          "aria-label": title,
          "aria-expanded": open,
          // 悬停展开、点击立即刷新（键盘 Enter/空格 也是刷新，Esc 收起）。
          onMouseEnter: showOnHover,
          onMouseLeave: hideOnLeave,
          onFocus: showOnHover,
          onBlur: hideOnLeave,
          onClick: () => {
            cancelHide();
            refresh();
          },
          onKeyDown: (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              refresh();
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          },
        },
        content,
      );
    }

    function ensureStyle() {
      if (typeof document === "undefined") return () => {};
      const id = "dsh-bailian-quota-style";
      if (document.getElementById(id)) return () => {};
      const element = document.createElement("style");
      element.id = id;
      element.textContent = CSS;
      document.head.appendChild(element);
      return () => {
        element.remove();
      };
    }

    function apply(ctx) {
      ctxRef = ctx;
      mountReady = ctx.remote.$mount(REMOTE);
      const slots = ctx.get("slots");
      if (slots === undefined) return;
      ctx.effect(() => ensureStyle());
      slots.inject("conversation.composer.dock", () =>
        slots.register(
          { name: "conversation.composer.dock", id: "bailian-quota-dock", order: 6 },
          (props) => React.createElement(Dock, props || {}),
        ),
      );
    }

    exports.apply = apply;
    exports.inject = ["slots", "remote"];
    return module.exports;
  },
});