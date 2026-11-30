# RuoYiJs

[![Gitee Star](https://gitee.com/chensanzang/RuoYiJs/badge/star.svg?theme=gvp)](https://gitee.com/chensanzang/RuoYiJs)
[![License MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12.0-brightgreen.svg)](package.json)
[![Demo](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E6%BC%94%E7%A4%BA-online-blue.svg)](https://niu2.137027.xyz/ruoyijs/)
[![Issues](https://img.shields.io/badge/%E9%97%AE%E9%A2%98%E5%8F%8D%E9%A6%88-Issues-orange.svg)](https://gitee.com/chensanzang/RuoYiJs/issues)

RuoYiJs 是一个受 RuoYi 4.8.3 启发的管理后台，支持两种运行模式：

1. **静态模式**：原生 HTML/CSS/JavaScript + SQLite WASM + OPFS + SharedWorker，无需后端。
2. **服务端模式**：静态前端 + Node.js/Express 单体服务 + 服务端 SQLite 文件，支持多用户共享数据与 24×7 定时任务。

前端运行模式由所在分支决定，不做自动探测或降级。

> RuoYiJs 的发展离不开 RuoYi 开源项目。衷心感谢 RuoYi 团队与社区贡献者，本项目在其设计、数据模型和交互实践基础上进行 JavaScript 改写与扩展。

## 在线浏览

- 访问地址：https://niu2.137027.xyz/ruoyijs/
- 如果链接暂时无法打开，请发送邮件至 [1370275611@qq.com](mailto:1370275611@qq.com)，我会尽快检查并恢复访问。

## 分支说明

本仓库使用两个分支区分运行形态：

| 分支 | 定位 | 数据存储 | 定时任务 | 适用场景 |
|---|---|---|---|---|
| [`master`](https://gitee.com/chensanzang/RuoYiJs/tree/master) | 纯静态模式，默认分支 | 浏览器 OPFS | 仅在至少一个应用标签页打开时运行 | 单机使用、静态托管、Gitee Pages、无需后端的演示 |
| [`server`](https://gitee.com/chensanzang/RuoYiJs/tree/server) | 服务端单体模式，固定运行 | 服务器 `data/admin.sqlite` | Node.js 进程 24×7 运行 | 内网多人、共享数据、服务器常驻调度 |

### 如何选择

- 只需要把页面放到静态服务器，每个用户在自己浏览器里独立使用：选择 `master`。
- 需要所有用户共享一份数据库，关闭浏览器后任务仍执行：选择 `server`。
- `master` 分支固定使用纯静态模式，不包含 Node.js 服务端代码。
- `server` 分支固定使用服务端模式；API 不可用时显示启动错误，不会回退到静态模式。
- 两个分支的 UI、Schema、迁移、种子和业务仓储保持一致，但运行模式不自动切换。

### 分支关系

```text
master（纯静态）
  └─ server（服务端单体）
```

`server` 是在 `master` 基础上增加服务端能力，不是另一套独立 UI。两个分支共用相同的页面、Schema、迁移、种子和业务仓储。

### 切换分支

```bash
git clone https://gitee.com/chensanzang/RuoYiJs.git
cd RuoYiJs

# 纯静态模式
git checkout master
npm ci
npm run dev

# 服务端单体模式
git checkout server
npm ci
npm run build
HOST=0.0.0.0 PORT=3000 DATA_DIR=./data ADMIN_PASSWORD='强密码' npm start
```

### 从静态模式迁移到服务端模式

1. 在 `master` 分支打开“系统工具 → 数据库导入导出”，导出 `admin.sqlite`。
2. 切换至 `server` 分支并安装依赖、构建前端。
3. 设置 `ADMIN_PASSWORD` 后启动 Node.js 服务。
4. 在服务端页面进入“系统工具 → 数据库导入导出”，导入刚才的文件。
5. 校验用户、角色、菜单、表单、动态页面和任务配置。

静态模式的 OPFS 数据不会自动同步到服务器，必须通过导出/导入迁移。

## 功能概览

- 用户、角色、菜单、部门、岗位、字典、参数、公告等管理域
- 操作日志、登录日志、在线会话、强制下线
- SQLite 监控、历史趋势、后台任务、阈值告警
- SQL 控制台、数据库导入导出、数据字典
- 表单设计、版本、发布、条件联动、提交记录、非图片附件
- 代码生成器：生成完整 CRUD ZIP，并可一键安装为动态页面
- 声明式动态 CRUD / 表单页面
- 静态模式：SharedWorker 多标签页共享、Leader 故障接管、Presence
- 服务端模式：HTTP RPC、Bearer Token 会话、服务端 Presence、事件轮询
- 服务端调度：任务检查、指标采样、告警评估独立于浏览器运行
- H5 响应式布局：移动抽屉、卡片列表、折叠筛选、底部弹层
- PBKDF2-HMAC-SHA256 密码哈希

## 技术栈

| 层 | 技术 |
|---|---|
| UI | 原生 HTML / CSS / JavaScript ES Modules |
| 构建 | Vite |
| 静态数据库 | SQLite WASM `3.54.1-build1` + OPFS |
| 服务端 | Node.js `>=22.12.0` + Express 5 |
| 服务端数据库 | Node.js 内置 `node:sqlite` + WAL |
| Worker | Dedicated Worker + SharedWorker（静态模式） |
| 定时任务 | SharedWorker（静态）/ Node.js 进程（服务端） |
| 测试 | Vitest、Playwright |
| ZIP | fflate |
| 部署 | 静态托管、Node.js、Docker |

## 快速开始

要求：

- Node.js `>=22.12.0`
- npm
- 静态模式需要支持 OPFS、SharedWorker、WebAssembly 的现代浏览器
- 服务端模式不要求浏览器支持 OPFS 或 SharedWorker

### 静态模式（当前 `master` 分支）

```bash
npm ci
npm run dev
```

打开：

```text
http://localhost:5173
```

### 服务端模式

开发环境同时启动 API 与 Vite：

```bash
npm ci
npm run dev:all
```

- 前端：`http://localhost:5173`
- API：`http://localhost:3000/api/health`

生产启动：

```bash
npm ci
npm run build
HOST=0.0.0.0 PORT=3000 DATA_DIR=./data ADMIN_PASSWORD='强密码' npm start
```

打开：

```text
http://服务器IP:3000
```

开发环境默认账号：

```text
账号：admin
密码：admin123
```

生产环境必须通过 `ADMIN_PASSWORD` 设置初始管理员密码；未设置时服务拒绝启动。

## 构建与部署

### 静态部署

```bash
npm run build
npm run preview
```

构建产物位于 `dist/`，可部署到任意静态 HTTPS 服务或支持静态页面的托管平台。

- 不要通过 `file://` 直接打开 `index.html`，OPFS 需要安全上下文。
- 部署路径使用相对资源，可放在域名子目录。
- 数据保存在当前浏览器的 OPFS 中，按浏览器配置和站点来源隔离。
- 清除站点数据、更换浏览器或更换域名不会自动迁移数据库。

### 服务端部署

```bash
npm ci --omit=dev
npm run build
NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/var/lib/ruoyijs ADMIN_PASSWORD='强密码' npm start
```

Node.js 服务同时提供：

- `dist/` 静态页面
- `/api/rpc` 业务 RPC
- `/api/events` 事件轮询
- `/api/database/export`、`/api/database/import`
- `/api/attachments/:id`

服务端数据库默认位于：

```text
data/admin.sqlite
```

该目录已加入 `.gitignore`，不要提交真实数据库文件。

### Docker

```bash
ADMIN_PASSWORD='强密码' docker compose up -d --build
```

默认端口 `3000`，数据挂载到宿主机 `./data`。容器使用单进程、单 SQLite 文件，不支持多实例共享同一数据目录。

## 测试

### `master` 分支（静态模式）

```bash
# 单元测试与浏览器 Worker 仓储测试
npm test

# 静态模式桌面 Chrome E2E
npm run test:e2e

# H5 多视口矩阵
npm run test:h5

# 构建与静态产物校验
npm run build
npm run verify:static

# 发布产物哈希
npm run release:check

# 一键基础检查
npm run check
```

### `server` 分支（服务端模式）

```bash
# 单元测试与浏览器 Worker 仓储测试
npm test

# 服务端适配器、迁移、事务与调度测试
npm run test:server

# 服务端模式 E2E
npm run test:e2e

# 服务端模式 E2E 别名
npm run test:server:e2e

# H5 多视口矩阵（服务端模式）
npm run test:h5

# 构建与产物校验
npm run build
npm run verify:static
npm run verify:server

# 发布产物哈希
npm run release:check

# 一键基础检查
npm run check
```

H5 默认覆盖：

- 320×568
- 390×844
- 768×1024
- 1440×900

## 浏览器支持

推荐使用最新版 Chrome 或 Edge。

- **当前 `master` 分支**：固定使用静态模式，需要 OPFS、SharedWorker、WebAssembly 等浏览器能力。
- **`server` 分支**：固定使用服务端模式，业务逻辑在 Node.js；API 不可用时不会降级。

当前验证边界：

- Chrome：静态 E2E、服务端 E2E 与 H5 矩阵
- Firefox：静态模式基础冒烟
- WebKit / iOS Safari：静态模式受 SQLite SAHPool 环境限制，尚未完成真机运行时验证
- 微信内置浏览器：尚未完成真机验证

## 数据、调度与备份

### 静态模式

- 逻辑库：`/admin.sqlite`
- 实际位置：当前浏览器、当前站点来源的 OPFS
- 多标签页：同一浏览器配置、同一站点来源内共享
- 后台任务：仅在至少一个应用标签页打开期间运行
- 跨设备：不同步

### 服务端模式

- 数据库：服务器 `DATA_DIR/admin.sqlite`
- 所有用户共享同一份数据
- 任务每 5 秒检查一次，指标与告警每 30 秒执行一次
- 关闭全部浏览器后，服务端调度继续运行
- 服务重启后任务配置、暂停状态与会话按数据库记录恢复
- 单进程锁防止两个 Node.js 进程同时调度同一数据库

备份流程：

1. 进入“系统工具 → 数据库导入导出”
2. 导出 `admin.sqlite`
3. 在新服务器或新浏览器中导入该文件

导出前服务端会执行 WAL checkpoint，保证文件完整。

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
│  ├─ main.js                 # 启动、静态模式、登录、会话
│  ├─ db/                     # DbClient、Worker/HTTP transport、协议
│  ├─ ui/                     # 应用壳、路由、表格、表单、弹窗、树控件
│  ├─ features/               # 各业务域页面与动态运行时
│  └─ styles/                 # 基础、金融紧凑、H5 响应式样式
├─ server/
│  ├─ index.js / app.js       # HTTP 服务、静态托管、API
│  ├─ db/                     # node:sqlite 适配、SQL loader、进程锁
│  ├─ services/               # runtime、RPC、调度、事件、Presence
│  └─ workers/                # 可终止的 SQL 控制台 Worker
├─ workers/
│  ├─ shared-db.worker.js     # 静态模式 Broker、Presence、调度
│  ├─ db.worker.js            # 静态模式 Dedicated Worker
│  └─ sqlite/                 # Schema、迁移、仓储、查询/事务注册表
├─ shared/                    # 跨 Worker、服务端与 UI 的协议、头像目录
├─ scripts/                   # 构建、校验、发布、开发启动
└─ tests/                     # 单元、Worker、服务端与 Playwright
```

静态模式数据流：

```text
UI → DbClient → SharedWorker Broker → Leader Dedicated Worker → SQLite WASM / OPFS
```

服务端模式数据流：

```text
UI → DbClient → HTTP RPC → Express → DatabaseRuntime → node:sqlite / data/admin.sqlite
```

两种模式共用同一套 Schema、迁移、种子、查询注册表、事务注册表和业务仓储。

## 已知边界

- 服务端模式是单进程、单机、单 SQLite 文件，不是高可用集群
- 不支持 MySQL/PostgreSQL、Redis、微服务、多实例选主
- 未迁移原系统注册功能
- 不支持 PWA、Service Worker、离线安装或原生 App 封装
- 不执行任意 JavaScript 插件
- 表单附件仅允许非图片文件，单文件上限 5MB
- 当前项目适合内网部署、本地演示和二次开发，不应直接视为生产级安全方案

## 安全说明

默认账号和密码是公开演示信息。公网或内网正式部署前至少应：

- 生产环境设置强 `ADMIN_PASSWORD`
- 使用 HTTPS，并通过反向代理限制访问范围
- 不要在不受信任的站点直接开放 SQL 控制台和数据库导入导出
- 定期备份并限制数据库文件权限
- 对富文本、动态页面配置、附件和导入文件进行安全审阅
- 根据实际环境增加访问控制、监控、审计和告警策略

## 参与贡献

欢迎 Issue 和 Pull Request。请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，里面写明了两个分支的分工、提交前必须跑的检查命令和代码约定。

- 反馈问题：[Issues](https://gitee.com/chensanzang/RuoYiJs/issues)（建议勾选「使用 Issue 模板」）
- 提交改动：[Pull Requests](https://gitee.com/chensanzang/RuoYiJs/pulls)
- 版本变更：[CHANGELOG.md](CHANGELOG.md)
- 安全漏洞：请勿公开提 Issue，见 [SECURITY.md](SECURITY.md)
- 在线演示：https://niu2.137027.xyz/ruoyijs/ （静态模式，数据只存在你自己浏览器的 OPFS 中）

第一次贡献可以从带 `good first issue` 标签的任务开始。

## 许可与致谢

本项目采用 MIT License，详见 [LICENSE](LICENSE)。

第三方组件与参考项目许可详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)：

- RuoYi 4.8.3：MIT，作为功能与交互参考
- sqlite-wasm：Apache-2.0
- fflate：MIT
- Express：MIT
- Node.js `node:sqlite`：遵循 Node.js 与 SQLite 的上游许可

## 作者

Copyright © 2026 码工瑞瑞
