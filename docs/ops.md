# 饭搭整合版 1.0.1 · 本机运行与恢复

从项目根目录执行，使用 Python 3.9 及以上标准库。工具只在本机运行，不会启动或重启应用，也不会导入其他题目的库。

## 健康检查

应用启动后，在另一个终端执行以下命令。若应用指定了 `FD3_DATA` 或 `FD3_PORT`，检查终端也要设置相同值。

```sh
python3 -B tools/ops.py health
```

成功时输出一行 JSON，包含 `ok`、数据库状态、订单数量、版本、服务状态和模块数。检查错误时退出码为 1，命令格式错误为 2。摘要省略路径、角色、订单内容和密钥。仅数据库检查可用 `health --offline`。

- 服务检查只读本机 `127.0.0.1` 的 `/api/status`，默认端口 18616。它核对版本和六个模块标识。服务与指定数据库分别核验，无法据此证明运行进程连接的就是该文件，也不能替代交易流程测试。
- 数据库检查使用只读事务，检查 SQLite 完整性、外键、21 张业务表及列顺序、订单与担保关联、逐单积分守恒、冻结余额和逐笔账户余额复算。请在低负载时执行全库检查。
- 数据目录优先采用 `FD3_DATA`。默认路径为 macOS 的 `~/Library/Application Support/FandaPersonal/suite`、Windows 的 `%LOCALAPPDATA%\FandaPersonal\suite`、Linux 的 `$XDG_DATA_HOME/fanda-personal/suite`（未设置时以 `~/.local/share` 为根）。

## 备份、复核、恢复演练

以下为 macOS 示例，目标目录位于源代码和运行数据之外。每次使用新目录，禁止把备份和运行数据放进提交包。

```sh
stamp=$(date +%Y%m%d-%H%M%S)
base="$HOME/Library/Application Support/FandaRecovery"
copy="$base/snapshot-$stamp"
trial="$base/restore-$stamp"
python3 -B tools/ops.py backup --out "$copy" &&
python3 -B tools/ops.py verify "$copy" &&
python3 -B tools/ops.py restore "$copy" --out "$trial" &&
FD3_DATA="$trial" python3 -B tools/ops.py health --offline
```

备份通过 SQLite Backup API 获取已提交的快照，可在运行期间执行。临时文件和最终快照需要约两份数据库的可用空间。成功后目录包含 `campus.sqlite3` 和 `manifest.json`。请完整保留两份文件，不要直接用应用打开快照。备份格式 v1 对应整合版 1.0.1 的表结构和 SQLite `user_version=0`，不会自动升级或降级数据。只从可信、未修改的本地快照恢复。

恢复会再次校验摘要与内容，再将副本写入全新目录，拒绝覆盖已有目录。目标磁盘需支持硬链接，推荐本机 APFS 或 NTFS。遇到错误请保留原库，查看简短报错，排除原因后换新目录重试。不要启用失败或中断时遗留的目录。只在确认演练成功后，按需用独立端口启动恢复副本。

```sh
FD3_DATA="$trial" FD3_PORT=18617 python3 -B app/fanda.py
```

校验后可在浏览器打开 `http://127.0.0.1:18617/`。启动时到期订单可能自动退款，设备需要重新配对。演练副本与原数据库独立，切换到旧快照会遗漏快照时间之后的交易。正式切换前应暂停原端写入并核对未结订单，不要让两个服务同时写入同一库。

## 范围与限制

快照仅覆盖服务器的 SQLite 数据，包括偏好、订单、授权记录、积分、日记和评价，不包含客户端缓存、内存会话、外部模型配置或源码。备份文件是明文，SHA-256 只用于检查副本一致性，不能证明来源。使用受控的加密存储并限制读取权限。工具不提供自动异地复制、保留策略、高可用主备或在线回滚。
