# 智算云创AICloud · REST API、K8s 算力调度与 `aiyc` CLI 接口规范 (V1.0)

> 本文档与前端统一适配层 [assets/api-client.js](../assets/api-client.js) 严格 1:1 对齐，作为 **阶段 2（统一后端 `/api/v1/*` + 路线 2 自建 K8s GPU 集群）** 与 **阶段 3（`aiyc` 官方 CLI 工具）** 的直接开工契约。

---

## 1. 总体原则与认证机制

### 1.1 客户端统一契约
Web 自助控制台、管理员后台（独立域名 `admin.*`）、以及 `aiyc` CLI 全部调用同一套 `/api/v1/*` REST API，不在客户端维护重复计费或调度逻辑。

| 客户端 | 认证方式 | Header | 说明 |
| :--- | :--- | :--- | :--- |
| **Web 控制台** | JWT (Access + Refresh) | `Authorization: Bearer <jwt>` | 登录后由网关签发，短时有效 |
| **管理员后台** | JWT + RBAC + MFA | `Authorization: Bearer <admin_jwt>` | 强制 TOTP/短信 MFA + IP 白名单 |
| **`aiyc` CLI / 脚本** | Personal Access Token (PAT) | `Authorization: Bearer aiyc_pat_live_xxx` | 在控制台 `#/console/api-keys` 创建与吊销 |

### 1.2 统一响应与幂等规范
- 基础路径：`https://api.aiyunchuang.cn/api/v1`
- 请求追踪：所有响应返回 `X-Request-ID`
- 幂等保护：创建实例、充值、续费、扩容等写接口支持请求头 `Idempotency-Key`

```json
{
  "code": "SUCCESS",
  "message": "ok",
  "request_id": "req_20261208_9a2f",
  "data": {}
}
```

错误响应示例（如余额不足）：
```json
{
  "code": "INSUFFICIENT_BALANCE",
  "message": "账户可用余额不足（需 ≥ ¥12.00）",
  "request_id": "req_20261208_9a30",
  "data": { "required": 12.00, "current_balance": 3.50 }
}
```

---

## 2. 核心 REST API 契约（对齐 `window.AIYC_API`）

### 2.1 认证与 Personal Access Token (`/api/v1/auth`)

| 方法与路径 | 对应前端调用 | 说明 |
| :--- | :--- | :--- |
| `POST /api/v1/auth/login` | `Store.login()` | 用户名/密码登录，返回 JWT |
| `GET /api/v1/auth/me` | `AIYC_API.auth.me()` | 获取当前用户信息与角色 |
| `GET /api/v1/auth/tokens` | `AIYC_API.apiKeys.list()` | 列出当前用户 PAT 令牌（仅返回前缀掩码） |
| `POST /api/v1/auth/tokens` | `AIYC_API.apiKeys.create(name, scopes)` | 创建新 PAT，响应中**仅此一次**返回 `plain_token` |
| `DELETE /api/v1/auth/tokens/:id` | `AIYC_API.apiKeys.revoke(id)` | 立即吊销令牌，使用该令牌的请求返回 `401` |

**Token Scope 枚举**：`gpu:read`、`gpu:write`、`image:read`、`image:write`、`wallet:read`、`billing:write`。

---

### 2.2 GPU 算力节点与定价 (`/api/v1/gpu/nodes`)

| 方法与路径 | 对应前端调用 | 底层映射（路线 2 自建集群） |
| :--- | :--- | :--- |
| `GET /api/v1/gpu/nodes` | `AIYC_API.nodes.list(filters)` | 读取 K8s Node Labels + NVIDIA GPU Operator 空闲卡数 |
| `GET /api/v1/gpu/nodes/:id` | `AIYC_API.nodes.get(id)` | 获取单节点规格、四档单价与余卡 |
| `PATCH /api/v1/admin/gpu/nodes/:id` | `AIYC_API.nodes.updateAdminPricing(id, patch)` | 管理员调整四档单价（按量/包日/包周/包月）、库存或维护状态（需 `ADMIN` 角色） |

查询参数：`region`、`series`、`only_available=true|false`、`gpu_count=1|2|4|8`、`billing=hourly|daily|weekly|monthly`、`sort_by=price_asc|vram_desc|stock_desc`。

---

### 2.3 镜像中心 (`/api/v1/images`)

