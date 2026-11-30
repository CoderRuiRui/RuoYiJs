<!-- 提交前请先阅读 CONTRIBUTING.md。 -->

**关联 Issue**

close #

**改动类型**

- [ ] 缺陷修复（fix）
- [ ] 新功能（feat）
- [ ] 文档（docs）
- [ ] 重构 / 性能 / 测试 / 构建（refactor / perf / test / chore）

**影响范围**

- [ ] 仅 `master`（纯静态模式）
- [ ] 仅 `server`（服务端模式）
- [ ] 两者都影响（请先合入 `master`，由维护者 cherry-pick 到 `server`）

**改了什么、为什么**



**如何验证**



**本地检查结果**

- [ ] `npm run check` 通过
- [ ] `npm run test:e2e` 通过
- [ ] `npm run test:h5` 通过（涉及 UI / 响应式布局时必选）
- [ ] `npm run release:check` 通过
- [ ] `server` 分支：`npm run test:server`、`npm run verify:server` 通过

**界面截图（UI 改动请附上桌面 + H5 截图）**



**是否新增第三方依赖**

- [ ] 否
- [ ] 是，已在 Issue 中讨论并通过，已同步更新 `THIRD_PARTY_NOTICES.md`

**Schema / 迁移变更**

- [ ] 无
- [ ] 有，新增迁移脚本（未修改任何已发布迁移），已在两个分支验证导入导出

**自查**

- [ ] 提交信息符合 Conventional Commits
- [ ] 未提交 `data/`、`*.sqlite`、`.env`、`node_modules/`、`dist/`
- [ ] 已同步更新 README / CHANGELOG 相关章节
