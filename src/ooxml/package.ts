import yauzl from 'yauzl';
import JSZip from 'jszip';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import path from 'node:path';
import { requireThat, ToolError } from '../schema.js';

export const NS = {
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
};
export const elements = (node: any, ns: string, local: string): Element[] =>
  Array.from(node.getElementsByTagNameNS(ns, local)) as Element[];
export const children = (node: any): Element[] =>
  Array.from(node.childNodes || []).filter((n: any) => n.nodeType === 1) as Element[];
export const xml = (s: string): Document => {
  requireThat(
    !/<!DOCTYPE|<!ENTITY/i.test(s),
    'INVALID_PPTX',
    'DTD and XML entities are not supported.',
  );
  let bad = false;
  const doc = new DOMParser({
    errorHandler: {
      warning: () => {
        bad = true;
      },
      error: () => {
        bad = true;
      },
      fatalError: () => {
        bad = true;
      },
    },
  }).parseFromString(s, 'application/xml');
  requireThat(!bad && doc.documentElement, 'INVALID_PPTX', 'Malformed XML part.');
  return doc as unknown as Document;
};
export const serialize = (d: Document | Element) => new XMLSerializer().serializeToString(d as any);
export const relPath = (part: string) =>
  path.posix.join(path.posix.dirname(part), '_rels', path.posix.basename(part) + '.rels');
export const targetPath = (part: string, target: string) =>
  target.startsWith('/')
    ? target.slice(1)
    : path.posix.normalize(path.posix.join(path.posix.dirname(part), target));
export class Package {
  constructor(public parts: Map<string, Buffer>) {}
  text(part: string) {
    const b = this.parts.get(part);
    requireThat(b, 'INVALID_PPTX', `Missing package part: ${part}`);
    return b.toString('utf8');
  }
  doc(part: string) {
    return xml(this.text(part));
  }
  set(part: string, doc: Document | Element | string | Buffer) {
    this.parts.set(
      part,
      Buffer.isBuffer(doc) ? doc : Buffer.from(typeof doc === 'string' ? doc : serialize(doc)),
    );
  }
  rels(part: string) {
    const p = relPath(part);
    if (!this.parts.has(p)) return [];
    return elements(this.doc(p), NS.rel, 'Relationship').map((n) => ({
      id: n.getAttribute('Id')!,
      type: n.getAttribute('Type')!,
      external: n.getAttribute('TargetMode') === 'External',
      target: targetPath(part, n.getAttribute('Target')!),
    }));
  }
  slides() {
    const rels = this.rels('ppt/presentation.xml');
    return elements(this.doc('ppt/presentation.xml'), NS.p, 'sldId').map((n) => {
      const id = n.getAttributeNS(NS.r, 'id');
      const r = rels.find((r) => r.id === id && !r.external);
      requireThat(r, 'INVALID_PPTX', 'Slide relationship is missing or external.');
      return r.target;
    });
  }
  async bytes() {
    const zip = new JSZip();
    for (const [name, bytes] of this.parts) zip.file(name, bytes);
    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }
}
export async function openPackage(bytes: Buffer): Promise<Package> {
  requireThat(
    bytes.subarray(0, 2).toString() === 'PK',
    'INVALID_PPTX',
    'Expected an unencrypted PPTX ZIP package, not legacy PPT or plain text.',
  );
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) return reject(new ToolError('INVALID_PPTX', 'Cannot open ZIP package.'));
      const parts = new Map<string, Buffer>();
      let total = 0;
      let count = 0;
      const fail = (e: unknown) => {
        zip.close();
        reject(e);
      };
      zip.on('error', fail);
      zip.on('entry', (entry) => {
        if (entry.fileName.endsWith('/')) return zip.readEntry();
        total += entry.uncompressedSize;
        count++;
        if (
          total > 150 * 1024 * 1024 ||
          count > 10000 ||
          entry.fileName.includes('..') ||
          parts.has(entry.fileName)
        )
          return fail(new ToolError('LIMIT_EXCEEDED', 'Unsafe or oversized PPTX package.'));
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream)
            return fail(new ToolError('INVALID_PPTX', 'Cannot decompress package part.'));
          const chunks: Buffer[] = [];
          let size = 0;
          stream.on('data', (b) => {
            size += b.length;
            if (size > entry.uncompressedSize || size > 150 * 1024 * 1024) {
              stream.destroy();
              fail(new ToolError('LIMIT_EXCEEDED', 'Decompression limit exceeded.'));
            } else chunks.push(b);
          });
          stream.on('error', fail);
          stream.on('end', () => {
            parts.set(entry.fileName, Buffer.concat(chunks));
            zip.readEntry();
          });
        });
      });
      zip.on('end', () => {
        try {
          const pkg = new Package(parts);
          requireThat(
            parts.has('[Content_Types].xml') && parts.has('ppt/presentation.xml'),
            'INVALID_PPTX',
            'Not a presentation package.',
          );
          pkg.slides();
          resolve(pkg);
        } catch (e) {
          reject(e);
        }
      });
      zip.readEntry();
    });
  });
}
