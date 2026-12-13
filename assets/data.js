/* 智算云创AICloud平台 · 演示数据层（BuddyGPU 风格自助云算力控制台升级版）
   所有数据均为前端原型演示数据，自动持久化至浏览器 localStorage */
(function () {
  const S = {};

  S.meta = {
    brand: '智算云创AICloud',
    slogan: '自助式 GPU 云算力控制台与 AI 服务平台',
    version: 'V2.0 自助算力控制台',
    demo: true,
    notice: '当前为前端自助云算力控制台交互原型，支持完整选配、按量/包日/包周/包月计费、在线充值、镜像管理与实例启停体验（本地持久化）。'
  };

  /* 1 users */
  S.users = [
    { id: 'u_1001', username: 'demo', realname: '张启明', phone: '138****6621', email: 'demo@aiyunchuang.example', password_hash: 'demo123456', status: 1, role: '个人开发者', tenant_id: null, created_at: '2026-08-12 09:24', last_login: '2026-12-06 16:40' },
    { id: 'u_1002', username: 'admin', realname: '平台管理员', phone: '139****0088', email: 'admin@aiyunchuang.example', password_hash: 'admin123456', status: 1, role: '超级管理员', tenant_id: null, created_at: '2026-07-01 10:00', last_login: '2026-12-06 16:12' },
    { id: 'u_1003', username: 'liwei', realname: '李薇', phone: '137****4412', email: 'liwei@huazhu.example', password_hash: '***', status: 1, role: '企业管理员', tenant_id: 't_2001', created_at: '2026-08-20 14:32', last_login: '2026-12-05 16:20' },
    { id: 'u_1004', username: 'chenhao', realname: '陈昊', phone: '186****9033', email: 'chenhao@xingtu.example', password_hash: '***', status: 1, role: '企业成员', tenant_id: 't_2002', created_at: '2026-09-03 11:05', last_login: '2026-12-04 09:12' },
    { id: 'u_1005', username: 'wangfang', realname: '王芳', phone: '135****7781', email: 'wangfang@example.com', password_hash: '***', status: 1, role: '个人开发者', tenant_id: null, created_at: '2026-09-18 19:47', last_login: '2026-12-03 20:33' },
    { id: 'u_1006', username: 'zhaolei', realname: '赵磊', phone: '188****2250', email: 'zhaolei@lanhai.example', password_hash: '***', status: 0, role: '个人开发者', tenant_id: null, created_at: '2026-10-06 08:51', last_login: '2026-11-29 13:44' }
  ];

  /* 2 tenants / 3 memberships */
  S.tenants = [
    { id: 't_2001', name: '华筑数字科技有限公司', type: '企业客户', industry: '工程建设', contact: '李薇', phone: '137****4412', status: 1, created_at: '2026-08-20' },
    { id: 't_2002', name: '星途文化传媒有限公司', type: '企业客户', industry: '文化传媒', contact: '陈昊', phone: '186****9033', status: 1, created_at: '2026-09-03' },
    { id: 't_2003', name: '蓝海智算研究院', type: '机构客户', industry: '科研教育', contact: '赵磊', phone: '188****2250', status: 1, created_at: '2026-09-28' }
  ];
  S.memberships = [
    { id: 'm_1', user_id: 'u_1003', tenant_id: 't_2001', role: '企业管理员' },
    { id: 'm_2', user_id: 'u_1004', tenant_id: 't_2002', role: '企业成员' }
  ];

  /* 4 roles / 5 permissions */
  S.roles = [
    { id: 'r_1', code: 'PORTAL_USER', name: '算力平台用户', scope: '前台', users: 1248, desc: '自助租用 GPU 实例、镜像管理、钱包充值与账单查看' },
    { id: 'r_2', code: 'TENANT_ADMIN', name: '企业管理员', scope: '企业', users: 36, desc: '管理企业成员、共享算力池、企业订单与发票' },
    { id: 'r_3', code: 'OPS_EDITOR', name: '运营编辑', scope: '后台', users: 4, desc: '镜像推荐、服务目录、案例与公告维护' },
    { id: 'r_4', code: 'OPS_ADMIN', name: '运营管理员', scope: '后台', users: 2, desc: '用户、算力节点、订单、客户与接入配置管理' },
    { id: 'r_5', code: 'SUPER_ADMIN', name: '超级管理员', scope: '后台', users: 1, desc: '全部权限，含密钥引用与安全审计' }
  ];
  S.permissions = [
    { module: '运营看板', view: true, edit: false }, { module: '用户管理', view: true, edit: true },
    { module: '企业管理', view: true, edit: true }, { module: '产品/服务管理', view: true, edit: true },
    { module: '模型目录管理', view: true, edit: true }, { module: '算力产品管理', view: true, edit: true },
    { module: '外部接入管理', view: true, edit: false }, { module: '订单管理', view: true, edit: true },
    { module: '客户管理', view: true, edit: true }, { module: '内容管理', view: true, edit: true },
    { module: '权限管理', view: true, edit: false }, { module: '安全审计', view: true, edit: false }
  ];

  /* 7 service_categories —— 三大核心业务 */
  S.serviceCategories = [
    { id: 'c_02', name: 'AI算力', code: 'GPU', icon: 'cpu', desc: '自助 GPU 容器实例、按量/包日/包周/包月灵活计费、秒级开机' },
    { id: 'c_01', name: 'AI大模型', code: 'LLM', icon: 'cube', desc: '大模型目录、能力说明、计费与 API 访问入口' },
    { id: 'c_03', name: 'AI智能体开发', code: 'AGENT', icon: 'bot', desc: '智能体定制开发、企业应用开通与部署支持' }
  ];

  /* 8 service_catalog */
  S.serviceCatalog = [
    { id: 's_01', category_id: 'c_01', name: '通用对话大模型 API', description: '面向问答、写作、摘要与知识助手场景的通用对话模型服务，按调用量计费。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.012 / 千 tokens 起', status: 1, hot: true, tags: ['文本生成', '对话'], created_at: '2026-08-01' },
    { id: 's_02', category_id: 'c_01', name: '多模态视觉理解服务', description: '图像识别、文档解析、图表理解与视觉问答，支持图片与文件输入。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.03 / 次 起', status: 1, tags: ['视觉', 'OCR'], created_at: '2026-08-01' },
    { id: 's_03', category_id: 'c_01', name: '代码生成与研发辅助', description: '代码补全、单测生成、代码审查与研发知识问答，支持 IDE 插件接入。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.018 / 千 tokens 起', status: 1, tags: ['代码', '研发'], created_at: '2026-08-06' },
    { id: 's_04', category_id: 'c_01', name: '向量化与检索增强服务', description: '文本向量化、知识库构建与 RAG 检索接口，供企业知识助手调用。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '询价', price: '按项目报价', status: 1, tags: ['RAG', '知识库'], created_at: '2026-08-11' },
    { id: 's_05', category_id: 'c_02', name: 'GPU 自助容器算力', description: '支持按量计费、包日、包周、包月，秒级创建实例并预装主流 AI 镜像。', service_type: 'GPU_RENT', integration_app_id: 'app_gpu', access_mode: 'SSO', price_mode: '按量 / 包期', price: '¥2.18 / 卡时 起', status: 1, hot: true, tags: ['按量', '包日/周/月'], created_at: '2026-08-02' },
    { id: 's_06', category_id: 'c_02', name: '专属算力资源池', description: '为企业预留独占 GPU 资源，支持固定租期、专属网络与运维保障。', service_type: 'GPU_RENT', integration_app_id: 'app_gpu', access_mode: 'URL', price_mode: '询价', price: '按配置报价', status: 1, tags: ['独占', '企业'], created_at: '2026-08-15' },
    { id: 's_07', category_id: 'c_03', name: '企业知识助手定制开发', description: '基于企业文档与业务系统构建问答、检索与流程助手，含需求梳理到交付验收。', service_type: 'PROJECT', integration_app_id: 'app_agent', access_mode: 'URL', price_mode: '询价', price: '项目制报价', status: 1, hot: true, tags: ['定制', '知识库'], created_at: '2026-08-03' },
    { id: 's_08', category_id: 'c_03', name: '业务流程智能体开发', description: '面向工单、审核、报表、客服等流程的智能体开发与系统集成。', service_type: 'PROJECT', integration_app_id: 'app_agent', access_mode: 'URL', price_mode: '询价', price: '项目制报价', status: 1, tags: ['流程', '集成'], created_at: '2026-08-09' },
    { id: 's_09', category_id: 'c_03', track: 'enterprise', name: 'AI文档处理与问答', description: '在授权资料范围内检索、问答、提取关键字段与汇总长文，适用于企业制度、产品资料与项目文档。', service_type: 'PROJECT', integration_app_id: 'app_applications', access_mode: 'URL', price_mode: '询价', price: '按使用规模报价', status: 1, tags: ['文档处理', '知识问答'], created_at: '2026-08-05' },
    { id: 's_10', category_id: 'c_03', track: 'enterprise', name: '企业办公 AI 应用套件', description: '按团队开通办公写作、会议纪要与表格整理等应用，并提供成员使用配置与上手指导。', service_type: 'PROJECT', integration_app_id: 'app_applications', access_mode: 'URL', price_mode: '询价', price: '按开通范围报价', status: 1, tags: ['办公提效', '团队应用'], created_at: '2026-09-01' },
    { id: 's_11', category_id: 'c_03', name: '企业智能体方案咨询', description: 'AI 场景盘点、智能体技术路线规划、投入产出评估与分阶段落地建议。', service_type: 'PROJECT', integration_app_id: 'app_agent', access_mode: 'URL', price_mode: '询价', price: '按项目报价', status: 1, tags: ['规划', '咨询'], created_at: '2026-08-04' },
    { id: 's_12', category_id: 'c_03', name: '智能体私有化部署与运维', description: '智能体与大模型的私有化部署、数据隔离、权限体系与持续运维。', service_type: 'PROJECT', integration_app_id: 'app_agent', access_mode: 'URL', price_mode: '询价', price: '按项目报价', status: 1, tags: ['私有化', '运维'], created_at: '2026-08-18' },
    { id: 's_13', category_id: 'c_01', name: '语音合成与识别服务', description: '语音转写、实时识别与多音色语音合成接口，适用于客服与内容生产。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.008 / 分钟 起', status: 0, tags: ['语音'], created_at: '2026-09-12' },
    { id: 's_14', category_id: 'c_03', track: 'enterprise', name: 'AI应用部署与权限配置', description: '按组织配置成员权限、数据访问范围和应用部署方式，并提供验收与交接支持。', service_type: 'PROJECT', integration_app_id: 'app_applications', access_mode: 'URL', price_mode: '询价', price: '按部署范围报价', status: 0, tags: ['部署', '权限配置'], created_at: '2026-09-20' }
  ];

  /* 9 model_catalog */
  S.modelCatalog = [
    { id: 'md_01', name: '通用对话大模型 · 旗舰版', vendor: '模型供应商 A（示例）', type: '文本生成', capability: '128K 上下文 / 工具调用 / JSON 模式', price_mode: '按量', price: '¥0.012 / 千 tokens', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_02', name: '通用对话大模型 · 轻量版', vendor: '模型供应商 A（示例）', type: '文本生成', capability: '32K 上下文 / 低延迟', price_mode: '按量', price: '¥0.003 / 千 tokens', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_03', name: '多模态视觉理解模型', vendor: '模型供应商 B（示例）', type: '视觉语言', capability: '图片理解 / 文档解析 / 图表问答', price_mode: '按量', price: '¥0.03 / 次', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_04', name: '代码生成模型', vendor: '模型供应商 B（示例）', type: '代码', capability: '补全 / 单测 / 重构建议', price_mode: '按量', price: '¥0.018 / 千 tokens', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_05', name: '文本向量化模型', vendor: '自建服务（示例）', type: 'Embedding', capability: '1024 维 / 中英文 / 批量接口', price_mode: '按量', price: '¥0.0006 / 千 tokens', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_06', name: '语音识别与合成模型', vendor: '模型供应商 C（示例）', type: '语音', capability: '实时转写 / 多音色合成', price_mode: '按量', price: '¥0.008 / 分钟', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_07', name: '重排序 Rerank 模型', vendor: '自建服务（示例）', type: '检索', capability: 'RAG 精排 / 长文档', price_mode: '按量', price: '¥0.002 / 次', access: 'REST API', status: 1, app: 'app_model' },
    { id: 'md_08', name: '图像生成模型', vendor: '第三方服务（示例）', type: '图像生成', capability: '文生图 / 图生图', price_mode: '询价', price: '按调用量报价', access: '安全跳转', status: 0, app: 'app_model' }
  ];

  /* 17 gpu_products —— 升级为 BuddyGPU 风格宿主机/算力规格池（单卡基准，支持 1/2/4/8 卡弹性选配与 4 种计费周期） */
  S.gpuProducts = [
    {
      id: 'g_4090_hz', node_id: 'hz-a1-node08', region: '华东一区 · 杭州', region_code: 'hz',
      name: 'NVIDIA RTX 4090', series: 'RTX 4090', vram: '24GB', vram_gb: 24, gpu_count: 1, max_gpus: 8,
      cpu: '16 vCPU', cpu_cores: 16, memory: '64GB', ram_gb: 64, storage: '50GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '25Gbps', interconnect: 'PCIe 4.0 ×16', cuda_max: '12.4',
      price_hour: 2.18, price_day: 44.0, price_week: 278.0, price_month: 1080,
      stock: 6, total_cards: 8, rent_status: '可租', status: 1, tag: '高性价比 / 绘图推理', hot: true
    },
    {
      id: 'g_4090_bj', node_id: 'bj-b2-node14', region: '华北二区 · 北京', region_code: 'bj',
      name: 'NVIDIA RTX 4090D', series: 'RTX 4090', vram: '24GB', vram_gb: 24, gpu_count: 1, max_gpus: 4,
      cpu: '14 vCPU', cpu_cores: 14, memory: '48GB', ram_gb: 48, storage: '50GB NVMe', disk_sys: 30, disk_data_max: 1500,
      bandwidth: '20Gbps', interconnect: 'PCIe 4.0 ×16', cuda_max: '12.4',
      price_hour: 1.98, price_day: 39.8, price_week: 252.0, price_month: 960,
      stock: 4, total_cards: 8, rent_status: '可租', status: 1, tag: '入门首选 / 调试'
    },
    {
      id: 'g_l40s_sz', node_id: 'sz-c1-node05', region: '华南一区 · 深圳', region_code: 'sz',
      name: 'NVIDIA L40S 48GB', series: 'L40S', vram: '48GB', vram_gb: 48, gpu_count: 1, max_gpus: 8,
      cpu: '16 vCPU', cpu_cores: 16, memory: '64GB', ram_gb: 64, storage: '100GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '25Gbps', interconnect: 'PCIe 4.0 ×16', cuda_max: '12.4',
      price_hour: 4.80, price_day: 96.0, price_week: 598.0, price_month: 2380,
      stock: 8, total_cards: 8, rent_status: '可租', status: 1, tag: '中大型推理 / 渲染', hot: true
    },
    {
      id: 'g_pro6000_hz', node_id: 'hz-a2-node03', region: '华东一区 · 杭州', region_code: 'hz',
      name: 'NVIDIA RTX PRO 6000', series: 'RTX PRO 6000', vram: '96GB', vram_gb: 96, gpu_count: 1, max_gpus: 4,
      cpu: '20 vCPU', cpu_cores: 20, memory: '96GB', ram_gb: 96, storage: '100GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '50Gbps', interconnect: 'PCIe 5.0 ×16', cuda_max: '12.8',
      price_hour: 8.60, price_day: 175.0, price_week: 1090.0, price_month: 4180,
      stock: 4, total_cards: 4, rent_status: '可租', status: 1, tag: '单卡超大显存 / 70B 推理', hot: true
    },
    {
      id: 'g_a100_bj', node_id: 'bj-b1-node02', region: '华北二区 · 北京', region_code: 'bj',
      name: 'NVIDIA A100 80GB SXM', series: 'A100', vram: '80GB', vram_gb: 80, gpu_count: 1, max_gpus: 8,
      cpu: '20 vCPU', cpu_cores: 20, memory: '112GB', ram_gb: 112, storage: '100GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '100Gbps RDMA', interconnect: 'NVLink 600GB/s', cuda_max: '12.4',
      price_hour: 10.80, price_day: 218.0, price_week: 1360.0, price_month: 5280,
      stock: 5, total_cards: 8, rent_status: '可租', status: 1, tag: '微调训练 / NVLink'
    },
    {
      id: 'g_h100_qy', node_id: 'qy-d1-node01', region: '西北枢纽 · 庆阳', region_code: 'qy',
      name: 'NVIDIA H100 80GB SXM', series: 'H100', vram: '80GB', vram_gb: 80, gpu_count: 1, max_gpus: 8,
      cpu: '24 vCPU', cpu_cores: 24, memory: '128GB', ram_gb: 128, storage: '200GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '400Gbps IB', interconnect: 'NVLink 900GB/s', cuda_max: '12.6',
      price_hour: 16.80, price_day: 338.0, price_week: 2120.0, price_month: 8280,
      stock: 4, total_cards: 8, rent_status: '可租', status: 1, tag: 'FP8 旗舰训练 / IB 集群'
    },
    {
      id: 'g_h200_qy', node_id: 'qy-d2-node04', region: '西北枢纽 · 庆阳', region_code: 'qy',
      name: 'NVIDIA H200 141GB SXM', series: 'H200', vram: '141GB', vram_gb: 141, gpu_count: 1, max_gpus: 8,
      cpu: '28 vCPU', cpu_cores: 28, memory: '192GB', ram_gb: 192, storage: '200GB NVMe', disk_sys: 30, disk_data_max: 2000,
      bandwidth: '400Gbps IB', interconnect: 'NVLink 900GB/s', cuda_max: '12.8',
      price_hour: 22.50, price_day: 458.0, price_week: 2880.0, price_month: 11200,
      stock: 0, total_cards: 8, rent_status: '需预约', status: 1, tag: 'HBM3e 141G / 超大模型'
    }
  ];

  /* 镜像库 —— imgType: '01' 官方基础镜像 | '02' 社区应用镜像 | '03' 我的私有镜像 */
  S.gpuImages = [
    {
      id: 'IMGODFT2026112600000000000000019', imgType: '01', category: '基础镜像',
      name: 'PyTorch 2.4.1 / CUDA 12.4 / Python 3.11',
      os: 'Ubuntu 22.04 LTS', framework: 'PyTorch 2.4.1', cuda: '12.4', python: '3.11',
      size_gb: 14.2, min_vram: 16, ports: ['8888 (JupyterLab)', '6006 (TensorBoard)'],
      desc: '官方标准深度学习镜像，预装 PyTorch 2.4.1、CUDA 12.4、cuDNN 9、JupyterLab、Miniconda 与国内加速源。',
      tags: ['官方推荐', 'PyTorch', 'CUDA 12.4'], official: true, created_at: '2026-11-26'
    },
    {
      id: 'IMGODFT2026112000000000000000012', imgType: '01', category: '基础镜像',
      name: 'PyTorch 2.3.1 / CUDA 12.1 / Python 3.10',
      os: 'Ubuntu 22.04 LTS', framework: 'PyTorch 2.3.1', cuda: '12.1', python: '3.10',
      size_gb: 13.6, min_vram: 12, ports: ['8888 (JupyterLab)', '6006 (TensorBoard)'],
      desc: '兼容最广泛的经典 PyTorch 环境，适合 Stable Diffusion、Diffusers 及绝大多数开源仓库直接运行。',
      tags: ['高兼容', 'PyTorch', 'CUDA 12.1'], official: true, created_at: '2026-11-20'
    },
    {
      id: 'IMGODFT2026111800000000000000008', imgType: '01', category: '基础镜像',
      name: 'vLLM 0.6.4 + SGLang / CUDA 12.4',
      os: 'Ubuntu 22.04 LTS', framework: 'vLLM 0.6.4', cuda: '12.4', python: '3.11',
      size_gb: 16.8, min_vram: 24, ports: ['8000 (OpenAI API)', '8888 (JupyterLab)'],
      desc: '面向高吞吐大模型在线推理优化，内置 FlashAttention-2、PagedAttention 与 OpenAI 兼容网关。',
      tags: ['推理加速', 'vLLM', 'CUDA 12.4'], official: true, created_at: '2026-11-18'
    },
    {
      id: 'IMGODFT2026111000000000000000005', imgType: '01', category: '基础镜像',
      name: 'TensorFlow 2.17 / CUDA 12.3 / Python 3.11',
      os: 'Ubuntu 22.04 LTS', framework: 'TensorFlow 2.17', cuda: '12.3', python: '3.11',
      size_gb: 11.4, min_vram: 12, ports: ['8888 (JupyterLab)', '6006 (TensorBoard)'],
      desc: '内置 TensorFlow 2.17、Keras 3、JAX GPU 支持与常用科学计算库。',
      tags: ['TensorFlow', 'CUDA 12.3'], official: true, created_at: '2026-11-10'
    },
    {
      id: 'IMGODFT2026110200000000000000001', imgType: '01', category: '基础镜像',
      name: 'Ubuntu 22.04 Base / CUDA 12.4 Clean',
      os: 'Ubuntu 22.04 LTS', framework: 'Base CUDA', cuda: '12.4', python: '3.11',
      size_gb: 6.8, min_vram: 8, ports: ['22 (SSH)', '8888 (JupyterLab)'],
      desc: '极简纯净 CUDA 12.4 + cuDNN 运行时环境，适合自定义 Docker 构建或完全自主配置依赖的团队。',
      tags: ['纯净系统', 'CUDA 12.4'], official: true, created_at: '2026-11-02'
    },
    {
      id: 'IMGAPP2026120100000000000000101', imgType: '02', category: '应用镜像',
      name: 'DeepSeek-R1-Distill + vLLM + Open-WebUI',
      os: 'Ubuntu 22.04 LTS', framework: 'vLLM + Open-WebUI', cuda: '12.4', python: '3.11',
      size_gb: 28.5, min_vram: 24, ports: ['3000 (Open-WebUI)', '8000 (API)', '8888 (JupyterLab)'],
      desc: '开机即用 DeepSeek-R1 推理服务与可视化对话界面，内置模型权重高速内网拉取脚本，支持 OpenAI API 协议。',
      tags: ['热门', 'DeepSeek', '一键部署'], official: false, author: '智算官方应用市场', created_at: '2026-12-01'
    },
    {
      id: 'IMGAPP2026112900000000000000102', imgType: '02', category: '应用镜像',
      name: 'ComfyUI 完整版 + FLUX.1-dev + 常用节点',
      os: 'Ubuntu 22.04 LTS', framework: 'ComfyUI', cuda: '12.4', python: '3.11',
      size_gb: 34.0, min_vram: 24, ports: ['8188 (ComfyUI)', '8888 (JupyterLab)'],
      desc: '预装 ComfyUI Manager、FLUX.1-dev、ControlNet、IPAdapter 与短剧分镜工作流模板，开机直连 8188 端口出图。',
      tags: ['AI绘图', 'ComfyUI', 'FLUX'], official: false, author: 'AI视觉社区', created_at: '2026-11-29'
    },
    {
      id: 'IMGAPP2026112500000000000000103', imgType: '02', category: '应用镜像',
      name: 'LLaMA-Factory 0.9.2 大模型可视化微调套件',
      os: 'Ubuntu 22.04 LTS', framework: 'LLaMA-Factory', cuda: '12.4', python: '3.11',
      size_gb: 19.4, min_vram: 24, ports: ['7860 (WebUI)', '6006 (TensorBoard)', '8888 (JupyterLab)'],
      desc: '内置 DeepSpeed、LoRA/QLoRA、DPO 与 WebUI，支持 Qwen2.5 / Llama3 / GLM-4 零代码微调与导出。',
      tags: ['大模型微调', 'LoRA', 'DeepSpeed'], official: false, author: '开源微调社区', created_at: '2026-11-25'
    },
    {
      id: 'IMGAPP2026112100000000000000104', imgType: '02', category: '应用镜像',
      name: 'Qwen2.5 + Ollama + Dify 私有智能体底座',
      os: 'Ubuntu 22.04 LTS', framework: 'Ollama', cuda: '12.4', python: '3.11',
      size_gb: 22.1, min_vram: 24, ports: ['11434 (Ollama)', '8080 (WebUI)'],
      desc: '一键拉起本地 Ollama 模型推理与知识库检索环境，开箱对接智能体应用。',
      tags: ['智能体', 'Ollama', 'Qwen2.5'], official: false, author: '智算官方应用市场', created_at: '2026-11-21'
    },
    {
      id: 'IMGCUST202612020000000000000901', imgType: '03', category: '我的镜像',
      name: '我的微调快照 · Qwen2.5-14B-LoRA-v1',
      os: 'Ubuntu 22.04 LTS', framework: 'PyTorch 2.4.1', cuda: '12.4', python: '3.11',
      size_gb: 21.8, min_vram: 24, ports: ['8888 (JupyterLab)', '7860 (Gradio)'],
      desc: '由实例 ins-20261128-9f1a 保存的私有环境镜像，包含自定义数据集预处理脚本与 LoRA 依赖。',
      tags: ['私有镜像', 'LoRA', '自定义'], official: false, owner_id: 'u_1001', source_instance: 'ins-20261128-9f1a', docker_uri: 'registry.aiyunchuang.internal/u1001/qwen25-lora:v1', created_at: '2026-12-02 19:22'
    }
  ];

  /* 用户钱包与代金券 */
  S.wallets = [
    { user_id: 'u_1001', balance: 2500.00, frozen: 0.00, total_recharged: 3600.00, total_spent: 1100.00, updated_at: '2026-12-06 16:30' },
    { user_id: 'u_1002', balance: 99800.00, frozen: 0.00, total_recharged: 100000.00, total_spent: 200.00, updated_at: '2026-12-06 10:00' }
  ];

  S.vouchers = [
    { id: 'vc_01', user_id: 'u_1001', name: '新用户算力满减券', amount: 50, min_spend: 100, scope: '全计费方式通用', expire_at: '2027-01-31', status: '可用' },
    { id: 'vc_02', user_id: 'u_1001', name: '包周/包月专属立减券', amount: 150, min_spend: 500, scope: '仅限包周/包月', expire_at: '2027-02-28', status: '可用' },
    { id: 'vc_03', user_id: 'u_1001', name: '首充赠送算力体验金', amount: 20, min_spend: 20, scope: '按量/包日可用', expire_at: '2026-12-31', status: '已使用' }
  ];

  S.walletTransactions = [
    { id: 'wt_01', user_id: 'u_1001', type: '充值', title: '微信支付在线充值', amount: 2000.00, balance_after: 2500.00, ref_no: 'RCH20261205142001', channel: '微信支付', created_at: '2026-12-05 14:20:11' },
    { id: 'wt_02', user_id: 'u_1001', type: '消费', title: '创建实例 · RTX PRO 6000 × 1（包月）', amount: -4180.00, balance_after: 500.00, ref_no: 'AYC202611190001', channel: '余额扣款', created_at: '2026-11-19 10:31:05' },
    { id: 'wt_03', user_id: 'u_1001', type: '充值', title: '支付宝在线充值', amount: 4680.00, balance_after: 4680.00, ref_no: 'RCH20261119101500', channel: '支付宝', created_at: '2026-11-19 10:15:42' }
  ];

  S.invoices = [
    { id: 'inv_01', user_id: 'u_1001', title: '个人 / 张启明', type: '增值税电子普通发票', amount: 2000.00, status: '已开具', created_at: '2026-12-05 15:02' }
  ];

  /* 开发者 API Key (PAT，供未来 aiyc CLI 与自动化脚本调用 /api/v1/*) */
  S.apiKeys = [
    { id: 'pat_01', user_id: 'u_1001', name: '本地开发机 CLI 令牌', prefix: 'aiyc_pat_live_••••••••9a2f', scopes: 'gpu:read gpu:write image:write wallet:read', created_at: '2026-12-05 18:10:00', last_used: '2026-12-06 16:32', status: '有效' }
  ];

  /* 容器实例（完整可启停、无卡开机、更换镜像、保存镜像、扩容、续费、释放） */
  S.gpuInstances = [
    {
      id: 'ins-20261206-4090a', user_id: 'u_1001', name: 'rtx4090-comfyui-dev',
      product_id: 'g_4090_hz', gpu_name: 'NVIDIA RTX 4090', vram_gb: 24, gpu_count: 1,
      cpu_cores: 16, ram_gb: 64, disk_sys: 30, disk_data: 100, shared_mount: true,
      region: '华东一区 · 杭州', node_id: 'hz-a1-node08',
      image_id: 'IMGAPP2026112900000000000000102', image_name: 'ComfyUI 完整版 + FLUX.1-dev + 常用节点', image_type: '02', cuda: '12.4',
      billing_mode: 'hourly', billing_label: '按量计费', duration_qty: 1, unit_price: 2.18, disk_hour_price: 0.08,
      spent_amount: 14.82, auto_shutdown: '6 小时后自动关机', auto_renew: false,
      status: '运行中', no_gpu_mode: false,
      ssh_host: 'connect.hz1.aiyunchuang.gpu', ssh_port: 38421, ssh_user: 'root', ssh_pwd: 'Ayc#9k2M8xPq',
      jupyter_url: 'https://ins-4090a.jupyter.aiyunchuang.gpu/?token=a8f29c10e7b4',
      ports: [
        { port: 8888, name: 'JupyterLab', url: 'https://ins-4090a-8888.app.aiyunchuang.gpu' },
        { port: 8188, name: 'ComfyUI WebUI', url: 'https://ins-4090a-8188.app.aiyunchuang.gpu' },
        { port: 6006, name: 'TensorBoard', url: 'https://ins-4090a-6006.app.aiyunchuang.gpu' }
      ],
      metrics: { gpu_util: 68, vram_used: 16.4, temp: 62, power: 285, cpu_util: 34, ram_used: 24.8, disk_used: 42.6 },
      created_at: '2026-12-06 10:15:20', expire_at: '按量随用随停'
    },
    {
      id: 'ins-20261119-6000m', user_id: 'u_1001', name: 'pro6000-llm-infer',
      product_id: 'g_pro6000_hz', gpu_name: 'NVIDIA RTX PRO 6000', vram_gb: 96, gpu_count: 1,
      cpu_cores: 20, ram_gb: 96, disk_sys: 30, disk_data: 300, shared_mount: true,
      region: '华东一区 · 杭州', node_id: 'hz-a2-node03',
      image_id: 'IMGODFT2026112600000000000000019', image_name: 'PyTorch 2.4.1 / CUDA 12.4 / Python 3.11', image_type: '01', cuda: '12.4',
      billing_mode: 'monthly', billing_label: '包月', duration_qty: 1, unit_price: 4180, disk_hour_price: 0,
      spent_amount: 4180.00, auto_shutdown: '包期不自动关机', auto_renew: true,
      status: '已关机', no_gpu_mode: false,
      ssh_host: 'connect.hz2.aiyunchuang.gpu', ssh_port: 41092, ssh_user: 'root', ssh_pwd: 'P6k!4vN7wRz2',
      jupyter_url: 'https://ins-6000m.jupyter.aiyunchuang.gpu/?token=d4c18e92f01a',
      ports: [
        { port: 8888, name: 'JupyterLab', url: 'https://ins-6000m-8888.app.aiyunchuang.gpu' },
        { port: 8000, name: 'vLLM OpenAI API', url: 'https://ins-6000m-8000.app.aiyunchuang.gpu' }
      ],
      metrics: { gpu_util: 0, vram_used: 0, temp: 31, power: 22, cpu_util: 0, ram_used: 0, disk_used: 118.4 },
      created_at: '2026-11-19 10:31:10', expire_at: '2026-12-19 10:31'
    }
  ];

  /* 10 integration_apps */
  S.integrationApps = [
    { id: 'app_model', app_code: 'MODEL-SVC', app_name: 'AI 大模型服务系统', category: 'AI大模型', owner: '模型服务团队', tech_contact: '王工 / wang@example.com', domain: 'model.example.com', base_url: 'https://api.model.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 客户端凭证', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-model', sso_callback: 'https://www.example.com/api/v1/sso/callback/model', webhook: 'https://www.example.com/api/v1/webhooks/model', secret_ref: 'KMS://aiyc/prod/model-svc', id_rule: '门户 user.id → external_user_id', health_url: '/healthz', health_status: 'healthy', enabled: true, version: '1.2.0', maintain_until: '2027-06-30', mode: 'REST API + OIDC' },
    { id: 'app_gpu', app_code: 'GPU-RENT', app_name: 'GPU 容器算力调度引擎', category: 'AI算力', owner: '算力运营团队', tech_contact: '刘工 / liu@example.com', domain: 'gpu.example.com', base_url: 'https://api.gpu.example.com', api_version: 'v2', auth_type: 'OAuth 2.0 + 请求签名', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-gpu', sso_callback: 'https://www.example.com/api/v1/sso/callback/gpu', webhook: 'https://www.example.com/api/v1/webhooks/gpu', secret_ref: 'KMS://aiyc/prod/gpu-rent', id_rule: '门户 user.id → gpu_user_id', health_url: '/api/health', health_status: 'healthy', enabled: true, version: '2.4.0', maintain_until: '2027-12-31', mode: 'REST API + 容器调度' },
    { id: 'app_agent', app_code: 'AGENT-PRJ', app_name: '智能体项目业务系统', category: 'AI智能体开发', owner: '项目交付团队', tech_contact: '陈工 / chen@example.com', domain: 'agent.example.com', base_url: '', api_version: '—', auth_type: '独立账户', sso_issuer: '', sso_client: '', sso_callback: '', webhook: '', secret_ref: '不保存', id_rule: '暂未建立映射', health_url: '', health_status: 'degraded', enabled: true, version: '—', maintain_until: '待评估', mode: '安全网页跳转' },
    { id: 'app_applications', app_code: 'APPLICATIONS-SVC', app_name: 'AI企业应用系统', category: 'AI智能体开发', track: 'enterprise', owner: '应用交付团队', tech_contact: '周工 / zhou@example.com', domain: 'applications.example.com', base_url: 'https://api.applications.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 客户端凭证', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-applications', sso_callback: 'https://www.example.com/api/v1/sso/callback/applications', webhook: 'https://www.example.com/api/v1/webhooks/applications', secret_ref: 'KMS://aiyc/prod/applications-svc', id_rule: '门户 user.id → applications_user_id', health_url: '/health', health_status: 'healthy', enabled: true, version: '0.9.3', maintain_until: '2027-03-31', mode: 'REST API + Webhook' },
    { id: 'app_pay', app_code: 'PAY-GW', app_name: '统一支付网关（微信/支付宝）', category: '基础能力', owner: '平台研发', tech_contact: '张工 / zhang@example.com', domain: 'pay.example.com', base_url: 'https://api.pay.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 + 签名', sso_issuer: '', sso_client: '', sso_callback: '', webhook: 'https://www.example.com/api/v1/webhooks/pay', secret_ref: 'KMS://aiyc/prod/pay-gw', id_rule: '订单号幂等键', health_url: '/healthz', health_status: 'healthy', enabled: true, version: '1.1.0', maintain_until: '2027-12-31', mode: 'REST API + Webhook' }
  ];

  /* 11 integration_credentials */
  S.integrationCredentials = [
    { id: 'cr_01', app_id: 'app_model', type: 'client_secret', ref: 'KMS://aiyc/prod/model-svc#client_secret', scope: 'model:read model:invoke', rotated_at: '2026-10-15', status: '有效' },
    { id: 'cr_02', app_id: 'app_gpu', type: 'client_secret + 签名密钥', ref: 'KMS://aiyc/prod/gpu-rent#bundle', scope: 'gpu:instance gpu:image gpu:billing', rotated_at: '2026-11-02', status: '有效' },
    { id: 'cr_03', app_id: 'app_applications', type: 'client_secret', ref: 'KMS://aiyc/prod/applications-svc#client_secret', scope: 'applications:use applications:callback', rotated_at: '2026-09-28', status: '即将轮换' },
    { id: 'cr_04', app_id: 'app_pay', type: '商户证书 + API Key', ref: 'KMS://aiyc/prod/pay-gw#api_key', scope: 'payment:recharge payment:refund', rotated_at: '2026-11-20', status: '有效' }
  ];

  /* 12 external_id_map */
  S.externalIdMap = [
    { id: 'map_01', user_id: 'u_1001', user_name: '张启明', app_id: 'app_gpu', app_name: 'GPU 容器算力调度引擎', external_id: 'gpu_user_001', status: '已映射', created_at: '2026-08-14' },
    { id: 'map_02', user_id: 'u_1001', user_name: '张启明', app_id: 'app_agent', app_name: '智能体项目业务系统', external_id: 'agent_user_009', status: '已映射', created_at: '2026-08-22' },
    { id: 'map_03', user_id: 'u_1001', user_name: '张启明', app_id: 'app_applications', app_name: 'AI企业应用系统', external_id: 'applications_user_005', status: '已映射', created_at: '2026-09-05' },
    { id: 'map_04', user_id: 'u_1003', user_name: '李薇', app_id: 'app_model', app_name: 'AI 大模型服务系统', external_id: 'model_user_102', status: '已映射', created_at: '2026-08-25' },
    { id: 'map_05', user_id: 'u_1004', user_name: '陈昊', app_id: 'app_gpu', app_name: 'GPU 容器算力调度引擎', external_id: 'gpu_user_088', status: '已映射', created_at: '2026-09-10' }
  ];

  /* 13 sso_clients */
  S.ssoClients = [
    { id: 'sso_01', client_id: 'aiyc-model', app_id: 'app_model', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://model.example.com/oidc/callback', scope: 'openid profile email', token_ttl: '5 分钟（授权码）', status: '启用' },
    { id: 'sso_02', client_id: 'aiyc-gpu', app_id: 'app_gpu', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://gpu.example.com/oidc/callback', scope: 'openid profile', token_ttl: '5 分钟（授权码）', status: '启用' },
    { id: 'sso_03', client_id: 'aiyc-applications', app_id: 'app_applications', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://applications.example.com/oidc/callback', scope: 'openid profile', token_ttl: '5 分钟（授权码）', status: '启用' }
  ];

  /* 14 orders / 15 order_items / 16 payment_transactions */
  S.orders = [
    { id: 'o_01', order_no: 'AYC202612060001', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: 'NVIDIA RTX 4090 × 1 · 按量计费 · ComfyUI 镜像', category: 'AI算力', billing_mode: '按量计费', total_amount: 14.82, status: '进行中', payment_status: '已支付', created_at: '2026-12-06 10:15', source: '自助控制台' },
    { id: 'o_02', order_no: 'AYC202611190001', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: 'NVIDIA RTX PRO 6000 × 1 · 包月（1个月）', category: 'AI算力', billing_mode: '包月', total_amount: 4180, status: '已确认', payment_status: '已支付', created_at: '2026-11-19 10:31', source: '自助控制台' },
    { id: 'o_03', order_no: 'AYC202611180007', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: '通用对话大模型 API · 资源包', category: 'AI大模型', billing_mode: '资源包', total_amount: 599, status: '已完成', payment_status: '已支付', created_at: '2026-11-18 15:02', source: '门户下单' },
    { id: 'o_04', order_no: 'AYC202611120014', user_id: 'u_1003', user_name: '李薇', tenant_id: 't_2001', item: '企业知识助手定制开发 · 一期', category: 'AI智能体开发', billing_mode: '项目制', total_amount: 86000, status: '进行中', payment_status: '部分支付', created_at: '2026-11-12 09:41', source: '商务合同' },
    { id: 'o_05', order_no: 'AYC202611080003', user_id: 'u_1004', user_name: '陈昊', tenant_id: 't_2002', item: 'AI文档处理与问答 · 企业开通', category: 'AI智能体开发', track: 'enterprise', billing_mode: '项目制', total_amount: 76800, status: '进行中', payment_status: '已支付', created_at: '2026-11-08 14:18', source: '商务合同' },
    { id: 'o_06', order_no: 'AYC202610290012', user_id: 'u_1005', user_name: '王芳', tenant_id: null, item: '多模态视觉理解服务 · 调用包', category: 'AI大模型', billing_mode: '资源包', total_amount: 1290, status: '已完成', payment_status: '已支付', created_at: '2026-10-29 11:20', source: '门户下单' },
    { id: 'o_07', order_no: 'AYC202610220005', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: '企业智能体方案咨询', category: 'AI智能体开发', billing_mode: '询价', total_amount: 0, status: '待报价', payment_status: '无需支付', created_at: '2026-10-22 08:55', source: '商务咨询' }
  ];
  S.orderItems = [
    { id: 'oi_01', order_id: 'o_02', service_id: 's_05', name: 'GPU 自助容器算力 · RTX PRO 6000', qty: 1, unit_price: 4180 },
    { id: 'oi_02', order_id: 'o_03', service_id: 's_01', name: '通用对话大模型 API · 资源包', qty: 1, unit_price: 599 }
  ];
  S.paymentTransactions = [
    { id: 'p_01', order_no: 'RCH20261205142001', channel: '微信支付', amount: 2000, status: '成功', idempotency_key: 'idem_202612051420', created_at: '2026-12-05 14:20' },
    { id: 'p_02', order_no: 'AYC202611190001', channel: '账户余额', amount: 4180, status: '成功', idempotency_key: 'idem_202611190001', created_at: '2026-11-19 10:31' },
    { id: 'p_03', order_no: 'AYC202611180007', channel: '支付宝', amount: 599, status: '成功', idempotency_key: 'idem_202611180007', created_at: '2026-11-18 15:06' },
    { id: 'p_04', order_no: 'AYC202611120014', channel: '对公转账', amount: 43000, status: '成功', idempotency_key: 'idem_202611120014', created_at: '2026-11-13 10:12' }
  ];

  /* 18 leads */
  S.leads = [
    { id: 'l_01', company: '华筑数字科技有限公司', contact: '李薇', phone: '137****4412', type: 'AI智能体开发', demand: '希望建设企业内部知识助手，并对接现有项目管理系统。', budget: '10—30 万', status: '跟进中', owner: '商务 A', created_at: '2026-11-18' },
    { id: 'l_02', company: '星途文化传媒有限公司', contact: '陈昊', phone: '186****9033', type: 'AI智能体开发', track: 'enterprise', demand: '计划为市场与客服团队开通文档摘要、资料问答与办公写作应用，需要开通方案和报价。', budget: '5—15 万', status: '已转化', owner: '商务 B', created_at: '2026-11-15' },
    { id: 'l_03', company: '蓝海智算研究院', contact: '赵磊', phone: '188****2250', type: 'AI算力', demand: '需要 8 卡 H200 专属集群包季租用，询问 IB 网络与运维保障。', budget: '30 万以上', status: '待联系', owner: '商务 A', created_at: '2026-11-14' },
    { id: 'l_04', company: '个人开发者', contact: '王芳', phone: '135****7781', type: 'AI大模型', demand: '咨询模型 API 计费方式与免费额度。', budget: '1 万以下', status: '已关闭', owner: '商务 B', created_at: '2026-11-10' },
    { id: 'l_05', company: '某工程设计院', contact: '孙先生', phone: '133****5512', type: 'AI智能体开发', demand: '图纸审查辅助智能体，需私有化部署。', budget: '待评估', status: '待联系', owner: '未分配', created_at: '2026-11-09' }
  ];

  /* 19 audit_logs */
  S.auditLogs = [
    { id: 'a_01', time: '2026-12-06 10:15:20', actor: '张启明', module: '容器实例', action: '创建并启动 GPU 实例', target: 'ins-20261206-4090a', ip: '116.22.**.**', result: '成功' },
    { id: 'a_02', time: '2026-12-05 14:20:11', actor: '张启明', module: '费用钱包', action: '微信支付充值 ¥2,000', target: 'RCH20261205142001', ip: '116.22.**.**', result: '成功' },
    { id: 'a_03', time: '2026-12-02 19:22:05', actor: '张启明', module: '镜像中心', action: '从实例保存自定义镜像', target: 'IMGCUST202612020000000000000901', ip: '116.22.**.**', result: '成功' },
    { id: 'a_04', time: '2026-11-19 10:31:10', actor: '张启明', module: '容器实例', action: '创建包月实例 RTX PRO 6000', target: 'ins-20261119-6000m', ip: '116.22.**.**', result: '成功' },
    { id: 'a_05', time: '2026-11-19 09:58:51', actor: '未知', module: '用户认证', action: '连续登录失败 ×5', target: 'username=test', ip: '45.13.**.**', result: '已拦截' }
  ];

  /* 20 webhook_events */
  S.webhookEvents = [
    { id: 'EVT-20261206001', app_id: 'app_gpu', event: 'gpu.instance.started', order_no: 'AYC202612060001', payload: '{"instance":"ins-20261206-4090a","status":"running"}', signature: '已验证', retry: 0, status: '已处理', time: '2026-12-06 10:15:24' },
    { id: 'EVT-20261205002', app_id: 'app_pay', event: 'payment.recharge.succeeded', order_no: 'RCH20261205142001', payload: '{"amount":2000,"channel":"wechat"}', signature: '已验证', retry: 0, status: '已处理', time: '2026-12-05 14:20:13' },
    { id: 'EVT-20261119001', app_id: 'app_gpu', event: 'gpu.order.allocated', order_no: 'AYC202611190001', payload: '{"instance":"ins-20261119-6000m","status":"allocated"}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-19 10:31:15' },
    { id: 'EVT-20261119002', app_id: 'app_applications', event: 'applications.project.updated', order_no: 'AYC202611080003', payload: '{"stage":"试用验收","progress":45}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-19 11:22:40' }
  ];

  /* API 请求日志 */
  S.apiLogs = [
    { id: 'req_a8f21c', time: '2026-12-06 16:41:02', method: 'GET', path: '/api/v2/gpu/nodes', app: 'GPU-RENT', status: 200, latency: '28ms', ip: '116.22.**.**' },
    { id: 'req_b19d04', time: '2026-12-06 10:15:20', method: 'POST', path: '/api/v2/gpu/instances', app: 'GPU-RENT', status: 201, latency: '142ms', ip: '116.22.**.**' },
    { id: 'req_c72e10', time: '2026-12-05 14:20:11', method: 'POST', path: '/api/v1/wallet/recharge', app: 'PAY-GW', status: 200, latency: '86ms', ip: '116.22.**.**' },
    { id: 'req_d04a99', time: '2026-12-02 19:22:05', method: 'POST', path: '/api/v2/gpu/images/snapshot', app: 'GPU-RENT', status: 201, latency: '310ms', ip: '116.22.**.**' }
  ];

  /* 用户消息 */
  S.messages = [
    { id: 'msg_01', user_id: 'u_1001', title: 'GPU 实例已开机运行', body: '实例 rtx4090-comfyui-dev (NVIDIA RTX 4090 × 1) 已启动完成，可直接打开 JupyterLab、ComfyUI 或 Web Terminal。', type: '服务', time: '2026-12-06 10:15', read: false },
    { id: 'msg_02', user_id: 'u_1001', title: '账户充值成功到账', body: '您通过微信支付充值 ¥2,000.00 已到账，当前可用余额 ¥2,500.00，可用于按量、包日、包周及包月算力消费。', type: '订单', time: '2026-12-05 14:20', read: false },
    { id: 'msg_03', user_id: 'u_1001', title: '自定义镜像打包完成', body: '私有镜像「我的微调快照 · Qwen2.5-14B-LoRA-v1」已保存至镜像中心，可一键用于创建新实例。', type: '服务', time: '2026-12-02 19:22', read: true },
    { id: 'msg_04', user_id: 'u_1001', title: '包月实例到期提醒', body: '您的包月实例 pro6000-llm-infer 将于 2026-12-19 到期，已为您开启自动续费提醒。', type: '到期', time: '2026-12-01 09:00', read: true }
  ];

  /* 用户中心：已授权服务 / 项目 */
  S.userServices = [
    { id: 'us_01', user_id: 'u_1001', service_id: 's_05', name: 'GPU 自助容器算力', category: 'AI算力', access_mode: 'SSO', app_id: 'app_gpu', status: '生效中', since: '2026-11-19', expire: '长期有效', key_ref: '—' },
    { id: 'us_02', user_id: 'u_1001', service_id: 's_01', name: '通用对话大模型 API', category: 'AI大模型', access_mode: 'API', app_id: 'app_model', status: '生效中', since: '2026-11-18', expire: '2027-11-18', key_ref: 'sk_**** **** 8f2c' },
    { id: 'us_03', user_id: 'u_1001', service_id: 's_02', name: '多模态视觉理解服务', category: 'AI大模型', access_mode: 'API', app_id: 'app_model', status: '生效中', since: '2026-10-29', expire: '2027-10-29', key_ref: 'sk_**** **** 1a90' },
    { id: 'us_04', user_id: 'u_1001', service_id: 's_11', name: '企业智能体方案咨询', category: 'AI智能体开发', access_mode: 'URL', app_id: 'app_agent', status: '待对接', since: '2026-10-22', expire: '—', key_ref: '—' }
  ];
  S.projects = [
    { id: 'pr_01', user_id: 'u_1001', name: '企业知识助手需求咨询', type: 'AI智能体开发', app_id: 'app_agent', stage: '需求评估', progress: 20, status: '进行中', created_at: '2026-11-16', owner: '商务 A' },
    { id: 'pr_02', user_id: 'u_1001', name: '企业办公 AI 应用开通咨询', type: 'AI智能体开发', track: 'enterprise', app_id: 'app_applications', stage: '方案沟通', progress: 35, status: '进行中', created_at: '2026-11-08', owner: '商务 B' },
    { id: 'pr_03', user_id: 'u_1001', name: 'GPU 季度资源预留', type: 'AI算力', app_id: 'app_gpu', stage: '已归档', progress: 100, status: '已完成', created_at: '2026-09-14', owner: '算力运营' }
  ];

  /* 内容管理 */
  S.contents = [
    { id: 'ct_01', type: 'Banner', title: '智算云创AICloud · 自助 GPU 算力控制台全面升级', position: '首页首屏', status: '已发布', updated_at: '2026-12-06 10:00', operator: '运营编辑' },
    { id: 'ct_02', type: 'Banner', title: 'RTX 4090 低至 ¥2.18/时 · 支持按量/包日/包周/包月', position: '算力市场顶部', status: '已发布', updated_at: '2026-12-05 14:20', operator: '运营编辑' },
    { id: 'ct_03', type: '新闻', title: 'DeepSeek-R1 与 ComfyUI FLUX 一键应用镜像正式上线', position: '镜像中心', status: '已发布', updated_at: '2026-12-01 09:00', operator: '运营编辑' },
    { id: 'ct_04', type: '案例', title: '企业文档问答应用开通案例', position: 'AI企业应用栏目', status: '已发布', updated_at: '2026-11-19 20:11', operator: '运营编辑' }
  ];

  /* 案例 / 合作伙伴 */
  S.cases = [
    { id: 'case_01', category: '智能体开发', title: '工程企业知识助手', desc: '整合制度文档与项目资料，实现自然语言检索与问答。', tag: '知识库 / RAG', theme: 'grad-blue' },
    { id: 'case_02', category: '智能体开发', title: '合同审核流程智能体', desc: '自动提取关键条款并生成风险提示，缩短初审耗时。', tag: '流程自动化', theme: 'grad-violet' },
    { id: 'case_03', category: '智能体开发', title: '客服工单分类助手', desc: '对接工单系统，自动归类与生成回复建议。', tag: '客服 / 分类', theme: 'grad-cyan' },
    { id: 'case_04', category: 'AI智能体开发', track: 'enterprise', title: '客服团队文档问答', desc: '开通企业资料问答应用，按成员权限检索商品说明与标准答复。', tag: '知识问答', theme: 'grad-orange' },
    { id: 'case_05', category: 'AI智能体开发', track: 'enterprise', title: '办公团队纪要与表格整理', desc: '配置会议纪要和表格整理应用，提取待办事项并归集到统一模板。', tag: '办公提效', theme: 'grad-blue' },
    { id: 'case_06', category: '智能体开发', title: '企业私有化智能体部署', desc: '内网隔离部署、权限分级与运维托管一体化交付。', tag: '私有化', theme: 'grad-green' }
  ];
  S.partners = [
    { name: '华东智算中心', type: '算力' }, { name: '西北庆阳集群', type: '算力' },
    { name: '模型供应商 A', type: '模型' }, { name: '模型供应商 B', type: '模型' },
    { name: 'AI应用生态伙伴', type: '技术' }, { name: '系统集成伙伴', type: '技术' }
  ];

  /* 运营统计 */
  S.stats = {
    kpis: [
      { label: '注册用户', value: '1,248', delta: '+12.6%', up: true, foot: '较上月', icon: 'users' },
      { label: '活跃 GPU 实例', value: '312', delta: '+24.8%', up: true, foot: '实时在线', icon: 'cpu' },
      { label: '本月成交额', value: '¥ 86.4万', delta: '+15.2%', up: true, foot: '含充值与包期', icon: 'wallet' },
      { label: '待跟进商机', value: '23', delta: '-4.1%', up: false, foot: '较上月', icon: 'headset' }
    ],
    trend: [
      { m: '7月', a: 55, b: 36 }, { m: '8月', a: 61, b: 41 }, { m: '9月', a: 78, b: 52 },
      { m: '10月', a: 92, b: 63 }, { m: '11月', a: 118, b: 86 }, { m: '12月', a: 142, b: 108 }
    ],
    distribution: [
      { name: 'AI算力', pct: 52, color: '#1b5cff' },
      { name: 'AI大模型', pct: 26, color: '#7c4dff' },
      { name: 'AI智能体开发', pct: 22, color: '#37b6e9' }
    ],
    visits: { pv: '24,810', uv: '8,420', conv: '6.84%', avg: '4分12秒' }
  };

  window.SEED = S;
})();
