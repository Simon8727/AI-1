# 账号数据库的加密备份与恢复

在 Ubuntu 24.04 上用 root 执行 `bash install_backup.sh backup_db.py public.pem`，传入已校验的脚本和公开证书。首次运行立即创建备份，之后每天北京时间 03:15 执行，保留最近 14 份。服务器上只需要公钥，不能将恢复私钥上传至服务器或 Git。

- 用 `systemctl list-timers zjyc-db-backup.timer` 查看下次计划时间，用 `journalctl -u zjyc-db-backup.service` 检查执行记录。
- 备份位于 `/var/backups/zjyc-account/`，文件名包含 SHA-256。手动触发会占用一份保留名额。此方案仅覆盖账号 SQLite 数据，不覆盖网站静态资源、服务器配置或整机故障。
- 灾备时由有权限的管理员安全取回完整的 .cms 文件，保留原始文件名，用独立保存的校验值核对完整性。
- 在保存密钥的原 Windows 用户下，使用 PowerShell 7、Python 3 和 OpenSSL 3 执行 `./restore_windows.ps1 -Archive <备份文件> -OutputFile <新建的数据库路径>`。输出应放在受保护的目录。程序先验证并解密，再执行 SQLite 完整性检查，拒绝覆盖已有数据库。恢复程序不修改线上数据库。
- Windows 用户的本地应用数据目录下，ZjyCloudBackup 包含 recovery.pem、recovery.dpapi 和 public.pem。私钥口令由当前 Windows 用户的 DPAPI 保护。重装系统、丢失配置文件或重置账户可能导致无法恢复，单独复制这三个文件到另一台电脑不保证可用。更换电脑前需先完成受控密钥迁移和恢复演练。
- 从历史备份恢复生产服务前，应核实用户数据时点及账号状态，撤销过期或不再可信的会话及密钥，避免恢复已被撤销的访问权限。人工切换需另行安排维护窗口。

## 北京 OSS 异地副本

将预先核对哈希的脚本放入同一目录，使用 root 运行 `bash install_oss_backup.sh oss_upload.py <私有桶名>`。需在北京创建专用私有桶并阻止公共访问。实例角色对该桶的 `account/*` 仅需 `oss:PutObject`，无需读、列举或删除权限。凭据由原有 ECS 角色刷新任务维护，角色名保留历史命名。向角色附加策略后，能够取得该角色的服务也拥有对应的写权限。

首次安装会上传最新的加密快照。成功后，每次本地备份任务成功完成时，由 systemd 的 OnSuccess 触发上传，失败间隔 5 分钟重试，每小时最多启动 4 次。用 `journalctl -u zjyc-oss-upload.service` 核实结果。连续失败需人工排查并手动重新启动上传服务。工具跳过已记录的同名快照，仅同步最新一份，不自动补齐全部历史记录。单文件上限 64 MiB。OSS 不设置自动删除，需定期检查用量。

从 OSS 控制台以具有读取权限的账号下载要恢复的 .cms 文件，核实独立保留的散列，再执行上面的 Windows 恢复步骤。定时任务不需要读取云端对象。禁止覆盖请求头用于避免重复写入，不等同于合规保留锁。异地副本与服务器仍属同一云账号，需妥善保护主账号和 Windows 恢复密钥。
