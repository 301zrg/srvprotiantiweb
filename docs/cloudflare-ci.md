# 现有 Workers 站点的 GitHub 自动部署

更新：2026-11-12。本文说明现有 `black-surf-69e5` 静态站点的自动部署、固定测试入口和历史故障。项目级实现与验收统一见 [当前状态](PROJECT_STATUS.md)。自动部署仅负责 `srvprotiantiweb`，天梯服务器及 `srvprotianti` 官网页面由各自项目部署。

## 仓库配置

- [wrangler.json](../wrangler.json)：名称与现有站点一致，只发布 `dist/` 静态文件，不配置 `main`、资源绑定或 `run_worker_first`。静态文件由 Cloudflare 直接提供，请求免费且不限次数；旧配置让每个资源请求先运行 HTTPS 跳转脚本，计入 Workers 请求额度，超额后可能返回 429。正式 `workers_dev = false`，只使用受区域 HTTPS 规则保护的自定义域名；固定预览由 `previews: {}`、`preview_urls = true` 和 `wrangler preview` 命令共同保留。`assets` 和兼容日期仍在顶层。保留项目名称、正式域名、Git 接入和发布命令。[静态请求计费与超额行为](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)、[资源配置](https://developers.cloudflare.com/workers/static-assets/binding/)、[预览配置](https://developers.cloudflare.com/workers/previews/configuration/#what-goes-in-the-previews-block)
- [package.json](../package.json)：`build:cloudflare` 通过 `build:static` 还原固定环境资源，再执行 Vite 构建及资源复制；`deploy:cloudflare` 和 `preview:cloudflare` 通过 [发布脚本](../scripts/release_cloudflare.mjs) 使用固定的 Wrangler `4.148.0`，对明确的 API 限流最多尝试三次。预览始终调用 `wrangler preview`，不会变成生产发布。
- [build_cloudflare.mjs](../scripts/build_cloudflare.mjs)：生产要求显式传入公开 WSS；测试预览按下节读取正式站公开的当前 WSS。固定根路径与正常资源格式，生成公开 `duel-config.js` 和带源码提交号的 `deployment-info.json`。官网链接与卡组／录像消息白名单可通过公开构建变量一同发布，详见 [公开配置与迁址](public-deployment-config.md)。缺少或无效 WSS、白名单错误、构建失败时返回非零退出码，不执行后续部署。普通 `npm run build` 仍可用于离线组卡开发。
- 2026-10-28 起生产分支为 **`main`**，测试分支为 **`preview`**，名称记录在 [deployment/preview.json](../deployment/preview.json)；`deploy/cloudflare` 停用，内容已并入 `main`。分支规范见下文 [分支与发布流程](#分支与发布流程)。

四语 CDB 与 strings 原件、禁表、勘误双段覆盖表、界面素材和 SQLite WASM 已在 Git 中。云端只需 Node：`restore_environment_assets.mjs` 核对源文件、生成／校验规则、覆盖表和压缩归档的 SHA，然后还原与既有发布版本完全相同的 `1103-201103-v4` 资源文件（并兼容还原不可变的 `1103-201103-v2`、`1103-201103-v3` 目录）。快照存于 `resources-staging/1103/environment-v4.data`（当前 revision `1103-201103-v4`），不作为额外资源上传到站点。输入或规则变更会拦截构建，维护者需先按 [资源说明](../resources-staging/1103/README.md) 更新环境版本及快照，不会默用陈旧卡库。原 Python 生成与校验流程仍用于开发机，云端不调用 Python，也不依赖本机 `F:` 路径或生产服务器。生成的 protobuf TypeScript 已提交，日常构建无需生成协议或主动更新 `neos-protobuf` 子模块。

## 一次性在 Cloudflare 设置

1. 登录当前站点所属 Cloudflare 账号，进入 **Workers & Pages → black-surf-69e5 → Settings（设置）→ Builds / Build（构建）**。
2. 在“自动化您的 CI”或 Git 连接处点击 **Connect（连接）**，选择 GitHub。授权 Cloudflare Workers GitHub App 访问 `301zrg/srvprotiantiweb`；可仅授权这一个仓库。
3. 填写下表。根目录指 GitHub 仓库根目录，不是本机父文件夹 `srvpro`，也不是 `dist`。

| 项目 | 填写值 |
| --- | --- |
| Git 仓库 | `301zrg/srvprotiantiweb` |
| 生产分支 / Git branch | `main`（2026-10-28 由 `deploy/cloudflare` 改为 `main`） |
| Root directory / 路径 | 保持界面默认的 `/`，表示仓库根目录；不要填本机路径或 `dist` |
| Build command | `npm ci --include=dev && npm run build:cloudflare`（Cloudflare Linux 构建命令；PowerShell 本地分两行执行） |
| Deploy command | `npm run deploy:cloudflare` |
| API token | 选择 Cloudflare 界面自动创建／默认使用的构建 Token，无需发给开发者 |
| 非生产分支预览 | 需要 PR 预览时勾选“启用预览构建”；预览用于检查功能，不替代生产发布 |
| Preview command / 预览命令 | `npm run preview:cloudflare`；所需 `previews: {}` 已在仓库。需要在面板将原来的 `npx wrangler preview` 改成此值并保存，重试新提交；关闭预览构建时不会执行 |
| Build cache / 构建缓存 | 开启；缓存 npm 下载，环境资源校验／还原与 Vite 构建仍会执行 |

Workers 的页面没有 Pages 的“输出目录”项；静态目录已由 `wrangler.json` 的 `assets.directory = ./dist` 指定。无需选择 `build:prod`，那是保留的上游构建命令，使用了上游 CDN 基路径。[Workers 构建配置](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[静态资源](https://developers.cloudflare.com/workers/static-assets/)

4. 在 **Build variables and secrets（构建变量与机密）** 添加以下变量。它们是构建变量；静态站点不需要运行时变量或私钥。

| 变量名 | 值 | 作用 |
| --- | --- | --- |
| `SKIP_DEPENDENCY_INSTALL` | `1` | 由上述构建命令显式执行 `npm ci`，避免平台先自动装一次 |
| `NODE_VERSION` | `24` | 使用 Node 24 系列，满足固定 Wrangler 的 Node ≥22 要求 |
| `VITE_DUEL_WS_URL` | `wss://<当前网关主机>/neos`（占位，须替换） | 正式构建显式设置当前已验收的公开 WSS；旧 Quick Tunnel 地址只是历史记录，不可直接复制。预览构建从正式站公开元数据取 WSS |

上述值均为公开构建参数，不需要勾选“加密”；WSS 会写入发布的网页配置，勾选加密也不会对玩家隐藏入口。官网迁址时还可设置 `VITE_DECK_IMPORT_ORIGINS`（精确 origin 的 JSON 数组，例如 `["https://ladder.example.com"]`；`[]` 禁用消息交接）和 `VITE_WEBSITE_BASE_URL`（首页官网链接，例如 `https://ladder.example.com/`）。未设置时沿用原有默认值；不是 WSS 网关的网页版 Origin 白名单。三项发布值使用同一校验器并一起写入产物，完整规则和手工包参数见 [公开配置](public-deployment-config.md)。之前设置的 `PYTHON_VERSION=3.13.3` 可以删除，保留也不影响本项目构建，因为现在不调用 Python。不要放玩家凭据、证书私钥、隧道 Token 或 GitHub Token。Cloudflare 的构建环境支持 Node 版本覆盖与跳过自动依赖安装。[构建镜像说明](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)、[构建缓存](https://developers.cloudflare.com/workers/ci-cd/builds/build-caching/)

5. 保存仓库连接和构建设置。对于已有 Worker，官方接入步骤要求向连接的 Git 分支推送新提交来触发构建；连接之前已经存在的提交不能作为首次自动构建已启动的依据。由维护者向生产分支推送一次提交，初次成功后不再需要手动上传 ZIP。[已有 Worker 的首次触发步骤](https://developers.cloudflare.com/workers/ci-cd/builds/)

6. 在当前 Worker 的 **Deployments（部署）** 页底部点击 **View build history（查看构建历史）**，再点具体记录查看日志。截图若写着“此 Worker 还没有构建”，表示还没有构建记录；先到 **Settings（设置）→ Builds（构建）** 确认已连接 `301zrg/srvprotiantiweb`、生产分支为 `main`，然后检查连接后推送的新提交是否触发记录。手动上传的部署不等于 Git 构建记录。[构建状态与日志入口](https://developers.cloudflare.com/workers/ci-cd/builds/)

连接、推送和生产分支规则见 [GitHub 接入](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/)、[构建分支](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)。预览构建成功仍须单独核对实际浏览器 WSS 握手。

## 固定测试入口与 WSS

测试地址固定为 `https://codex-client-preview-20261019-black-surf-69e5.1627406938.workers.dev/`。[deployment/preview.json](../deployment/preview.json) 保存这个既有预览名称；发布脚本显式传入 `wrangler preview --name`，不再随工作分支名变化。不要更换名称或使用每次部署的唯一地址，否则浏览器缓存与网关 Origin 均会改变。Workers CI 会对每个非生产分支执行预览命令；发布脚本经 `releaseSkipReason` 只允许 `preview` 分支更新测试版、`main` 分支执行生产发布，其他分支的构建照常运行但跳过发布，测试链接不再被任意工作分支覆盖。本地手动执行不受此限制，因此手动发布仍须有对应目标的明确授权；推送文档工作分支并创建 PR 不会更新正式／测试站。[官方预览命名](https://developers.cloudflare.com/workers/previews/get-started/)

[preview_config.mjs](../scripts/preview_config.mjs) 根据官方 `WORKERS_CI=1` 与 `WORKERS_CI_BRANCH` 区分生产分支 `main` 和测试分支。测试构建从正式站 `https://ocg1103nexus.com/deployment-info.json` 读取公开 WSS，覆盖预览环境里陈旧的 `VITE_DUEL_WS_URL`；只读取这个公开字段，不读取服务器或 Cloudflare 机密。请求超时、元数据错误或无效 WSS 均使构建失败，不回退到旧地址。产物记录 `previewName`、`configurationSource` 供核验。生产构建仍只使用自己的显式环境变量，不访问测试配置来源。[官方 CI 变量](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

本地验证可设置 `SRVPRO_BUILD_TARGET=preview` 后执行 `npm run build:cloudflare`。`npm run test:preview-config` 覆盖跨分支固定名称、按分支限定的发布目标、当前 WSS 覆盖、生产隔离及失败拒绝。

2026-10-21 增加固定自定义测试入口 `https://test.ocg1103nexus.com/`：独立 Worker `srvprotiantiweb-test-entry` 的配置与源码位于 [deployment/test-entry](../deployment/test-entry/wrangler.json)，仅 GET／HEAD 转发至上述固定预览；HTTP 先返回同主机、路径和查询的 308，不读取预览页面。它不存储玩家数据、不代理 WSS、不改变正式 Worker 或根域名路由。`global_fetch_strictly_public` 允许按公开互联网规则访问原预览；路径与查询保留，认证／Cookie 不转发，站内重定向保持测试域名，响应增加 noindex。不是按用户输入选择上游的开放代理。

此入口只需单独发布一次；以后已有 `preview:cloudflare` 更新固定预览时，自定义测试域名自动读取相同内容，不必重复发另一份静态资源。需要更新入口程序时，先运行 `node scripts/test_preview_entry.mjs`，再显式使用 `npx wrangler@4.148.0 deploy --config deployment/test-entry/wrangler.json`；该命令只属于独立测试 Worker，不能省略配置参数或用于主站发布。网关额外精确允许 `https://test.ocg1103nexus.com`，依然要求备份、配置校验及自建连接连续性检查。不同网页 Origin 的本地卡组与设置由浏览器隔离，不自动迁移。

### 纯静态托管与 HTTPS 验收

移除主站脚本前，必须在 `ocg1103nexus.com` 区域的 **SSL/TLS → Edge Certificates → Always Use HTTPS** 确认已启用，由 Cloudflare 边缘规则负责 HTTP 跳转；仅看旧站返回 308 无法证明开关已开启，因为旧脚本也会返回 308。现有 Wrangler OAuth 的 Workers 发布权限不等于区域 SSL 设置权限，API 拒绝访问时不能记录成已核验。[Always Use HTTPS](https://developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/)

`workers.dev` 不属于自己的区域，上述开关不覆盖它；纯静态预览的 HTTP 实测会直接返回 200。因此正式 `black-surf-69e5.1627406938.workers.dev` 备用入口经用户确认关闭（`workers_dev = false`），发布后同时核对 HTTP／HTTPS 不再提供应用。必须同时显式配置 **`preview_urls = true`**：固定版本 Wrangler 在未指定该项时默认跟随 `workers_dev`，会把固定测试预览一并关闭；空的 `previews: {}` 不能代替这个 URL 开关。生产发布后核对 API 状态为 `enabled: false`、`previews_enabled: true`。[预览 URL 的独立开关](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

固定预览仍需可被测试入口通过 HTTPS 访问，但其原始 `workers.dev` 的 HTTP 不保证跳转；对外测试使用 `https://test.ocg1103nexus.com/`。正式域名与测试域名均检查跳转、路径、查询与 Hash。静态 `_redirects` 只支持路径匹配，不能区分 HTTP／HTTPS，不添加会让 HTTPS 自身循环的全站跳转。[静态重定向限制](https://developers.cloudflare.com/workers/static-assets/redirects/)

`npm run test:static-hosting` 防止重新引入计费脚本入口、资源绑定和 Worker 优先路由，`npm run test:cloudflare-release` 与 `npm run test:preview-config` 继续覆盖原有发布隔离。发布前运行固定 Wrangler 的 `deploy --dry-run`，确认显示只上传静态资源；发布后核对 `deployment-info.json.sourceCommit`、HTML／JS／CSS、四语 CDB、SQLite／录像 WASM 和脚本资源，以及 HTTPS 安全上下文与既有 WSS 入场。

独立 `srvprotiantiweb-test-entry` 仍保留代理和 HTTP 308；它的请求仍占 Workers 额度，主站纯静态配置不会移除这笔开销。账户邮件是所有 Workers／Pages Functions 的合计，不能仅由源码推算主站占比或承诺账户用量归零。独立入口调整须保留固定测试 Origin、预览同步和 noindex 契约，并另行验证。

网关仅需授权上述固定测试 Origin 一次；不使用 `*.workers.dev` 通配符。按用户授权修改现有 Nginx Origin 表前，备份原文件、核对修改范围并运行 `nginx -t`，成功后仅平滑重载 Nginx，不重启游戏、PM2 或 cloudflared。未设强制关停超时的旧工作进程会继续处理已有连接；仍需用自建连接验证重载前后连续性，不能据此声称所有真实对局已验收。[Nginx 平滑重载](https://nginx.org/en/docs/control.html)

固定预览解决后续前端版本重复配置的问题。Quick Tunnel 重启仍可能换地址：维护者须先更新正式站公开配置，随后重新构建测试版；已打开的旧页面也需刷新。现有断线恢复受客户端重试次数／时限和服务端保留窗口约束，不能保证超时或游戏服务重启后的恢复，详见 [会话恢复](session-recovery.md)。

## 后续更新

2026-10-08 子模块拉取修复：录像分支的构建 `6f50c5c0-75cc-4dc1-aef6-bb87befa0ea8` 在 `updating repository submodules` 阶段失败，尚未执行 npm。旧 `neos-protobuf` 指向额外的 MyCard 源码站。日常构建使用已提交的生成代码，因此将该固定提交的 IDL 和许可证按原字节收进 [protocol-source](../protocol-source/README.md)，移除 Git 子模块声明及 gitlink。生成协议代码未改，已有本地检出保留；新 CI 克隆不再访问该源码站。只维护协议时才使用现有 `sync_proto.sh`，现在读取仓库内固定源码，无需在 Cloudflare 新增变量或 Token。生产构建 `2255d85a-37f2-4254-b5c5-51ebe072fc5b` 已成功，线上 `deployment-info.json.sourceCommit` 已核对为 `c7c259a6142a9834a62ad43d5a2dd45d811b24f7`。

录像预览构建 `8a1ecf84-5fdc-42f9-83e2-5bd222134455` 已完成卡库／录像资源校验及 Vite 编译，失败发生在 `npx wrangler preview`，错误为配置缺少 `previews` 区块。当时添加空区块即可，该配置已进入后续分支。2026-10-10 为处理 API 限流，预览命令另改为上表中的 `npm run preview:cloudflare`；构建命令及 WSS 变量不变。不要重试缺少配置的旧提交，也不要把预览命令改成 `wrangler deploy`，以免将未合并功能发布到生产站点。

### API 限流与发布重试

构建 `68764b26-5b69-4510-90c5-9f6dffe6bed4` 的日志明确包含 `Success: Build command completed`；随后 Wrangler `4.149.0` 调用预览 API，收到 `971` 与等待 30 秒的提示。资源体积警告不是这次失败原因，也没有证据证明 Wrangler 升级是限流的原因。固定版本用于保持两种发布命令可复现。

新脚本只对 Wrangler 明确报告的 Cloudflare API 限流（`971`／`429`）重试，最多三次尝试。有可解析的 `Retry-After` 提示时按其秒数等待，至少 30 秒并多等 1 秒；没有提示时第一次等待 31 秒、第二次 61 秒。服务器要求超过 300 秒时直接失败，不缩短等待后抢先请求。权限、认证、配置、一般网络错误或未知失败均不自动重试；重试耗尽保留失败退出码，中止构建也中止重试。

Cloudflare 对 API 有账户／用户、IP 等限流口径，部分接口还有独立限制；仅此日志不能确定本次触发哪一个口径。[官方 API 限流与 Retry-After 说明](https://developers.cloudflare.com/fundamentals/api/reference/limits/)。不要连续点击多次重试，也不要同时启动多个相同分支的发布。改好面板命令后，可以重试包含新脚本的最新提交；无需新项目、Token、DNS 或服务器重启。

`npm run test:cloudflare-release` 不调用真实发布接口，验证服务器等待值、重试上限、非限流失败立即退出、取消与预览／生产隔离。本地测试通过不代表云端发布已经成功，合并前仍核对最新预览检查。

## 分支与发布流程

| 分支 | 站点 | 内容 |
| --- | --- | --- |
| `main` | 正式版 `https://ocg1103nexus.com/` | 已发布版本；推送即上线 |
| `preview` | 测试版 `https://test.ocg1103nexus.com/` | `main` 加上只在测试版的改动；推送即更新测试版 |
| `fix/简述` | 不发布 | 两边都上的改动，从最新 `main` 拉出，合并后删除本地与远程分支 |
| `feat/简述` | 不发布 | 只上测试版的改动，从最新 `preview` 拉出，合并后删除本地与远程分支 |

只保留 `main`、`preview` 两条长期线，不为单个功能保留长期分支。

- 两边都上：`fix/*` 从 `main` 拉出，经 PR 合入 `main` 上线，随后把 `main` 合入 `preview`，两边同时生效。
- 只上测试版：`feat/*` 从 `preview` 拉出，直接合入 `preview`；测试期修复同样新拉 `feat/*` 合入 `preview`。
- 测试版上线正式版：`preview` 上的全部内容都已验收时，经 PR 把 `preview` 整体合入 `main`（使用 merge commit）。只想上线其中一部分时，再临时从 `main` 整理一个分支移植所需改动，不让未验收内容顺带上线。
- `preview` 始终包含 `main`。放弃测试版上的改动时可从 `main` 重建 `preview` 后强制推送；只有该分支允许强制推送。
- 测试轮次与回滚点用 tag（如 `preview-r13-20261023`、`release-20261026`），不新建快照分支。worktree 仅用于并行工作，完成后 `git worktree remove`。

### 回滚

原则：只撤销出问题的那次改动；测试版领先正式版的内容不能因回滚丢失。不用 reset 或从旧 tag 重建 `preview` 的方式回滚。

- **两边同时上的修改出问题**：在 `main` 上 `git revert <该提交>` 并推送（正式版恢复），再按常规把 `main` 合入 `preview`（测试版只撤销这一处，其他领先内容保留）。若该修改当初合入 `preview` 时手工解决过冲突，撤销同样可能冲突，需确认只撤掉这一处。
- **测试版整体上线后正式版出问题**：先在 Cloudflare 已部署版本中把正式版回滚到上一版止损（测试版不受影响），再在 `main` 上 `git revert -m 1 <上线的合并提交>` 并推送，使仓库与线上一致，避免下次推送重新部署问题版本。`preview` 保持不动。
  - 之后第一次把 `main` 合入 `preview` 时，这次撤销会一并进入 `preview` 并删掉测试版内容：合并后立即在 `preview` 上 revert 这个撤销提交，使 `preview` 内容不变。
  - 修好后再次上线时，git 认为那批提交已合并过：先在 `main` 上 revert 那次撤销，再合入 `preview` 上的修复。
- 开工前同步对应的基线（`main` 或 `preview`），确认 `git status` 干净再拉新分支。

Cloudflare 自动拉取仓库、安装锁定依赖、校验并还原卡库、构建并部署。仅创建 PR、仅本地保存或推送其他分支，不更新任何站点。

本项目构建与文件下载继续由外部 Cloudflare 承担。无需为前端自动部署重启 SRVPro、Nginx 或 PM2 隧道，也不需要改变现有网页 origin 白名单。Quick Tunnel 重启仍可能换 WSS 地址；到构建变量中更新 `VITE_DUEL_WS_URL` 后运行一次新构建，不需要手动上传文件。

源码中的 `public/duel-config.js` 保持空的默认站方配置，Cloudflare 构建会根据变量生成发布版本。原 Pages 打包命令继续可用。代码回滚可以在 Cloudflare 已部署版本中选取上一版本，或把发布分支的错误修改用 revert 撤销，再触发构建；不要以 reset + 强制推送覆盖协作者工作。[Workers 回滚](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)

## 首次验收与故障定位

- 构建日志应依次完成 `npm ci`、四语资源 SHA 校验、Vite 构建、素材复制与 Wrangler 部署；失败日志从第一处 error 看起。
- 社群链接由公开部署变量 `VITE_COMMUNITY_DISCORD_URL` 和 `VITE_COMMUNITY_QQ_URL` 写入 `duel-config.js`。未设置的入口会隐藏。正式站和测试站迁入已有邀请地址后再发布。
- 打开 `/deployment-info.json` 核对 `sourceCommit` 与发布分支一致；打开 `/duel-config.js` 核对当前 WSS。Hash 路由和卡组导入链接应继续可用。
- 浏览器核对首页、四语搜索／组卡与正常入房。部署页面成功不代替正式对局验收。
- `Worker name ... does not match`：确认 Cloudflare 选的是 `black-surf-69e5`，与 `wrangler.json` 相同。
- WSS 配置错误：变量必须放在“构建变量”中，值为完整 `wss://.../neos`，修改后重新构建。
- 依赖安装失败：确认根目录和上述版本／安装变量；`npm ci` 不要省略开发依赖，Vite 属于开发依赖。
- `ModuleNotFoundError: No module named '_sqlite3'`：初版构建曾调用平台 Python。确认已拉取修正提交，构建仍用 `npm ci --include=dev && npm run build:cloudflare`；修正后的日志会执行 `build:static` 并打印 `no Python required`。无需到面板手动安装 SQLite 或更换 Python 版本。
- `Your Wrangler configuration is missing a previews block`：这是预览发布配置问题，前面的 `Success: Build command completed` 表示代码已构建成功。确认新提交的 `wrangler.json` 包含顶层 `"previews": {}`；当前面板命令使用 `npm run preview:cloudflare`，内部仍调用 `wrangler preview`，不需要新增构建变量或 Token。
- `Please wait and consider throttling your request speed [code: 971]`／API `429`：属于发布 API 限流。预览命令改为 `npm run preview:cloudflare` 后重试新提交；等待遵循服务器提示，避免并发发布。重试耗尽仍报错时保留日志，不能将此项标为部署通过。
- `changed: rebuild, verify and repackage`／快照 SHA 不符：源文件或生成规则与固定快照不一致，按资源说明更新 revision／快照，不跳过校验。

## 历史验证记录（按发生顺序）

以下保留首次本机验证、修复与后续真实云端成功记录。前两段的“待首次确认”
只描述当时阶段，已被 2026-10-08 云端成功证据取代；成功发布仍不等于正式完整比赛或真机通过。
当前项目级状态见 [PROJECT_STATUS](PROJECT_STATUS.md)，本次文档整理没有重查线上提交和 WSS 地址。

本机验证记录：Node 24.15.0、Python 3.13.14。无 `.env.local`、未初始化上游子模块的干净检出已通过 `npm ci --include=dev`、`npm run build:cloudflare`、资源校验及 Wrangler 4.148.0 的 `--dry-run`；核对 99 个静态文件、四语卡库、WASM、公开 WSS 配置、no-store 响应头与源码提交号，最大单文件约 2.40 MB。缺少 WSS 时会在构建前失败。Cloudflare 账号连接、Ubuntu 构建镜像和正式部署仍需由站点所有者完成首次运行后确认；本机 dry-run 没有上传或修改现有线上站点。

修复 `_sqlite3` 后的验证：快照测试覆盖空目录精确还原、LF／CRLF 指纹一致、卡库／生成规则／归档篡改拒绝、解压上限及路径越界拒绝；原 Python 校验确认四语 5,267 卡 ruleset 和 134 条禁表不变。独立检出将 PATH 中的 Python 替换为立即报错的测试程序，`npm run build:cloudflare` 仍完成资源还原、Vite 与复制，核对 99 个静态文件，Wrangler dry-run 通过；整个云端命令不再需要 `_sqlite3`。真实 Cloudflare 重试状态与发布提交需继续核对，不把本机成功算作云端部署成功。

2026-10-08 真实云端验收：构建 `854bace4-2694-49fa-8c6d-9cc7363ddc5b` 返回 success，`deployment-info.json.sourceCommit` 为 `17aa0c2562fdbd8902dc6481b6a06cd90d3fdf96`。核对 25 个 JS／CSS 和四语卡库／strings／禁表完整 SHA；Edge 桌面／390px 触控尺寸的首页、联机表单、示例卡组、参数卡组导入与 Hash 清理通过，公开配置未被测试覆盖；真实网页 origin 的浏览器 WSS 握手成功。未登录玩家或运行比赛，未做 iOS 真机测试。无需为本次部署重启 SRVPro、Nginx 或隧道。
