import { Package, NS, elements, children, xml, relPath } from './package.js';
import { importSlide, replaceText, setNotes } from './edit.js';
import { paragraphs, shapeId } from './read.js';
import { inputBytes } from '../files.js';
import { requireThat } from '../schema.js';
import sharp from 'sharp';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function layouts(pkg: Package) {
  return Array.from(pkg.parts.keys())
    .filter((p) => /^ppt\/slideLayouts\/[^/]+\.xml$/.test(p))
    .map((part) => {
      const doc = pkg.doc(part),
        name =
          elements(doc, NS.p, 'cSld')[0]?.getAttribute('name') ||
          doc.documentElement.getAttribute('type') ||
          part;
      return {
        name,
        part,
        placeholders: elements(doc, NS.p, 'sp').flatMap((s) => {
          const ph = elements(s, NS.p, 'ph')[0];
          return ph
            ? [
                {
                  shapeId: shapeId(s),
                  type: ph.getAttribute('type') || 'body',
                  index: ph.getAttribute('idx') || '0',
                  text: paragraphs(s),
                },
              ]
            : [];
        }),
      };
    });
}
function setShapeText(shape: Element, value: string) {
  const tx = elements(shape, NS.p, 'txBody')[0];
  requireThat(tx, 'PLACEHOLDER_NOT_FOUND', 'Placeholder has no text body.');
  const doc = shape.ownerDocument!,
    old = elements(tx, NS.a, 'p')[0];
  const paragraphStyle = old ? children(old).find((v) => v.localName === 'pPr') : undefined;
  const runStyle = old
    ? elements(old, NS.a, 'rPr')[0] ||
      elements(old, NS.a, 'defRPr')[0] ||
      elements(old, NS.a, 'endParaRPr')[0]
    : undefined;
  for (const p of elements(tx, NS.a, 'p')) tx.removeChild(p);
  value.split('\n').forEach((line) => {
    const p = doc.createElementNS(NS.a, 'a:p');
    if (paragraphStyle) p.appendChild(paragraphStyle.cloneNode(true));
    const r = doc.createElementNS(NS.a, 'a:r');
    if (runStyle) {
      const rp = doc.createElementNS(NS.a, 'a:rPr');
      for (let i = 0; i < runStyle.attributes.length; i++) {
        const a = runStyle.attributes.item(i)!;
        rp.setAttribute(a.name, a.value);
      }
      for (const n of children(runStyle)) rp.appendChild(n.cloneNode(true));
      r.appendChild(rp);
    }
    const t = doc.createElementNS(NS.a, 'a:t');
    t.textContent = line;
    r.appendChild(t);
    p.appendChild(r);
    tx.appendChild(p);
  });
}
async function placeholderImage(
  pkg: Package,
  part: string,
  doc: Document,
  shape: Element,
  ref: string,
) {
  let xfrm = elements(shape, NS.a, 'xfrm')[0];
  if (!xfrm) {
    const ph = elements(shape, NS.p, 'ph')[0],
      layout = pkg.rels(part).find((r) => !r.external && r.type.endsWith('/slideLayout'));
    if (ph && layout) {
      const inherited = elements(pkg.doc(layout.target), NS.p, 'sp').find((s) => {
        const p = elements(s, NS.p, 'ph')[0];
        return (
          p &&
          (p.getAttribute('idx') || '0') === (ph.getAttribute('idx') || '0') &&
          (p.getAttribute('type') || 'body') === (ph.getAttribute('type') || 'body')
        );
      });
      if (inherited) xfrm = elements(inherited, NS.a, 'xfrm')[0];
    }
  }
  requireThat(
    xfrm,
    'UNSUPPORTED_PLACEHOLDER',
    'Picture placeholder needs explicit geometry in slide or layout.',
  );
  const ext = elements(xfrm, NS.a, 'ext')[0],
    w = Number(ext?.getAttribute('cx') || 914400),
    h = Number(ext?.getAttribute('cy') || 914400);
  const png = await sharp(await inputBytes(ref, true), { limitInputPixels: 40_000_000 })
    .resize({
      width: Math.round((w / 914400) * 160),
      height: Math.round((h / 914400) * 160),
      fit: 'cover',
    })
    .png()
    .toBuffer();
  const media = `ppt/media/template_${randomUUID().replace(/-/g, '')}.png`,
    rid = 'rIdImg' + randomUUID().replace(/-/g, '');
  pkg.set(media, png);
  const rels = pkg.doc(relPath(part)),
    r = rels.createElementNS(NS.rel, 'Relationship');
  r.setAttribute('Id', rid);
  r.setAttribute('Type', NS.r + '/image');
  r.setAttribute('Target', path.posix.relative(path.posix.dirname(part), media));
  rels.documentElement.appendChild(r);
  pkg.set(relPath(part), rels);
  const ct = pkg.doc('[Content_Types].xml'),
    n = ct.createElementNS(ct.documentElement.namespaceURI, 'Override');
  n.setAttribute('PartName', '/' + media);
  n.setAttribute('ContentType', 'image/png');
  ct.documentElement.appendChild(n);
  pkg.set('[Content_Types].xml', ct);
  const frag = xml(
    `<p:pic xmlns:p="${NS.p}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><p:nvPicPr><p:cNvPr id="${shapeId(shape)}" name="Picture"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`,
  );
  const pic = doc.importNode(frag.documentElement, true);
  const ph = elements(shape, NS.p, 'ph')[0];
  if (ph) elements(pic, NS.p, 'nvPr')[0].appendChild(doc.importNode(ph, true));
  elements(pic, NS.p, 'spPr')[0].insertBefore(
    doc.importNode(xfrm, true),
    elements(pic, NS.a, 'prstGeom')[0],
  );
  shape.parentNode!.replaceChild(pic, shape);
}
export async function fillTemplate(pkg: Package, variables: Record<string, string>, pages?: any[]) {
  const source = new Package(new Map(pkg.parts));
  if (pages?.length) {
    const originalCount = pkg.slides().length,
      available = layouts(source);
    for (const page of pages) {
      const layout = available.find((l) => l.name === page.layout || l.part === page.layout);
      requireThat(
        layout,
        'LAYOUT_NOT_FOUND',
        `Unknown layout ${page.layout}. Available: ${available.map((l) => l.name).join(', ')}`,
      );
      const prototype = source
        .slides()
        .findIndex((p) =>
          source.rels(p).some((r) => r.type.endsWith('/slideLayout') && r.target === layout.part),
        );
      const sourcePage = prototype + 1;
      if (prototype < 0) {
        // Build a slide from an unused native layout without flattening its master.
        const base = source.slides()[0],
          d = xml(
            `<p:sld xmlns:p="${NS.p}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
          ),
          tree = elements(d, NS.p, 'spTree')[0];
        const ld = source.doc(layout.part);
        for (const n of children(elements(ld, NS.p, 'spTree')[0]).filter(
          (n) => ['sp', 'pic'].includes(n.localName) && elements(n, NS.p, 'ph').length > 0,
        ))
          tree.appendChild(d.importNode(n, true));
        const ephemeral = new Package(new Map(source.parts));
        ephemeral.set(base, d);
        const rd = source.parts.has(relPath(layout.part))
          ? source.doc(relPath(layout.part))
          : xml(`<Relationships xmlns="${NS.rel}"/>`);
        for (const r of elements(rd, NS.rel, 'Relationship')) {
          if (r.getAttribute('Type')?.endsWith('/slideMaster')) r.parentNode!.removeChild(r);
          else if (r.getAttribute('TargetMode') !== 'External')
            r.setAttribute(
              'Target',
              path.posix.relative(
                path.posix.dirname(base),
                source.rels(layout.part).find((v) => v.id === r.getAttribute('Id'))!.target,
              ),
            );
        }
        const layoutRel = rd.createElementNS(NS.rel, 'Relationship');
        layoutRel.setAttribute('Id', 'rIdLayout' + randomUUID().replace(/-/g, ''));
        layoutRel.setAttribute('Type', NS.r + '/slideLayout');
        layoutRel.setAttribute(
          'Target',
          path.posix.relative(path.posix.dirname(base), layout.part),
        );
        rd.documentElement.appendChild(layoutRel);
        ephemeral.set(relPath(base), rd);
        importSlide(pkg, ephemeral, 1, pkg.slides().length + 1, true);
      } else importSlide(pkg, source, sourcePage, pkg.slides().length + 1, true);
      const part = pkg.slides().at(-1)!,
        doc = pkg.doc(part),
        tree = elements(doc, NS.p, 'spTree')[0];
      // Make inherited placeholders addressable when a prototype omits them.
      const nativeLayout = pkg.rels(part).find((r) => r.type.endsWith('/slideLayout'))!;
      for (const inherited of elements(pkg.doc(nativeLayout.target), NS.p, 'sp')) {
        const ph = elements(inherited, NS.p, 'ph')[0];
        if (!ph) continue;
        const idx = ph.getAttribute('idx') || '0',
          type = ph.getAttribute('type') || 'body';
        if (
          !elements(doc, NS.p, 'sp').some((s) => {
            const p = elements(s, NS.p, 'ph')[0];
            return (
              p &&
              (p.getAttribute('idx') || '0') === idx &&
              (p.getAttribute('type') || 'body') === type
            );
          })
        ) {
          const clone = doc.importNode(inherited, true);
          const nv = elements(clone, NS.p, 'cNvPr')[0];
          nv.setAttribute(
            'id',
            String(
              Math.max(
                1,
                ...elements(doc, NS.p, 'cNvPr').map((n) => Number(n.getAttribute('id'))),
              ) + 1,
            ),
          );
          tree.appendChild(clone);
        }
      }
      for (const fill of page.placeholders || []) {
        const candidates = [...elements(doc, NS.p, 'sp'), ...elements(doc, NS.p, 'pic')];
        const shape = candidates.find((s) => {
          if (fill.shapeId) return shapeId(s) === fill.shapeId;
          const ph = elements(s, NS.p, 'ph')[0];
          return (
            ph &&
            (!fill.index || (ph.getAttribute('idx') || '0') === fill.index) &&
            (fill.type === 'title'
              ? ['title', 'ctrTitle'].includes(ph.getAttribute('type') || '')
              : fill.type === 'body'
                ? ['body', 'obj', 'subTitle'].includes(ph.getAttribute('type') || 'body')
                : fill.type === (ph.getAttribute('type') || 'body'))
          );
        });
        requireThat(
          shape,
          'PLACEHOLDER_NOT_FOUND',
          `Placeholder not found in ${page.layout}: ${JSON.stringify(fill)}`,
        );
        if (fill.text !== undefined) setShapeText(shape, fill.text);
        if (fill.image) await placeholderImage(pkg, part, doc, shape, fill.image);
      }
      pkg.set(part, doc);
      if (page.notes !== undefined) setNotes(pkg, pkg.slides().length, page.notes);
    }
    const doc = pkg.doc('ppt/presentation.xml');
    const ids = elements(doc, NS.p, 'sldId');
    for (const n of ids.slice(0, originalCount)) n.parentNode!.removeChild(n);
    pkg.set('ppt/presentation.xml', doc);
  }
  for (const part of Array.from(pkg.parts.keys()).filter((p) =>
    /^ppt\/(slides|slideMasters|slideLayouts)\/[^/]+\.xml$/.test(p),
  )) {
    const doc = pkg.doc(part);
    let changed = false;
    for (const s of elements(doc, NS.p, 'sp'))
      for (const [key, value] of Object.entries(variables)) {
        const needle = '{{' + key + '}}';
        const count = paragraphs(s).split(needle).length - 1;
        if (count) {
          replaceText(s, needle, value, count);
          changed = true;
        }
      }
    if (changed) pkg.set(part, doc);
  }
}
