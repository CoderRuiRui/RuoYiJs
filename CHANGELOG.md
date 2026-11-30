# 更新日志

本文件记录 RuoYiJs 的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

请按分支查看对应模式的变更：`master` 为纯静态模式，`server` 为服务端单体模式。

## [Unreleased]

## [0.1.0] - 2026-11-30

首个公开版本。

### Added

- 管理后台基础域：用户、角色、菜单、部门、岗位、字典、参数、公告
- 审计与运维：操作日志、登录日志、在线会话、强制下线
- SQLite 监控：历史趋势、后台任务、阈值告警
- 系统工具：SQL 控制台、数据库导入导出、数据字典
- 表单设计器：版本管理、发布、条件联动、提交记录、非图片附件（单文件 5MB 上限）
- 代码生成器：生成完整 CRUD ZIP，可一键安装为动态页面
- 声明式动态 CRUD / 表单页面
- 静态模式（`master`）：SQLite WASM + OPFS 持久化、SharedWorker 多标签页共享、Leader 故障接管、Presence
- 服务端模式（`server`）：HTTP RPC、Bearer Token 会话、服务端 Presence、事件轮询、24×7 独立调度、单进程锁
- H5 响应式布局：移动抽屉、卡片列表、折叠筛选、底部弹层
- 密码体系：PBKDF2-HMAC-SHA256（默认 210,000 次迭代、16 字节随机盐、256 位派生密钥）
- 部署方式：静态托管、Node.js、Docker Compose
- 测试：Vitest 单元与 Worker 仓储测试、Playwright 桌面 E2E、H5 多视口矩阵、产物校验与发布哈希检查

### Changed

- 前端运行模式由所在分支决定，不再自动探测或降级
- 旧版 `password` / `salt` 字段不再保存明文或 MD5

### Removed

- 未迁移原 RuoYi 系统的注册功能

## 链接

- [Unreleased]: https://gitee.com/chensanzang/RuoYiJs/compare/master
- [0.1.0]: https://gitee.com/chensanzang/RuoYiJs/releases/tag/v0.1.0
