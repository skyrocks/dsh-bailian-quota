# dsh-bailian-quota

[![CI](https://github.com/skyrocks/dsh-bailian-quota/actions/workflows/ci.yml/badge.svg)](https://github.com/skyrocks/dsh-bailian-quota/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-MIT-blue.svg)

English | [简体中文](README.md)

> Package: `@skyrocks/dsh-bailian-quota` (GitHub repository: `dsh-bailian-quota`)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin that keeps your
**Alibaba Cloud Model Studio (Bailian) Token Plan** monthly usage visible right below the chat
composer: label + mini progress bar + percentage, details on hover, click-to-refresh.

Quota lives behind the Bailian **console gateway**, which authenticates with a console login
session, not a model API key. The plugin therefore ships a one-click console login (local
loopback callback, no external CLI required).

<p align="center">
  <img src="docs/preview-dock.png" alt="Bailian quota dock below the composer" width="720">
</p>

<p align="center">
  <img src="docs/preview-popover.png" alt="Hover details" width="340">
</p>

> Illustrations only; the real UI follows the active DSH theme.

## Features

- Quota at a glance: no Bailian console tab needed.
- Built-in login: click “Sign in”, confirm once in the browser, the token is stored locally.
- The token **never reaches the browser**: only normalized numbers cross the RPC boundary.
- Only shown for Bailian Token Plan providers, detected by `baseURL`
  (`token-plan.<region>.maas.aliyuncs.com`); hidden (and not polled) otherwise.
- Zero runtime dependencies: no zod, no native modules.

## Requirements

- DSH `>= 0.2.1-rc.2 < 0.3.0` (desktop app or `dsh web`).
- Node `>= 18` (the desktop app bundles Node 24).
- An active Bailian **Token Plan** (personal) subscription.

## Install

### In the DSH desktop app (GUI, recommended)

1. Open the DSH desktop app and go to the plugin manager (Settings → Plugins).
2. Click “Add plugin” and paste:
   ```
   github:skyrocks/dsh-bailian-quota
   ```
3. Confirm and wait for dependency resolution.
4. **Fully quit and relaunch DSH** (Cmd+Q on macOS). Closing the window is not enough —
   host plugins load only at startup.
5. Pick a model whose provider points at
   `https://token-plan.<region>.maas.aliyuncs.com/compatible-mode/v1`. The dock appears
   below the composer: `百炼 月 … · 剩余 … 天`.
6. The first time it shows “未登录授权”: hover the dock, click “一键登录”, then click
   “同意授权 CLI 登录” in the browser tab that opens.

### Other sources

| Source | Paste | When to use |
| --- | --- | --- |
| GitHub | `github:skyrocks/dsh-bailian-quota` | Normal install, tracks the default branch |
| tarball | absolute path to `skyrocks-dsh-bailian-quota-0.1.0.tgz` | Pinned version, sharing |
| local directory | absolute path to the checkout | Development (`link:` symlink) |

## Login and tokens

The quota endpoints only accept a **console login session**; a Token Plan API key
(`sk-sp-…`) gets `BailianGateway.Login.NotLogined`. So the plugin performs the same
console authorization the official `bailian-cli` uses:

```
click “一键登录”
  └─ host opens a loopback port on 127.0.0.1 with a random state
  └─ opens https://bailian.console.aliyun.com/console-login?notice=127.0.0.1:<port>?state=<state>
       └─ you click “同意授权 CLI 登录”
            └─ the page POSTs the access token to the loopback callback
                 └─ host stores it in the DSH credential store and refreshes
```

- The token is roughly equivalent to your console login session and lasts about **28 hours**.
  When it expires, the dock shows “未登录授权” and one more click fixes it.
- It is stored in `~/.dsh/.credentials.yaml` under `dsh-bailian-quota/console-token` and is
  never sent to the browser or any third party.
- Host RPCs `setToken` / `clearToken` also exist for scripted setups; there is no UI for them.

## Configuration

Defaults ship in the bundled `cordis.patch.yml`. To override, add a row with the same id in
`~/.dsh/profiles/desktop/cordis.patch.yml`:

```yaml
- id: bailian-quota
  config:
    gatewayUrl: https://bailian-cs.console.aliyun.com/cli/api.json
    timeoutMs: 15000
    cacheMs: 60000
    loginTimeoutMs: 300000
    providerIds: []
```

| Key | Default | Meaning |
| --- | --- | --- |
| `gatewayUrl` | `https://bailian-cs.console.aliyun.com/cli/api.json` | Console gateway endpoint |
| `loginPage` | `https://bailian.console.aliyun.com/console-login` | Authorization page |
| `consoleRegion` | `cn-beijing` | Gateway region parameter |
| `consoleSite` | `domestic` | `domestic` or `intl` |
| `timeoutMs` | `15000` | Per-request timeout |
| `cacheMs` | `60000` | Host-side cache; `refresh()` bypasses it |
| `loginTimeoutMs` | `300000` | How long to wait for the browser callback |
| `providerIds` | `[]` | Extra provider ids; normally derived from `baseURL` |

Restart DSH after changing configuration.

## How it works

```
Browser (Web GUI)                     Host (Node)
──────────────────                    ─────────────────────────────────────────
client.js                             index.js  BailianQuotaGateway
  slots.register(dock)                  ├─ read console token from credentials
  10-minute poll, click to refresh      ├─ POST {gatewayUrl}?action=BroadScopeAspnGateway
  hover for details                     ├─ normalize percentage / reset / days / session
                                        └─ 60 s cache + in-flight dedupe
```

### Endpoints used

| API | Returns |
| --- | --- |
| `…/tokenplan/personal/api/v2/usage` | `per1MonthPercentage`, `per1MonthResetTime` |
| `…/tokenplan/personal/api/v2/subscription` | plan code, remaining days, start/end, auto-renew |
| `…/tokenplan/personal/api/v2/addon/summary` | add-on credits total / remaining |
| `cs-console.loginInfo` | console session validity and expiry |

Field shapes follow `bailian-cli`: percentages are `per<N><Unit>Percentage`, resets are
`per<N><Unit>ResetTime`. **Token Plan currently returns the monthly window only**; 5-hour and
weekly windows belong to Coding Plan (`codingPlan.queryCodingPlanInstanceInfoV2`) and are not
shown here.

### Error codes

| Code | Meaning |
| --- | --- |
| `no-token` | Not authorized yet, or empty token → shows “一键登录” |
| `token-expired` | Console rejected the session → shows “一键登录” |
| `no-credentials` | Host has no credential service |
| `no-plan` | Signed in, but no active plan on this account |
| `network` | Network failure |
| `bad-json` | Unparseable response |
| `http-<code>` | Any other non-2xx |

For troubleshooting, the host writes the last redacted exchange to
`/tmp/dsh-bailian-quota-debug.json` (never the token).

## Display rules

| State | Behavior |
| --- | --- |
| Provider `baseURL` matches `token-plan.*.maas.aliyuncs.com` | Always visible |
| Any other provider (including "list not known yet") | Hidden, polling stops |
| The model-directory service is missing entirely | Visible (otherwise the plugin is dead in that build) |
| Hover | Details: monthly usage, plan, reset time, add-ons, session expiry |
| Click | Force refresh |
| Click the popover title | Opens the Bailian console |

Bar colors: `<80%` green `#6bd586`, `≥80%` amber, `≥90%` the theme error color.

### How the plugin decides "this session is Token Plan"

A provider id is **whatever you typed** when adding the provider, so it can never be a constant.
The decision is made from the profile's `baseURL`:

1. Host reads `configEditor.configuration()` — the **raw** profile-patch config, which always
   contains `providers.<id>.baseURL`.
2. Fallback: `settings.describe()` (it only projects volatile fields, so some plugins never appear).
3. Last resort: `Config.providerIds`.
4. The result is cached for 60 s.

The client compares that list with `current.provider` of the **current session** model directory;
the session id comes from the dock zone props (`{ session, input }` → `session.sessionId`).

## Compatibility

- Verified on the DSH 0.2.1-rc.2 line (macOS desktop: load, dock render, login callback).
- Requires the 0.2.1 contracts: Typert strict codec `{ mode, typeSymbol, create() }`,
  client bundle via `window.__ModuleLoader__.load`, slot `conversation.composer.dock`.
- 0.1.x is not supported; 0.3.x is blocked by `engines.dsh`.

## FAQ

| Symptom | Cause | Fix |
| --- | --- | --- |
| Dock missing | Not restarted, or provider is not a Token Plan endpoint | Restart fully (⌘Q); check the provider `baseURL` (see above) |
| “未登录授权” | Never authorized, or the ~28 h token expired | Hover → “一键登录” → confirm in the browser |
| “一键登录” seems to do nothing | Popup blocked | The popover offers a manual authorization link |
| Authorization hangs | Firewall blocked the loopback callback, or consent was not clicked | Retry; make sure the browser can reach `127.0.0.1` |
| `http-4xx` | Gateway parameters changed | Open an issue with the redacted debug file |
| “没有生效中的套餐” | Subscription expired or a different account | Check the Bailian console |

## Development

```sh
node test/smoke.mjs     # 29 assertions: pure logic, contracts, login callback, regressions
node --check client.js  # browser bundle syntax
pnpm pack               # build a tarball
```

Client changes hot-reload but reset hooks; press Cmd+R. Host changes require a full restart.

## Privacy

- The console token stays in the host process and in the local credential store.
- The only outbound request is the console gateway (`gatewayUrl`).
- No telemetry, no session-log reading, no uploads.

## Known limitations

- The console exposes only a monthly percentage, so the plugin shows no absolute token counts.
- 5-hour and weekly windows are Coding Plan features and are not displayed.
- The console session expires in about 28 hours; occasional re-authorization is expected.
- Polling interval is 10 minutes (host cache 60 seconds).
- No settings page by design: all interaction lives in the dock and its hover popover.

## License

[MIT](LICENSE)

> Unofficial plugin; not affiliated with Alibaba Cloud or DeepSeek. The quota endpoints are
> undocumented and may change without notice.