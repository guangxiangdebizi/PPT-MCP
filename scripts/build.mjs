import { rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const build = path.resolve(root, 'build');
if (path.dirname(build) !== path.resolve(root) || path.basename(build) !== 'build')
  throw new Error('Invalid build output path.');
await rm(build, { recursive: true, force: true });
execFileSync(process.execPath, [createRequire(import.meta.url).resolve('typescript/lib/tsc.js')], {
  cwd: root,
  stdio: 'inherit',
  windowsHide: true,
});
