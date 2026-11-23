const academicSource = 'Vaswani et al., 2017 · Attention Is All You Need · arXiv:1706.03762 · §3–6';
export const academic = {
  title: 'Attention Is All You Need',
  theme: 'academic',
  slides: [
    {
      kind: 'cover',
      title: 'Attention Is\nAll You Need',
      subtitle: '从顺序计算到全局交互\nTransformer 论文组会 · 2017 原始架构',
      source: academicSource,
      notes: '本报告介绍原论文的机制与翻译结果，结果不是本项目重新训练所得。',
    },
    {
      kind: 'agenda',
      title: '一条主线：如何让序列建模并行起来',
      items: [
        '问题：循环结构限制训练并行',
        '方法：注意力、前馈网络与位置编码',
        '证据：机器翻译结果与复杂度分析',
        '讨论：自注意力的代价与适用边界',
      ],
      source: academicSource,
    },
    {
      kind: 'compare',
      title: '自注意力缩短位置间的信息传递路径',
      left: {
        heading: '循环网络',
        items: [
          '按时间步递推，训练依赖前一步',
          '远距离位置需要多次状态传递',
          '顺序操作数随序列长度增长',
        ],
      },
      right: {
        heading: '自注意力',
        items: [
          '同层所有位置可并行计算',
          '任意两位置在一层内直接交互',
          '全局注意力的矩阵代价为平方级',
        ],
      },
      source: '原论文 Table 1；比较全局 self-attention 与 recurrent 层',
    },
    {
      kind: 'process',
      title: '编码器把词序列变为上下文化表示',
      steps: [
        { title: '输入表示', text: '词嵌入叠加\n位置编码', icon: 'type' },
        { title: '多头注意力', text: 'Q、K、V 投影\n并行关注关系', icon: 'network' },
        { title: '残差与归一化', text: '子层输出相加\nLayerNorm', icon: 'layers' },
        { title: '前馈网络', text: '逐位置非线性\n再接残差归一化', icon: 'workflow' },
      ],
      source: '按原论文 Figure 1、§3 自绘的编码器子层流程；编码器共 N=6 层',
      speakerPoints:
        '指出解码器额外包含带掩码的自注意力和编码器-解码器注意力。流程图没有展示完整解码器。',
    },
    {
      kind: 'quote',
      title: '缩放点积注意力：相似度决定信息加权',
      quote: 'Attention(Q, K, V)\n= softmax(QKᵀ / √dₖ)V',
      attribution: 'Q 是查询，K 是键，V 是值；缩放项缓解大维度点积过大。',
      source: '原论文 §3.2.1，Equation (1)',
      notes: '先算 QK 转置得到匹配分数；除以根号 dk；按行 softmax；最后对 V 加权。',
    },
    {
      kind: 'table',
      title: '原论文的单模型翻译结果',
      columns: ['模型', 'WMT14 英→德 BLEU', 'WMT14 英→法 BLEU'],
      rows: [
        ['Transformer base', '27.3', '38.1'],
        ['Transformer big', '28.4', '41.8'],
      ],
      source: '原论文 Table 2；数值为论文报告值，不是本仓库复现实验',
    },
    {
      kind: 'stat',
      title: '结构与训练规模：读结果时保留实验条件',
      stats: [
        { value: '6 层', label: '编码器与解码器', detail: 'base 配置', icon: 'layers' },
        { value: '8 头', label: '并行注意力', detail: 'base 配置', icon: 'network' },
        { value: '512', label: '表示维度', detail: 'base 配置', icon: 'ruler' },
      ],
      source: '原论文 §3.1–3.2；base 超参数',
    },
    {
      kind: 'summary',
      title: '结论：全局交互与并行性共同改变序列建模',
      items: [
        '注意力计算跨位置关系，前馈层处理逐位置变换',
        '位置编码补充次序信息，多头提供不同投影子空间',
        '长序列仍要承担全局注意力的平方计算与存储代价',
      ],
      source: '原论文 §3–4、§7；组会归纳',
      speakerPoints: '讨论后续长序列方法时，区分工程优化与改变注意力结构。',
    },
    {
      kind: 'ending',
      title: '讨论：位置关系\n从哪里进入模型？',
      subtitle: '回到位置编码、掩码和 Q/K 投影\n用具体算例检验理解',
      source: academicSource,
    },
  ],
};
export const business = {
  title: '青禾茶事 2026 Q3 经营复盘',
  theme: 'business',
  slides: [
    {
      kind: 'cover',
      title: '青禾茶事\n季度经营复盘',
      subtitle: '2026 Q3 · 提升同店质量，控制扩张节奏\n虚构奶茶连锁品牌 · 演示数据',
      source: '全部经营数据为虚构示例，单位与口径见各页',
    },
    {
      kind: 'stat',
      title: '收入稳步增长，利润率修复仍是重点',
      stats: [
        {
          value: '1,350',
          label: '季度营收 / 万元',
          detail: '较 Q2 增长 12.5%',
          icon: 'trending-up',
        },
        { value: '42', label: '期末门店 / 家', detail: '本季净增 4 家', icon: 'store' },
        { value: '14.2%', label: '经营利润率', detail: '较 Q2 提升 1.8pp', icon: 'target' },
      ],
      source: '虚构示例 · 管理报表；营收不含税，利润率按经营利润/营收',
    },
    {
      kind: 'chart',
      title: '季度收入上升，利润率同步改善',
      chartType: 'combo',
      categories: ['Q1', 'Q2', 'Q3'],
      series: [
        { name: '营收 / 万元', values: [1080, 1200, 1350], type: 'bar' },
        { name: '经营利润率 / %', values: [11.5, 12.4, 14.2], type: 'line' },
      ],
      unit: '万元',
      lineUnit: '%',
      source: '虚构示例 · 2026 Q1–Q3 管理报表；柱看左轴，线看右轴',
    },
    {
      kind: 'table',
      title: '三类门店中，社区店贡献最稳定',
      columns: ['店型', '门店 / 家', 'Q3 营收 / 万元', '经营利润率'],
      rows: [
        ['社区店', '24', '720', '16.0%'],
        ['商场店', '12', '450', '13.0%'],
        ['校园店', '6', '180', '10.0%'],
      ],
      source: '虚构示例 · 按期末店型归集；营收合计 1,350 万元',
    },
    {
      kind: 'compare',
      title: '从开店数量转向成熟门店的复购',
      left: {
        heading: '本季有效动作',
        items: ['社区店午后套餐拉动连带购买', '会员积分到期提醒提升复购', '统一备料表降低高峰缺货'],
      },
      right: {
        heading: '需要解决的问题',
        items: ['校园店淡旺季波动明显', '新品备货预测偏高', '商场店人工排班不够灵活'],
      },
      source: '虚构示例 · 季度经营复盘纪要',
    },
    {
      kind: 'process',
      title: '四季度先做三件事，周周跟踪',
      steps: [
        { title: '首周诊断', text: '逐店检查\n客流与损耗', icon: 'search' },
        { title: '小范围试点', text: '6 家社区店\n测试会员套餐', icon: 'flask-conical' },
        { title: '月末复盘', text: '按毛利与复购\n决定是否扩围', icon: 'chart-column' },
      ],
      source: '虚构示例 · 四季度经营计划',
    },
    {
      kind: 'summary',
      title: '行动项：把增长转换为可持续利润',
      items: ['优先改善成熟门店，新增门店按回本测算审批', '统一以复购率、损耗率和经营利润率复盘'],
      actions: [
        { task: '会员套餐试点', owner: '运营组', due: '10 月 31 日' },
        { task: '备料预测修订', owner: '供应链组', due: '10 月 15 日' },
      ],
      source: '虚构示例 · 责任与日期均为演示内容',
    },
    {
      kind: 'ending',
      title: '把每一家店\n经营得更扎实',
      subtitle: '四季度目标：提复购、降损耗、稳利润\n青禾茶事 · 经营管理组',
      source: '虚构品牌与经营示例',
    },
  ],
};
export const classroom = {
  title: '初中物理：浮力',
  theme: 'classroom',
  slides: [
    {
      kind: 'cover',
      title: '浮力\n为什么物体会浮起来？',
      subtitle: '初中物理 · 一课时\n从观察、实验到阿基米德原理',
      source: '原创教学示例；计算取 g = 10 N/kg',
    },
    {
      kind: 'bullets',
      title: '学习目标：会判断、会解释、会计算',
      items: ['根据受力判断浮力方向', '用称重法测出物体受到的浮力', '用阿基米德原理计算浮力'],
      icon: 'target',
      source: '本课教学目标',
    },
    {
      kind: 'compare',
      title: '沉在水里的物体，也可能受到浮力',
      left: {
        heading: '观察',
        items: ['木块放入水中可浮起', '石块入水后下沉', '提起浸水石块时感觉变轻'],
      },
      right: {
        heading: '解释',
        items: [
          '浮沉取决于浮力与重力的关系',
          '下沉不等于没有浮力',
          '常见浸没物体受到竖直向上的浮力',
        ],
      },
      source: '课堂观察情境；讨论物体周围有液体的普通浸没情况',
    },
    {
      kind: 'quote',
      title: '浮力来自液体压力的合力',
      quote: '液体对物体下表面的向上压力\n大于上表面的向下压力。',
      attribution: '对浸没的长方体分析：上下表面存在深度差。',
      source: '静止液体中的普通浸没物体模型',
    },
    {
      kind: 'process',
      title: '称重法：两次读数相减得到浮力',
      steps: [
        { title: '测重力', text: '空气中悬挂\n读数 G', icon: 'scale' },
        { title: '浸入液体', text: '不触底、不碰壁\n读数 F示', icon: 'droplets' },
        { title: '计算浮力', text: 'F浮 = G − F示\n单位为牛顿', icon: 'calculator' },
      ],
      source: '称重法；弹簧测力计静止、物体由测力计悬挂',
    },
    {
      kind: 'quote',
      title: '阿基米德原理：浮力等于排开液体的重力',
      quote: 'F浮 = ρ液 g V排',
      attribution: 'ρ液：液体密度；V排：排开液体的体积。',
      source: '阿基米德原理；F 用 N，ρ 用 kg/m³，V 用 m³',
    },
    {
      kind: 'question',
      title: '例题：浸没金属块受到多大浮力？',
      prompt:
        '金属块浸没水中，排开水的体积为 200 cm³。水的密度为 1,000 kg/m³，取 g=10 N/kg。求浮力。',
      answer: '200 cm³ = 2×10⁻⁴ m³\nF浮 = 1,000×10×2×10⁻⁴ = 2 N',
      reveal: 'next_slide',
      source: '原创例题；忽略测量误差',
      notes: '让学生先写体积换算，下一页再核对数值。',
    },
    {
      kind: 'table',
      title: '浸没后继续下压：浮力保持不变',
      columns: ['状态', 'V排 / cm³', 'F浮 / N'],
      rows: [
        ['刚好浸没', '200', '2'],
        ['向下再压 5 cm', '200', '2'],
        ['向下再压 10 cm', '200', '2'],
      ],
      source: '同一金属块；水密度均匀，体积不变且不接触容器底',
    },
    {
      kind: 'summary',
      title: '课堂小结：先找排开体积，再算浮力',
      items: [
        '方向：常见情形中浮力竖直向上',
        '测量：F浮 = G − F示',
        '计算：F浮 = ρ液 g V排；先统一单位',
      ],
      source: '本课小结',
      speakerPoints: '课后练习：同一物体浸没在盐水中，浮力如何变化？说明依据。',
    },
  ],
};
const vocab = [
  ['derive', '推导；获得', 'derive a conclusion from evidence', '从证据推导结论'],
  ['substantial', '大量的；实质性的', 'substantial progress in research', '研究取得实质性进展'],
  ['assume', '假定；承担', 'assume that demand remains stable', '假定需求保持稳定'],
  ['evidence', '证据', 'evidence supports the claim', '证据支持这一主张'],
  ['decline', '下降；拒绝', 'a decline in birth rates', '出生率下降'],
  ['approach', '方法；接近', 'a practical approach to learning', '一种实用的学习方法'],
  ['account', '解释；账户', 'account for the difference', '解释这一差异'],
  ['consequence', '后果；结果', 'an unintended consequence', '意料之外的后果'],
  ['indicate', '表明；指示', 'the data indicate a trend', '数据表明一种趋势'],
  ['sustain', '维持；支撑', 'sustain long-term growth', '维持长期增长'],
];
export const exam = {
  title: '考研英语阅读高频词自测',
  theme: 'exam',
  slides: vocab.map(([word, meaning, phrase, translation], i) => ({
    kind: 'question',
    title: `阅读词汇 ${String(i + 1).padStart(2, '0')} / 10`,
    prompt: `${word}\n\n${phrase}\n\n说出词义，并翻译短语。`,
    answer: `${word}：${meaning}\n${translation}`,
    reveal: 'next_slide',
    source: '原创词汇练习；高频词精选，不表示考试频次统计',
    notes: `先回忆语境义，再翻译搭配。词义：${meaning}。`,
  })),
};
export const weekly =
  '# 研发周报\n\n## 本周交付\n- PPT 生成支持五套中文主题\n- 读取真实页序、备注与原生图表数据\n- 修订写新文件，原稿不覆盖\n\n## 交付清单\n| 模块 | 结果 | 下一步 |\n| --- | --- | --- |\n| 生成 | 已完成 | 预览检查 |\n| 模板 | 已完成 | 业务试用 |\n\n## 关键结论\n> 让同一份数据可以生成、读回并继续修改。\n\n## 调用示例\n```javascript\nconst deck = { title: "研发周报", theme: "business" };\nconsole.log(deck.title);\n```\n\n## 下周计划\n- 运营组：收集三类用户的使用反馈\n- 工程组：按实际模板补充回归用例\n';
