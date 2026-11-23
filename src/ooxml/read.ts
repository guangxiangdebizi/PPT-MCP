import { Package, NS, elements, children } from './package.js';
import { putArtifact } from '../files.js';
import { requireThat } from '../schema.js';

export const shapeId = (node: Element) =>
  elements(node, NS.p, 'cNvPr')[0]?.getAttribute('id') || '';
export const paragraphs = (node: Element) =>
  elements(node, NS.a, 'p')
    .map((p) =>
      children(p)
        .map((n) =>
          n.localName === 'br'
            ? '\n'
            : n.localName === 'r' || n.localName === 'fld'
              ? elements(n, NS.a, 't')
                  .map((t) => t.textContent || '')
                  .join('')
              : '',
        )
        .join(''),
    )
    .join('\n');
export function chartSeries(doc: Document) {
  return elements(doc, NS.c, 'ser').map((ser) => {
    const tx = elements(ser, NS.c, 'tx')[0];
    const cat = elements(ser, NS.c, 'cat')[0] || elements(ser, NS.c, 'xVal')[0];
    const val = elements(ser, NS.c, 'val')[0] || elements(ser, NS.c, 'yVal')[0];
    const values = (n?: Element) =>
      n
        ? elements(n, NS.c, 'pt')
            .sort((a, b) => Number(a.getAttribute('idx')) - Number(b.getAttribute('idx')))
            .map((pt) => elements(pt, NS.c, 'v')[0]?.textContent || '')
        : [];
    return {
      name: tx ? elements(tx, NS.c, 'v')[0]?.textContent || '' : '',
      categories: values(cat),
      values: values(val).map(Number),
    };
  });
}
export function notesText(pkg: Package, part: string) {
  const rel = pkg.rels(part).find((r) => !r.external && r.type.endsWith('/notesSlide'));
  if (!rel) return '';
  return elements(pkg.doc(rel.target), NS.p, 'sp')
    .filter((sp) => {
      const ph = elements(sp, NS.p, 'ph')[0];
      return !ph || ph.getAttribute('type') === 'body';
    })
    .map(paragraphs)
    .filter(Boolean)
    .join('\n');
}
export async function readDeck(
  pkg: Package,
  options: {
    range?: { start: number; end: number };
    includeNotes?: boolean;
    detail?: string;
    extractImages?: boolean;
  } = {},
) {
  const parts = pkg.slides(),
    start = options.range?.start || 1,
    end = options.range?.end || parts.length;
  requireThat(
    start <= parts.length && end <= parts.length,
    'INVALID_RANGE',
    `Page range must be within 1..${parts.length}.`,
  );
  const slides = [];
  for (let page = start; page <= end; page++) {
    const part = parts[page - 1],
      doc = pkg.doc(part),
      rels = pkg.rels(part),
      objects: any[] = [];
    for (const sp of elements(doc, NS.p, 'sp')) {
      const text = paragraphs(sp),
        ph = elements(sp, NS.p, 'ph')[0];
      const name = elements(sp, NS.p, 'cNvPr')[0]?.getAttribute('name');
      const off = elements(sp, NS.a, 'off')[0];
      objects.push({
        shapeId: shapeId(sp),
        type: 'text',
        name,
        text,
        placeholder: ph
          ? { type: ph.getAttribute('type') || 'body', index: ph.getAttribute('idx') || '0' }
          : undefined,
        y: Number(off?.getAttribute('y') || 0) / 914400,
      });
    }
    for (const frame of elements(doc, NS.p, 'graphicFrame')) {
      const tbl = elements(frame, NS.a, 'tbl')[0],
        c = elements(frame, NS.c, 'chart')[0];
      if (tbl)
        objects.push({
          shapeId: shapeId(frame),
          type: 'table',
          rows: elements(tbl, NS.a, 'tr').map((r) =>
            children(r)
              .filter((c) => c.localName === 'tc')
              .map(paragraphs),
          ),
        });
      else if (c) {
        const r = rels.find((r) => r.id === c.getAttributeNS(NS.r, 'id') && !r.external);
        if (r)
          objects.push({
            shapeId: shapeId(frame),
            type: 'chart',
            chartId: r.target,
            series: chartSeries(pkg.doc(r.target)),
          });
      } else objects.push({ shapeId: shapeId(frame), type: 'unsupported_graphic' });
    }
    for (const pic of elements(doc, NS.p, 'pic')) {
      const blip = elements(pic, NS.a, 'blip')[0],
        r = rels.find((r) => r.id === blip?.getAttributeNS(NS.r, 'embed') && !r.external);
      const nv = elements(pic, NS.p, 'cNvPr')[0];
      const object: any = {
        shapeId: shapeId(pic),
        type: 'image',
        alt: nv?.getAttribute('descr') || '',
        mediaPart: r?.target,
      };
      if (r && options.extractImages !== false) {
        const bytes = pkg.parts.get(r.target);
        if (bytes)
          object.artifact = await putArtifact(
            bytes,
            r.target.split('/').pop()!,
            r.target.endsWith('.svg')
              ? 'image/svg+xml'
              : r.target.endsWith('.jpg') || r.target.endsWith('.jpeg')
                ? 'image/jpeg'
                : 'image/png',
          );
      }
      objects.push(object);
    }
    if (elements(doc, NS.p, 'oleObj').length) objects.push({ type: 'unsupported_ole' });
    const texts = objects.filter((v) => v.type === 'text' && v.text.trim());
    const title =
      texts.find((v) => v.name === 'Title' || ['title', 'ctrTitle'].includes(v.placeholder?.type))
        ?.text ||
      texts.find((v) => v.y > 0.5 && v.y < 1.8)?.text ||
      texts[0]?.text ||
      '';
    const allText = objects
      .map(
        (v) =>
          v.text ||
          (v.rows
            ? v.rows.flat().join(' ')
            : v.series
              ? v.series.map((s: any) => [s.name, ...s.categories].join(' ')).join(' ')
              : ''),
      )
      .join(' ');
    const wordCount = allText.match(/[\u3400-\u9fff]|[A-Za-z0-9]+/g)?.length || 0;
    slides.push({
      page,
      title,
      wordCount,
      ...(options.detail !== 'outline' ? { objects: objects.map(({ y, ...v }) => v) } : {}),
      ...(options.includeNotes ? { notes: notesText(pkg, part) } : {}),
    });
  }
  return { slideCount: parts.length, slides };
}
