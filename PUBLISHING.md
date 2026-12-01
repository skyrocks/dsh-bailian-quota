# 发布清单（维护者用）

这份文件不会随 tarball 发布，只用于把仓库整理成可公开的状态。

## 1. 已完成

- `package.json` 已包含 `repository` / `homepage` / `bugs`，包名为 `@skyrocks/dsh-bailian-quota`。
- `README.md` / `README.en.md` / `CHANGELOG.md` 已补齐；`docs/preview-*.png` 为界面示意图。
- `test/smoke.mjs` 25 项通过。

## 2. 检查

```sh
node test/smoke.mjs
node --check client.js
grep -n "YOUR_GITHUB_NAME" README.md README.en.md package.json   # 应无输出
```

## 3. 上传

仓库根目录是 **本目录的内容**（`package.json` 与 `cordis.patch.yml` 在根），
不要把外层父目录一起上传，否则 `github:skyrocks/dsh-bailian-quota` 安装会找不到插件清单。

首次初始化：

```sh
git init -b main
git add -A
git commit -m "feat: initial release 0.1.0"
git remote add origin git@github.com:skyrocks/dsh-bailian-quota.git
git push -u origin main
git tag v0.1.0
git push origin v0.1.0
```

机器上没登录过 GitHub CLI 时：

```sh
gh auth login
gh repo create skyrocks/dsh-bailian-quota --public --source=. --remote=origin --push
git push origin v0.1.0
```

## 4. Release

```sh
pnpm pack                     # 生成 skyrocks-dsh-bailian-quota-0.1.0.tgz
gh release create v0.1.0 ./skyrocks-dsh-bailian-quota-0.1.0.tgz \
  --title "v0.1.0" --generate-notes
```

也可以在网页上创建 Release，正文直接用 `CHANGELOG.md` 的对应段落。

## 5. 发布前检查

- [ ] `node test/smoke.mjs` 通过（25 项）
- [ ] `node --check client.js` 通过
- [ ] CI 在 Ubuntu / macOS / Windows 上全绿（推送后自动跑）
- [ ] README 预览图存在且路径正确（`docs/preview-dock.png`、`docs/preview-popover.png`）
- [ ] 安装路径实测：粘贴 `github:skyrocks/dsh-bailian-quota` 后完全退出重启，dock 出现
- [ ] 登录实测：点「一键登录」→ 浏览器授权 → dock 显示真实百分比
- [ ] 非百炼 provider 的会话里 dock 不出现
- [ ] Release 附件与 `package.json` 版本一致

## 6. 提交到 dshopen 索引（可选）

如果要提 PR 收录，走 <https://github.com/skyrocks/dshopen> 的投稿流程，
索引里填 `github:skyrocks/dsh-bailian-quota`，说明必需项：控制台登录、无外部依赖。