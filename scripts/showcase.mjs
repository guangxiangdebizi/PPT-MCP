// Original vector illustrations, not photographs of an operating store.
const illustration = (background, accent, variant = 0) =>
  'data:image/svg+xml;base64,' +
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800" viewBox="0 0 1000 800"><rect width="1000" height="800" fill="#${background}"/><circle cx="820" cy="140" r="220" fill="#${accent}" opacity=".15"/><path d="M0 670 Q300 520 1000 650 V800 H0Z" fill="#${accent}" opacity=".18"/><rect x="155" y="535" width="690" height="30" rx="15" fill="#${accent}"/><path d="M300 245 H650 L615 535 H335Z" fill="#fffdf7" stroke="#${accent}" stroke-width="12"/><path d="M650 285 H710 Q800 290 760 385 Q735 440 635 425" fill="none" stroke="#${accent}" stroke-width="18"/><ellipse cx="475" cy="245" rx="175" ry="40" fill="#${accent}"/><ellipse cx="475" cy="245" rx="145" ry="22" fill="#553a2e"/><path d="M420 175 Q370 125 430 80 M500 170 Q550 125 505 65 M575 170 Q620 120 575 85" fill="none" stroke="#${accent}" stroke-width="12" opacity=".6"/><circle cx="475" cy="400" r="${variant ? 42 : 60}" fill="#${accent}" opacity=".8"/></svg>`,
  ).toString('base64');
