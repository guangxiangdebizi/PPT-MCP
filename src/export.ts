import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { access, mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hash, outputDir, putArtifact } from './files.js';
import { openPackage } from './ooxml/package.js';
import { requireThat, ToolError } from './schema.js';
const exec = promisify(execFile);
async function command(name: string) {
  try {
    const r = await exec(process.platform === 'win32' ? 'where.exe' : 'which', [name], {
      timeout: 10000,
      windowsHide: true,
    });
    return r.stdout.trim().split(/\r?\n/)[0];
  } catch {
    return undefined;
  }
}
export async function detectRenderer(): Promise<
  { type: string; executable: string; rasterizer?: string; version: string } | undefined
> {
  let soffice = process.env.SOFFICE_PATH || (await command('soffice'));
  if (!soffice && process.platform === 'win32') {
    const p = 'C:\\Program Files\\LibreOffice\\program\\soffice.exe';
    if (
      await access(p).then(
        () => true,
        () => false,
      )
    )
      soffice = p;
  }
  if (soffice) {
    const version = await exec(soffice, ['--version'], { timeout: 15000, windowsHide: true });
    return {
      type: 'libreoffice',
      executable: soffice,
      rasterizer: await command('pdftoppm'),
      version: version.stdout.trim(),
    };
  }
  if (process.platform === 'win32') {
    try {
      const r = await exec(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          '$cls=(Get-ItemProperty Registry::HKEY_CLASSES_ROOT\\PowerPoint.Application\\CLSID)."(default)"; if($cls){$v=(Get-ItemProperty HKLM:\\SOFTWARE\\Microsoft\\Office\\ClickToRun\\Configuration -ErrorAction SilentlyContinue).VersionToReport; Write-Output ($cls+"|"+$v)}',
        ],
        { timeout: 10000, windowsHide: true },
      );
      if (r.stdout.trim())
        return { type: 'powerpoint', executable: 'powershell.exe', version: r.stdout.trim() };
    } catch {}
  }
  return undefined;
}
async function run(command: string, args: string[], timeout = 120000) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let error = '';
    child.stderr.on('data', (b) => {
      error = (error + b.toString()).slice(-4000);
    });
    const timer = setTimeout(() => {
      if (process.platform === 'win32') {
        void exec('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }).catch(
          () => {},
        );
      } else if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          child.kill('SIGKILL');
        }
      }
      reject(new ToolError('EXPORT_TIMEOUT', 'Renderer timed out.', undefined, true));
    }, timeout);
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      code === 0
        ? resolve()
        : reject(new ToolError('EXPORT_FAILED', `Renderer exited ${code}: ${error}`));
    });
  });
}
export async function exportDeck(
  bytes: Buffer,
  format: 'pdf' | 'png',
  range?: { start: number; end: number },
) {
  const renderer = await detectRenderer();
  requireThat(renderer, 'RENDERER_UNAVAILABLE', 'Install LibreOffice or Microsoft PowerPoint.');
  requireThat(
    format !== 'pdf' || !range,
    'INVALID_RANGE',
    'PDF exports the whole deck; range is PNG-only.',
  );
  requireThat(
    format !== 'png' || renderer.type !== 'libreoffice' || renderer.rasterizer,
    'RENDERER_UNAVAILABLE',
    'Install Poppler pdftoppm for PNG export with LibreOffice.',
  );
  const slideCount = (await openPackage(bytes)).slides().length,
    start = range?.start || 1,
    end = range?.end || slideCount;
  requireThat(start >= 1 && end <= slideCount, 'INVALID_RANGE', 'Export range is outside deck.');
  const key = hash(
    Buffer.from(
      [
        hash(bytes),
        format,
        start,
        end,
        renderer.type,
        renderer.version,
        process.env.PPT_FONT_VERSION || 'system-v1',
      ].join('|'),
    ),
  );
  const cache = path.join(outputDir(), '.preview-cache', key);
  let cacheHit = false;
  try {
    await access(path.join(cache, 'complete'));
    cacheHit = true;
  } catch {}
  if (!cacheHit) {
    const temp = await mkdtemp(path.join(os.tmpdir(), 'ppt-mcp-'));
    try {
      const file = path.join(temp, 'input.pptx'),
        rendered = path.join(temp, 'rendered');
      await mkdir(rendered);
      await writeFile(file, bytes);
      if (renderer.type === 'powerpoint')
        await run(renderer.executable, [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          fileURLToPath(new URL('../scripts/office.ps1', import.meta.url)),
          '-InputPath',
          file,
          '-OutputDir',
          rendered,
          '-Format',
          format,
          '-Start',
          String(start),
          '-End',
          String(end),
        ]);
      else {
        await run(renderer.executable, [
          `-env:UserInstallation=${pathToFileURL(path.join(temp, 'profile')).href}`,
          '--headless',
          '--convert-to',
          'pdf',
          '--outdir',
          rendered,
          file,
        ]);
        if (format === 'png') {
          await run(renderer.rasterizer!, [
            '-png',
            '-r',
            '120',
            '-f',
            String(start),
            '-l',
            String(end),
            path.join(rendered, 'input.pdf'),
            path.join(rendered, 'slide'),
          ]);
        }
      }
      const names = (await readdir(rendered))
        .filter((n) => n.endsWith('.' + format))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      requireThat(
        names.length === (format === 'pdf' ? 1 : end - start + 1),
        'EXPORT_FAILED',
        'Renderer returned an unexpected page count.',
      );
      await mkdir(cache, { recursive: true });
      for (let i = 0; i < names.length; i++)
        await writeFile(
          path.join(
            cache,
            format === 'pdf'
              ? 'presentation.pdf'
              : `slide-${String(start + i).padStart(3, '0')}.png`,
          ),
          await readFile(path.join(rendered, names[i])),
        );
      await writeFile(path.join(cache, 'complete'), 'ok');
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  const names = (await readdir(cache)).filter((n) => n.endsWith('.' + format)).sort();
  const artifacts = [];
  for (const n of names)
    artifacts.push({
      ...(format === 'png' ? { page: Number(n.match(/\d+/)?.[0]) } : {}),
      artifact: await putArtifact(
        await readFile(path.join(cache, n)),
        n,
        format === 'png' ? 'image/png' : 'application/pdf',
      ),
    });
  return { artifacts, slideCount, cacheHit, renderer: renderer.type };
}
