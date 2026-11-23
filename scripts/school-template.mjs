import PptxGenJS from 'pptxgenjs';
import { writeFile } from 'node:fs/promises';
import { openPackage, NS, elements } from '../build/ooxml/package.js';

export async function schoolTemplate(file) {
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE';
  p.theme = { headFontFace: 'Microsoft YaHei', bodyFontFace: 'Microsoft YaHei' };
  p.defineSlideMaster({
    title: '学校封面',
    background: { color: 'F8FAFD' },
    objects: [
      {
        rect: {
          x: 0,
          y: 0,
          w: 13.333,
          h: 0.22,
          fill: { color: '154B88' },
          line: { color: '154B88' },
        },
      },
      {
        text: {
          text: '上海电力大学风格 · 自制教学模板',
          options: {
            x: 0.7,
            y: 0.6,
            w: 10,
            h: 0.6,
            fontSize: 22,
            color: '154B88',
            fontFace: 'Microsoft YaHei',
            bold: true,
          },
        },
      },
      {
        rect: {
          x: 10.7,
          y: 5.8,
          w: 1.8,
          h: 0.14,
          fill: { color: 'C19B55' },
          line: { color: 'C19B55' },
        },
      },
      {
        placeholder: {
          text: '{{课程}}',
          options: {
            name: 'title',
            type: 'title',
            x: 0.75,
            y: 2.15,
            w: 11.5,
            h: 1.65,
            fontSize: 40,
            color: '143B66',
            bold: true,
          },
        },
      },
      {
        placeholder: {
          text: '{{学生}}',
          options: {
            name: 'body',
            type: 'body',
            x: 0.8,
            y: 4.5,
            w: 10.7,
            h: 1.25,
            fontSize: 22,
            color: '64748B',
          },
        },
      },
    ],
    slideNumber: { x: 12.1, y: 7.1, w: 0.5, h: 0.2, fontSize: 10, color: '64748B' },
  });
  p.defineSlideMaster({
    title: '学校正文',
    background: { color: 'F8FAFD' },
    objects: [
      {
        rect: { x: 0, y: 0, w: 0.16, h: 7.5, fill: { color: '154B88' }, line: { color: '154B88' } },
      },
      {
        text: {
          text: '上海电力大学风格 · 课程答辩',
          options: {
            x: 0.7,
            y: 6.9,
            w: 10,
            h: 0.3,
            fontSize: 11,
            color: '64748B',
            fontFace: 'Microsoft YaHei',
          },
        },
      },
      {
        placeholder: {
          text: '页面标题',
          options: {
            name: 'title',
            type: 'title',
            x: 0.75,
            y: 0.7,
            w: 11.7,
            h: 0.95,
            fontSize: 30,
            color: '143B66',
            bold: true,
          },
        },
      },
      {
        placeholder: {
          text: '正文内容',
          options: {
            name: 'body',
            type: 'body',
            x: 0.85,
            y: 2.1,
            w: 11.4,
            h: 4.15,
            fontSize: 24,
            color: '273D56',
          },
        },
      },
    ],
    slideNumber: { x: 12.1, y: 7.1, w: 0.5, h: 0.2, fontSize: 10, color: '64748B' },
  });
  const a = p.addSlide('学校封面');
  a.addText('{{课程}}', { placeholder: 'title' });
  a.addText('{{学生}}\n{{日期}}', { placeholder: 'body' });
  const b = p.addSlide('学校正文');
  b.addText('页面标题', { placeholder: 'title' });
  b.addText('正文内容', { placeholder: 'body' });
  const bytes = await p.write({ outputType: 'nodebuffer' }),
    pkg = await openPackage(bytes);
  // PptxGenJS master names are not always serialized as native cSld names.
  for (let i = 0; i < pkg.slides().length; i++) {
    const layout = pkg.rels(pkg.slides()[i]).find((r) => r.type.endsWith('/slideLayout'));
    const d = pkg.doc(layout.target);
    elements(d, NS.p, 'cSld')[0].setAttribute('name', i === 0 ? '学校封面' : '学校正文');
    pkg.set(layout.target, d);
  }
  await writeFile(file, await pkg.bytes());
}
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
      notes: '这是一套自制的学校风格示例，不是校方官方模板。',
    },
    {
      layout: '学校正文',
      placeholders: [
        { type: 'title', text: '研究问题：短期负荷为何难以预测？' },
        {
          type: 'body',
          text: '负荷同时受到日历、天气和用电行为影响。\n项目目标：比较同一测试期内的预测误差。\n评价口径：MAE 与 RMSE，单位为 MW。',
        },
      ],
      notes: '说明任务、输入、输出和误差单位。此稿演示模板填充，不报告实验成绩。',
    },
    {
      layout: '学校正文',
      placeholders: [
        { type: 'title', text: '方法：先建立可靠的时间顺序基线' },
        {
          type: 'body',
          text: '按时间先后划分训练、验证与测试数据。\n只用历史窗口预测下一时段，防止未来信息泄漏。\n依次比较季节性朴素预测与回归模型。',
        },
      ],
    },
    {
      layout: '学校正文',
      placeholders: [
        { type: 'title', text: '实验设计：数据、模型与指标统一口径' },
        {
          type: 'body',
          text: '所有模型使用相同的测试时间范围。\n标准化参数只从训练集估计。\n结果栏在真实实验完成后填入，不预造数值。',
        },
      ],
    },
    {
      layout: '学校正文',
      placeholders: [
        { type: 'title', text: '结论与下一步' },
        {
          type: 'body',
          text: '完成数据质量检查与可回放的评估流程。\n下一步：接入授权负荷数据并完成正式评估。\n保留预测序列、误差统计与复现配置。',
        },
      ],
    },
  ],
};