const hero = illustration('e8eee5', '217a63');
const latte = illustration('f3e9dc', 'ae7446', 1);
const tea = illustration('e4eff3', '517ea6', 1);
const source = '校园咖啡店创业计划 · 原创虚构案例，金额与调研目标均为演示；图片为自绘插图';
export const showcase = {
  title: '一隅咖啡：校园咖啡店创业计划',
  theme: 'business',
  lang: 'zh-CN',
  slides: [
    {
      kind: 'cover',
      title: '一隅咖啡\n让课间有个好去处',
      eyebrow: '校园创业计划',
      subtitle: '从一杯咖啡出发，验证可持续的小店模型\n2026 秋季 · 创业课程提案',
      image: hero,
      alt: '自绘咖啡杯插图',
    },
    {
      kind: 'agenda',
      title: '先验证需求，再决定投入',
      items: [
        '谁会来：课间赶时间的学生与教师',
        '卖什么：稳定出品与便捷取餐',
        '怎么算：客单、毛利和每日盈亏平衡',
        '如何试：四周快闪后再决定常设',
      ],
    },
    {
      kind: 'section',
      title: '从校园日常\n找到一杯的机会',
      number: '01',
      subtitle: '需求与定位 · 不靠大店面，靠稳定体验',
    },
    {
      kind: 'bullets',
      title: '把课间十分钟还给顾客',
      items: [
        '教学楼步行三分钟可达，缩短绕路时间',
        '提前下单，到店按取餐号领取',
        '用精简菜单提高出杯稳定性',
      ],
      icon: 'coffee',
      takeaway: '核心承诺：好喝、准时、价格清楚。',
    },
    {
      kind: 'compare',
      title: '校园小店与商圈咖啡店，经营重点不同',
      left: {
        heading: '校园小店',
        items: ['高峰集中在上下课', '更重视性价比与速度', '学期节奏决定排班'],
      },
      right: {
        heading: '商圈门店',
        items: ['午后与周末客流更多', '需要座位与社交空间', '租金与装修投入更高'],
      },
    },
    {
      kind: 'figure',
      title: '视觉定位：温暖、清楚、便于识别',
      image: hero,
      alt: '一隅咖啡自绘品牌插图',
      fit: 'contain',
      caption: '咖啡杯与校园绿构成品牌识别基础；本页为原创概念插图。',
    },
    {
      kind: 'image_text',
      title: '招牌拿铁：用稳定口味建立复购',
      image: latte,
      alt: '拿铁概念插图',
      items: ['固定豆乳配比与出杯规格', '设置无糖与低咖啡因选项', '杯套印取餐号，减少找单时间'],
    },
    {
      kind: 'gallery',
      title: '三类产品覆盖不同的课间需求',
      images: [
        { image: hero, alt: '美式插图', caption: '经典美式 · 12 元' },
        { image: latte, alt: '拿铁插图', caption: '招牌拿铁 · 16 元' },
        { image: tea, alt: '茶饮插图', caption: '清爽茶饮 · 14 元' },
      ],
    },
    {
      kind: 'stat',
      title: '先用小规模目标约束投入',
      stats: [
        { value: '80 杯', label: '日均试营业目标', detail: '工作日口径', icon: 'coffee' },
        { value: '15 元', label: '目标平均客单', detail: '不含外送费', icon: 'wallet' },
        { value: '4 周', label: '快闪验证周期', detail: '再决定是否扩店', icon: 'calendar' },
      ],
    },
    {
      kind: 'chart',
      title: '先稳住出杯量，再改善每杯毛利',
      chartType: 'combo',
      categories: ['第 1 周', '第 2 周', '第 3 周', '第 4 周'],
      series: [
        { name: '日均出杯 / 杯', values: [50, 65, 75, 80], type: 'bar' },
        { name: '单杯毛利 / 元', values: [7, 7.5, 8, 8.5], type: 'line' },
      ],
      unit: '杯',
      lineUnit: '元',
    },
    {
      kind: 'table',
      title: '四周试营业预算，把投入用在出品上',
      columns: ['项目', '预算 / 元', '用途'],
      rows: [
        ['设备租赁', '3,000', '咖啡机与磨豆机'],
        ['首批物料', '2,500', '咖啡豆、奶与杯材'],
        ['临时场地', '2,000', '校内快闪点位'],
        ['机动资金', '1,000', '补货与损耗'],
      ],
      takeaway: '合计 8,500 元；先租赁验证，不提前承担长期店租。',
    },
    {
      kind: 'comparison_table',
      title: '菜单选择：优先保证速度与质量',
      columns: ['产品能力', '精简菜单', '全品类菜单'],
      rows: [
        ['快速培训', true, false],
        ['低物料损耗', true, false],
        ['满足多样偏好', false, true],
        ['高峰快速出杯', true, false],
      ],
      takeaway: '试营业先保留三类主品，依据真实订单再扩充。',
    },
    {
      kind: 'process',
      title: '从下单到交付，只保留四个清晰动作',
      steps: [
        { title: '确认订单', text: '核对品类\n与甜度偏好', icon: 'clipboard-check' },
        { title: '制作饮品', text: '按标准配方\n记录出杯时间', icon: 'coffee' },
        { title: '核对取餐', text: '杯套标号码\n避免错拿', icon: 'check' },
        { title: '收集反馈', text: '用一项评分\n记录复购意愿', icon: 'message-circle' },
      ],
    },
    {
      kind: 'timeline',
      title: '四周试营业，每周回答一个问题',
      steps: [
        { title: '第 1 周', text: '能否稳定出杯\n记录高峰队列' },
        { title: '第 2 周', text: '顾客喜欢什么\n调整主推品类' },
        { title: '第 3 周', text: '是否愿意复购\n验证套餐方案' },
        { title: '第 4 周', text: '能否覆盖成本\n决定常设与否' },
      ],
    },
    {
      kind: 'quote',
      title: '经营判断：复购比一次热闹更有价值',
      quote: '让顾客下次课间\n还愿意走进这家店。',
      attribution: '一隅咖啡 · 体验原则',
    },
    {
      kind: 'formula',
      title: '盈亏平衡：每天至少需要多少杯？',
      formula: '日均保本杯数 = 日固定成本 ÷ 单杯毛利',
      variables: [
        { symbol: '日固定成本', meaning: '租赁、人工等按天分摊' },
        { symbol: '单杯毛利', meaning: '售价减豆、奶、杯材等变动成本' },
      ],
      takeaway: '示例：日固定成本 600 元，单杯毛利 8 元，保本点为 75 杯。',
    },
    {
      kind: 'question',
      title: '开店前的一道经营题',
      prompt: '如果日固定成本是 600 元，单杯毛利从 8 元降至 6 元，保本杯数会怎样变化？',
      choices: ['从 75 杯增加到 100 杯', '从 100 杯下降到 75 杯'],
      answer: '保本杯数 = 600 ÷ 6 = 100 杯，比原先增加 25 杯。',
      reveal: 'notes',
      notes: '本展示稿每种版式一页，因此答案放在备注中。',
    },
    {
      kind: 'team',
      title: '三人小队，把关键责任分清',
      members: [
        { name: '林同学', role: '产品与出品', description: '配方、培训\n与质量检查' },
        { name: '周同学', role: '运营与排班', description: '备料、队列\n与反馈整理' },
        { name: '许同学', role: '财务与采购', description: '成本、库存\n与周度复盘' },
      ],
    },
    {
      kind: 'swot',
      title: '识别优势与风险，先做可逆的决定',
      strengths: ['离教学楼近', '精简菜单出杯快'],
      weaknesses: ['经验不足', '高峰人手紧'],
      opportunities: ['课间即时需求', '社团活动合作'],
      threats: ['假期客流下降', '原料价格波动'],
    },
    {
      kind: 'matrix',
      title: '按影响与投入安排改进优先级',
      xLabel: '实施投入',
      yLabel: '体验影响',
      quadrants: [
        { heading: '高影响 · 低投入', items: ['优化取餐动线'] },
        { heading: '高影响 · 高投入', items: ['新增半自动设备'] },
        { heading: '低影响 · 低投入', items: ['更换杯套文案'] },
        { heading: '低影响 · 高投入', items: ['暂缓大面积装修'] },
      ],
    },
    {
      kind: 'code',
      title: '把每日经营数据转为可计算的判断',
      language: 'javascript',
      code: 'const cups = 80;\nconst price = 15;\nconst variableCost = 7;\nconst fixedCost = 600;\nconst profit = cups * (price - variableCost) - fixedCost;\nconsole.log(profit); // 40',
      caption: '演示计算：80 × (15 − 7) − 600 = 40 元 / 日。',
    },
    {
      kind: 'summary',
      title: '先验证，再扩张：三项行动立即开始',
      items: ['冻结菜单、成本口径与四周复盘指标', '以复购、出杯时间与毛利共同决定是否常设'],
      actions: [
        { task: '确认快闪点位', owner: '运营组', due: '启动前 7 天' },
        { task: '完成出杯演练', owner: '产品组', due: '启动前 3 天' },
        { task: '汇总四周账表', owner: '财务组', due: '第 4 周末' },
      ],
    },
    {
      kind: 'ending',
      title: '一杯好咖啡\n一个可靠的小计划',
      subtitle: '欢迎讨论：你愿意为什么体验再次到店？\n一隅咖啡 · 校园创业课程提案',
    },
  ].map((s) => ({ source, ...s })),
};
