# `aiyc` CLI — 智算云创AICloud 官方命令行工具

## 官网 Agent 模拟模式

在 [接入中心](https://zjyccloud.com/#/console/agent) 查看 [agent.md](https://zjyccloud.com/account-api/agent.md) 和下载独立脚本。安装本仓库 CLI 后，使用 `aiyc agent recommend --project . --budget 5` 或 `aiyc agent --help`。推荐只发送任务、卡数、单卡显存和预算。模拟部署需单独申请 Agent 密钥并确认，使用交互隐藏输入或本机安全环境中的 `AIYC_AGENT_KEY`。该模式独立于下方开发后端的 PAT。

## 本地开发后端

`aiyc` 直接复用阶段 2 统一后端 `/api/v1/*` 与 Personal Access Token（PAT），让开发者、自动化 CI/CD 脚本与 AI Agent 可以通过命令行完成 GPU 算力选配、开机、WebSocket 远程执行、SSH 直连、镜像快照、钱包查询与释放全生命周期操作。

## 1. 本地安装（可编辑模式）

```powershell
cd d:\ProgramData\AI云创平台\AI-1
python -m pip install -e ./cli --no-build-isolation --no-deps
aiyc --version
```

## 2. 快速上手

```bash
# 1) 使用在 Web 控制台「API Key 与 CLI」生成的 PAT 登录（保存至 ~/.aiyc/config.json）
aiyc login --endpoint http://127.0.0.1:8000/api/v1 --token aiyc_pat_live_demo000000000000000000009a2f

# 或使用账号密码登录签发 JWT
aiyc login --endpoint http://127.0.0.1:8000/api/v1 -u demo -p demo123456

# 2) 查看当前身份与集群健康状态
aiyc whoami
aiyc health

# 3) 查看 GPU 算力节点（支持 --output json 供脚本 / AI Agent 解析）
aiyc gpu list --billing hourly --only-available
aiyc gpu list --billing monthly --output json

# 4) 创建 GPU 实例（可直接粘贴 Web 算力市场复制的命令！）
aiyc instance create --node hz-a1-node08 --gpu-count 1 --billing hourly --image IMGODFT2026112600000000000000019 --disk 100 --mount-shared --name my-cli-job

# 5) 查看实例、通过 WebSocket 远程执行命令、获取 SSH 或直接拉起 SSH
aiyc instance list
aiyc instance exec <instance_id> "nvidia-smi"
aiyc instance ssh <instance_id> --dry-run
aiyc instance stop <instance_id>
aiyc instance release <instance_id> --yes

# 6) 钱包与 PAT 管理
aiyc wallet balance
aiyc wallet transactions --limit 10
aiyc token list
```

## 3. 环境变量覆盖（适合 CI/CD 与 AI Agent）

- `AIYC_ENDPOINT`：覆盖默认 API 基址
- `AIYC_TOKEN`：覆盖 Bearer Token / PAT
- `AIYC_CONFIG_PATH`：覆盖配置文件路径（默认 `~/.aiyc/config.json`）
