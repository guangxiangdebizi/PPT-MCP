import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer as createTcpServer } from 'node:net';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import sharp from 'sharp';
import JSZip from 'jszip';
import { connectStdio } from '../scripts/client.mjs';
import { schoolTemplate, schoolFill } from '../scripts/school-template.mjs';
import { openPackage, elements, NS, serialize } from '../build/ooxml/package.js';
import { hash } from '../build/files.js';
import { detectRenderer } from '../build/export.js';
import PptxGenJS from 'pptxgenjs';
import { PDFDocument } from 'pdf-lib';

await mkdir('tests/tmp', { recursive: true });
const png = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#087F8C' } })
  .png()
  .toBuffer();
const picture = 'data:image/png;base64,' + png.toString('base64');
await writeFile('tests/tmp/picture.png', png);
const spec = {
  title: '端到端中文演示',
  theme: 'academic',
  slides: [
    {
      kind: 'cover',
      title: '端到端中文演示',
      subtitle: '可编辑、可读取、可修订',
      notes: '封面备注',
    },
    {
      kind: 'bullets',
      title: '共同关键词',
      items: ['共同关键词用于修改测试', '中文正文支持真实读回'],
      icon: 'target',
      speakerPoints: '说明输入与输出。',
    },
    {
      kind: 'compare',
      title: '两种方法',
      left: { heading: '方法甲', items: ['保留原文'] },
      right: { heading: '方法乙', items: ['定位修订'] },
    },
    { kind: 'figure', title: '图片示例', image: picture, alt: '蓝绿色矩形', fit: 'contain' },
    ...['bar', 'line', 'pie', 'stacked_bar', 'combo'].map((chartType) => ({
      kind: 'chart',
      title: chartType + ' 原生图表',
      chartType,
      categories: ['一季度', '二季度'],
      series: [
        { name: '收入', values: [100, 120] },
        ...(chartType === 'pie' ? [] : [{ name: '预算', values: [90, 110] }]),
      ],
      unit: '万元',
    })),
    {
      kind: 'table',
      title: '共同关键词',
      columns: ['列甲', '列乙'],
      rows: [
        ['原文', '正确'],
        ['中文', '负数 −2'],
      ],
    },
    {
      kind: 'question',
      title: '问题卡',
      prompt: '浮力的方向？',
      choices: ['竖直向上', '竖直向下', '水平向左', '水平向右', '沿速度方向', '沿拉力方向'],
      answer: '竖直向上',
      reveal: 'next_slide',
    },
    {
      kind: 'question',
      title: '教师备注题',
      prompt: '回忆计算公式',
      answer: '备注隐藏答案',
      reveal: 'notes',
    },
    { kind: 'section', title: '进入第二章', number: '02' },
    {
      kind: 'stat',
      title: '指标速览',
      stats: [{ value: '12.5%', label: '增长率', icon: 'trending-up' }],
    },
    {
      kind: 'process',
      title: '处理流程',
      steps: [
        { title: '准备', text: '读取材料', icon: 'file' },
        { title: '生成', text: '生成文件' },
        { title: '验证', text: '读回文件' },
      ],
    },
    { kind: 'quote', title: '结论', quote: '生成与读回共同保证交付。' },
    { kind: 'agenda', title: '目录', items: ['数据', '方法', '结果'] },
    {
      kind: 'summary',
      title: '行动项',
      items: ['记录结论'],
      actions: [{ task: '验证结果', owner: '工程组', due: '待定' }],
    },
    {
      kind: 'image_text',
      title: '左图右文',
      image: 'tests/tmp/picture.png',
      alt: '本地图片',
      items: ['图片保持比例', '正文可编辑'],
      imageSide: 'right',
    },
    {
      kind: 'gallery',
      title: '双图画廊',
      images: [
        { image: picture, alt: '图一', caption: '图一' },
        { image: picture, alt: '图二', caption: '图二' },
      ],
    },
    {
      kind: 'team',
      title: '项目成员',
      members: [
        { name: '陈同学', role: '开发', description: '负责生成器' },
        { name: '李同学', role: '测试', image: picture },
      ],
    },
    {
      kind: 'comparison_table',
      title: '能力比较',
      columns: ['能力', '甲', '乙'],
      rows: [
        ['生成', true, true],
        ['读取', true, false],
      ],
    },
    {
      kind: 'code',
      title: '代码示例',
      code: 'const sum = (a, b) => a + b;\nconsole.log(sum(1, 2));',
      language: 'javascript',
    },
    {
      kind: 'timeline',
      title: '项目时间轴',
      steps: [
        { title: '周一', text: '需求确认' },
        { title: '周三', text: '实现功能' },
        { title: '周五', text: '交付验收' },
      ],
    },
    {
      kind: 'swot',
      title: 'SWOT 分析',
      strengths: ['可编辑'],
      weaknesses: ['依赖字体'],
      opportunities: ['课程复用'],
      threats: ['复杂模板'],
    },
    {
      kind: 'matrix',
      title: '优先级矩阵',
      xLabel: '价值',
      yLabel: '投入',
      quadrants: [
        { heading: '低投入高价值', items: ['立即处理'] },
        { heading: '高投入高价值', items: ['专项推进'] },
        { heading: '低投入低价值', items: ['批量处理'] },
        { heading: '高投入低价值', items: ['暂不安排'] },
      ],
    },
    { kind: 'ending', title: '谢谢', subtitle: '欢迎讨论' },
  ],
};

