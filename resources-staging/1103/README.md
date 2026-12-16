# 1103 四语资源原件

这里保留从 `F:/MyCardLibrary/koishipro/KoishiPro-master-win32-zh-CN/locales/1103_*` 复制的四份裁剪 CDB 与对应 `strings.conf`，以及用户指定的 `expansions/lflist.conf`。这些文件是只读构建输入；网页发布库由 `scripts/build_environment_assets.py` 生成在 `public/environment/1103-201103-v4/`，不会覆盖原件。

| 语言 | 原件 | 源 CDB SHA-256 | 原始行数 |
| --- | --- | --- | ---: |
| 简体中文 | `zh-CN/cards.cdb` | `fd5931455abab8cdf38febc00f2ef4296de4bb69f0b9bb702f5ff37412fddc83` | 5,267 |
| English | `en-US/cards.cdb` | `da653c64b3eb344db42ae5a72127da4ae390ace20bdb256271576cf164c54ea8` | 5,240 |
| 日本語 | `ja-JP/cards.cdb` | `64b7c595d3ab765d89d85bfd1c6a3d55c7ecfda568ebcf647689a56728e7f90c` | 5,267 |
| 한국어 | `ko-KR/cards.cdb` | `c68e4052a79fcd539aec6eb7eda9824e019f6818242bf8b163a85072d2331074` | 5,267 |

发布副本统一采用中文库的 5,267 个卡号与 datas；英文缺失的 27 个异画文本从同语言 alias 原卡补齐；仅精确移除中文／英文描述末尾经审计的 706 搜索标记，并修复五张英文卡的列表符；另按生成器里带原文断言的修正表改正经确认的文字错误（v2：石像怪道化师 42647539 中文“对方1只”→“对象1只”，与正式服引擎卡库、日文原文一致，2026-11-09 用户确认），以及按 `errata-text-overrides.json` 为 268 张 2011.03 后实质勘误本体卡及其 8 张异画（共 276 张）统一生成四语双段对照文本（1103 勘误前生效文本在上、现代勘误后文本在下）。四语发布库均通过 SQLite 完整性检查且 datas 完全相同。2011.3.1 禁表共 134 项，协议 hash 为 `0x73ec4051`。原件与处理规则详见 [资源审计](../../docs/1103-resource-audit.json)；`npm run check:environment` 会复核输出与首发示例卡组。

当前四份原 CDB 合计约 7.78 MiB，无需 Git LFS。任何资源或规则变更必须提升环境 revision，避免同一静态 URL 对应不同字节。构建产物上传外部静态托管，天梯服务器不承载这些文件。

本分支候选 revision 为 `1103-201103-v4`，`environment-v4.data` 与 `environment-v4.json` 固定上述已经生成、校验的发布副本；`restore_environment_assets.mjs` 在校验还原 `v4`（`current.json` 指向 `v4`）的同时，兼容还原不可变的 `environment-v2`、`environment-v3` 目录（供已发布 MCP 0.1.0 过渡期访问）。`environment-v1.*` 是已发布 v1 的留档，构建不再使用。Cloudflare 用 Node 标准库核对全部源文件、生成／校验脚本、覆盖表与归档 SHA 后，还原发布文件，不调用缺少 `_sqlite3` 的平台 Python；四语 CDB 与锁定快照字节一致。源码脚本、覆盖表与审计文本的指纹统一按 LF 计算，其余输入与全部输出按原始字节计算。

开发机运行 `python scripts/package_environment_snapshot.py` 会先执行原资源生成和校验，再生成固定快照。已发布 revision 的输入或产物发生变化时拒绝覆盖，先提升环境版本并调整生成器／还原器；不要绕过指纹检查使用陈旧快照。`npm run test:environment-snapshot` 验证干净目录还原、原字节、输入篡改、跨平台换行和有界解包。

V4 覆盖表 schemaVersion 2 增加 `singleTextCorrections`（18 张本体卡，按语言精确匹配旧正文）和 `effectHints`（大树海 str2..str13，保留 str1）；不改变原件。校验器逐字段对照不可变 v3 快照，且只允许批准的 228 本体卡／231 原始 ID 发生变化。详见 [施工与复核记录](../../docs/1103-cdb-v4-review.md)。V4 暂不发布，需待 Lua 与运行时回归完成。
