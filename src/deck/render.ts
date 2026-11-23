import PptxGenJS from 'pptxgenjs';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import hljs from 'highlight.js';
import { DOMParser } from '@xmldom/xmldom';
import { deckSchema, DeckSpec, SlideSpec, ToolError, requireThat } from '../schema.js';
import { inputBytes } from '../files.js';
import { themes, FONT, Theme } from './themes.js';
import { openPackage, elements, NS } from '../ooxml/package.js';
import { textUnits, metricWarning } from './metrics.js';

const W = 13.333333,
  H = 7.5,
  M = 0.65,
  CW = W - M * 2;
const require = createRequire(import.meta.url);
const pptxgen = PptxGenJS as unknown as { new (): any };
const lucideRoot = path.dirname(require.resolve('lucide-static/package.json'));
function wrap(s: string, capacity: number) {
  return s.split('\n').flatMap((line) => {
    const lines: string[] = [];
    let cur = '',
      units = 0;
    const tokens =
      line.match(/[A-Za-z0-9_]+(?:[.,][0-9]+)*(?:[\/-][A-Za-z0-9_]+)*|[^\x00-\xff]|./gu) || [];
    for (const token of tokens)
      for (const c of textUnits(token) > capacity ? Array.from(token) : [token]) {
        const n = textUnits(c);
        if (units + n > capacity && cur && !/^[，。、；：！？）】》]$/.test(c)) {
          lines.push(cur.trimEnd());
          cur = '';
          units = 0;
        }
        if (!cur && c === ' ') continue;
        cur += c;
        units += n;
      }
    lines.push(cur);
    return lines;
  });
}
function text(
  slide: any,
  value: string,
  x: number,
  y: number,
  w: number,
  h: number,
  options: any = {},
) {
  const { fontSize = 22, minSize = fontSize, ...rest } = options;
  let size = fontSize,
    lines = wrap(value, ((w * 72) / size) * 0.94);
  while ((lines.length * size * 1.4) / 72 > h && size > minSize) {
    size--;
    lines = wrap(value, ((w * 72) / size) * 0.94);
  }
  requireThat(
    (lines.length * size * 1.4) / 72 <= h + 0.04,
    'LAYOUT_OVERFLOW',
    `Text does not fit at minimum ${minSize} pt: ${value.slice(0, 60)}`,
    value.slice(0, 60),
  );
  slide.addText(lines.join('\n'), {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize: size,
    color: '252525',
    margin: 0,
    breakLine: false,
    paraSpaceAfterPt: 0,
    valign: 'middle',
    ...rest,
  });
}
function box(
  slide: any,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  radius = false,
) {
  slide.addShape(radius ? 'roundRect' : 'rect', {
    x,
    y,
    w,
    h,
    radius: 0.14,
    rectRadius: 0.14,
    fill: { color },
    line: { color, transparency: 100 },
  });
}
async function icon(
  slide: any,
  name: string | undefined,
  x: number,
  y: number,
  color: string,
  size = 0.36,
) {
  if (!name) return;
  requireThat(/^[a-z0-9-]+$/.test(name), 'INVALID_ICON', 'Use a Lucide kebab-case icon name.');
  let svg = await readFile(path.join(lucideRoot, 'icons', name + '.svg'), 'utf8').catch(() => {
    throw new ToolError('INVALID_ICON', `Unknown Lucide icon: ${name}`);
  });
  svg = svg
    .replace(/currentColor/g, '#' + color)
    .replace('width="24"', 'width="96"')
    .replace('height="24"', 'height="96"');
  const data = await sharp(Buffer.from(svg)).png().toBuffer();
  slide.addImage({
    data: 'image/png;base64,' + data.toString('base64'),
    x,
    y,
    w: size,
    h: size,
    altText: name,
  });
}
async function image(
  slide: any,
  ref: string,
  alt: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fit = 'cover',
) {
  const data = await inputBytes(ref, true);
  const png = await sharp(data, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: Math.round(w * 160),
      height: Math.round(h * 160),
      fit: fit === 'contain' ? 'contain' : 'cover',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
    })
    .png()
    .toBuffer();
  slide.addImage({ data: 'image/png;base64,' + png.toString('base64'), x, y, w, h, altText: alt });
}
function list(
  slide: any,
  items: string[],
  x: number,
  y: number,
  w: number,
  h: number,
  t: Theme,
  numbered = false,
) {
  const gap = 0.16,
    row = (h - gap * (items.length - 1)) / items.length;
  items.forEach((s, i) => {
    if (numbered)
      text(slide, String(i + 1).padStart(2, '0'), x, y + i * (row + gap), 0.5, row, {
        fontSize: 24,
        bold: true,
        color: t.accent,
      });
    else box(slide, x + 0.03, y + i * (row + gap) + row / 2 - 0.0375, 0.075, 0.075, t.accent);
    text(
      slide,
      s,
      x + (numbered ? 0.7 : 0.3),
      y + i * (row + gap),
      w - (numbered ? 0.7 : 0.3),
      row,
      { fontSize: 23, minSize: 20, color: t.ink },
    );
  });
}
function tableRows(s: any) {
  const widths = s.columns.map(() => CW / s.columns.length);
  const heights = s.rows.map((r: any[]) =>
    Math.max(
      0.52,
      ...r.map(
        (v, i) =>
          (wrap(String(v), (((widths[i] - 0.24) * 72) / 16) * 0.94).length * 16 * 1.4) / 72 + 0.18,
      ),
    ),
  );
  const groups: any[][] = [];
  let group: any[] = [],
    used = 0.66;
  s.rows.forEach((r: any[], i: number) => {
    requireThat(
      heights[i] < 4.1,
      'LAYOUT_OVERFLOW',
      'A single table row is too tall.',
      'rows.' + i,
    );
    if (used + heights[i] > 4.65 && group.length) {
      groups.push(group);
      group = [];
      used = 0.66;
    }
    group.push(r);
    used += heights[i];
  });
  if (group.length) groups.push(group);
  return groups;
}
function table(slide: any, columns: string[], rows: any[][], t: Theme, y = 1.9, height = 4.65) {
  const cell = (v: any, color: string, bold = false) => ({
    text: typeof v === 'boolean' ? (v ? '✓' : '×') : String(v),
    options: { color, bold, fontFace: FONT },
  });
  const data = [
    columns.map((v) => ({
      ...cell(v, 'FFFFFF', true),
      options: { ...cell(v, 'FFFFFF', true).options, fill: t.accent },
    })),
    ...rows.map((r, i) =>
      r.map((v) => ({
        ...cell(v, typeof v === 'boolean' ? (v ? t.accent : 'AF504A') : t.ink),
        options: {
          ...cell(v, typeof v === 'boolean' ? (v ? t.accent : 'AF504A') : t.ink).options,
          fill: i % 2 ? t.pale : 'FFFFFF',
        },
      })),
    ),
  ];
  const colW = CW / columns.length;
  let pos = y;
  const heights: number[] = [];
  data.forEach((r, i) => {
    const fontSize = i === 0 ? 17 : 16;
    const rowHeight = Math.max(
      i === 0 ? 0.65 : 0.52,
      ...r.map(
        (c) =>
          (wrap(c.text, (((colW - 0.26) * 72) / fontSize) * 0.94).length * fontSize * 1.4) / 72 +
          0.18,
      ),
    );
    requireThat(
      pos + rowHeight <= y + height + 0.04,
      'LAYOUT_OVERFLOW',
      'Table exceeds content area.',
      'rows',
    );
    heights.push(rowHeight);
    pos += rowHeight;
  });
  slide.addTable(data, {
    x: M,
    y,
    w: CW,
    h: heights.reduce((a, b) => a + b, 0),
    colW: columns.map(() => colW),
    rowH: heights,
    fontFace: FONT,
    fontSize: 16,
    margin: [6, 9, 6, 9],
    border: { type: 'solid', color: t.bg, pt: 1 },
    autoPage: false,
    valign: 'middle',
    bold: false,
    color: t.ink,
  });
}
export async function renderDeck(raw: DeckSpec, accentOverride?: string) {
  const spec = deckSchema.parse(raw),
    t = { ...themes[spec.theme], ...(accentOverride ? { accent: accentOverride } : {}) };
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = spec.author || 'PPT-MCP';
  pptx.subject = spec.title;
  pptx.title = spec.title;
  pptx.company = 'PPT-MCP';
  pptx.lang = 'zh-CN';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT, lang: 'zh-CN' };
  for (const [name, original] of Object.entries(themes)) {
    const theme = name === spec.theme ? t : original;
    pptx.defineSlideMaster({
      title: name,
      background: { color: theme.bg },
      objects: [
        {
          rect: {
            x: M,
            y: 0.48,
            w: 0.5,
            h: 0.055,
            fill: { color: theme.accent },
            line: { color: theme.accent },
          },
        },
        { line: { x: M, y: 6.98, w: CW, h: 0, line: { color: theme.pale, width: 1 } } },
      ],
      slideNumber: {
        x: 11.92,
        y: 7.08,
        w: 0.72,
        h: 0.2,
        color: theme.secondary,
        fontFace: FONT,
        fontSize: 10,
        align: 'right',
      },
    });
  }
  const pages: { inputIndex: number; pageStart: number; pageEnd: number }[] = [];
  let count = 0;
  for (let inputIndex = 0; inputIndex < spec.slides.length; inputIndex++) {
    const original: any = spec.slides[inputIndex];
    const variants: any[] = [];
    if (original.kind === 'table' || original.kind === 'comparison_table')
      tableRows(original).forEach((rows, i) =>
        variants.push({ ...original, rows, title: original.title + (i ? ` · 续 ${i + 1}` : '') }),
      );
    else variants.push(original);
    if (original.kind === 'question' && original.reveal === 'next_slide')
      variants.push({
        kind: 'quote',
        title: '答案与讲评',
        quote: original.answer,
        attribution: original.title,
        source: original.source,
        notes: original.notes,
      });
    const start = count + 1;
    for (const s of variants) {
      const slide: any = pptx.addSlide(spec.theme);
      count++;
      const hero = ['cover', 'section', 'ending'].includes(s.kind);
      text(slide, s.source || ' ', M, 7.08, 10.95, 0.2, { fontSize: 9, color: t.secondary });
      const notes = [
        s.notes,
        s.speakerPoints && `讲稿要点\n${s.speakerPoints}`,
        s.kind === 'question' && s.reveal === 'notes' && `答案与讲评\n${s.answer}`,
      ]
        .filter(Boolean)
        .join('\n\n');
      if (notes) slide.addNotes(notes);
      if (!hero) {
        text(slide, s.title, M, 0.76, CW, 0.91, {
          fontSize: 30,
          minSize: 24,
          bold: true,
          color: t.ink,
          objectName: 'Title',
        });
      }
      switch (s.kind) {
        case 'cover':
        case 'section':
        case 'ending': {
          box(slide, 8.8, 0, W - 8.8, 6.98, t.dark);
          box(slide, 9.48, 1.25, 2.52, 0.09, t.accent);
          box(slide, 9.48, 4.6, 2.52, 0.09, t.secondary);
          text(
            slide,
            s.kind === 'section'
              ? s.number || '01'
              : s.kind === 'ending'
                ? 'THANK\nYOU'
                : spec.theme.toUpperCase(),
            9.48,
            2,
            3.1,
            2,
            { fontSize: s.kind === 'section' ? 80 : 28, minSize: 26, bold: true, color: 'FFFFFF' },
          );
          text(
            slide,
            s.eyebrow || (s.kind === 'ending' ? '交流 · 讨论' : t.name),
            M,
            1.4,
            7.4,
            0.4,
            { fontSize: 16, color: t.accent, bold: true },
          );
          text(slide, s.title, M, 2.05, 7.5, 2.1, {
            fontSize: 40,
            minSize: 30,
            bold: true,
            color: t.ink,
            objectName: 'Title',
          });
          if (s.subtitle)
            text(slide, s.subtitle, M, 4.6, 7.35, 1.35, {
              fontSize: 22,
              minSize: 20,
              color: t.secondary,
            });
          break;
        }
        case 'bullets':
        case 'agenda': {
          await icon(slide, s.icon, 11.9, 1.87, t.accent, 0.5);
          list(slide, s.items, M, 1.95, CW - (s.icon ? 0.65 : 0), 4.55, t, s.kind === 'agenda');
          break;
        }
        case 'summary': {
          list(slide, s.items, M, 1.95, CW, s.actions?.length ? 2.05 : 4.55, t);
          if (s.actions?.length)
            table(
              slide,
              ['行动项', '负责人', '完成时间'],
              s.actions.map((a: any) => [a.task, a.owner, a.due]),
              t,
              4.35,
              2.4,
            );
          break;
        }
        case 'compare': {
          [s.left, s.right].forEach((c, i) => {
            const x = M + i * 6.18;
            box(slide, x, 1.95, 5.85, 4.68, i ? 'FFFFFF' : t.pale, true);
            text(slide, c.heading, x + 0.3, 2.18, 5.25, 0.65, {
              fontSize: 25,
              minSize: 22,
              bold: true,
              color: i ? t.secondary : t.accent,
            });
            list(slide, c.items, x + 0.3, 3.02, 5.2, 3.2, t);
          });
          break;
        }
        case 'stat': {
          const w = (CW - 0.22 * (s.stats.length - 1)) / s.stats.length;
          for (let i = 0; i < s.stats.length; i++) {
            const v = s.stats[i],
              x = M + (w + 0.22) * i;
            box(slide, x, 2.05, w, 4.35, 'FFFFFF', true);
            await icon(slide, v.icon, x + 0.25, 2.35, t.accent);
            text(slide, v.value, x + 0.25, 3, w - 0.5, 1.2, {
              fontSize: 48,
              minSize: 32,
              bold: true,
              color: t.accent,
            });
            text(slide, v.label, x + 0.25, 4.3, w - 0.5, 0.72, {
              fontSize: 23,
              minSize: 20,
              bold: true,
              color: t.ink,
            });
            if (v.detail)
              text(slide, v.detail, x + 0.25, 5.25, w - 0.5, 0.85, {
                fontSize: 20,
                color: t.secondary,
              });
          }
          break;
        }
        case 'process':
        case 'timeline': {
          const w = (CW - 0.2 * (s.steps.length - 1)) / s.steps.length;
          box(slide, M + 0.2, 2.65, CW - 0.4, 0.035, t.pale);
          for (let i = 0; i < s.steps.length; i++) {
            const v = s.steps[i],
              x = M + i * (w + 0.2);
            box(slide, x, 2.25, w, 0.85, i % 2 ? t.secondary : t.accent, true);
            text(slide, String(i + 1).padStart(2, '0'), x + 0.18, 2.34, w - 0.36, 0.5, {
              fontSize: 26,
              bold: true,
              color: 'FFFFFF',
            });
            await icon(slide, v.icon, x + w - 0.55, 2.48, 'FFFFFF', 0.3);
            text(slide, v.title, x, 3.42, w, 1.05, {
              fontSize: 23,
              minSize: 20,
              color: t.ink,
              bold: true,
            });
            if (v.text) text(slide, v.text, x, 4.65, w, 1.7, { fontSize: 20, color: t.secondary });
          }
          break;
        }
        case 'quote': {
          box(slide, M, 2.05, 0.08, 4.35, t.accent);
          text(slide, '“', M + 0.3, 1.95, 1, 0.9, { fontSize: 42, color: t.accent });
          text(slide, s.quote, M + 0.6, 2.95, CW - 1.2, 2.5, {
            fontSize: 32,
            minSize: 24,
            bold: true,
            color: t.ink,
          });
          if (s.attribution)
            text(slide, s.attribution, M + 0.6, 5.9, CW - 1.2, 0.55, {
              fontSize: 18,
              color: t.secondary,
            });
          break;
        }
        case 'question': {
          box(slide, M, 1.95, CW, 4.7, 'FFFFFF', true);
          text(slide, '自测 / THINK', M + 0.35, 2.18, CW - 0.7, 0.4, {
            fontSize: 15,
            color: t.accent,
            bold: true,
          });
          text(slide, s.prompt, M + 0.35, 2.87, CW - 0.7, s.choices ? 1.25 : 3, {
            fontSize: 28,
            minSize: 22,
            color: t.ink,
            bold: true,
          });
          if (s.choices) {
            const columns = s.choices.length > 3 ? 2 : 1;
            const rows = Math.ceil(s.choices.length / columns);
            const width = (CW - 0.7) / columns;
            s.choices.forEach((value: string, i: number) => {
              text(
                slide,
                `${String.fromCharCode(65 + i)}. ${value}`,
                M + 0.35 + Math.floor(i / rows) * width,
                4.35 + (i % rows) * 0.65,
                width - 0.18,
                0.56,
                { fontSize: 23, minSize: 20, color: t.ink },
              );
            });
          }
          break;
        }
        case 'figure': {
          await image(slide, s.image, s.alt, M, 1.9, CW, s.caption ? 4.05 : 4.75, s.fit);
          if (s.caption)
            text(slide, s.caption, M, 6.15, CW, 0.5, { fontSize: 18, color: t.secondary });
          break;
        }
        case 'image_text': {
          const ix = s.imageSide === 'left' ? M : 7.08,
            tx = s.imageSide === 'left' ? 7.08 : M;
          await image(slide, s.image, s.alt, ix, 1.95, 5.6, 4.65, s.fit);
          list(slide, s.items, tx, 2, 5.6, 4.55, t);
          break;
        }
        case 'gallery': {
          const cols = s.images.length <= 3 ? s.images.length : 3,
            rows = s.images.length <= 3 ? 1 : 2,
            w = (CW - (cols - 1) * 0.22) / cols,
            h = (4.65 - (rows - 1) * 0.22) / rows;
          for (let i = 0; i < s.images.length; i++) {
            const v = s.images[i],
              x = M + (i % cols) * (w + 0.22),
              y = 1.95 + Math.floor(i / cols) * (h + 0.22);
            await image(slide, v.image, v.alt, x, y, w, h - (v.caption ? 0.5 : 0), v.fit);
            if (v.caption)
              text(slide, v.caption, x, y + h - 0.4, w, 0.4, { fontSize: 16, color: t.ink });
          }
          break;
        }
        case 'team': {
          const w = (CW - 0.25 * (s.members.length - 1)) / s.members.length;
          for (let i = 0; i < s.members.length; i++) {
            const v = s.members[i],
              x = M + i * (w + 0.25);
            box(slide, x, 1.95, w, 4.65, 'FFFFFF', true);
            if (v.image) await image(slide, v.image, v.name, x + 0.25, 2.2, w - 0.5, 1.65);
            else {
              box(slide, x + 0.25, 2.2, w - 0.5, 1.65, t.pale);
              text(slide, v.name.slice(0, 1), x + 0.4, 2.5, w - 0.8, 1, {
                fontSize: 45,
                align: 'center',
                color: t.accent,
              });
            }
            text(slide, v.name, x + 0.25, 4.05, w - 0.5, 0.6, {
              fontSize: 25,
              minSize: 20,
              bold: true,
              color: t.ink,
            });
            text(slide, v.role, x + 0.25, 4.8, w - 0.5, 0.55, { fontSize: 20, color: t.accent });
            if (v.description)
              text(slide, v.description, x + 0.25, 5.55, w - 0.5, 0.8, {
                fontSize: 20,
                color: t.secondary,
              });
          }
          break;
        }
        case 'chart': {
          const series = s.series.map((v: any) => ({
            name: v.name,
            labels: s.categories,
            values: v.values,
          }));
          const colors = [t.accent, t.secondary, '7B9BAA', 'D6A456', '8880AD', '68A599'];
          const opts: any = {
            x: M,
            y: 2.12,
            w: CW,
            h: 4.35,
            catAxisLabelFontFace: FONT,
            catAxisLabelFontSize: 14,
            valAxisLabelFontFace: FONT,
            valAxisLabelFontSize: 12,
            chartColors: colors,
            showLegend: s.series.length > 1 || s.chartType === 'pie',
            legendPos: 'b',
            legendFontFace: FONT,
            legendFontSize: 14,
            showValue: s.chartType !== 'pie',
            showCatName: false,
            dataLabelPosition: s.chartType === 'pie' ? 'bestFit' : 'outEnd',
            dataLabelFormatCode: s.chartType === 'pie' ? '0.0%' : 'General',
            dataLabelColor: t.ink,
            dataLabelBkgrdColor: t.bg,
            dataLabelFormatSymbol: s.unit,
            showTitle: false,
            showBorder: false,
            showMarker: true,
            markerSize: 6,
            catAxisLabelColor: t.ink,
            valAxisLabelColor: t.secondary,
            valGridLine: { color: t.pale, width: 1 },
            catAxisLineShow: false,
            valAxisLineShow: false,
            showCatNameInLegend: true,
            showValAxisTitle: true,
            valAxisTitle: s.unit,
            valAxisTitleFontSize: 12,
            valAxisTitleFontFace: FONT,
            showCatNameInLabel: false,
            showPercent: s.chartType === 'pie',
            showLeaderLines: true,
            holeSize: 50,
            showSerName: false,
          };
          if (s.chartType === 'combo') {
            const bars = series.filter(
              (_: any, i: number) =>
                (s.series[i].type || (i === series.length - 1 ? 'line' : 'bar')) === 'bar',
            );
            const lines = series.filter(
              (_: any, i: number) =>
                (s.series[i].type || (i === series.length - 1 ? 'line' : 'bar')) === 'line',
            );
            requireThat(
              bars.length && lines.length,
              'INVALID_CHART',
              'Combo requires both bar and line series.',
            );
            slide.addChart(
              [
                {
                  type: pptx.ChartType.bar,
                  data: bars,
                  options: {
                    barDir: 'col',
                    chartColors: [t.accent],
                    dataLabelPosition: 'inEnd',
                    dataLabelColor: 'FFFFFF',
                  },
                },
                {
                  type: pptx.ChartType.line,
                  data: lines,
                  options: {
                    secondaryValAxis: true,
                    secondaryCatAxis: true,
                    chartColors: [t.secondary],
                    lineSize: 3,
                    showMarker: true,
                    dataLabelPosition: 't',
                  },
                },
              ],
              {
                ...opts,
                dataLabelPosition: 't',
                valAxes: [
                  {
                    valAxisMinVal: Math.min(0, ...bars.flatMap((v: any) => v.values)),
                    valAxisTitle: s.unit,
                    showValAxisTitle: true,
                    valAxisTitleFontFace: FONT,
                    valAxisTitleFontSize: 12,
                  },
                  {
                    valAxisTitle: s.lineUnit || s.unit,
                    showValAxisTitle: true,
                    valAxisTitleFontFace: FONT,
                    valAxisTitleFontSize: 12,
                    valGridLine: { style: 'none' },
                  },
                ],
                catAxes: [{ catAxisLabelPos: 'low' }, { catAxisHidden: true }],
              },
            );
          } else
            slide.addChart(
              s.chartType === 'stacked_bar' ? pptx.ChartType.bar : s.chartType,
              series,
              {
                ...opts,
                dataLabelPosition:
                  s.chartType === 'stacked_bar'
                    ? 'ctr'
                    : s.chartType === 'line'
                      ? 't'
                      : opts.dataLabelPosition,
                barDir: 'col',
                barGrouping: s.chartType === 'stacked_bar' ? 'stacked' : 'clustered',
              },
            );
          break;
        }
        case 'table':
        case 'comparison_table':
          table(slide, s.columns, s.rows, t);
          break;
        case 'swot':
        case 'matrix': {
          const quadrants =
            s.kind === 'swot'
              ? [
                  { heading: 'S · 优势', items: s.strengths },
                  { heading: 'W · 劣势', items: s.weaknesses },
                  { heading: 'O · 机会', items: s.opportunities },
                  { heading: 'T · 威胁', items: s.threats },
                ]
              : s.quadrants;
          quadrants.forEach((v: any, i: number) => {
            const x = M + (i % 2) * 6.18,
              y = 1.95 + Math.floor(i / 2) * 2.42;
            box(slide, x, y, 5.85, 2.2, i % 2 ? 'FFFFFF' : t.pale, true);
            text(slide, v.heading, x + 0.25, y + 0.16, 5.35, 0.45, {
              fontSize: 22,
              minSize: 20,
              color: t.accent,
              bold: true,
            });
            list(slide, v.items, x + 0.25, y + 0.78, 5.35, 1.18, t);
          });
          if (s.kind === 'matrix')
            text(slide, `${s.yLabel} ↑    ·    ${s.xLabel} →`, M, 6.65, CW, 0.22, {
              fontSize: 10,
              color: t.secondary,
              align: 'right',
            });
          break;
        }
        case 'code': {
          const lines = s.code.replace(/\t/g, '    ').split('\n');
          requireThat(
            lines.length <= 17 && lines.every((v: string) => textUnits(v) <= 78),
            'LAYOUT_OVERFLOW',
            'Code supports at most 17 lines of 78 character units.',
            'code',
          );
          box(slide, M, 1.95, CW, 4.65, '182532', true);
          const language = hljs.getLanguage(s.language) ? s.language : 'plaintext';
          const html = hljs.highlight(s.code.replace(/\t/g, '    '), { language }).value;
          const doc = new DOMParser().parseFromString('<pre>' + html + '</pre>', 'text/xml');
          const runs: any[] = [],
            colors: Record<string, string> = {
              keyword: 'C8A5F5',
              string: 'A7D7A0',
              number: 'E8BB80',
              comment: '8298AA',
              title: '82C7E5',
              literal: 'E8BB80',
              built_in: '82C7E5',
              attr: '82C7E5',
            };
          const visit = (node: any, color: string) => {
            if (node.nodeType === 3) runs.push({ text: node.data, options: { color } });
            else {
              const cls = node.getAttribute?.('class') || '';
              const c =
                Object.entries(colors).find(([key]) => cls.includes('hljs-' + key))?.[1] || color;
              for (const n of Array.from(node.childNodes || [])) visit(n, c);
            }
          };
          visit(doc.documentElement, 'E5EFF6');
          slide.addText(runs, {
            x: M + 0.3,
            y: 2.2,
            w: CW - 0.6,
            h: 4.1,
            fontFace: 'Consolas',
            fontSize: 16,
            margin: 0,
            valign: 'top',
            lineSpacingMultiple: 1.05,
            breakLine: false,
          });
          if (s.caption)
            text(slide, s.caption, M, 6.68, CW, 0.2, { fontSize: 10, color: t.secondary });
          break;
        }
      }
    }
    pages.push({ inputIndex, pageStart: start, pageEnd: count });
  }
  requireThat(count <= 160, 'LIMIT_EXCEEDED', 'Deck exceeds 160 rendered pages.');
  const buffer = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  const pkg = await openPackage(buffer);
  for (const part of pkg.slides()) {
    const doc = pkg.doc(part);
    elements(doc, NS.p, 'cNvPr').forEach((n, i) => n.setAttribute('id', String(i + 1)));
    pkg.set(part, doc);
  }
  // Explicit Latin/East Asian fallbacks keep CJK runs stable in Office and Linux renderers.
  for (const part of pkg.parts.keys())
    if (/^ppt\/theme\/theme\d+\.xml$/.test(part)) {
      const doc = pkg.doc(part);
      elements(doc, NS.a, 'ea').forEach((n) => n.setAttribute('typeface', FONT));
      for (const font of elements(doc, NS.a, 'font'))
        if (['Hans', 'Hant'].includes(font.getAttribute('script') || ''))
          font.setAttribute('typeface', 'PingFang SC');
      for (const [key, color] of [
        ['accent1', t.accent],
        ['accent2', t.secondary],
      ] as const) {
        const parent = elements(doc, NS.a, key)[0];
        const rgb = parent && elements(parent, NS.a, 'srgbClr')[0];
        if (rgb) rgb.setAttribute('val', color);
      }
      pkg.set(part, doc);
    }
  return {
    buffer: await pkg.bytes(),
    slideCount: count,
    pages,
    warnings: metricWarning ? [metricWarning] : [],
  };
}
