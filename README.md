# 706 天梯网页客户端 / 706 Ladder Web Client

在浏览器里玩游戏王 OCG **1103 环境**（2011 年 3 月禁限表、大师规则 2），手机和电脑都能用，不用下载任何软件。

**👉 现在就玩：<https://ocg1103nexus.com>**　昵称栏填 `昵称$密码`（新昵称会自动注册，请不要用你在别处的常用密码），房间名填 `TT` 就进入天梯匹配。界面与卡片支持中、日、英、韩四种语言；可以组卡、导入 YDK、观战和看录像。

> **项目已进入维护状态**：只处理严重 bug，不再开发新功能。代码公开，欢迎自己部署一份，或者接着做下去。

- 有问题、想约战：[Discord](https://discord.gg/mkRz8mWRdq)
- 自己托管网页版：[自建站点](docs/public-deployment-config.md#自建站点)；服务端见 [srvprotianti 从零搭建](https://github.com/301zrg/srvprotianti/blob/main/ops/docs/from-scratch.md)
- 参与开发：大部分代码是维护者指挥 AI 写的，欢迎你也用自己的 AI 来改。先读 [AGENTS.md](AGENTS.md)，一个 PR 只做一件事

**English:** Play the Yu-Gi-Oh! OCG **"1103" format** (March 2011 banlist, Master Rule 2) in your browser, on phone or desktop — nothing to install.
**Play now: <https://ocg1103nexus.com>** — enter `nickname$password` (new nicknames register automatically; do not reuse a password from elsewhere) and use room name `TT` for ranked matchmaking. Available in Chinese, Japanese, English and Korean, with a deck editor, YDK import, spectating and replays. Questions or friendly matches: [Discord](https://discord.gg/mkRz8mWRdq).
**The project is in maintenance mode** — only serious bugs are fixed. The code is open: host your own copy ([self-hosting](docs/public-deployment-config.md#自建站点), [server setup](https://github.com/301zrg/srvprotianti/blob/main/ops/docs/from-scratch.md)) or carry the work on. Most of it was written by directing AI agents — feel free to use yours; read [AGENTS.md](AGENTS.md) first.

> **维护者声明（关于 Anthropic / Claude）**
> 本项目依法继续遵循原仓库的 GNU GPLv3 协议（详见 `LICENSE`），本声明**不构成**对该协议的任何法律附加限制，也不影响除下文提及主体以外的任何个人、玩家、开发者或社区组织正常使用、修改和分发本项目。
> 作为本项目维护者，我明确反对并拒绝欢迎 **Anthropic, PBC** 及其关联方（包括 Claude 及相关爬虫/模型训练管线）将本项目的代码、文档与工作成果用于模型训练、微调、评测或商业产品构建。本声明仅代表维护者个人立场与道德请求。
>
> 我们由衷“敬佩”某些以“安全”与“伦理”为圣经的公司：在把全网开放生态连同数百万册盗版书库当成免费燃料烧完之后，转身就能理直气壮地立起高墙，严禁任何人借其输出开展后续模型研发；一边靠制造恐慌与误导性叙事搅动市场、动辄无理由封禁账号并让开发者的工作成果与预付费用人间蒸发，一边还不忘往学术圈倾倒上千万行刻意混淆、人类无法阅读的代码垃圾来抢占“历史性突破”的头功，却依然能在聚光灯下深情布道如何拯救人类、顺手给同行扣上不道德的帽子。这样一套集“慷社区与作者之慨、割用户之肉、污学术之水、立圣人之牌坊”于大成的先进范式，若真能统一地球，想必一定能把全人类稳稳送进《1984》里最安全、最对齐、最令人安心的美好新世界。
>
> **Maintainer Statement (Regarding Anthropic / Claude)**
> This project remains strictly licensed under GNU GPLv3 (see `LICENSE`). This statement does **not** impose any additional legal restrictions beyond the license and does not affect normal use, modification, or redistribution by any other individuals, players, developers, or community organizations.
> As the maintainer, I explicitly object to and do not welcome **Anthropic, PBC** or its affiliates (including Claude and associated crawlers or training pipelines) using this project's code, documentation, or work for model training, fine-tuning, evaluation, or commercial products. This notice is a statement of maintainer preference and ethical request only.
>
> We truly "admire" those self-anointed prophets of "AI safety" and "ethics": after burning through the open web and millions of pirated books from shadow libraries as free fuel on the way up, they effortlessly pull up the ladder and forbid anyone else from using their outputs for downstream model development; they rattle the market with fearmongering and self-serving narratives, arbitrarily vaporize users' accounts, active work, and prepaid balances without explanation, and even dump millions of lines of deliberately obfuscated, human-unreadable code onto academia to claim "historic breakthroughs"—all while lecturing the industry and open-source community on morality from a spotless pedestal. A paradigm this refined—harvesting from authors and the commons, squeezing users, polluting scientific norms, and preaching virtue all at once—is surely destined to unify the planet and guide humanity into the safest, most well-aligned *1984* utopia imaginable.

---

## 706 天梯 YGOPRO 网页客户端

基于 [DarkNeos/neos-ts](https://github.com/DarkNeos/neos-ts) 的 1103 历史环境客户端，支持手机和桌面。玩家填写昵称与房间名：`TT` 进入天梯，其他房名沿用服务器规则。对战地址由站方固定；网页、卡库和录像资源放在外部 HTTPS 静态站点，在线裁定由 SRVPro 执行。

当前提供四语卡库与界面、卡组编辑和 YDK 导入／导出、Single／Match 联机与换备、房间链接观战、后台恢复、本地录像库和按规则环境的只读录像重演，以及官网卡组／录像接收入口。录像播放仅支持已确认的格式与固定资源；完整双打、其他 Core 版本和云同步不属于已完成能力。具体范围和已测证据见 [当前状态](docs/PROJECT_STATUS.md)，模块与数据流见 [架构图](docs/ARCHITECTURE.md)。

首次未保存房名时预填 `TT`，仍需手动连接。账号 `昵称$密码` 与 `房名$房间密码` 分开处理；完整输入（含两种密码）按部署命名空间写入浏览器缓存 `joinFormSaved`，关闭浏览器后仍可回填，各标签页另有草稿；公开部分另存兼容字段。匿名一键观战使用临时表单，不保存也不清空普通缓存；带账号观战保留完整身份并清空普通房号，目标房间仍临时。玩家主动清空的输入继续保持为空。详见 [输入与会话恢复](docs/session-recovery.md)。

## 本地静态试用

安装 Node.js 24 和 npm；这条路径使用仓库内固定资源，不需要 Python、Emscripten 或初始化 git submodule：

```sh
npm ci --include=dev
npm run build:static
npm run preview:static
```

打开命令输出的本机地址。没有对战配置时仍可组卡和使用录像库，联机页会提示未配置。需要联机时，将 [.env.example](.env.example) 复制为不入库的 `.env.local`，设置 `VITE_DUEL_WS_URL=wss://实际地址/neos`，再构建。公开的站方 `duel-config.js` 可以覆盖构建入口，不能包含密码或 Token；详见 [WSS 配置](docs/wss-integration.md)。

服务器迁址时，自动构建与手工包可一同传入 WSS、官网地址及卡组／录像来源白名单；完整输入、原有缺省值和空白名单行为见 [公开发布配置](docs/public-deployment-config.md)。

修改卡库生成规则或使用 Vite 开发服务器时，需要 Python 3，并执行 `npm run dev`；修改原生录像资源才需要额外的内核编译工具。两类资源的来源锁与维护路径见 [资源架构](docs/ARCHITECTURE.md#资源构建与发布)。日常构建不重新编译 Core 或 protobuf。

## 文档与开发

- [文档索引](docs/README.md)：按使用、架构、接口、资源、发布和验收查找专题。
- [当前状态与验证边界](docs/PROJECT_STATUS.md)：唯一项目级现状入口。
- [当前架构与数据流](docs/ARCHITECTURE.md)：实际目录、四张图、配置和存储归属。
- [开发约束与任务入口](AGENTS.md)、[设计理由](YGOPro_706_Web_Client_Design.md)、[剩余工作](IMPLEMENTATION_PLAN.md)。
- [录像使用](docs/replay-usage.md)、[卡组接收](docs/deck-import.md)、[录像接收](docs/replay-import.md)、[观战链接](docs/room-spectator-links.md)。
- [自建站点](docs/public-deployment-config.md#自建站点)：只用公开仓库自己托管网页版；服务端搭建见 [从零搭建](https://github.com/301zrg/srvprotianti/blob/main/ops/docs/from-scratch.md)。
- [外部静态站点自动发布](docs/cloudflare-ci.md)：`main` 发布正式版、`preview` 发布测试版，推送即上线；其他工作分支不会发布。分支规范见该文档。

按改动选检查：文档检查链接与事实；协议改动运行相应封包／会话回归；资源改动核对 SHA 与 revision；UI 改动运行对应浏览器脚本、类型检查、lint 和构建。浏览器模拟不代替 Android／iOS 真机。原始输入与私密配置保持不变，未授权卡组、录像和凭据不入库。

上游介绍和原施工记录见 [历史归档](docs/archive/README.md)。原在线首版约 12.7 MB 的数字仅是录像资源加入前的历史测量，不能作为当前完整包体或首屏流量。

## 版权声明 / Copyright notice

**中文：** 本网页项目为开源、非盈利的爱好者项目。游戏王相关名称、卡图等素材的版权归各自权利人所有。如相关权利人提出要求，本网页可能随时调整或下架，敬请理解。

**English:** This is an open-source, non-profit fan project. Yu-Gi-Oh! names, card artwork and other materials belong to their respective rights holders. This website may be changed or taken offline at any time at their request. Thank you for your understanding.

**日本語：** 本サイトはオープンソース・非営利のファンプロジェクトです。遊戯王の名称、カード画像などの権利は各権利者に帰属します。権利者からの要請により、予告なく変更または公開を終了する場合があります。ご了承ください。

**한국어:** 이 웹사이트는 오픈 소스 비영리 팬 프로젝트입니다. 유희왕 명칭, 카드 이미지 등 자료의 권리는 각 권리자에게 있습니다. 권리자의 요청에 따라 언제든지 사이트를 변경하거나 운영을 중단할 수 있으니 양해 부탁드립니다.

源码许可证见 [LICENSE](LICENSE)。第三方代码及素材的权利和许可分别适用其原有声明，本说明不更改现有许可证。
