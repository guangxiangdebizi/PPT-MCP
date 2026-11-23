import { readFile, realpath, mkdir, writeFile, rename, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { requireThat, ToolError } from './schema.js';

export const MAX_INPUT = 30 * 1024 * 1024;
export const outputDir = () => path.resolve(process.env.PPT_ARTIFACT_DIR || './output');
export const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
export const inside = (root: string, file: string) => {
  const r = path.relative(root, file);
  return r === '' || (!r.startsWith('..') && !path.isAbsolute(r));
};
function publicIP(ip: string): boolean {
  if (ip.includes(':')) return /^2[0-9a-f]{3}:/i.test(ip) && !/^2001:(db8|0):/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0)) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 198 && (b === 18 || b === 19))
  );
}
export async function fetchPublic(input: string): Promise<Buffer> {
  const u = new URL(input);
  requireThat(
    u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443'),
    'INVALID_URL',
    'Only public HTTPS URLs on port 443 are allowed.',
  );
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const allowedHosts = (process.env.PPT_ALLOWED_HTTPS_HOSTS || '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (allowedHosts.length)
    requireThat(
      !isIP(host) && allowedHosts.includes(host.toLowerCase()),
      'BLOCKED_URL',
      'URL hostname is not in PPT_ALLOWED_HTTPS_HOSTS.',
    );
  else {
    const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    requireThat(
      addresses.length && addresses.every((a) => publicIP(a.address)),
      'BLOCKED_URL',
      'URL must resolve to public addresses.',
    );
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(u, { signal: AbortSignal.timeout(20000), redirect: 'error' });
      if ((response.status === 429 || response.status >= 500) && attempt < 2) {
        await response.body?.cancel();
        await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
        continue;
      }
      requireThat(response.ok, 'FETCH_FAILED', `HTTPS returned ${response.status}.`);
      requireThat(
        Number(response.headers.get('content-length') || 0) <= MAX_INPUT,
        'LIMIT_EXCEEDED',
        'Remote file exceeds 30 MiB.',
      );
      const chunks: Buffer[] = [];
      let size = 0;
      if (response.body)
        for await (const bytes of response.body) {
          size += bytes.length;
          if (size > MAX_INPUT) {
            await response.body.cancel().catch(() => {});
            throw new ToolError('LIMIT_EXCEEDED', 'Remote file exceeds 30 MiB.');
          }
          chunks.push(Buffer.from(bytes));
        }
      return Buffer.concat(chunks);
    } catch (e) {
      if (e instanceof ToolError || attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
  throw new ToolError('FETCH_FAILED', 'Download failed.', undefined, true);
}
export async function inputBytes(input: string, image = false): Promise<Buffer> {
  if (input.startsWith('https://')) return fetchPublic(input);
  if (image && input.startsWith('data:image/')) {
    requireThat(
      /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=\r\n]+$/.test(input),
      'INVALID_IMAGE',
      'Expected base64 image data URI.',
    );
    const b = Buffer.from(input.slice(input.indexOf(',') + 1), 'base64');
    requireThat(b.length <= MAX_INPUT, 'LIMIT_EXCEEDED', 'Image exceeds 30 MiB.');
    return b;
  }
  requireThat(!/^[a-z]+:\/\//i.test(input), 'INVALID_URL', 'Use a local path or HTTPS URL.');
  const file = await realpath(path.resolve(input)).catch(() => {
    throw new ToolError('FILE_NOT_FOUND', `Input not found: ${input}`);
  });
  if (process.env.MCP_TRANSPORT === 'http') {
    requireThat(
      process.env.PPT_INPUT_DIR,
      'INPUT_DIR_REQUIRED',
      'Set PPT_INPUT_DIR for HTTP local file inputs.',
    );
    const root = await realpath(path.resolve(process.env.PPT_INPUT_DIR));
    requireThat(
      inside(root, file),
      'PATH_OUTSIDE_INPUT',
      'HTTP input must be inside PPT_INPUT_DIR.',
    );
  }
  const info = await stat(file);
  requireThat(
    info.isFile() && info.size <= MAX_INPUT,
    'LIMIT_EXCEEDED',
    'Expected a regular file of at most 30 MiB.',
  );
  return readFile(file);
}
export async function putArtifact(
  bytes: Buffer,
  name: string,
  mimeType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
) {
  const id = randomUUID();
  const fileName = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 140);
  const dir = path.join(outputDir(), id);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, fileName);
  await writeFile(file + '.tmp', bytes);
  await rename(file + '.tmp', file);
  const artifact: {
    path: string;
    fileName: string;
    bytes: number;
    sha256: string;
    mimeType: string;
    downloadUrl?: string;
  } = { path: file, fileName, bytes: bytes.length, sha256: hash(bytes), mimeType };
  if (process.env.PUBLIC_BASE_URL)
    artifact.downloadUrl = `${process.env.PUBLIC_BASE_URL.replace(/\/$/, '')}/files/${id}/${encodeURIComponent(fileName)}`;
  return artifact;
}
