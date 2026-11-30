# 贡献指南

感谢你有兴趣参与 RuoYiJs 的开发。在提交第一个 Pull Request 之前，请花几分钟读完本文。

## 一、了解项目的两种形态

RuoYiJs 用**分支**区分运行模式，不做自动探测或降级：

| 分支 | 模式 | 数据存储 | 说明 |
|---|---|---|---|
| `master` | 纯静态 | 浏览器 OPFS（SQLite WASM + SharedWorker） | 默认分支，无后端，可静态托管 |
| `server` | 服务端单体 | 服务器 `data/admin.sqlite`（Node.js + Express 5） | 多人共享数据、24×7 定时任务 |

`server` 是在 `master` 之上增加服务端能力，两者共用同一套页面、Schema、迁移、种子和业务仓储。

## 二、环境要求

- Node.js `>= 22.12.0`（`server` 分支依赖内置 `node:sqlite`）
- npm（仓库只认 `package-lock.json`，请勿改用 yarn / pnpm 提交其他锁文件）
- 最新版 Chrome 或 Edge（静态模式需要 OPFS、SharedWorker、WebAssembly）

## 三、本地开发

```bash
git clone https://gitee.com/chensanzang/RuoYiJs.git
cd RuoYiJs

# 静态模式
git checkout master
npm ci
npm run dev          # http://localhost:5173

# 服务端模式
git checkout server
npm ci
npm run dev:all      # 前端 5173 + API 3000
```

开发环境默认账号 `admin` / `admin123`，仅用于本地演示，生产环境必须通过 `ADMIN_PASSWORD` 设置初始密码。

## 四、提交前必须通过的检查

本项目暂未配置自动 CI，以下检查全部依赖本地执行，请在提交 PR 前自己跑完：

```bash
# master 分支
npm run check                 # = npm test + npm run build + npm run verify:static
npm run test:e2e              # 桌面 Chrome E2E
npm run test:h5               # H5 多视口矩阵（320×568 / 390×844 / 768×1024 / 1440×900）
npm run release:check

# server 分支额外需要
npm run test:server
npm run verify:server
```

首次运行 E2E 需要安装浏览器内核：

```bash
npx playwright install --with-deps chromium
```

## 五、分支与提交流程

1. 从你要修复的那个分支拉分支：修静态模式基于 `master`，修服务端能力基于 `server`。
2. 分支名建议 `feat/xxx`、`fix/xxx`、`docs/xxx`。
3. 一个 PR 只做一件事。改动超过 500 行请先开 Issue 讨论。
4. 提交信息使用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：

   ```text
   feat: 数据字典支持批量导入
   fix: 修复任务调度在页面刷新后重复注册
   docs: 补充在线访问地址与故障联系邮箱
   refactor / perf / test / chore
   ```

5. PR 标题同样使用上述前缀，描述里写清「改了什么、为什么、怎么验证」。
6. **同时影响两个分支的改动**：先合入 `master`，再由维护者 cherry-pick 到 `server`。如果你不确定，就在 PR 描述里注明，我们来处理。

## 六、代码约定

- 前端是原生 HTML / CSS / JavaScript ES Modules，没有 Vue / React，请不要引入 UI 框架。
- 新增第三方依赖前先开 Issue 说明理由：静态模式的所有依赖都会进入浏览器端产物，体积敏感。
- 数据访问统一走 `DbClient` → transport → 仓储注册表，不要在页面里直接拼 SQL。
- Schema 变更必须走 `workers/sqlite/` 下的迁移，禁止修改已发布迁移脚本。
- 遵循 `.editorconfig`：UTF-8、LF、两个空格缩进、文件末尾保留换行。
- 注释解释「为什么」，不复述「做了什么」。

## 七、提 Issue

- 先搜索已有 Issue，避免重复。
- 缺陷报告请附上：所用分支（静态 / 服务端）、浏览器与版本、复现步骤、期望结果、实际结果、控制台报错截图。
- 功能建议请说明使用场景，而不只是「希望有 XX 功能」。
- 涉及安全漏洞**不要**公开提 Issue，请按 [SECURITY.md](SECURITY.md) 联系维护者。

## 八、文档要求

以下改动需要同时更新文档：

- 新增或修改环境变量 → README「快速开始 / 构建与部署」
- 新增业务模块 → README「功能概览」
- 已知限制变化 → README「已知边界」
- 引入新的第三方组件 → `THIRD_PARTY_NOTICES.md`

## 九、许可

向本项目提交贡献即表示你同意这些贡献以 [MIT License](LICENSE) 发布，且你有权授予该许可。

## 十、行为准则

请保持专业与友善：评审针对代码，不针对人；对外部贡献者的第一次 PR 给予耐心。
