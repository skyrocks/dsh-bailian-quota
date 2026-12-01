# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.1.7] - 2026-12-01

### Changed

- 文档补上判定口径与排查路径：新增「怎么判定『这是百炼的会话』」（`configEditor` →
  `settings.describe()` → `Config.providerIds`，按 `baseURL` 匹配，缓存 60 秒）和
  「dock 不显示时按这个顺序查」；显示规则表同步成现在的 fail-closed 行为
  （名单读不到也隐藏，只有模型目录服务整个缺失时才放行）。中英文 README 同步。

## [0.1.6] - 2026-12-01

### Changed

- 移除定位问题用的临时诊断代码（客户端那行 `bq|…` 小字、Host 的 provider 名单探针），
  只保留 README 里写明的 `/tmp/dsh-bailian-quota-debug.json`（读额度时的脱敏结果）。
- `collectProviderIds()` 拆成两步读取（`configEditor` → `settings.describe()`），任一来源失败都静默跳过。

## [0.1.5] - 2026-12-01

### Fixed

- **0.1.3 起整个插件失效**：改动构造器时误删了 `this.config` / `this.cache` / `this.inflight` /
  `this.session` / `this.store` 的初始化，`providerIds()` 读 `this.config.providerIds` 直接抛
  `Cannot read properties of undefined`，`read()` 也拿不到凭据服务，客户端于是显示「未知」并隐藏 dock。
  已恢复这些字段，并加了回归测试（构造器必须初始化这 5 个字段）。
- `providerIds()` 现在任何失败都返回空名单而不是抛错，避免因检测失败让 dock 整条消失。

## [0.1.4] - 2026-12-01

### Fixed

- `0.1.3` 换用 `settings.describe()` 仍然读不到 provider 名单：`describe()` 只投影
  volatile（可热改）字段，没有表单的插件整节都不出现。现在首选 `configEditor.configuration()`
  读 profile patch 里的**原始** config（`override`/`inherited`），`settings.describe()` 降为次选，
  `Config.providerIds` 仍是最后的兜底。

## [0.1.3] - 2026-12-01

### Fixed

- dock 在百炼会话里仍然不显示：Host 侧读不到 settings 的 `llm-pi-ai` providers（DSH 0.2 的
  settings 服务只有 `describe()`，没有 `get()`，所以 provider 名单一直为空、dock 被当成
  「非百炼」隐藏）。现在改为从 `settings.describe()` 里按 Config 形状扫 `providers.<id>.baseURL`，
  只认 `token-plan.<region>.maas.aliyuncs.com` 这类套餐端点，并对结果做 60 秒缓存。

## [0.1.2] - 2026-12-01

### Fixed

- 输入框下方的 dock 拿不到会话 id：slot 传下来的 props 是 `{ session, input }`，会话 id 在
  `session.sessionId` 上，而不是 `props.sessionId`。之前判不出 provider，`0.1.1` 的严格隐藏
  因此把条整个藏掉了；现在两种来源都读，并主动 `directory.load()` 一次等模型目录就绪。

## [0.1.1] - 2026-12-01

### Fixed

- 切换会话后仍显示上一条「百炼」状态栏：额度数据现在带会话戳，模型 provider 也按会话保管，
  切到非百炼会话立即隐藏，不再拿上一个会话的结论兜底。
- 去掉了「provider 未知但有旧数据就放行」的兜底：模型目录尚未就绪时先隐藏，就绪后再判断。
  （只有整个模型目录服务缺失的环境才放行。）

## [0.1.0] - 2026-12-01

首个发布。

### Added

- 输入框下方常驻显示阿里云百炼 Token Plan 的**本月已用百分比**、进度条与**套餐剩余天数**。
  数据来自百炼控制台网关的 `tokenplan/personal/api/v2/{usage,subscription,addon/summary}`
  与 `cs-console.loginInfo`。
- **内置控制台登录**：本地 `127.0.0.1` 临时回调 + 随机 `state`，打开
  `console-login?notice=…` 授权页，浏览器点「同意授权 CLI 登录」后自动回填令牌。
  不依赖安装 `bailian-cli`，也不需要手抄令牌。令牌写入 DSH 凭据服务的 plugin record
  （`dsh-bailian-quota/console-token`），不出本机、不进浏览器。
- 悬停浮层：本月进度、套餐编码、剩余天数、重置时间、加购额度、控制台登录态到期；
  点击 dock 立即刷新；浮层标题链接到百炼控制台。
- **按 `baseURL` 识别套餐 provider**：Host 读取 `llm-pi-ai` 设置里各 provider 的
  `baseURL`，命中 `token-plan[.<region>].maas.aliyuncs.com` 即视为百炼套餐；
  当前会话不是这类 provider 时整条隐藏并停止轮询。另留 `providerIds` 配置兜底。
- 25 项回归测试（`test/smoke.mjs`）：网关 URL/参数拼装、信封解析、错误分类、
  字段归一化、登录回调（OPTIONS/POST/state 校验/超时）、Typert 清单与校验器、
  `baseURL` 判定。

### Notes

- 额度接口只接受控制台登录态，模型 API Key（`sk-sp-…`）打过去返回
  `BailianGateway.Login.NotLogined`；登录态约 28 小时过期，过期后需重新点一次「一键登录」。
- Token Plan 只有月度百分比，控制台不暴露绝对 token 总量，插件也不臆造；
  5 小时 / 1 周额度属于 Coding Plan，本插件不显示。
- 按用户要求**不提供设置页**：所有交互在 dock 及其悬停浮层内完成。