| 方法与路径 | 对应前端调用 | 底层映射（Harbor 私有镜像仓） |
| :--- | :--- | :--- |
| `GET /api/v1/images` | `AIYC_API.images.list(imgType, query)` | `imgType=01` (`official/`)、`02` (`apps/`)、`03` (`users/{uid}/`) |
| `POST /api/v1/images/import` | `AIYC_API.images.importDocker(payload)` | 异步拉取外部 Docker URI 并同步至 Harbor 用户命名空间 |
| `PATCH /api/v1/images/:id` | `AIYC_API.images.updateCustom(id, patch)` | 更新私有镜像名称与说明 |
| `DELETE /api/v1/images/:id` | `AIYC_API.images.removeCustom(id)` | 删除 Harbor 私有镜像 Tag 与数据库元数据 |

---

### 2.4 容器实例全生命周期 (`/api/v1/instances`)

| 方法与路径 | 对应前端调用 | 底层 K8s 执行动作 |
| :--- | :--- | :--- |
| `GET /api/v1/instances` | `AIYC_API.instances.list(status, query)` | 查询当前用户实例列表与实时状态 |
| `POST /api/v1/instances` | `AIYC_API.instances.create(spec)` | 校验余额/代金券 → 预扣费 → 创建 PVC（NVMe + JuiceFS）→ 创建 GPU Pod + Ingress + SSH 端口映射 |
| `POST /api/v1/instances/:id/start` | `AIYC_API.instances.start(id)` | 校验按量余额 ≥ ¥5 与余卡 → 调度 GPU Pod 并挂载原数据盘 PVC |
| `POST /api/v1/instances/:id/start-nogpu` | `AIYC_API.instances.startNoGpu(id)` | 以 `nvidia.com/gpu: 0` 启动低费率 CPU 容器（¥0.10/时），用于传数据与调试 |
| `POST /api/v1/instances/:id/stop` | `AIYC_API.instances.stop(id)` | 销毁 Pod 释放 GPU 卡资源，**保留 `/root/data` PVC**，按量停止 GPU 计费 |
| `POST /api/v1/instances/:id/restart` | `AIYC_API.instances.restart(id)` | 滚动重启实例 Pod |
| `POST /api/v1/instances/:id/change-image` | `AIYC_API.instances.changeImage(id, imgId)` | 更新 Pod Template 镜像并重建容器，保留数据盘 PVC |
| `POST /api/v1/instances/:id/save-image` | `AIYC_API.instances.saveImage(id, ...)` | 通过 BuildKit / containerd 快照推送至 Harbor `users/{uid}/` |
| `POST /api/v1/instances/:id/expand-disk` | `AIYC_API.instances.expandDisk(id, addGb)` | 扣费并执行 PVC StorageClass 在线扩容 |
| `POST /api/v1/instances/:id/renew` | `AIYC_API.instances.renew(id, mode, qty)` | 按量转包日/包周/包月，或包期续费延长 `expire_at` |
| `POST /api/v1/instances/:id/ports` | `AIYC_API.instances.addPort(id, port, name)` | 动态写入 Traefik / Nginx Ingress 路由规则暴露公网 HTTPS 预览域名 |
| `DELETE /api/v1/instances/:id` | `AIYC_API.instances.release(id)` | 销毁 Pod + 本地数据盘 PVC（保留 `/mnt/shared`）；包期按比例折算退回余额 |
| `GET /api/v1/instances/:id/connect` | SSH / Jupyter 弹窗 | 返回 SSH Host/Port/凭证与带短期 Token 的 JupyterLab URL |
| `WS /api/v1/instances/:id/terminal` | Web Terminal | 代理至 K8s Pod `exec` PTY 流（前端对接 `xterm.js`） |
| `GET /api/v1/instances/:id/metrics` | 资源监控弹窗 | 查询 Prometheus + NVIDIA DCGM Exporter（GPU/显存/温度/功耗） |

**`POST /api/v1/instances` 请求体示例**：
```json
{
  "product_id": "g_4090_hz",
  "gpu_count": 1,
  "billing_mode": "hourly",
  "duration": 1,
  "image_id": "IMGODFT2026112600000000000000019",
  "disk_data_gb": 100,
  "shared_mount": true,
  "name": "qwen25-finetune-01",
  "auto_shutdown": "6 小时后自动关机",
  "auto_renew": false,
  "voucher_id": null
}
```

---

### 2.5 钱包、计费与支付 (`/api/v1/wallet`)

