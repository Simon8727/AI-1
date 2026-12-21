# 智算云创 AICloud · Agent 算力接入指南

仅限模拟租赁。用户可直接打开 https://zjyccloud.com/#/console/agent 选卡。无需登录即可推荐。确认后创建的模拟实例会占用平台共享模拟库存并产生模拟账单，不涉及真实 GPU、付款、远程执行或文件上传。

## 1. 先了解项目

在用户授权的项目目录中检查依赖清单、框架、模型规模、精度和任务目标。不要执行项目脚本，不要读取或上传密钥、源码、数据集。询问用户单卡最低显存、卡数和每小时总预算，说明不确定的估算依据。多卡显存不能直接当作单卡显存。

## 2. 只读推荐

下载 [aiyc.py](https://zjyccloud.com/account-api/aiyc.py) 并检查脚本。需要 Python 3.10 或更高版本，无第三方依赖。已安装本仓库新版 CLI 时也可以用 `aiyc agent` 代替 `python aiyc.py`。在项目目录中运行以下示例，脚本路径按实际位置填写。

```bash
python aiyc.py recommend --project . --vram 24 --count 1 --budget 5.00
```

项目识别仅在本地检查根目录文件名和依赖清单。未识别时按推理处理，可用 `--task inference`、`--task train`、`--task image` 或 `--task finetune` 替换 `--project .`。单卡显存按 GB 填写，卡数可选 1、2、4，CLI 预算单位是元/小时。推荐根据任务匹配预设镜像，再按显存、库存、总预算筛选并按总价排序，不能保证任意模型都可运行。

没有终端时可向 https://zjyccloud.com/account-api/recommend 发送无凭据的 JSON POST 请求，例如 `{"task":"train","vram":24,"count":1,"budget":500}`。接口的 budget 和 hourly 均以分/小时计。没有匹配时说明限制并向用户询问，不自动放宽预算。

## 3. 取得授权后部署

先向用户展示候选 GPU、数量、地区、镜像、小时总价、预计使用时长和预计总费用。确认具体方案后才可以使用 `--confirm`。用户可在 [API Key 管理](https://zjyccloud.com/#/console/keys) 创建模拟部署密钥并限制该密钥新增部署时的运行总小时价。该限制不会自动关机。用户应在自己的终端隐藏输入密钥，或通过本机安全环境注入 `AIYC_AGENT_KEY`。不要让用户把密钥发到聊天里，不要把它写进命令行参数、项目文件或日志。

将以下示例参数替换为已确认的推荐结果，使用此次 CLI 推荐返回的 input.task、对应节点 node 和 requestId。以下尖括号是占位符。

```bash
python aiyc.py deploy --task train --vram 24 --count 1 --budget 5.00 --node <node> --request-id <requestId> --confirm
python aiyc.py list
```

部署调用会再次检查库存和预算。请求超时请先查询 list，再用相同 requestId 和参数重试。方案改变需要重新推荐和确认。只读密钥无法部署，每个密钥只能列出自己创建的未释放实例。

## 4. 汇报结果

核对实例 ID、运行状态、每小时费用和 steps 中的模拟分配、挂载、加载与自检结果。明确告知用户这只是预设镜像的模拟部署，没有安装项目依赖或执行训练。通过 [我的实例](https://zjyccloud.com/#/console/instances) 管理或关机，通过 [费用中心](https://zjyccloud.com/#/console/billing) 核对模拟费用。撤销密钥不会关闭已有实例。
