/* 智算云创AICloud平台 · 演示数据层
   数据结构对齐《正式建设方案 V1.0》第 6 章首期核心表
   所有数据均为示例数据，仅用于原型演示；生产环境由 PostgreSQL 持久化 */
(function () {
  const S = {};

  S.meta = {
    brand: '智算云创AICloud',
    slogan: 'AI资源与服务综合门户平台',
    version: 'V1.0 原型',
    demo: true,
    notice: '本环境为方案原型演示，服务目录、GPU 状态、订单与接入系统均为示例数据；外部系统未开放接口时不展示实时资源状态。'
  };

  /* 1 users */
  S.users = [
    { id: 'u_1001', username: 'demo', realname: '张启明', phone: '138****6621', email: 'demo@aiyunchuang.example', password_hash: 'demo123456', status: 1, role: '个人用户', tenant_id: null, created_at: '2026-08-12 09:24', last_login: '2026-11-19 21:08' },
    { id: 'u_1002', username: 'admin', realname: '平台管理员', phone: '139****0088', email: 'admin@aiyunchuang.example', password_hash: 'admin123456', status: 1, role: '超级管理员', tenant_id: null, created_at: '2026-07-01 10:00', last_login: '2026-11-19 22:41' },
    { id: 'u_1003', username: 'liwei', realname: '李薇', phone: '137****4412', email: 'liwei@huazhu.example', password_hash: '***', status: 1, role: '企业管理员', tenant_id: 't_2001', created_at: '2026-08-20 14:32', last_login: '2026-11-18 16:20' },
    { id: 'u_1004', username: 'chenhao', realname: '陈昊', phone: '186****9033', email: 'chenhao@xingtu.example', password_hash: '***', status: 1, role: '企业成员', tenant_id: 't_2002', created_at: '2026-09-03 11:05', last_login: '2026-11-17 09:12' },
    { id: 'u_1005', username: 'wangfang', realname: '王芳', phone: '135****7781', email: 'wangfang@example.com', password_hash: '***', status: 1, role: '个人用户', tenant_id: null, created_at: '2026-09-18 19:47', last_login: '2026-11-16 20:33' },
    { id: 'u_1006', username: 'zhaolei', realname: '赵磊', phone: '188****2250', email: 'zhaolei@lanhai.example', password_hash: '***', status: 0, role: '个人用户', tenant_id: null, created_at: '2026-10-06 08:51', last_login: '2026-10-29 13:44' }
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
    { id: 'r_1', code: 'PORTAL_USER', name: '门户注册用户', scope: '前台', users: 1248, desc: '浏览服务目录、提交业务申请、查看自己的订单' },
    { id: 'r_2', code: 'TENANT_ADMIN', name: '企业管理员', scope: '企业', users: 36, desc: '管理企业成员、查看企业订单与服务' },
    { id: 'r_3', code: 'OPS_EDITOR', name: '运营编辑', scope: '后台', users: 4, desc: '内容、服务目录、案例与 Banner 维护' },
    { id: 'r_4', code: 'OPS_ADMIN', name: '运营管理员', scope: '后台', users: 2, desc: '用户、订单、客户、接入配置管理' },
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
    { id: 'c_02', name: 'AI算力', code: 'GPU', icon: 'cpu', desc: 'GPU 产品、配置、可租状态与租赁申请' },
    { id: 'c_01', name: 'AI大模型', code: 'LLM', icon: 'cube', desc: '大模型目录、能力说明、计费与访问入口' },
    { id: 'c_03', name: 'AI智能体开发', code: 'AGENT', icon: 'bot', desc: '智能体定制开发、企业应用开通与部署支持' }
  ];

  /* 8 service_catalog */
  S.serviceCatalog = [
    { id: 's_01', category_id: 'c_01', name: '通用对话大模型 API', description: '面向问答、写作、摘要与知识助手场景的通用对话模型服务，按调用量计费。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.012 / 千 tokens 起', status: 1, hot: true, tags: ['文本生成', '对话'], created_at: '2026-08-01' },
    { id: 's_02', category_id: 'c_01', name: '多模态视觉理解服务', description: '图像识别、文档解析、图表理解与视觉问答，支持图片与文件输入。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.03 / 次 起', status: 1, tags: ['视觉', 'OCR'], created_at: '2026-08-01' },
    { id: 's_03', category_id: 'c_01', name: '代码生成与研发辅助', description: '代码补全、单测生成、代码审查与研发知识问答，支持 IDE 插件接入。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '按量', price: '¥0.018 / 千 tokens 起', status: 1, tags: ['代码', '研发'], created_at: '2026-08-06' },
    { id: 's_04', category_id: 'c_01', name: '向量化与检索增强服务', description: '文本向量化、知识库构建与 RAG 检索接口，供企业知识助手调用。', service_type: 'MODEL_API', integration_app_id: 'app_model', access_mode: 'API', price_mode: '询价', price: '按项目报价', status: 1, tags: ['RAG', '知识库'], created_at: '2026-08-11' },
    { id: 's_05', category_id: 'c_02', name: 'GPU 按需算力租赁', description: '按小时 / 月 / 年租用 GPU 实例，适用于模型推理、微调与渲染任务。', service_type: 'GPU_RENT', integration_app_id: 'app_gpu', access_mode: 'SSO', price_mode: '固定', price: '¥6.8 / 卡时 起', status: 1, hot: true, tags: ['按量', '弹性'], created_at: '2026-08-02' },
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

  /* 17 gpu_products */
  S.gpuProducts = [
    { id: 'g_01', name: 'NVIDIA RTX PRO 6000', vram: '96GB', gpu_count: 1, cpu: '16 vCPU', memory: '64GB', storage: '1TB NVMe', bandwidth: '25Gbps', price_hour: 8.8, price_month: 4280, stock: 6, rent_status: '可租', status: 1, tag: '推理 / 微调' },
    { id: 'g_02', name: 'NVIDIA H100 80GB SXM', vram: '80GB', gpu_count: 1, cpu: '24 vCPU', memory: '128GB', storage: '2TB NVMe', bandwidth: '100Gbps', price_hour: 18.6, price_month: 9600, stock: 2, rent_status: '可租', status: 1, tag: '大模型训练' },
    { id: 'g_03', name: 'NVIDIA A100 80GB', vram: '80GB', gpu_count: 1, cpu: '20 vCPU', memory: '96GB', storage: '1.5TB NVMe', bandwidth: '50Gbps', price_hour: 12.4, price_month: 6480, stock: 4, rent_status: '可租', status: 1, tag: '训练 / 推理' },
    { id: 'g_04', name: 'NVIDIA RTX 4090 × 4', vram: '24GB × 4', gpu_count: 4, cpu: '32 vCPU', memory: '128GB', storage: '2TB NVMe', bandwidth: '25Gbps', price_hour: 15.2, price_month: 7880, stock: 3, rent_status: '可租', status: 1, tag: '多卡并行' },
    { id: 'g_05', name: 'NVIDIA L40S', vram: '48GB', gpu_count: 1, cpu: '16 vCPU', memory: '64GB', storage: '1TB NVMe', bandwidth: '25Gbps', price_hour: 6.8, price_month: 3380, stock: 9, rent_status: '可租', status: 1, tag: '高性价比推理' },
    { id: 'g_06', name: 'NVIDIA H200 141GB', vram: '141GB', gpu_count: 1, cpu: '28 vCPU', memory: '160GB', storage: '3TB NVMe', bandwidth: '100Gbps', price_hour: 24.0, price_month: 12800, stock: 0, rent_status: '需预约', status: 1, tag: '超大显存' }
  ];

  /* 10 integration_apps —— 字段对齐方案 4.5 */
  S.integrationApps = [
    { id: 'app_model', app_code: 'MODEL-SVC', app_name: 'AI 大模型服务系统', category: 'AI大模型', owner: '模型服务团队', tech_contact: '王工 / wang@example.com', domain: 'model.example.com', base_url: 'https://api.model.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 客户端凭证', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-model', sso_callback: 'https://www.example.com/api/v1/sso/callback/model', webhook: 'https://www.example.com/api/v1/webhooks/model', secret_ref: 'KMS://aiyc/prod/model-svc', id_rule: '门户 user.id → external_user_id', health_url: '/healthz', health_status: 'healthy', enabled: true, version: '1.2.0', maintain_until: '2027-06-30', mode: 'REST API + OIDC' },
    { id: 'app_gpu', app_code: 'GPU-RENT', app_name: 'GPU 算力租赁系统', category: 'AI算力', owner: '算力运营团队', tech_contact: '刘工 / liu@example.com', domain: 'gpu.example.com', base_url: 'https://api.gpu.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 + 请求签名', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-gpu', sso_callback: 'https://www.example.com/api/v1/sso/callback/gpu', webhook: 'https://www.example.com/api/v1/webhooks/gpu', secret_ref: 'KMS://aiyc/prod/gpu-rent', id_rule: '门户 user.id → gpu_user_id', health_url: '/api/health', health_status: 'healthy', enabled: true, version: '2.0.1', maintain_until: '2027-12-31', mode: 'REST API + SSO' },
    { id: 'app_agent', app_code: 'AGENT-PRJ', app_name: '智能体项目业务系统', category: 'AI智能体开发', owner: '项目交付团队', tech_contact: '陈工 / chen@example.com', domain: 'agent.example.com', base_url: '', api_version: '—', auth_type: '独立账户', sso_issuer: '', sso_client: '', sso_callback: '', webhook: '', secret_ref: '不保存', id_rule: '暂未建立映射', health_url: '', health_status: 'degraded', enabled: true, version: '—', maintain_until: '待评估', mode: '安全网页跳转' },
    { id: 'app_applications', app_code: 'APPLICATIONS-SVC', app_name: 'AI企业应用系统', category: 'AI智能体开发', track: 'enterprise', owner: '应用交付团队', tech_contact: '周工 / zhou@example.com', domain: 'applications.example.com', base_url: 'https://api.applications.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 客户端凭证', sso_issuer: 'https://auth.example.com', sso_client: 'aiyc-applications', sso_callback: 'https://www.example.com/api/v1/sso/callback/applications', webhook: 'https://www.example.com/api/v1/webhooks/applications', secret_ref: 'KMS://aiyc/prod/applications-svc', id_rule: '门户 user.id → applications_user_id', health_url: '/health', health_status: 'healthy', enabled: true, version: '0.9.3', maintain_until: '2027-03-31', mode: 'REST API + Webhook' },
    { id: 'app_pay', app_code: 'PAY-GW', app_name: '支付网关（预留）', category: '基础能力', owner: '平台研发', tech_contact: '待指定', domain: 'pay.example.com', base_url: 'https://api.pay.example.com', api_version: 'v1', auth_type: 'OAuth 2.0 + 签名', sso_issuer: '', sso_client: '', sso_callback: '', webhook: 'https://www.example.com/api/v1/webhooks/pay', secret_ref: 'KMS://aiyc/prod/pay-gw', id_rule: '订单号幂等键', health_url: '/healthz', health_status: 'down', enabled: false, version: '0.1.0', maintain_until: '待评估', mode: 'REST API + Webhook' }
  ];

  /* 11 integration_credentials —— 仅保存引用，不保存明文 */
  S.integrationCredentials = [
    { id: 'cr_01', app_id: 'app_model', type: 'client_secret', ref: 'KMS://aiyc/prod/model-svc#client_secret', scope: 'model:read model:invoke', rotated_at: '2026-10-15', status: '有效' },
    { id: 'cr_02', app_id: 'app_gpu', type: 'client_secret + 签名密钥', ref: 'KMS://aiyc/prod/gpu-rent#bundle', scope: 'gpu:order gpu:query', rotated_at: '2026-11-02', status: '有效' },
    { id: 'cr_03', app_id: 'app_applications', type: 'client_secret', ref: 'KMS://aiyc/prod/applications-svc#client_secret', scope: 'applications:use applications:callback', rotated_at: '2026-09-28', status: '即将轮换' },
    { id: 'cr_04', app_id: 'app_pay', type: 'API Key', ref: 'KMS://aiyc/prod/pay-gw#api_key', scope: 'payment:create payment:refund', rotated_at: '—', status: '未启用' }
  ];

  /* 12 external_id_map —— 方案 4.6 示例 */
  S.externalIdMap = [
    { id: 'map_01', user_id: 'u_1001', user_name: '张启明', app_id: 'app_gpu', app_name: 'GPU 算力租赁系统', external_id: 'gpu_user_001', status: '已映射', created_at: '2026-08-14' },
    { id: 'map_02', user_id: 'u_1001', user_name: '张启明', app_id: 'app_agent', app_name: '智能体项目业务系统', external_id: 'agent_user_009', status: '已映射', created_at: '2026-08-22' },
    { id: 'map_03', user_id: 'u_1001', user_name: '张启明', app_id: 'app_applications', app_name: 'AI企业应用系统', external_id: 'applications_user_005', status: '已映射', created_at: '2026-09-05' },
    { id: 'map_04', user_id: 'u_1003', user_name: '李薇', app_id: 'app_model', app_name: 'AI 大模型服务系统', external_id: 'model_user_102', status: '已映射', created_at: '2026-08-25' },
    { id: 'map_05', user_id: 'u_1004', user_name: '陈昊', app_id: 'app_gpu', app_name: 'GPU 算力租赁系统', external_id: 'gpu_user_088', status: '已映射', created_at: '2026-09-10' }
  ];

  /* 13 sso_clients */
  S.ssoClients = [
    { id: 'sso_01', client_id: 'aiyc-model', app_id: 'app_model', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://model.example.com/oidc/callback', scope: 'openid profile email', token_ttl: '5 分钟（授权码）', status: '启用' },
    { id: 'sso_02', client_id: 'aiyc-gpu', app_id: 'app_gpu', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://gpu.example.com/oidc/callback', scope: 'openid profile', token_ttl: '5 分钟（授权码）', status: '启用' },
    { id: 'sso_03', client_id: 'aiyc-applications', app_id: 'app_applications', issuer: 'https://auth.example.com', grant: '授权码 + PKCE', redirect: 'https://applications.example.com/oidc/callback', scope: 'openid profile', token_ttl: '5 分钟（授权码）', status: '启用' }
  ];

  /* 14 orders / 15 order_items / 16 payment_transactions */
  S.orders = [
    { id: 'o_01', order_no: 'AYC202611190001', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: 'GPU 按需算力租赁 · RTX PRO 6000 × 1', category: 'AI算力', total_amount: 4280, status: '已确认', payment_status: '已支付', created_at: '2026-11-19 10:24', source: '门户申请' },
    { id: 'o_02', order_no: 'AYC202611180007', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: '通用对话大模型 API · 资源包', category: 'AI大模型', total_amount: 599, status: '已完成', payment_status: '已支付', created_at: '2026-11-18 15:02', source: '门户下单' },
    { id: 'o_03', order_no: 'AYC202611120014', user_id: 'u_1003', user_name: '李薇', tenant_id: 't_2001', item: '企业知识助手定制开发 · 一期', category: 'AI智能体开发', total_amount: 86000, status: '进行中', payment_status: '部分支付', created_at: '2026-11-12 09:41', source: '商务合同' },
    { id: 'o_04', order_no: 'AYC202611080003', user_id: 'u_1004', user_name: '陈昊', tenant_id: 't_2002', item: 'AI文档处理与问答 · 企业开通', category: 'AI智能体开发', track: 'enterprise', total_amount: 76800, status: '进行中', payment_status: '已支付', created_at: '2026-11-08 14:18', source: '商务合同' },
    { id: 'o_05', order_no: 'AYC202611050009', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: 'GPU 按需算力租赁 · L40S × 1', category: 'AI算力', total_amount: 3380, status: '待审核', payment_status: '待支付', created_at: '2026-11-05 17:36', source: '门户申请' },
    { id: 'o_06', order_no: 'AYC202610290012', user_id: 'u_1005', user_name: '王芳', tenant_id: null, item: '多模态视觉理解服务 · 调用包', category: 'AI大模型', total_amount: 1290, status: '已完成', payment_status: '已支付', created_at: '2026-10-29 11:20', source: '门户下单' },
    { id: 'o_07', order_no: 'AYC202610220005', user_id: 'u_1001', user_name: '张启明', tenant_id: null, item: '企业智能体方案咨询', category: 'AI智能体开发', total_amount: 0, status: '待报价', payment_status: '无需支付', created_at: '2026-10-22 08:55', source: '商务咨询' },
    { id: 'o_08', order_no: 'AYC202610110018', user_id: 'u_1006', user_name: '赵磊', tenant_id: 't_2003', item: '专属算力资源池 · 季度', category: 'AI算力', total_amount: 128000, status: '已取消', payment_status: '已退款', created_at: '2026-10-11 16:03', source: '商务合同' }
  ];
  S.orderItems = [
    { id: 'oi_01', order_id: 'o_01', service_id: 's_05', name: 'GPU 按需算力租赁 · RTX PRO 6000', qty: 1, unit_price: 4280 },
    { id: 'oi_02', order_id: 'o_02', service_id: 's_01', name: '通用对话大模型 API · 资源包', qty: 1, unit_price: 599 }
  ];
  S.paymentTransactions = [
    { id: 'p_01', order_no: 'AYC202611190001', channel: '在线支付（示例）', amount: 4280, status: '成功', idempotency_key: 'idem_202611190001', created_at: '2026-11-19 10:31' },
    { id: 'p_02', order_no: 'AYC202611180007', channel: '在线支付（示例）', amount: 599, status: '成功', idempotency_key: 'idem_202611180007', created_at: '2026-11-18 15:06' },
    { id: 'p_03', order_no: 'AYC202611120014', channel: '对公转账', amount: 43000, status: '成功', idempotency_key: 'idem_202611120014', created_at: '2026-11-13 10:12' },
    { id: 'p_04', order_no: 'AYC202610110018', channel: '对公转账', amount: -128000, status: '已退款', idempotency_key: 'refund_202610110018', created_at: '2026-10-30 09:22' }
  ];

  /* 18 leads */
  S.leads = [
    { id: 'l_01', company: '华筑数字科技有限公司', contact: '李薇', phone: '137****4412', type: 'AI智能体开发', demand: '希望建设企业内部知识助手，并对接现有项目管理系统。', budget: '10—30 万', status: '跟进中', owner: '商务 A', created_at: '2026-11-18' },
    { id: 'l_02', company: '星途文化传媒有限公司', contact: '陈昊', phone: '186****9033', type: 'AI智能体开发', track: 'enterprise', demand: '计划为市场与客服团队开通文档摘要、资料问答与办公写作应用，需要开通方案和报价。', budget: '5—15 万', status: '已转化', owner: '商务 B', created_at: '2026-11-15' },
    { id: 'l_03', company: '蓝海智算研究院', contact: '赵磊', phone: '188****2250', type: 'AI算力', demand: '需要 4 卡 H100 连续租用 3 个月，询问网络与运维保障。', budget: '30 万以上', status: '待联系', owner: '商务 A', created_at: '2026-11-14' },
    { id: 'l_04', company: '个人开发者', contact: '王芳', phone: '135****7781', type: 'AI大模型', demand: '咨询模型 API 计费方式与免费额度。', budget: '1 万以下', status: '已关闭', owner: '商务 B', created_at: '2026-11-10' },
    { id: 'l_05', company: '某工程设计院', contact: '孙先生', phone: '133****5512', type: 'AI智能体开发', demand: '图纸审查辅助智能体，需私有化部署。', budget: '待评估', status: '待联系', owner: '未分配', created_at: '2026-11-09' },
    { id: 'l_06', company: '某职业技术学院', contact: '周老师', phone: '139****8840', type: 'AI算力', demand: 'AI 实训平台建设咨询，含算力资源与课程资源。', budget: '10—30 万', status: '跟进中', owner: '商务 A', created_at: '2026-11-06' }
  ];

  /* 19 audit_logs */
  S.auditLogs = [
    { id: 'a_01', time: '2026-11-19 22:41:08', actor: '平台管理员', module: '外部接入管理', action: '停用外部系统', target: 'PAY-GW', ip: '10.20.3.11', result: '成功' },
    { id: 'a_02', time: '2026-11-19 21:08:22', actor: '张启明', module: '用户认证', action: '登录成功', target: 'u_1001', ip: '116.22.**.**', result: '成功' },
    { id: 'a_03', time: '2026-11-19 18:32:44', actor: '运营编辑', module: '内容管理', action: '更新首页 Banner', target: 'banner_hero', ip: '10.20.3.18', result: '成功' },
    { id: 'a_04', time: '2026-11-19 16:05:19', actor: '运营管理员', module: '产品/服务管理', action: '服务下架', target: 's_13 语音合成与识别服务', ip: '10.20.3.15', result: '成功' },
    { id: 'a_05', time: '2026-11-19 14:47:03', actor: '系统', module: 'Webhook', action: '接收 GPU 订单状态回调', target: 'EVT-20261119001', ip: 'api.gpu.example.com', result: '成功' },
    { id: 'a_06', time: '2026-11-19 11:12:37', actor: '运营管理员', module: '订单管理', action: '审核通过租赁申请', target: 'AYC202611190001', ip: '10.20.3.15', result: '成功' },
    { id: 'a_07', time: '2026-11-19 09:58:51', actor: '未知', module: '用户认证', action: '连续登录失败 ×5', target: 'username=test', ip: '45.13.**.**', result: '已拦截' },
    { id: 'a_08', time: '2026-11-18 20:14:09', actor: '平台管理员', module: '密钥管理', action: '轮换凭证引用', target: 'KMS://aiyc/prod/gpu-rent', ip: '10.20.3.11', result: '成功' },
    { id: 'a_09', time: '2026-11-18 15:02:10', actor: '张启明', module: '订单', action: '创建订单', target: 'AYC202611180007', ip: '116.22.**.**', result: '成功' },
    { id: 'a_10', time: '2026-11-18 10:36:28', actor: '运营管理员', module: '客户管理', action: '分配商机跟进人', target: 'l_06', ip: '10.20.3.15', result: '成功' }
  ];

  /* 20 webhook_events */
  S.webhookEvents = [
    { id: 'EVT-20261119001', app_id: 'app_gpu', event: 'gpu.order.allocated', order_no: 'AYC202611190001', payload: '{"instance":"gpu-ins-8821","status":"allocated"}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-19 14:47:03' },
    { id: 'EVT-20261119002', app_id: 'app_applications', event: 'applications.project.updated', order_no: 'AYC202611080003', payload: '{"stage":"试用验收","progress":45}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-19 11:22:40' },
    { id: 'EVT-20261118003', app_id: 'app_model', event: 'model.quota.warning', order_no: 'AYC202611180007', payload: '{"usage_pct":82}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-18 19:06:12' },
    { id: 'EVT-20261118004', app_id: 'app_gpu', event: 'gpu.order.rejected', order_no: 'AYC202611050009', payload: '{"reason":"库存待补充"}', signature: '已验证', retry: 1, status: '已处理', time: '2026-11-18 09:15:33' },
    { id: 'EVT-20261117005', app_id: 'app_applications', event: 'applications.project.delivered', order_no: '—', payload: '{"applications":3}', signature: '签名不匹配', retry: 3, status: '已丢弃', time: '2026-11-17 16:41:02' },
    { id: 'EVT-20261116006', app_id: 'app_model', event: 'model.usage.daily', order_no: '—', payload: '{"calls":18240}', signature: '已验证', retry: 0, status: '已处理', time: '2026-11-16 02:00:18' },
    { id: 'EVT-20261115007', app_id: 'app_gpu', event: 'gpu.resource.released', order_no: 'AYC202610110018', payload: '{"instance":"gpu-ins-7710"}', signature: '已验证', retry: 0, status: '待重试', time: '2026-11-15 23:12:09' }
  ];

  /* API 请求日志（方案 4.4 X-Request-ID / 限流） */
  S.apiLogs = [
    { id: 'req_a8f21c', time: '2026-11-19 22:41:02', method: 'GET', path: '/api/v1/services', app: 'PORTAL', status: 200, latency: '42ms', ip: '116.22.**.**' },
    { id: 'req_b19d04', time: '2026-11-19 22:40:51', method: 'POST', path: '/api/v1/orders', app: 'PORTAL', status: 201, latency: '128ms', ip: '116.22.**.**' },
    { id: 'req_c72e10', time: '2026-11-19 22:40:33', method: 'GET', path: '/api/v1/models', app: 'MODEL-SVC', status: 200, latency: '86ms', ip: '10.20.3.2' },
    { id: 'req_d04a99', time: '2026-11-19 22:39:18', method: 'POST', path: '/api/v1/webhooks/gpu', app: 'GPU-RENT', status: 200, latency: '31ms', ip: '10.20.3.7' },
    { id: 'req_e55b31', time: '2026-11-19 22:38:47', method: 'GET', path: '/api/v1/sso/authorize', app: 'PORTAL', status: 302, latency: '18ms', ip: '116.22.**.**' },
    { id: 'req_f31c77', time: '2026-11-19 22:37:02', method: 'POST', path: '/api/v1/leads', app: 'PORTAL', status: 429, latency: '3ms', ip: '203.11.**.**' },
    { id: 'req_08ab42', time: '2026-11-19 22:36:29', method: 'GET', path: '/api/v1/user/services', app: 'PORTAL', status: 401, latency: '5ms', ip: '45.13.**.**' },
    { id: 'req_19cd65', time: '2026-11-19 22:35:11', method: 'GET', path: '/api/v1/integrations', app: 'ADMIN', status: 200, latency: '24ms', ip: '10.20.3.11' }
  ];

  /* 用户消息 */
  S.messages = [
    { id: 'msg_01', user_id: 'u_1001', title: 'GPU 租赁申请已通过审核', body: '您提交的 RTX PRO 6000 租赁申请已确认，可通过单点登录进入算力管理系统查看实例。', type: '订单', time: '2026-11-19 11:12', read: false },
    { id: 'msg_02', user_id: 'u_1001', title: '模型服务资源包已生效', body: '通用对话大模型 API 资源包已到账，可在「我的大模型服务」查看访问入口。', type: '服务', time: '2026-11-18 15:10', read: false },
    { id: 'msg_03', user_id: 'u_1001', title: '服务即将到期提醒', body: '您的 L40S 算力租期将于 2026-12-05 到期，如需续租请提前提交申请。', type: '到期', time: '2026-11-17 09:00', read: false },
    { id: 'msg_04', user_id: 'u_1001', title: '商务咨询已受理', body: '企业智能体方案咨询需求已分配商务对接人，预计 1 个工作日内联系您。', type: '系统', time: '2026-10-22 09:02', read: true },
    { id: 'msg_05', user_id: 'u_1001', title: '欢迎使用 智算云创AICloud', body: '您的账户已注册成功，可浏览服务目录并提交业务申请。', type: '系统', time: '2026-08-12 09:25', read: true }
  ];

  /* 用户中心：已授权服务 / 项目 */
  S.userServices = [
    { id: 'us_01', user_id: 'u_1001', service_id: 's_01', name: '通用对话大模型 API', category: 'AI大模型', access_mode: 'API', app_id: 'app_model', status: '生效中', since: '2026-11-18', expire: '2027-11-18', key_ref: 'sk_**** **** 8f2c' },
    { id: 'us_02', user_id: 'u_1001', service_id: 's_02', name: '多模态视觉理解服务', category: 'AI大模型', access_mode: 'API', app_id: 'app_model', status: '生效中', since: '2026-10-29', expire: '2027-10-29', key_ref: 'sk_**** **** 1a90' },
    { id: 'us_03', user_id: 'u_1001', service_id: 's_05', name: 'GPU 按需算力租赁', category: 'AI算力', access_mode: 'SSO', app_id: 'app_gpu', status: '生效中', since: '2026-11-19', expire: '2026-12-19', key_ref: '—' },
    { id: 'us_04', user_id: 'u_1001', service_id: 's_11', name: '企业智能体方案咨询', category: 'AI智能体开发', access_mode: 'URL', app_id: 'app_agent', status: '待对接', since: '2026-10-22', expire: '—', key_ref: '—' }
  ];
  S.projects = [
    { id: 'pr_01', user_id: 'u_1001', name: '企业知识助手需求咨询', type: 'AI智能体开发', app_id: 'app_agent', stage: '需求评估', progress: 20, status: '进行中', created_at: '2026-11-16', owner: '商务 A' },
    { id: 'pr_02', user_id: 'u_1001', name: '企业办公 AI 应用开通咨询', type: 'AI智能体开发', track: 'enterprise', app_id: 'app_applications', stage: '方案沟通', progress: 35, status: '进行中', created_at: '2026-11-08', owner: '商务 B' },
    { id: 'pr_03', user_id: 'u_1001', name: 'GPU 季度资源预留', type: 'AI算力', app_id: 'app_gpu', stage: '已归档', progress: 100, status: '已完成', created_at: '2026-09-14', owner: '算力运营' }
  ];

  /* 内容管理 */
  S.contents = [
    { id: 'ct_01', type: 'Banner', title: '智算云创AICloud · 一个入口连接全部 AI 服务', position: '首页首屏', status: '已发布', updated_at: '2026-11-19 18:32', operator: '运营编辑' },
    { id: 'ct_02', type: 'Banner', title: 'GPU 算力资源上新 · 支持按小时租用', position: '首页算力区', status: '已发布', updated_at: '2026-11-15 10:20', operator: '运营编辑' },
    { id: 'ct_03', type: '新闻', title: '智算云创AICloud门户建设方案 V1.0 正式立项', position: '关于我们', status: '已发布', updated_at: '2026-11-12 09:00', operator: '运营编辑' },
    { id: 'ct_04', type: '案例', title: '某企业知识助手落地实践', position: '智能体开发栏目', status: '已发布', updated_at: '2026-11-08 14:40', operator: '运营编辑' },
    { id: 'ct_05', type: '案例', title: '企业文档问答应用开通案例', position: 'AI企业应用栏目', status: '草稿', updated_at: '2026-11-19 20:11', operator: '运营编辑' },
    { id: 'ct_06', type: '页面', title: '用户协议 / 隐私政策', position: '页脚', status: '待审核', updated_at: '2026-11-17 16:05', operator: '法务（待确认）' }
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
    { name: '模型供应商 A', type: '模型' }, { name: '模型供应商 B', type: '模型' },
    { name: '华东算力中心', type: '算力' }, { name: 'GPU 资源合作方', type: '算力' },
    { name: 'AI应用生态伙伴', type: '技术' }, { name: '系统集成伙伴', type: '技术' }
  ];

  /* 运营统计（方案 3.4 运营看板） */
  S.stats = {
    kpis: [
      { label: '注册用户', value: '1,248', delta: '+12.6%', up: true, foot: '较上月', icon: 'users' },
      { label: '本月订单', value: '186', delta: '+8.3%', up: true, foot: '较上月', icon: 'receipt' },
      { label: '本月成交额', value: '¥ 86.4万', delta: '+15.2%', up: true, foot: '较上月', icon: 'wallet' },
      { label: '待跟进商机', value: '23', delta: '-4.1%', up: false, foot: '较上月', icon: 'headset' }
    ],
    trend: [
      { m: '6月', a: 42, b: 28 }, { m: '7月', a: 55, b: 36 }, { m: '8月', a: 61, b: 41 },
      { m: '9月', a: 78, b: 52 }, { m: '10月', a: 92, b: 63 }, { m: '11月', a: 118, b: 86 }
    ],
    distribution: [
      { name: 'AI大模型', pct: 28, color: '#7c4dff' },
      { name: 'AI算力', pct: 42, color: '#1b5cff' },
      { name: 'AI智能体开发', pct: 30, color: '#37b6e9' }
    ],
    visits: { pv: '18,642', uv: '6,318', conv: '3.24%', avg: '2分18秒' }
  };

  window.SEED = S;
})();