test(
  'stdio: every registered tool performs a real operation and reads back',
  { timeout: 300000 },
  async () => {
    const { client, call } = await connectStdio({
      PPT_ARTIFACT_DIR: path.resolve('tests/tmp/artifacts'),
      PPT_ALLOWED_HTTPS_HOSTS: 'raw.githubusercontent.com',
    });
    try {
      const listed = await client.listTools();
      assert.ok(listed.tools.every((t) => t.outputSchema));
      const called = new Set();
      const use = async (name, args) => {
        called.add(name);
        return call(name, args);
      };
      const themes = await use('list_themes', {});
      assert.equal(themes.themes.length, 5);
      assert.ok(themes.themes.every((t) => t.thumbnail?.path));
      const created = await use('create_presentation', { spec });
      assert.equal(created.slideCount, spec.slides.length + 1);
      const input = created.artifact.path,
        original = await readFile(input),
        before = await openPackage(original);
      assert.equal(hash(original), created.artifact.sha256);
      const read = await use('read_presentation', { input });
      assert.equal(read.slides[0].title, spec.title);
      assert.equal(read.slides[0].notes, '封面备注');
      assert.match(read.slides[1].notes, /讲稿要点/);
      assert.ok(read.slides[3].objects.find((o) => o.type === 'image').artifact.bytes);
      assert.deepEqual(
        read.slides
          .find((s) => s.title === '共同关键词' && s.objects.some((o) => o.type === 'table'))
          .objects.find((o) => o.type === 'table').rows[1],
        ['原文', '正确'],
      );
      assert.ok(read.slides.some((s) => s.notes.includes('备注隐藏答案')));
      assert.ok(read.slides.some((s) => s.title === '答案与讲评'));
      const outline = await use('outline_presentation', { input });
      assert.equal(outline.slides.length, created.slideCount);
      assert.ok(outline.slides[1].wordCount > 0);
      const target = read.slides[1].objects.find((o) => o.text === '共同关键词');
      assert.ok(target);
      const patched = await use('patch_presentation', {
        input,
        expectedSha256: created.artifact.sha256,
        changes: [
          {
            page: 2,
            shapeId: target.shapeId,
            oldText: '共同关键词',
            newText: '精确修订成功',
            expectedMatches: 1,
          },
        ],
      });
      const after = await openPackage(await readFile(patched.artifact.path));
      assert.equal(hash(await readFile(input)), hash(original));
      const changed = [...before.parts.keys()].filter(
        (n) => !before.parts.get(n).equals(after.parts.get(n)),
      );
      assert.deepEqual(changed, [before.slides()[1]]);
      assert.equal(
        (
          await call('read_presentation', {
            input: patched.artifact.path,
            range: { start: 2, end: 2 },
          })
        ).slides[0].title,
        '精确修订成功',
      );
      const moved = await use('move_slide', { input, page: 1, to: 3 });
      assert.equal(
        (await call('outline_presentation', { input: moved.artifact.path })).slides[2].title,
        spec.title,
      );
      const deleted = await use('delete_slide', { input: moved.artifact.path, page: 3 });
      assert.equal(
        (await call('outline_presentation', { input: deleted.artifact.path })).slideCount,
        created.slideCount - 1,
      );
      const dup = await use('duplicate_slide', { input, page: 1 });
      assert.equal(
        (await call('outline_presentation', { input: dup.artifact.path })).slides[1].title,
        spec.title,
      );
      const chartCopy = await call('duplicate_slide', { input, page: 5 });
      const copyRead = await call('read_presentation', {
        input: chartCopy.artifact.path,
        range: { start: 5, end: 6 },
        extractImages: false,
      });
      const originalChart = copyRead.slides[0].objects.find((o) => o.type === 'chart'),
        copiedChart = copyRead.slides[1].objects.find((o) => o.type === 'chart');
      assert.notEqual(originalChart.chartId, copiedChart.chartId);
      const isolated = await call('update_chart_data', {
        input: chartCopy.artifact.path,
        page: 6,
        shapeId: copiedChart.shapeId,
        categories: ['一季度', '二季度'],
        series: [
          { name: '收入', values: [999, 888] },
          { name: '预算', values: [90, 110] },
        ],
      });
      const isolateRead = await call('read_presentation', {
        input: isolated.artifact.path,
        range: { start: 5, end: 6 },
        extractImages: false,
      });
      assert.deepEqual(
        isolateRead.slides[0].objects.find((o) => o.type === 'chart').series[0].values,
        [100, 120],
      );
      assert.deepEqual(
        isolateRead.slides[1].objects.find((o) => o.type === 'chart').series[0].values,
        [999, 888],
      );
      const inserted = await use('insert_slide', {
        input,
        at: 2,
        slide: { kind: 'bullets', title: '新插入页', items: ['保持原稿'] },
      });
      assert.equal(
        (await call('outline_presentation', { input: inserted.artifact.path })).slides[1].title,
        '新插入页',
      );
      const imageObject = read.slides[3].objects.find((o) => o.type === 'image');
      const replaced = await use('replace_image', {
        input,
        page: 4,
        shapeId: imageObject.shapeId,
        image: picture,
        fit: 'cover',
      });
      assert.ok(
        (
          await call('read_presentation', {
            input: replaced.artifact.path,
            range: { start: 4, end: 4 },
          })
        ).slides[0].objects.find((o) => o.type === 'image').artifact.bytes,
      );
      const chart = read.slides[4].objects.find((o) => o.type === 'chart');
      assert.deepEqual(chart.series[0].values, [100, 120]);
      const updated = await use('update_chart_data', {
        input,
        page: 5,
        shapeId: chart.shapeId,
        categories: ['Q1', 'Q2', 'Q3'],
        series: [
          { name: '收入新口径', values: [-2, 150, 175] },
          { name: '预算', values: [80, 100, 160] },
        ],
      });
      const ud = (
        await call('read_presentation', {
          input: updated.artifact.path,
          range: { start: 5, end: 5 },
        })
      ).slides[0].objects.find((o) => o.type === 'chart');
      assert.deepEqual(ud.series[0].values, [-2, 150, 175]);
      assert.deepEqual(ud.series[0].categories, ['Q1', 'Q2', 'Q3']);
      const up = await openPackage(await readFile(updated.artifact.path)),
        workbook = [...up.parts.keys()].find((n) => n.endsWith('.xlsx'));
      const xlsx = await JSZip.loadAsync(up.parts.get(workbook));
      assert.match(await xlsx.file('xl/worksheets/sheet1.xml').async('string'), /175/);
      const notes = await use('set_notes', { input, page: 4, notes: '新演讲备注' });
      assert.equal(
        (
          await call('read_presentation', {
            input: notes.artifact.path,
            range: { start: 4, end: 4 },
          })
        ).slides[0].notes,
        '新演讲备注',
      );
      const markdown = await use('markdown_to_presentation', {
        markdown:
          '# Markdown 实测\n\n## 列表\n- 中文正文\n\n## 表格\n| 列一 | 列二 |\n| --- | --- |\n| 值一 | 值二 |\n\n## 引用\n> 真实结论\n\n## 代码\n```js\nconst n = 1;\n```\n\n## 图片\n![测试图片](tests/tmp/picture.png)',
        theme: 'minimal',
      });
      assert.equal(
        (await call('read_presentation', { input: markdown.artifact.path })).slideCount,
        6,
      );
      await schoolTemplate(path.resolve('tests/tmp/school.pptx'));
      const templateInfo = await call('read_presentation', {
        input: path.resolve('tests/tmp/school.pptx'),
        includeLayouts: true,
      });
      assert.ok(templateInfo.layouts.some((l) => l.name === '学校封面'));
      const filled = await use('fill_template', {
        input: path.resolve('tests/tmp/school.pptx'),
        ...schoolFill,
      });
      const filledRead = await call('read_presentation', { input: filled.artifact.path });
      assert.equal(filled.slideCount, 7);
      assert.ok(filledRead.slides[0].objects.some((o) => o.text?.includes('电力负荷预测')));
      assert.ok(filledRead.slides[1].objects.some((o) => o.text?.includes('短期负荷')));
      const templatePackage = await openPackage(await readFile('tests/tmp/school.pptx'));
      const filledPackage = await openPackage(await readFile(filled.artifact.path));
      for (const n of templatePackage.parts.keys())
        if (/^ppt\/(slideMasters|media)\//.test(n))
          assert.deepEqual(filledPackage.parts.get(n), templatePackage.parts.get(n));
      const variableOnly = await call('fill_template', {
        input: path.resolve('tests/tmp/school.pptx'),
        variables: { 课程: '替换课程', 学生: '测试学生', 日期: '测试日期' },
      });
      assert.ok(
        (
          await call('read_presentation', { input: variableOnly.artifact.path })
        ).slides[0].objects.some((o) => o.text?.includes('替换课程')),
      );
      const pictureFill = await call('fill_template', {
        input: path.resolve('tests/tmp/school.pptx'),
        pages: [
          {
            layout: '学校正文',
            placeholders: [
              { type: 'title', text: '图片占位符填充' },
              { type: 'body', image: picture },
            ],
          },
        ],
      });
      const coverOnly = await call('delete_slide', {
        input: path.resolve('tests/tmp/school.pptx'),
        page: 2,
      });
      const unusedLayout = await call('fill_template', {
        input: coverOnly.artifact.path,
        pages: [
          {
            layout: '学校正文',
            placeholders: [
              { type: 'title', text: '未使用版式' },
              { type: 'body', text: '从原生布局创建新页，保留继承装饰。' },
            ],
          },
        ],
      });
      assert.ok(
        (
          await call('read_presentation', { input: unusedLayout.artifact.path })
        ).slides[0].objects.some((o) => o.text === '未使用版式'),
      );
      assert.ok(
        (
          await call('read_presentation', { input: pictureFill.artifact.path })
        ).slides[0].objects.some((o) => o.type === 'image' && o.artifact.bytes),
      );
      const native = new PptxGenJS();
      const n = native.addSlide();
      n.addText('外部文件无备注', { x: 1, y: 1, w: 6, h: 1 });
      await native.writeFile({ fileName: 'tests/tmp/external.pptx' });
      const addNotes = await call('set_notes', {
        input: path.resolve('tests/tmp/external.pptx'),
        page: 1,
        notes: '新增原生备注',
      });
      assert.equal(
        (await call('read_presentation', { input: addNotes.artifact.path })).slides[0].notes,
        '新增原生备注',
      );
      const online = await call('create_presentation', {
        spec: {
          title: '在线图片',
          slides: [
            {
              kind: 'figure',
              title: 'HTTPS 图标',
              image: 'https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/heart.svg',
              alt: 'Lucide heart',
            },
          ],
        },
      });
      assert.ok(online.artifact.bytes > 0);
      if (listed.tools.some((t) => t.name === 'export_presentation')) {
        const pngExport = await use('export_presentation', { input, format: 'png' });
        assert.equal(pngExport.artifacts.length, created.slideCount);
        assert.ok((await sharp(pngExport.artifacts[0].artifact.path).metadata()).width >= 1000);
        const cached = await use('export_presentation', { input, format: 'png' });
        assert.equal(cached.cacheHit, true);
        const pdf = await use('export_presentation', { input, format: 'pdf' });
        assert.equal(
          (await PDFDocument.load(await readFile(pdf.artifacts[0].artifact.path))).getPageCount(),
          created.slideCount,
        );
        // Office must accept edited OPC graphs and workbook changes, not just new decks.
        for (const artifact of [dup, inserted, filled, addNotes, pictureFill, unusedLayout])
          await call('export_presentation', {
            input: artifact.artifact.path,
            format: 'png',
            range: { start: 1, end: Math.min(2, artifact.slideCount) },
          });
        const updatedPng = await call('export_presentation', {
          input: updated.artifact.path,
          format: 'png',
          range: { start: 5, end: 5 },
        });
        assert.notEqual(
          updatedPng.artifacts[0].artifact.sha256,
          pngExport.artifacts[4].artifact.sha256,
        );
      }
      assert.deepEqual([...called].sort(), listed.tools.map((t) => t.name).sort());
      await writeFile(
        'tests/tmp/core-result.json',
        JSON.stringify(
          { tools: [...called], slideCount: created.slideCount, presentation: input },
          null,
          2,
        ),
      );
    } finally {
      await client.close();
    }
  },
);

test(
  'errors, real table pagination, same-name isolation, and split-run replacement',
  { timeout: 120000 },
  async () => {
    const { client, call } = await connectStdio();
    try {
      const create = {
        spec: {
          title: '重复中文名',
          slides: [{ kind: 'bullets', title: '标题', items: ['真实内容'] }],
        },
      };
      const a = await call('create_presentation', create),
        b = await call('create_presentation', create);
      assert.notEqual(a.artifact.path, b.artifact.path);
      const large = await call('create_presentation', {
        spec: {
          title: '分页',
          slides: [
            {
              kind: 'table',
              title: '分页表格',
              columns: ['编号', '说明'],
              rows: Array.from({ length: 23 }, (_, i) => [String(i + 1), '本行包含完整中文说明']),
            },
          ],
        },
      });
      assert.ok(large.slideCount >= 3);
      const lr = await call('read_presentation', { input: large.artifact.path });
      assert.ok(
        lr.slides.every((s) => s.objects.find((o) => o.type === 'table').rows[0][0] === '编号'),
      );
      await writeFile('tests/tmp/fake.pptx', 'not a ZIP');
      for (const [name, args, code] of [
        ['read_presentation', { input: path.resolve('tests/tmp/fake.pptx') }, 'INVALID_PPTX'],
        [
          'patch_presentation',
          {
            input: a.artifact.path,
            expectedSha256: '0'.repeat(64),
            changes: [{ page: 1, shapeId: '2', oldText: 'x', newText: 'y', expectedMatches: 1 }],
          },
          'VERSION_CONFLICT',
        ],
        ['delete_slide', { input: a.artifact.path, page: 1 }, 'INVALID_OPERATION'],
        ['move_slide', { input: a.artifact.path, page: 1, to: 99 }, 'INVALID_PAGE'],
        [
          'create_presentation',
          {
            spec: {
              title: '溢出',
              slides: [{ kind: 'bullets', title: '标题', items: ['很长的文本'.repeat(500)] }],
            },
          },
          'LAYOUT_OVERFLOW',
        ],
        [
          'create_presentation',
          {
            spec: {
              title: '禁止私网',
              slides: [
                {
                  kind: 'figure',
                  title: '私网',
                  image: 'https://127.0.0.1/image.png',
                  alt: 'test',
                },
              ],
            },
          },
          'BLOCKED_URL',
        ],
      ]) {
        const r = await client.callTool({ name, arguments: args });
        assert.equal(r.isError, true);
        assert.equal(r.structuredContent.error.code, code);
      }
      const external = new PptxGenJS();
      const s = external.addSlide();
      s.addText(
        [
          { text: '跨', options: { bold: true } },
          { text: '段关键词', options: { bold: true } },
        ],
        { x: 1, y: 1, w: 6, h: 1 },
      );
      await external.writeFile({ fileName: 'tests/tmp/runs.pptx' });
      const r = await call('read_presentation', { input: path.resolve('tests/tmp/runs.pptx') });
      const shape = r.slides[0].objects.find((o) => o.text === '跨段关键词');
      const patched = await call('patch_presentation', {
        input: path.resolve('tests/tmp/runs.pptx'),
        expectedSha256: r.sha256,
        changes: [
          {
            page: 1,
            shapeId: shape.shapeId,
            oldText: '跨段关键词',
            newText: '已替换',
            expectedMatches: 1,
          },
        ],
      });
      assert.equal(
        (await call('read_presentation', { input: patched.artifact.path })).slides[0].title,
        '已替换',
      );
      const mixed = await openPackage(await readFile('tests/tmp/runs.pptx'));
      const md = mixed.doc(mixed.slides()[0]);
      elements(md, NS.a, 'rPr')[1].setAttribute('i', '1');
      mixed.set(mixed.slides()[0], md);
      await writeFile('tests/tmp/mixed.pptx', await mixed.bytes());
      const mr = await call('read_presentation', { input: path.resolve('tests/tmp/mixed.pptx') });
      const denied = await client.callTool({
        name: 'patch_presentation',
        arguments: {
          input: path.resolve('tests/tmp/mixed.pptx'),
          expectedSha256: mr.sha256,
          changes: [
            {
              page: 1,
              shapeId: shape.shapeId,
              oldText: '跨段关键词',
              newText: '不应成功',
              expectedMatches: 1,
            },
          ],
        },
      });
      assert.equal(denied.structuredContent.error.code, 'MIXED_FORMAT');
      const zero = await client.callTool({
        name: 'patch_presentation',
        arguments: {
          input: path.resolve('tests/tmp/runs.pptx'),
          expectedSha256: r.sha256,
          changes: [
            {
              page: 1,
              shapeId: shape.shapeId,
              oldText: '不存在的词',
              newText: '不应成功',
              expectedMatches: 1,
            },
          ],
        },
      });
      assert.equal(zero.structuredContent.error.code, 'NO_MATCH');
    } finally {
      await client.close();
    }
  },
);

test(
  'PowerPoint-saved external deck: real reordered pages, native table and notes',
  { timeout: 120000 },
  async (t) => {
    if ((await detectRenderer())?.type !== 'powerpoint') {
      t.skip('PowerPoint-specific external fixture');
      return;
    }
    const ppt = new PptxGenJS();
    const nativeSlides = [];
    for (const title of ['第一页原文', '第二页原文', '第三页原文']) {
      const s = ppt.addSlide();
      nativeSlides.push(s);
      s.addText(title, { x: 0.7, y: 0.6, w: 8, h: 0.8, fontFace: 'Microsoft YaHei' });
      s.addNotes(title + '备注');
    }
    nativeSlides[1].addTable(
      [
        ['项目', '数值'],
        ['真实数据', '42'],
      ],
      { x: 1, y: 2, w: 8, fontFace: 'Microsoft YaHei' },
    );
    const file = path.resolve('tests/tmp/external-order.pptx'),
      saved = path.resolve('tests/tmp/external-saved.pptx');
    await ppt.writeFile({ fileName: file });
    const ps =
      '$a=New-Object -ComObject PowerPoint.Application; $p=$null; try{$p=$a.Presentations.Open($args[0],$false,$false,$false);$p.Slides.Item(3).MoveTo(1);$p.SaveAs($args[1],24)}finally{if($p){$p.Close()};if($a.Presentations.Count -eq 0){$a.Quit()}}';
    // Pass paths as process arguments rather than interpolating them into PowerShell code.
    await promisify(execFile)(
      'powershell.exe',
      ['-NoProfile', '-Command', `& { ${ps} }`, file, saved],
      { timeout: 60000, windowsHide: true },
    );
    const { client, call } = await connectStdio();
    try {
      const r = await call('read_presentation', { input: saved, range: { start: 1, end: 3 } });
      assert.deepEqual(
        r.slides.map((s) => s.title),
        ['第三页原文', '第一页原文', '第二页原文'],
      );
      assert.match(r.slides[0].notes, /第三页原文备注/);
      assert.deepEqual(r.slides[2].objects.find((o) => o.type === 'table').rows[1], [
        '真实数据',
        '42',
      ]);
    } finally {
      await client.close();
    }
  },
);

test(
  'HTTP: stateless real MCP client, download hash, bounded local input and traversal',
  { timeout: 120000 },
  async () => {
    const tcp = createTcpServer();
    await new Promise((r) => tcp.listen(0, '127.0.0.1', r));
    const port = tcp.address().port;
    await new Promise((r) => tcp.close(r));
    const base = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['build/index.js'], {
      env: {
        ...process.env,
        MCP_TRANSPORT: 'http',
        PORT: String(port),
        PUBLIC_BASE_URL: base,
        PPT_INPUT_DIR: path.resolve('tests/tmp'),
        PPT_ARTIFACT_DIR: path.resolve('tests/tmp/http-output'),
      },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    child.stderr.on('data', (b) => {
      stderr += b.toString();
    });
    const client = new Client({ name: 'http-integration', version: '1.0.0' });
    try {
      let healthy = false;
      for (let i = 0; i < 60; i++) {
        if (
          await fetch(base + '/health').then(
            (r) => r.ok,
            () => false,
          )
        ) {
          healthy = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 250));
      }
      assert.ok(healthy, stderr);
      const transport = new StreamableHTTPClientTransport(new URL(base + '/mcp'));
      await client.connect(transport);
      assert.equal(transport.sessionId, undefined);
      assert.ok((await client.listTools()).tools.some((t) => t.name === 'create_presentation'));
      const res = await client.callTool({
        name: 'create_presentation',
        arguments: {
          spec: {
            title: 'HTTP 中文实测',
            theme: 'business',
            slides: [{ kind: 'bullets', title: 'HTTP 正文', items: ['数据真实传输'] }],
          },
        },
      });
      assert.ok(!res.isError, JSON.stringify(res));
      const artifact = res.structuredContent.artifact,
        download = await fetch(artifact.downloadUrl);
      assert.equal(download.status, 200);
      assert.equal(hash(Buffer.from(await download.arrayBuffer())), artifact.sha256);
      const read = await client.callTool({
        name: 'read_presentation',
        arguments: { input: artifact.path },
      });
      assert.equal(read.structuredContent.slides[0].title, 'HTTP 正文');
      const blocked = await client.callTool({
        name: 'read_presentation',
        arguments: { input: path.resolve('package.json') },
      });
      assert.equal(blocked.structuredContent.error.code, 'PATH_OUTSIDE_INPUT');
      assert.equal((await fetch(base + '/files/not-an-id/a')).status, 404);
      assert.equal(
        (await fetch(base + '/mcp', { headers: { Origin: 'https://attacker.invalid' } })).status,
        403,
      );
    } finally {
      await client.close().catch(() => {});
      child.kill();
      await new Promise((r) => child.once('exit', r));
    }
  },
);
