import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import {
  Package,
  NS,
  elements,
  children,
  relPath,
  serialize,
  xml,
  targetPath,
  openPackage,
} from './package.js';
import { paragraphs, shapeId } from './read.js';
import { requireThat } from '../schema.js';
import { hash, inputBytes } from '../files.js';

const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
export function slidePart(pkg: Package, page: number) {
  const p = pkg.slides()[page - 1];
  requireThat(p, 'INVALID_PAGE', `Page ${page} does not exist.`);
  return p;
}
export function getShape(pkg: Package, page: number, id: string, type = 'sp') {
  const part = slidePart(pkg, page),
    doc = pkg.doc(part),
    shape = elements(doc, NS.p, type).find((s) => shapeId(s) === id);
  requireThat(shape, 'SHAPE_NOT_FOUND', `Shape ${id} of type ${type} is absent on page ${page}.`);
  return { part, doc, shape };
}
export function replaceText(
  shape: Element,
  oldText: string,
  newText: string,
  expectedMatches: number,
) {
  const matches = elements(shape, NS.a, 'p').flatMap((p) => {
    const runs = children(p).filter((n) => n.localName === 'r');
    const content = runs.map((r) => elements(r, NS.a, 't')[0]?.textContent || '').join('');
    const positions: number[] = [];
    let at = content.indexOf(oldText);
    while (at !== -1) {
      positions.push(at);
      at = content.indexOf(oldText, at + oldText.length);
    }
    return positions.map((start) => ({ runs, start, end: start + oldText.length }));
  });
  requireThat(
    matches.length === expectedMatches && matches.length > 0,
    'NO_MATCH',
    `Expected ${expectedMatches} matches, found ${matches.length}.`,
  );
  for (const { runs, start, end } of matches.reverse()) {
    let pos = 0;
    const spans = runs
      .map((r) => {
        const t = elements(r, NS.a, 't')[0],
          value = t?.textContent || '';
        const span = { r, t, value, start: pos, end: pos + value.length };
        pos += value.length;
        return span;
      })
      .filter((v) => v.end > start && v.start < end);
    const format = (r: Element) => {
      const rp = elements(r, NS.a, 'rPr')[0];
      return rp ? serialize(rp) : '';
    };
    requireThat(
      spans.every((s) => format(s.r) === format(spans[0].r)),
      'MIXED_FORMAT',
      'Replacement crosses differently formatted runs.',
    );
    const p = runs[0]?.parentNode as Element;
    requireThat(
      !elements(p, NS.a, 'fld').length && !elements(p, NS.a, 'br').length,
      'UNSUPPORTED_TEXT',
      'Paragraph contains fields or line breaks.',
    );
    spans.forEach((s, i) => {
      s.t.textContent =
        (i === 0 ? s.value.slice(0, Math.max(0, start - s.start)) + newText : '') +
        (i === spans.length - 1 ? s.value.slice(end - s.start) : '');
    });
  }
  return matches.length;
}
export function patch(pkg: Package, original: Buffer, expectedSha256: string, changes: any[]) {
  requireThat(
    hash(original) === expectedSha256,
    'VERSION_CONFLICT',
    'Input SHA-256 changed; read the presentation again.',
  );
  const applied = [];
  for (const c of changes) {
    const { part, doc, shape } = getShape(pkg, c.page, c.shapeId);
    const matches = replaceText(shape, c.oldText, c.newText, c.expectedMatches);
    pkg.set(part, doc);
    applied.push({ page: c.page, shapeId: c.shapeId, matches });
  }
  return applied;
}
export function reorder(pkg: Package, action: 'delete' | 'move', page: number, to?: number) {
  slidePart(pkg, page);
  const doc = pkg.doc('ppt/presentation.xml'),
    ids = elements(doc, NS.p, 'sldId'),
    node = ids[page - 1],
    parent = node.parentNode!;
  if (action === 'delete') {
    requireThat(ids.length > 1, 'INVALID_OPERATION', 'Cannot delete the last slide.');
    parent.removeChild(node);
    const rels = pkg.doc(relPath('ppt/presentation.xml'));
    const rel = elements(rels, NS.rel, 'Relationship').find(
      (r) => r.getAttribute('Id') === node.getAttributeNS(NS.r, 'id'),
    );
    if (rel) rel.parentNode!.removeChild(rel);
    pkg.set(relPath('ppt/presentation.xml'), rels);
  } else {
    requireThat(to && to >= 1 && to <= ids.length, 'INVALID_PAGE', 'Destination is outside deck.');
    parent.removeChild(node);
    const remaining = elements(doc, NS.p, 'sldId');
    parent.insertBefore(node, remaining[to - 1] || null);
  }
  pkg.set('ppt/presentation.xml', doc);
}
export function importSlide(
  dest: Package,
  source: Package,
  sourcePage: number,
  at: number,
  shareDesign = false,
) {
  requireThat(
    at >= 1 && at <= dest.slides().length + 1,
    'INVALID_PAGE',
    'Insertion position is outside deck.',
  );
  const map = new Map<string, string>(),
    token = randomUUID().replace(/-/g, '').slice(0, 12);
  const types = dest.doc('[Content_Types].xml'),
    sourceTypes = source.doc('[Content_Types].xml');
  const copy = (old: string): string => {
    if (map.has(old)) return map.get(old)!;
    if (
      shareDesign &&
      /^ppt\/(slideLayouts|slideMasters|notesMasters|theme)\//.test(old) &&
      dest.parts.has(old)
    )
      return old;
    requireThat(source.parts.has(old), 'INVALID_PPTX', `Missing linked part ${old}.`);
    const ext = path.posix.extname(old),
      next = path.posix.join(
        path.posix.dirname(old),
        path.posix.basename(old, ext) + '_' + token + ext,
      );
    map.set(old, next);
    dest.parts.set(next, source.parts.get(old)!);
    const override = elements(sourceTypes, CT, 'Override').find(
      (n) => n.getAttribute('PartName') === '/' + old,
    );
    if (override) {
      const clone = types.importNode(override, true);
      clone.setAttribute('PartName', '/' + next);
      types.documentElement.appendChild(clone);
    }
    const extension = ext.slice(1);
    if (!elements(types, CT, 'Default').some((n) => n.getAttribute('Extension') === extension)) {
      const def = elements(sourceTypes, CT, 'Default').find(
        (n) => n.getAttribute('Extension') === extension,
      );
      if (def) types.documentElement.appendChild(types.importNode(def, true));
    }
    if (source.parts.has(relPath(old))) {
      const rels = source.doc(relPath(old));
      for (const rel of elements(rels, NS.rel, 'Relationship'))
        if (rel.getAttribute('TargetMode') !== 'External') {
          const child = targetPath(old, rel.getAttribute('Target')!);
          rel.setAttribute('Target', path.posix.relative(path.posix.dirname(next), copy(child)));
        }
      dest.set(relPath(next), rels);
    }
    return next;
  };
  const next = copy(slidePart(source, sourcePage));
  dest.set('[Content_Types].xml', types);
  const pres = dest.doc('ppt/presentation.xml'),
    rels = dest.doc(relPath('ppt/presentation.xml')),
    ids = elements(pres, NS.p, 'sldId');
  const rid = 'rId' + token,
    rel = rels.createElementNS(NS.rel, 'Relationship');
  rel.setAttribute('Id', rid);
  rel.setAttribute('Type', NS.r + '/slide');
  rel.setAttribute('Target', path.posix.relative('ppt', next));
  rels.documentElement.appendChild(rel);
  const id = pres.createElementNS(NS.p, 'p:sldId');
  id.setAttribute('id', String(Math.max(255, ...ids.map((n) => Number(n.getAttribute('id')))) + 1));
  id.setAttributeNS(NS.r, 'r:id', rid);
  const list = elements(pres, NS.p, 'sldIdLst')[0];
  list.insertBefore(id, ids[at - 1] || null);
  // Imported masters must also appear in the presentation master list.
  let masters = elements(pres, NS.p, 'sldMasterIdLst')[0];
  if (!masters) {
    masters = pres.createElementNS(NS.p, 'p:sldMasterIdLst');
    pres.documentElement.insertBefore(masters, list);
  }
  let masterId = Math.max(
    2147483647,
    ...elements(masters, NS.p, 'sldMasterId').map((n) => Number(n.getAttribute('id'))),
    ...Array.from(dest.parts.keys())
      .filter((p) => /^ppt\/slideMasters\/[^/]+\.xml$/.test(p))
      .flatMap((p) =>
        elements(dest.doc(p), NS.p, 'sldLayoutId').map((n) => Number(n.getAttribute('id'))),
      ),
  );
  for (const [old, imported] of map)
    if (/^ppt\/slideMasters\/[^/]+\.xml$/.test(old)) {
      const r = rels.createElementNS(NS.rel, 'Relationship'),
        mid = 'rId' + randomUUID().replace(/-/g, '');
      r.setAttribute('Id', mid);
      r.setAttribute('Type', NS.r + '/slideMaster');
      r.setAttribute('Target', path.posix.relative('ppt', imported));
      rels.documentElement.appendChild(r);
      const m = pres.createElementNS(NS.p, 'p:sldMasterId');
      m.setAttribute('id', String(++masterId));
      m.setAttributeNS(NS.r, 'r:id', mid);
      masters.appendChild(m);
      const md = dest.doc(imported);
      for (const lid of elements(md, NS.p, 'sldLayoutId'))
        lid.setAttribute('id', String(++masterId));
      dest.set(imported, md);
    }
  for (const [old, imported] of map)
    if (/^ppt\/notesMasters\/[^/]+\.xml$/.test(old)) {
      let list = elements(pres, NS.p, 'notesMasterIdLst')[0];
      if (!list) {
        list = pres.createElementNS(NS.p, 'p:notesMasterIdLst');
        pres.documentElement.insertBefore(list, elements(pres, NS.p, 'sldSz')[0] || null);
      }
      const r = rels.createElementNS(NS.rel, 'Relationship'),
        rid = 'rIdNotesMaster' + randomUUID().replace(/-/g, '');
      r.setAttribute('Id', rid);
      r.setAttribute('Type', NS.r + '/notesMaster');
      r.setAttribute('Target', path.posix.relative('ppt', imported));
      rels.documentElement.appendChild(r);
      const n = pres.createElementNS(NS.p, 'p:notesMasterId');
      n.setAttributeNS(NS.r, 'r:id', rid);
      list.appendChild(n);
    }
  dest.set('ppt/presentation.xml', pres);
  dest.set(relPath('ppt/presentation.xml'), rels);
}
function addContentType(pkg: Package, part: string, contentType: string) {
  const doc = pkg.doc('[Content_Types].xml');
  if (!elements(doc, CT, 'Override').some((n) => n.getAttribute('PartName') === '/' + part)) {
    const n = doc.createElementNS(CT, 'Override');
    n.setAttribute('PartName', '/' + part);
    n.setAttribute('ContentType', contentType);
    doc.documentElement.appendChild(n);
    pkg.set('[Content_Types].xml', doc);
  }
}
export function setNotes(pkg: Package, page: number, notes: string) {
  const part = slidePart(pkg, page),
    existing = pkg.rels(part).find((r) => !r.external && r.type.endsWith('/notesSlide'));
  if (existing) {
    const doc = pkg.doc(existing.target);
    let body = elements(doc, NS.p, 'sp').find(
      (s) => elements(s, NS.p, 'ph')[0]?.getAttribute('type') === 'body',
    );
    if (!body) body = elements(doc, NS.p, 'sp')[0];
    requireThat(body, 'UNSUPPORTED_NOTES', 'Notes page has no body shape.');
    const tx = elements(body, NS.p, 'txBody')[0];
    requireThat(tx, 'UNSUPPORTED_NOTES', 'Notes body has no text.');
    for (const p of elements(tx, NS.a, 'p')) tx.removeChild(p);
    const pdoc = xml(`<a:p xmlns:a="${NS.a}"><a:r><a:t>${esc(notes)}</a:t></a:r></a:p>`);
    tx.appendChild(doc.importNode(pdoc.documentElement, true));
    pkg.set(existing.target, doc);
    return;
  }
  const name = `ppt/notesSlides/notes_${randomUUID().replace(/-/g, '')}.xml`;
  pkg.set(
    name,
    `<?xml version="1.0" encoding="UTF-8"?><p:notes xmlns:p="${NS.p}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${esc(notes)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`,
  );
  const rels = pkg.parts.has(relPath(part))
    ? pkg.doc(relPath(part))
    : xml(`<Relationships xmlns="${NS.rel}"/>`);
  const r = rels.createElementNS(NS.rel, 'Relationship');
  r.setAttribute('Id', 'rIdNotes' + randomUUID().replace(/-/g, ''));
  r.setAttribute('Type', NS.r + '/notesSlide');
  r.setAttribute('Target', path.posix.relative(path.posix.dirname(part), name));
  rels.documentElement.appendChild(r);
  pkg.set(relPath(part), rels);
  pkg.set(
    relPath(name),
    `<Relationships xmlns="${NS.rel}"><Relationship Id="rId1" Type="${NS.r}/slide" Target="${path.posix.relative(path.posix.dirname(name), part)}"/></Relationships>`,
  );
  addContentType(
    pkg,
    name,
    'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml',
  );
}
export async function replaceImage(
  pkg: Package,
  page: number,
  id: string,
  image: string,
  fit: string,
) {
  const { part, doc, shape } = getShape(pkg, page, id, 'pic'),
    blip = elements(shape, NS.a, 'blip')[0];
  const rels = pkg.doc(relPath(part)),
    rel = elements(rels, NS.rel, 'Relationship').find(
      (r) => r.getAttribute('Id') === blip.getAttributeNS(NS.r, 'embed'),
    );
  requireThat(rel, 'IMAGE_NOT_FOUND', 'Picture relationship is missing.');
  const ext = elements(shape, NS.a, 'ext')[0],
    w = Number(ext?.getAttribute('cx') || 914400),
    h = Number(ext?.getAttribute('cy') || 914400);
  const data = await sharp(await inputBytes(image, true), { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: Math.max(1, Math.round((w / 914400) * 160)),
      height: Math.max(1, Math.round((h / 914400) * 160)),
      fit: fit === 'contain' ? 'contain' : 'cover',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
    })
    .png()
    .toBuffer();
  const media = `ppt/media/image_${randomUUID().replace(/-/g, '')}.png`;
  pkg.set(media, data);
  addContentType(pkg, media, 'image/png');
  // A new relationship prevents replacing another picture that shares the old media ID.
  const r = rels.createElementNS(NS.rel, 'Relationship'),
    rid = 'rIdImg' + randomUUID().replace(/-/g, '');
  r.setAttribute('Id', rid);
  r.setAttribute('Type', NS.r + '/image');
  r.setAttribute('Target', path.posix.relative(path.posix.dirname(part), media));
  rels.documentElement.appendChild(r);
  blip.setAttributeNS(NS.r, 'r:embed', rid);
  for (const crop of elements(shape, NS.a, 'srcRect')) crop.parentNode?.removeChild(crop);
  pkg.set(relPath(part), rels);
  pkg.set(part, doc);
}
export async function updateChart(
  pkg: Package,
  page: number,
  id: string,
  categories: string[],
  series: { name: string; values: number[] }[],
) {
  const { part, shape } = getShape(pkg, page, id, 'graphicFrame');
  const c = elements(shape, NS.c, 'chart')[0];
  requireThat(c, 'CHART_NOT_FOUND', 'Object is not a native chart.');
  const r = pkg.rels(part).find((r) => r.id === c.getAttributeNS(NS.r, 'id') && !r.external);
  requireThat(r, 'CHART_NOT_FOUND', 'Chart relationship not found.');
  const doc = pkg.doc(r.target),
    ser = elements(doc, NS.c, 'ser');
  requireThat(ser.length === series.length, 'INVALID_CHART', 'Keep the original number of series.');
  requireThat(
    series.every((v) => v.values.length === categories.length),
    'INVALID_CHART',
    'Series length must match categories.',
  );
  const workbook = pkg.rels(r.target).find((r) => !r.external && r.type.endsWith('/package'));
  requireThat(workbook, 'WORKBOOK_NOT_FOUND', 'Chart has no embedded workbook.');
  const JSZip = (await import('jszip')).default,
    zip = await JSZip.loadAsync(pkg.parts.get(workbook.target)!);
  const wb = xml(await zip.file('xl/workbook.xml')!.async('string')),
    sns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const sheet = elements(wb, sns, 'sheet')[0],
    sheetName = sheet.getAttribute('name') || 'Sheet1';
  const wbRels = xml(await zip.file('xl/_rels/workbook.xml.rels')!.async('string'));
  const sheetRel = elements(wbRels, NS.rel, 'Relationship').find(
    (v) => v.getAttribute('Id') === sheet.getAttributeNS(NS.r, 'id'),
  );
  requireThat(sheetRel, 'INVALID_CHART', 'Workbook sheet relationship is missing.');
  const sheetPath = targetPath('xl/workbook.xml', sheetRel.getAttribute('Target')!);
  const col = (n: number) => {
    let v = '';
    for (n++; n; n = Math.floor((n - 1) / 26)) v = String.fromCharCode(65 + ((n - 1) % 26)) + v;
    return v;
  };
  ser.forEach((s, i) => {
    const sheetPrefix = `'${sheetName.replace(/'/g, "''")}'!`;
    const refs = {
      tx: `${sheetPrefix}$${col(i + 1)}$1`,
      cat: `${sheetPrefix}$A$2:$A$${categories.length + 1}`,
      val: `${sheetPrefix}$${col(i + 1)}$2:$${col(i + 1)}$${categories.length + 1}`,
    };
    for (const kind of ['tx', 'cat', 'val'] as const) {
      const n = elements(s, NS.c, kind)[0];
      requireThat(
        n,
        'UNSUPPORTED_CHART',
        'Only category charts with tx/cat/val series are supported.',
      );
      const values =
        kind === 'tx' ? [series[i].name] : kind === 'cat' ? categories : series[i].values;
      const numeric = kind === 'val',
        tag = numeric ? 'num' : 'str';
      const frag = xml(
        `<c:${kind} xmlns:c="${NS.c}"><c:${tag}Ref><c:f>${esc(refs[kind])}</c:f><c:${tag}Cache>${numeric ? '<c:formatCode>General</c:formatCode>' : ''}<c:ptCount val="${values.length}"/>${values.map((v, j) => `<c:pt idx="${j}"><c:v>${esc(String(v))}</c:v></c:pt>`).join('')}</c:${tag}Cache></c:${tag}Ref></c:${kind}>`,
      );
      n.parentNode!.replaceChild(doc.importNode(frag.documentElement, true), n);
    }
  });
  const rows: (string | number)[][] = [
    ['', ...series.map((v) => v.name)],
    ...categories.map((v, j) => [v, ...series.map((s) => s.values[j])]),
  ];
  const data = rows
    .map(
      (r, i) =>
        `<row r="${i + 1}">${r.map((v, j) => `<c r="${col(j)}${i + 1}"${typeof v === 'string' ? ' t="inlineStr"' : ''}>${typeof v === 'string' ? `<is><t xml:space="preserve">${esc(v)}</t></is>` : `<v>${v}</v>`}</c>`).join('')}</row>`,
    )
    .join('');
  const sd = xml(await zip.file(sheetPath)!.async('string')),
    sheetData = elements(sd, sns, 'sheetData')[0];
  const newData = xml(`<sheetData xmlns="${sns}">${data}</sheetData>`);
  sheetData.parentNode!.replaceChild(sd.importNode(newData.documentElement, true), sheetData);
  const dimension = elements(sd, sns, 'dimension')[0];
  if (dimension) dimension.setAttribute('ref', `A1:${col(series.length)}${rows.length}`);
  // Existing Excel table ranges must track resized chart data.
  for (const name of Object.keys(zip.files).filter((n) => /^xl\/tables\/.*\.xml$/.test(n))) {
    const d = xml(await zip.file(name)!.async('string'));
    d.documentElement.setAttribute('ref', `A1:${col(series.length)}${rows.length}`);
    elements(d, sns, 'autoFilter').forEach((n) =>
      n.setAttribute('ref', `A1:${col(series.length)}${rows.length}`),
    );
    zip.file(name, serialize(d));
  }
  zip.file(sheetPath, serialize(sd));
  pkg.set(workbook.target, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  pkg.set(r.target, doc);
}
