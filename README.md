# dsh-bailian-quota

[English](README.en.md) | 简体中文

> 包名：`@skyrocks/dsh-bailian-quota`（GitHub 仓库名：`dsh-bailian-quota`）

在 **DeepSeek Harness** 的对话输入框下方，常驻显示 **阿里云百炼 Token Plan** 的
**本月已用百分比** 与 **套餐剩余天数**：标签 + 迷你进度条 + 百分比，悬停展开详情，
点击立即刷新。

额度数据来自百炼**控制台网关**，而网关要的是控制台登录态，不是模型 API Key——
所以插件内置了一次点击即可完成的控制台登录（本地回调，不装任何外部 CLI）。

![license](https://img.shields.io/badge/license-MIT-blue.svg)
![dsh](https://img.shields.io/badge/DSH-0.2.1--rc.2%20line-4d6bfe)
![node](https://img.shields.io/badge/node-%3E%3D18-339933)
![dependencies](https://img.shields.io/badge/runtime%20deps-0-6bd586)
[![CI](https://github.com/skyrocks/dsh-bailian-quota/actions/workflows/ci.yml/badge.svg)](https://github.com/skyrocks/dsh-bailian-quota/actions/workflows/ci.yml)

<p align="center">
  <img src="docs/preview-dock.png" alt="输入框下方的百炼额度条" width="720">
</p>

<p align="center">
  <img src="docs/preview-popover.png" alt="悬停详情" width="340">
</p>

> 以上为界面示意图，实际样式跟随 DSH 主题（明 / 暗）。

---

## 为什么用它

- **一眼看完额度**：不用切到百炼控制台，输入框下方就有百分比和剩余天数。
- **内置登录**：点「一键登录」→ 浏览器里点一次「同意授权 CLI 登录」→ 自动回填令牌，
  不需要安装 `bailian-cli`，也不需要手抄令牌。
- **令牌不出本机**：只写在 DSH 凭据服务的 plugin record 里，浏览器侧只收到归一化后的数字。
- **只在用百炼套餐时出现**：按 provider 的 `baseURL` 判断
  （`token-plan.<region>.maas.aliyuncs.com`），换到别的模型整条隐藏，也不轮询。
- **零运行时依赖**：没有 zod、没有原生模块，目录直装也不会缺包。

---

## 环境要求

| 项 | 要求 |
| --- | --- |
| DSH | `>= 0.2.1-rc.2 < 0.3.0`（桌面版与 `dsh web` 均可） |
| Node | `>= 18`（桌面版内置 Node 24） |
| 订阅 | 一个生效中的百炼 **Token Plan** 套餐（个人版） |
| 系统 | macOS 已验证；Windows / Linux 预期可用 |

---

## 安装

### 在 DSH 桌面端安装（图形界面，推荐）

1. 打开 DSH 桌面端，进入插件管理页（设置 →「插件」）。
2. 点「添加插件」，在弹窗里粘贴：
   ```
   github:skyrocks/dsh-bailian-quota
   ```
3. 确认安装，等待依赖解析完成。
4. **完全退出 DSH 再重新打开**（macOS 用 `Cmd+Q`）。只关窗口不够——Host 插件只在启动时加载。
5. 在对话里选择一个百炼套餐的模型（供应商的 Base URL 指向
   `https://token-plan.<region>.maas.aliyuncs.com/compatible-mode/v1`），
   输入框下方出现 `百炼 月 … · 剩余 … 天`。
6. 第一次使用会显示「未登录授权」：悬停 → 点「一键登录」→ 浏览器里点「同意授权 CLI 登录」。

安装完成后，插件列表里会显示 `@skyrocks/dsh-bailian-quota`（插件行 id 为 `bailian-quota`）。

### 其他安装来源

| 来源 | 粘贴内容 | 适用场景 |
| --- | --- | --- |
| GitHub | `github:skyrocks/dsh-bailian-quota` | 日常安装，跟随默认分支 |
| tarball | `/Users/you/Downloads/skyrocks-dsh-bailian-quota-0.1.0.tgz`（绝对路径） | 固定版本、分发给别人 |
| 本地目录 | 目录的**绝对路径**，如 `/Users/you/dsh-bailian-quota` | 开发调试（`link:` 符号链接） |

Windows 的目录安装请写成 `file:C:\Users\you\dsh-bailian-quota`。
`~` 和相对路径会被安装器拒绝。

### 从命令行安装（可选）

```sh
dsh plugin --profile desktop add github:skyrocks/dsh-bailian-quota
```

> `desktop` 是桌面版 profile；如果你用的是 `dsh web`，换成 `--profile web`。
> 安装完成后同样要**完全退出并重启 DSH**。

---

## 登录与令牌

额度接口只认**控制台登录态**，模型 API Key（`sk-sp-…`）打过去会得到
`BailianGateway.Login.NotLogined`。所以插件把 `bailian-cli` 的那套登录搬到插件里：

```
点「一键登录」
  └─ Host 起一个 127.0.0.1 的临时回调端口，带随机 state
  └─ 打开 https://bailian.console.aliyun.com/console-login?notice=127.0.0.1:<port>?state=<state>
       └─ 浏览器里点「同意授权 CLI 登录」
            └─ 页面把访问令牌 POST 回本地回调
                 └─ Host 把令牌写进凭据服务的 plugin record，立刻刷新额度
```

- 令牌等价于「你的阿里云控制台登录态」，有效期约 **28 小时**；到期后 dock 会显示
  「未登录授权」，再点一次「一键登录」即可。
- 令牌只存在本机 DSH 凭据库里（`~/.dsh/.credentials.yaml` 的
  `dsh-bailian-quota/console-token`），**不进浏览器、不上传**。
- 不想走浏览器登录时，Host 侧也提供手动写入/清除令牌的 RPC（`setToken` / `clearToken`），
  目前没有对应界面。

---

## 配置

包内 `cordis.patch.yml` 已带默认值，通常不需要改。需要覆盖时，在
`~/.dsh/profiles/desktop/cordis.patch.yml`（用户层）写入同 id 的配置：

```yaml
- id: bailian-quota
  config:
    gatewayUrl: https://bailian-cs.console.aliyun.com/cli/api.json
    timeoutMs: 15000      # 单次请求超时（毫秒）
    cacheMs: 60000        # Host 侧缓存（毫秒）；点击刷新会绕过
    loginTimeoutMs: 300000 # 等待浏览器授权的超时（毫秒）
    providerIds: []       # 一般留空：按 baseURL 自动识别
```

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `gatewayUrl` | `https://bailian-cs.console.aliyun.com/cli/api.json` | 控制台网关地址 |
| `loginPage` | `https://bailian.console.aliyun.com/console-login` | 授权页 |
| `consoleRegion` | `cn-beijing` | 网关区域参数 |
| `consoleSite` | `domestic` | 站点（国内 / 国际） |
| `timeoutMs` | `15000` | 请求超时 |
| `cacheMs` | `60000` | Host 缓存时长；`refresh()` 忽略缓存 |
| `loginTimeoutMs` | `300000` | 等待浏览器回调授权的最长时间 |
| `providerIds` | `[]` | 额外的 provider id；正常由 `baseURL` 自动识别 |

改完配置需要重启 DSH。

---

## 工作原理

```
┌──────────────────────── 浏览器（Web GUI）────────────────────────┐
│ client.js                                                        │
│  ├─ ctx.remote.$mount({ package, descriptors })                  │
│  ├─ slots.register("conversation.composer.dock", Dock)           │
│  └─ Dock：每 10 分钟 read()，点击 refresh()，悬停展开详情          │
│                              │ Typert RPC（/api）                 │
└──────────────────────────────┼───────────────────────────────────┘
                               ▼
┌──────────────────────── Host（Node）─────────────────────────────┐
│ index.js  BailianQuotaGateway extends TypertRemoteService        │
│  ├─ 取凭据库里的控制台令牌（plugin record）                        │
│  ├─ POST {gatewayUrl}?action=BroadScopeAspnGateway                │
│  │    api=…/tokenplan/personal/api/v2/{subscription,usage,…}      │
│  ├─ normalize：百分比 / 重置时间 / 剩余天数 / 登录态到期            │
│  └─ 60s 缓存 + 并发去重                                           │
│                              │                                    │
│                              ▼                                    │
│    https://bailian-cs.console.aliyun.com/cli/api.json             │
└───────────────────────────────────────────────────────────────────┘
```

### 用了哪些接口

| 接口 | 给什么 |
| --- | --- |
| `…/tokenplan/personal/api/v2/usage` | `per1MonthPercentage`、`per1MonthResetTime` |
| `…/tokenplan/personal/api/v2/subscription` | 套餐编码、剩余天数、起止时间、是否自动续费 |
| `…/tokenplan/personal/api/v2/addon/summary` | 加购额度总量 / 剩余 |
| `cs-console.loginInfo` | 控制台登录态与过期时间（判断令牌是否仍然有效） |

字段口径来自 `bailian-cli` 的实现：百分比形如 `per<N><Unit>Percentage`，重置时间形如
`per<N><Unit>ResetTime`。**当前 Token Plan 只回月度两个字段**；5 小时 / 1 周额度属于
另一个产品（Coding Plan，接口 `codingPlan.queryCodingPlanInstanceInfoV2`），本插件不显示。

### 错误映射

| 错误码 | 含义 |
| --- | --- |
| `no-token` | 还没有授权过，或令牌为空 → 弹「一键登录」 |
| `token-expired` | 控制台判定登录态失效 → 弹「一键登录」 |
| `no-credentials` | 宿主没有凭据服务 |
| `no-plan` | 登录有效但账户下没有生效中的套餐 |
| `network` | 网络失败 |
| `bad-json` | 响应无法解析 |
| `http-<code>` | 其它非 2xx |

排查时 Host 会把最后一次请求的**脱敏**结果写到 `/tmp/dsh-bailian-quota-debug.json`
（不含令牌）。

---

## 显示规则

| 状态 | 表现 |
| --- | --- |
| 当前会话的 provider `baseURL` 指向 `token-plan.*.maas.aliyuncs.com` | 常驻显示「百炼 月 xx% · 剩余 N 天」 |
| 其它 provider（含名单还没读到） | 整条隐藏，且停止轮询 |
| 模型目录服务整个不存在（判断不了 provider） | 显示（否则插件在该环境等于失效） |
| 悬停 | 展开详情（本月进度、套餐、重置时间、加购额度、登录态到期） |
| 点击 | 强制刷新 |
| 点弹框标题「百炼 Token Plan ↗」 | 新窗口打开百炼控制台 |

进度条规则：

- 轨道全长 = 100%，未使用部分为灰色（半透明灰，明暗主题一致）；
- 已用部分：`<80%` 绿（`#6bd586`）、`≥80%` 琥珀、`≥90%` `var(--dsw-alias-state-error-primary, #e5484d)`；
- 百分比文字在阈值前使用次要文字色，达到阈值后跟随琥珀 / 红。

### 怎么判定「这是百炼的会话」

provider 的 id 是添加供应商时**你自己起的名字**（`al-token-plan`、`我的百炼` 都行），所以不能拿名字当常量。真正的依据是 profile 里这个 provider 的 `baseURL`：

1. Host 先读 `configEditor.configuration()`——它给的是 profile patch 里的**原始** config，
   `providers.<id>.baseURL` 一定在里面；
2. 读不到就退回 `settings.describe()`（注意：它只投影 volatile / 可热改字段，某些插件整节都不出现，所以只能当补充）；
3. 仍读不到就用 `Config.providerIds` 兜底；
4. 结果缓存 60 秒，避免每次心跳都读一遍配置。

客户端拿到名单后，与**当前会话**模型目录里的 `current.provider` 比对；会话 id 取自 dock 槽位传下来的
`{ session, input }`（即 `session.sessionId`），不是 `props.sessionId`。

---

## 兼容性

- **已验证**：DSH 0.2.1-rc.2 线（macOS 桌面版，插件加载、dock 渲染、登录回调）。
- **0.2.1 契约**：Typert strict codec 使用 `{ mode, typeSymbol, create() }`；客户端 bundle 使用
  `window.__ModuleLoader__.load({ id, factory })`；槽位为 `conversation.composer.dock`。
- **不支持 0.1.x**：0.1.x 的 codec 与客户端注入契约不同，装上也跑不起来。
- **0.3.x**：`engines.dsh` 会拒绝安装。

---

## 常见问题

| 现象 | 可能原因 | 处理 |
| --- | --- | --- |
| 输入框下不显示 | 没重启，或当前 provider 不是百炼套餐 | 完全退出重启；确认供应商 Base URL 是 `token-plan.…`（判断依据见上一节） |
| 显示「未登录授权」 | 没授权过，或令牌过期（约 28 小时） | 悬停 → 点「一键登录」，在浏览器里点「同意授权 CLI 登录」 |
| 点「一键登录」没反应 | 浏览器拦了弹窗 | 弹框里会给一个手动打开授权页的链接 |
| 授权页一直转圈 / 超时 | 回调端口被防火墙拦，或没在浏览器里点确认 | 5 分钟后重试；确认是本机访问 `127.0.0.1` |
| 显示「接口返回 403/4xx」 | 控制台网关改了参数或路径 | 带脱敏响应开 issue；同时看 `/tmp/dsh-bailian-quota-debug.json` |
| 显示「没有生效中的套餐」 | 套餐过期或换账号了 | 到百炼控制台确认订阅状态 |
| 换了个模型后整条消失 | 这是设计：非百炼套餐 provider 不显示 | 切回百炼套餐模型即可 |
| 自己起的 provider 名字也能显示？ | 是：按 `baseURL` 判断，与名字无关 | 若供应商 Base URL 不是套餐端点，需要加 `providerIds` |

### dock 不显示时按这个顺序查

1. **完全退出并重启**（⌘Q 再打开）。Host 侧 `index.js` 只在应用启动时加载，`⌘R` 只换浏览器 bundle。
2. 确认当前会话的模型属于那个供应商，且它的 **Base URL 是 `https://token-plan.<region>.maas.aliyuncs.com/...`**。
   名字随便起都行，判断只看 Base URL。
3. 看 `/tmp/dsh-bailian-quota-debug.json`：有内容说明 Host 侧取数成功（没登录也会写一条 `hasToken:false`）；
   完全没有这个文件，说明 Host 插件没跑起来 —— 回到第 1 步，或看 DSH 日志里插件加载报错。
4. 还不行就看 `~/.dsh/profiles/<profile>/cordis.patch.yml` 里 `llm-pi-ai` 那节的
   `providers.<你的名字>.baseURL` 是否真的是套餐端点。

---

## 开发

```sh
node test/smoke.mjs     # 29 项纯逻辑 / 契约 / 登录回调 / 回归防护
node --check client.js  # 浏览器 bundle 语法
pnpm pack               # 产出 tarball
```

本地迭代：

```sh
# 1. 以目录方式安装（link:）
dsh plugin --profile desktop add /absolute/path/to/dsh-bailian-quota

# 2. 修改源码；改了 client.js 后按 Cmd+R 刷新窗口（HMR 会让 hook 顺序失配）

# 3. 改了 host 侧（index.js）需要 Cmd+Q 完全退出并重启 DSH
```

CI 会在 Ubuntu / macOS / Windows 的 Node 22、24 上跑同一套测试。

---

## 项目结构

```
dsh-bailian-quota/
├── index.js            # Host 半：取令牌、请求网关、缓存、Remote 服务（含登录会话）
├── login.js            # Host 半：本地 127.0.0.1 回调，接收控制台授权回传
├── config.js           # 纯函数：网关 URL / 参数 / 登录 URL / baseURL 判定
├── normalize.js        # 纯函数：网关信封解析与字段归一化
├── typert.host.js      # Typert RPC 清单（零依赖校验）
├── client.js           # Client 半：lazy-CJS bundle + React UI
├── cordis.patch.yml    # 插件行（安装后自动注入 profile）
├── package.json        # 双半声明：dsh.bundle / dsh.client / exports
├── test/smoke.mjs      # 回归测试
└── docs/               # README 预览图
```

---

## 隐私与安全

- **令牌只在 Host 进程内使用**；浏览器侧只收到百分比、天数、时间等归一化字段。
- **出站请求**只有百炼控制台网关（可通过 `gatewayUrl` 替换）。
- **不读取会话日志、不上传任何本地数据、没有遥测**。
- 控制台令牌权限较高（等价于控制台登录态），插件只做只读查询；如不放心，
  可以在百炼控制台退出登录使其失效，届时重新登录即可。

---

## 已知限制

- 控制台只暴露**月度百分比**，不暴露绝对 token 总量，因此本插件也不显示绝对数。
- 5 小时 / 1 周额度属于 Coding Plan，本插件不显示（账户没有该订阅时接口返回空）。
- 登录态约 28 小时过期，需要偶尔重新点一次「一键登录」。
- 轮询间隔 10 分钟（Host 缓存 60 秒）；需要即时数据时点击刷新。
- 没有设置页（按用户要求移除），所有交互都在 dock 与它的悬停浮层里。

## 路线图

- [ ] 可选支持 Coding Plan 的三档（5 小时 / 周 / 月）
- [ ] 令牌临近过期时的提前提醒
- [ ] 可配置轮询间隔
- [ ] 英文 UI（当前界面文案为中文）
- [ ] 更多主题下的视觉回归

---

## 参与贡献

欢迎 issue 和 PR。反馈问题时请附上：

- DSH 版本与操作系统；
- dock 上显示的错误码；
- `/tmp/dsh-bailian-quota-debug.json` 里脱敏后的内容（**不要贴令牌**）。

提交 PR 前请确保 `node test/smoke.mjs` 通过，并保持**零运行时依赖**。

---

## License

[MIT](LICENSE)

> 非官方插件，与阿里云、DeepSeek 均无隶属关系。额度接口未公开文档，可能随时变化；
> 使用前请确认你的订阅条款允许此类本地用量查询。