# RuoYiJs

RuoYiJs 是一个受 RuoYi 4.8.3 启发的**纯静态管理后台**。项目使用原生 HTML、CSS 和 JavaScript ES Modules，将 SQLite WASM 运行在浏览器 Worker 中，并通过 OPFS 持久化数据，不需要 Java、Node.js 后端或远程数据库。

> RuoYiJs 是独立改写项目，与 RuoYi 官方无隶属关系。

## 功能概览

- 用户、角色、菜单、部门、岗位、字典、参数、公告等管理域
- 操作日志、登录日志、在线会话、强制下线
- SQLite 监控、历史趋势、后台任务、阈值告警
- SQL 控制台、数据库导入导出、数据字典
- 表单设计、版本、发布、条件联动、提交记录、非图片附件
- 代码生成器：生成完整 CRUD ZIP，并可一键安装为动态页面
- 声明式动态 CRUD / 表单页面
- SharedWorker 多标签页共享、Leader 故障接管、Presence
- H5 响应式布局：移动抽屉、卡片列表、折叠筛选、底部弹层
- PBKDF2-HMAC-SHA256 密码哈希

## 技术栈

| 层 | 技术 |
|---|---|
| UI | 原生 HTML / CSS / JavaScript ES Modules |
| 构建 | Vite |
| 数据库 | SQLite WASM `3.54.1-build1` |
| 持久化 | 浏览器 OPFS |
| Worker | Dedicated Worker + SharedWorker |
| 多标签页 | SharedWorker Broker、Leader 选举、Presence |
| 测试 | Vitest、Playwright |
| ZIP | fflate |

## 快速开始

要求：

- Node.js `>=22.12.0`
- npm
- 支持 OPFS、SharedWorker、WebAssembly 的现代浏览器

```bash
npm ci
npm run dev
```

打开：

```text
http://localhost:5173
```

演示账号：

```text
账号：admin
密码：admin123
```

> 演示账号仅用于本地体验。公网部署前必须修改默认密码，不要直接使用演示账号暴露管理后台。

## 构建与部署

```bash
npm run build
npm run preview
```

构建产物位于 `dist/`，可部署到任意静态 HTTPS 服务或支持静态页面的托管平台。

注意事项：

- 不要通过 `file://` 直接打开 `index.html`，OPFS 需要安全上下文。
- 部署路径使用相对资源，可放在域名子目录。
- 数据保存在当前浏览器的 OPFS 中，按浏览器配置和站点来源隔离。
- 清除站点数据、更换浏览器或更换域名不会自动迁移数据库，请定期使用“数据库导入导出”备份。

## 测试

```bash
# 单元测试与 Worker 仓储测试
npm test

# 桌面 Chrome E2E
npm run test:e2e

# H5 多视口矩阵
npm run test:h5

# 构建后静态产物校验
npm run build
npm run verify:static

# 发布产物哈希
npm run release:check
```

H5 默认覆盖：

- 320×568
- 390×844
- 768×1024
- 1440×900

## 浏览器支持

推荐使用最新版 Chrome 或 Edge。

项目启动时会检测：

- 安全上下文
- OPFS
- SharedWorker
- SQLite WASM 运行能力

不支持这些能力的浏览器会显示启动错误，不会伪造后端可用状态。

当前验证边界：

- Chrome：完整 E2E 与 H5 矩阵
- Firefox：基础冒烟
- WebKit / iOS Safari：受 SQLite SAHPool 环境限制，尚未完成真机运行时验证
- 微信内置浏览器：尚未完成真机验证

## 数据与备份

- 逻辑库：`/admin.sqlite`
- 实际位置：当前浏览器、当前站点来源的 OPFS
- 多标签页：同一浏览器配置、同一站点来源内共享
- 后台任务：仅在至少一个应用标签页打开期间运行
- 跨设备：不同步

备份流程：

1. 进入“系统工具 → 数据库导入导出”
2. 导出 `admin.sqlite`
3. 在另一浏览器或设备中导入该文件

## 密码规则

- 算法：PBKDF2-HMAC-SHA256
- 默认迭代：210,000
- 随机盐：16 字节
- 派生密钥：256 位
- 存储：Base64 编码的哈希、盐、算法和迭代次数
- 旧字段 `password`、`salt` 不再保存明文或旧版 MD5

新增用户可直接设置密码；修改密码会校验原密码并撤销该用户其他会话。

## 架构

```text
js项目/
├─ index.html
├─ public/
│  └─ favicon.svg
├─ src/
│  ├─ main.js                 # 启动、登录、会话、样式入口
│  ├─ db/                     # DbClient、SharedWorker 传输
│  ├─ ui/                     # 应用壳、路由、表格、表单、弹窗、树控件
│  ├─ features/               # 各业务域页面与动态运行时
│  └─ styles/                 # 基础、金融紧凑、H5 响应式样式
├─ workers/
│  ├─ shared-db.worker.js     # 多标签页 Broker、Presence、调度
│  ├─ db.worker.js            # Dedicated Worker，持有 SQLite
│  └─ sqlite/                 # Schema、迁移、仓储、查询/事务注册表
├─ shared/                    # 跨 Worker 与 UI 的协议、头像目录
├─ scripts/                   # 构建清理、静态校验、发布检查
└─ tests/                     # Vitest 与 Playwright
```

核心数据流：

```text
UI → DbClient → SharedWorker Broker → Leader Dedicated Worker → SQLite WASM / OPFS
```

SharedWorker 不直接持有 SQLite 文件句柄；实际数据库由被选举的 Dedicated Worker 持有，以兼容 OPFS SAHPool 的 API 要求。

## 已知边界

- 无后端、无远程数据库、无跨设备同步
- 未迁移原系统注册功能
- 不支持 PWA、Service Worker、离线安装或原生 App 封装
- 不执行任意 JavaScript 插件
- 关闭所有应用标签页后，后台调度和指标采样停止
- 表单附件仅允许非图片文件，单文件上限 5MB
- 当前项目定位为本地优先的管理后台演示与二次开发基础，不应直接视为生产级安全方案

## 安全说明

默认账号和密码是公开演示信息。公网部署前至少应：

- 修改默认账号密码
- 不要在不受信任的站点直接开放 SQL 控制台和数据库导入导出
- 定期备份并限制数据库文件访问
- 对富文本、动态页面配置、附件和导入文件进行安全审阅
- 根据实际部署环境增加 HTTPS、访问控制、监控和审计策略

## 许可与致谢

本项目采用 MIT License，详见 [LICENSE](LICENSE)。

第三方组件与参考项目许可详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)：

- RuoYi 4.8.3：MIT，作为功能与交互参考
- sqlite-wasm：Apache-2.0
- fflate：MIT

## 作者

Copyright © 2026 码工瑞瑞