| 方法与路径 | 对应前端调用 | 说明 |
| :--- | :--- | :--- |
| `GET /api/v1/wallet` | `AIYC_API.wallet.get()` | 查询可用余额、冻结金额、累计充值与消费 |
| `GET /api/v1/wallet/transactions` | `AIYC_API.wallet.listTransactions()` | 不可篡改账本流水（充值/消费/退款） |
| `POST /api/v1/wallet/recharge` | `AIYC_API.wallet.recharge(amount, channel)` | 创建微信支付/支付宝/对公收银台订单，返回二维码或跳转链接 |
| `POST /api/v1/webhooks/pay/:channel` | 支付网关回调 | 验签 + 幂等校验 → 入账钱包并触发满充赠券 |
| `POST /api/v1/wallet/vouchers/claim` | `AIYC_API.wallet.claimDevVoucher()` | 领取代金券 |
| `POST /api/v1/wallet/invoices` | `AIYC_API.wallet.applyInvoice(...)` | 申请开具增值税电子普通/专用发票 |

**按量计费 Worker（后台定时任务）**：
- 每分钟扫描所有 `status = '运行中'` 或 `'无卡模式'` 的按量实例，按秒/分钟精确扣费并记录流水。
- 余额低于阈值时触发站内消息/短信告警；余额耗尽自动执行 `stop` 关机并保留数据盘 7 天。

---

## 3. `aiyc` CLI 命令设计规范（阶段 3）

推荐采用 **Go + Cobra** 编译为跨平台单文件二进制（`aiyc.exe` / `aiyc`），零运行时依赖；所有读/写命令支持 `--output table|json`（默认 `table`，传入 `--output json` 时输出纯标准 JSON，方便 Shell 管道和 AI Agent 自动化编排）。

### 3.1 本地配置文件 (`~/.aiyc/config.json`)
```json
{
  "endpoint": "https://api.aiyunchuang.cn/api/v1",
  "token": "aiyc_pat_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "default_region": "华东一区 · 杭州",
  "output": "table"
}
```

### 3.2 命令树与 API 映射

```bash
# 1. 登录与身份校验
aiyc login --endpoint https://api.aiyunchuang.cn/api/v1 --token <PAT>
aiyc whoami [--output json]

# 2. 查询 GPU 算力节点与价格
aiyc gpu list [--region <region>] [--series <series>] [--billing hourly|daily|weekly|monthly] [--only-available] [--output table|json]

# 3. 镜像管理
aiyc image list [--type 01|02|03] [--search <keyword>] [--output table|json]
aiyc image import --name <name> --uri <docker_uri> [--cuda 12.4] [--min-vram 24] [--ports "8888,8000"]

# 4. 容器实例全生命周期（与 Web 算力市场 1:1 参数对齐）
aiyc instance create \
  --node node-hz-4090-01 \
  --gpu-count 1 \
  --billing hourly \
  [--duration 1] \
  --image IMGODFT2026112600000000000000019 \
  [--disk 100] \
  [--mount-shared] \
  [--name my-job-01] \
  [--voucher <voucher_id>] \
  [--output json]

aiyc instance list [--status running|nogpu|stopped] [--output table|json]
aiyc instance start <instance_id> [--no-gpu]
aiyc instance stop <instance_id>
aiyc instance restart <instance_id>
aiyc instance ssh <instance_id>                  # 自动调用 /connect 并拉起系统 ssh 进程
aiyc instance ports add <instance_id> --port 8000 --name "vLLM API"
aiyc instance save-image <instance_id> --name <snapshot_name>
aiyc instance renew <instance_id> --billing monthly --duration 1
aiyc instance release <instance_id> [--yes]

# 5. 钱包与账单
aiyc wallet balance [--output json]
aiyc wallet transactions [--limit 20] [--output table|json]
```

---

## 4. 前端无缝切换真实后端指南（阶段 2）

阶段 2 后端就绪后，只需在 [assets/api-client.js](../assets/api-client.js) 中将 `API.config.driver` 从 `'mock'` 切换为 `'http'`，并实现对应的 `fetch(API.config.baseUrl + path, ...)` 适配器即可：
- UI 组件（`portal.js`、`console.js`、`gpu-console.js`、`admin.js`）**无需改写任何布局或交互代码**；
- 仅需将调用点从同步返回值平滑过渡为 `async/await` Promise（或使用统一 `Promise.resolve(...)` 包装）。
