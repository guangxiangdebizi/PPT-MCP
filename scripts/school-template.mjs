import PptxGenJS from 'pptxgenjs';
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { openPackage, NS, elements } from '../build/ooxml/package.js';

export async function schoolTemplate(file) {
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE';
  p.theme = { headFontFace: 'Microsoft YaHei', bodyFontFace: 'Microsoft YaHei' };
  const blue = '123C70',
    gold = 'BD9655';
  const badge = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="none" stroke="white" stroke-width="6"/><circle cx="100" cy="100" r="75" fill="none" stroke="white" stroke-width="2"/><path d="M110 40 L65 110 H95 L85 160 L138 88 H108 Z" fill="white"/><path d="M42 140 Q70 130 95 145 M105 145 Q135 130 158 140" fill="none" stroke="white" stroke-width="5"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const branding = [
    { rect: { x: 0, y: 0, w: 13.333, h: 1.48, fill: { color: blue }, line: { color: blue } } },
    {
      image: {
        data: 'image/png;base64,' + badge.toString('base64'),
        x: 0.5,
        y: 0.24,
        w: 0.85,
        h: 0.85,
        altText: '自制校徽占位：圆环、闪电与书本',
      },
    },
    {
      text: {
        text: '上海电力大学',
        options: {
          x: 1.55,
          y: 0.22,
          w: 8,
          h: 0.48,
          fontSize: 25,
          bold: true,
          color: 'FFFFFF',
          margin: 0,
        },
      },
    },
    {
      text: {
        text: '电气工程 · 课程项目答辩',
        options: { x: 1.58, y: 0.83, w: 9, h: 0.3, fontSize: 16, color: 'D6E4F3', margin: 0 },
      },
    },
    {
      rect: {
        x: 0.65,
        y: 6.95,
        w: 12.03,
        h: 0.015,
        fill: { color: 'DCE4EE' },
        line: { color: 'DCE4EE' },
      },
    },
    {
      text: {
        text: '上海电力大学风格 · 自制课程模板（非官方）',
        options: { x: 0.65, y: 7.08, w: 11, h: 0.22, fontSize: 10, color: '637A94', margin: 0 },
      },
    },
  ];
  const ph = (name, type, value, x, y, w, h, fontSize, color = blue) => ({
    placeholder: {
      text: value,
      options: {
        name,
        type,
        x,
        y,
        w,
        h,
        fontSize,
        color,
        bold: type === 'title',
        margin: 0,
        align: 'left',
        paraSpaceAfter: type === 'body' && y < 4 ? 26 : 0,
        breakLine: false,
      },
    },
  });
  for (const name of ['学校封面', '学校正文', '学校表格']) {
    const cover = name === '学校封面';
    const objects = [...branding];
    if (cover)
      objects.push(
        {
          rect: {
            x: 10.5,
            y: 1.48,
            w: 2.833,
            h: 5.45,
            fill: { color: blue },
            line: { color: blue },
          },
        },
        { line: { x: 10.8, y: 2.7, w: 2, h: 2.8, line: { color: '376294', width: 5 } } },
        { line: { x: 10.8, y: 5.5, w: 1.6, h: 0, line: { color: gold, width: 5 } } },
        {
          text: {
            text: '课程研究\n方法与验证',
            options: { x: 10.9, y: 5.9, w: 2.1, h: 0.7, fontSize: 18, color: 'FFFFFF', margin: 0 },
          },
        },
      );
    objects.push(
      ph(
        'title',
        'title',
        cover ? '{{课程}}' : '页面标题',
        0.75,
        cover ? 2.5 : 1.78,
        cover ? 9.2 : 11.8,
        cover ? 1.65 : 0.85,
        cover ? 38 : 30,
      ),
    );
    if (name !== '学校表格')
      objects.push(
        ph(
          'body',
          'body',
          cover ? '{{学生}}' : '正文内容',
          0.8,
          cover ? 4.65 : 3.05,
          cover ? 9 : 11.7,
          cover ? 1.3 : 3.35,
          23,
          '304C6B',
        ),
      );
    p.defineSlideMaster({
      title: name,
      background: { color: 'F6F8FC' },
      objects,
      slideNumber: { x: 12.1, y: 7.08, w: 0.5, h: 0.22, fontSize: 10, color: blue, align: 'right' },
    });
  }
  const names = ['学校封面', '学校正文', '学校表格'];
  for (const name of names) {
    const s = p.addSlide(name);
    s.addText(name === '学校封面' ? '{{课程}}' : '页面标题', { placeholder: 'title' });
    if (name !== '学校表格')
      s.addText(name === '学校封面' ? '{{学生}}\n{{日期}}' : '正文内容', { placeholder: 'body' });
    else {
      const rows = [
        ['方法', '输入与假设', '评价指标'],
        ['季节性朴素预测', '上一周期同一时点负荷', 'MAE / RMSE'],
        ['线性回归', '历史负荷、日历与天气', 'MAE / RMSE'],
        ['梯度提升树', '相同训练期与特征窗口', 'MAE / RMSE'],
      ];
      s.addTable(
        rows.map((r, i) =>
          r.map((text) => ({
            text,
            options: {
              fill: i === 0 ? blue : i % 2 ? 'FFFFFF' : 'E7EDF5',
              color: i === 0 ? 'FFFFFF' : '304C6B',
              bold: i === 0,
              fontSize: i === 0 ? 18 : 17,
            },
          })),
        ),
        {
          x: 0.8,
          y: 3.0,
          w: 11.7,
          colW: [3.1, 5.5, 3.1],
          rowH: 0.72,
          fontFace: 'Microsoft YaHei',
          fontSize: 17,
          margin: 10,
          border: { type: 'solid', color: 'F6F8FC', pt: 2 },
          autoPage: false,
        },
      );
      s.addText('统一比较口径：同一测试期、同一预测步长、训练集拟合预处理参数。', {
        x: 0.85,
        y: 6.2,
        w: 11.5,
        h: 0.45,
        fontSize: 16,
        color: blue,
        margin: 0,
      });
    }
  }
  const pkg = await openPackage(await p.write({ outputType: 'nodebuffer' }));
  for (let i = 0; i < pkg.slides().length; i++) {
    const layout = pkg.rels(pkg.slides()[i]).find((r) => r.type.endsWith('/slideLayout'));
    const d = pkg.doc(layout.target);
    elements(d, NS.p, 'cSld')[0].setAttribute('name', names[i]);
    pkg.set(layout.target, d);
  }
  await writeFile(file, await pkg.bytes());
}
const body = (title, text) => ({
  layout: '学校正文',
  placeholders: [
    { type: 'title', text: title },
    { type: 'body', text },
  ],
});
export const schoolFill = {
  variables: {
    课程: '电力负荷预测\n课程项目答辩',
    学生: '汇报人：陈同学 · 电气工程',
    日期: '2026 年 11 月',
  },
  pages: [
    {
      layout: '学校封面',
      placeholders: [],
      notes: '自制学校风格模板，圆形闪电图形为校徽占位，不是官方校徽。',
    },
    body(
      '研究问题：短期负荷为何难以预测？',
      '负荷同时受到日历、天气和用电行为影响。\n目标：预测下一时段负荷，为调度提供参考。\n用同一测试期比较误差，避免只展示拟合效果。',
    ),
    body(
      '数据：按时间顺序建立评估边界',
      '输入：授权负荷序列、天气与日历特征。\n训练、验证、测试按时间先后划分，不随机打散。\n缺失值处理与标准化参数只从训练集估计。',
    ),
    body(
      '方法：先建立可靠的时间顺序基线',
      '先运行季节性朴素预测，确定最低比较基线。\n再加入线性回归与梯度提升树，使用相同特征窗口。\n滚动向前预测，只使用预测时刻已知的数据。',
    ),
    {
      layout: '学校表格',
      placeholders: [{ type: 'title', text: '评价方案：三个方法使用同一口径' }],
      notes: '表格是模板中的原生表格，填充时保留；该页列评价协议，不虚构实验成绩。',
    },
    body(
      '交付：让每次预测都可以追溯',
      '保留数据版本、时间划分、参数与运行环境。\n导出每个时间点的真实值、预测值和误差。\n分工作日、周末与高峰时段检查误差来源。',
    ),
    body(
      '结论与下一步',
      '当前完成评价方案与可复放的流程设计。\n下一步接入授权数据，完成正式训练和留出测试。\n依据误差分解决定是否增加天气与节假日特征。',
    ),
  ],
};
