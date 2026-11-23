import { mkdir, copyFile, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { connectStdio } from './client.mjs';
import { academic, business, classroom, exam, weekly } from './example-content.mjs';
import { schoolTemplate, schoolFill } from './school-template.mjs';
import { showcase } from './showcase.mjs';

await mkdir('examples', { recursive: true });
await mkdir('docs/themes', { recursive: true });
const { client, call } = await connectStdio();
const manifest = [];
async function deliver(name, result) {
  const pptx = path.resolve(
    'examples',
    name === 'showcase' ? 'showcase/showcase.pptx' : name + '.pptx',
  );
  await copyFile(result.artifact.path, pptx);
  const outline = await call('outline_presentation', { input: pptx });
  if (outline.slideCount !== result.slideCount) throw new Error('Read-back page count differs.');
  const dir = path.resolve('docs/screenshots', name);
  await mkdir(dir, { recursive: true });
  // The task requires Office screenshots even when LibreOffice is installed.
  await promisify(execFile)(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.resolve('scripts/office.ps1'),
      '-InputPath',
      pptx,
      '-OutputDir',
      dir,
    ],
    { timeout: 180000, windowsHide: true },
  );
  const tiles = [],
    tw = 480,
    th = 270;
  for (let i = 1; i <= result.slideCount; i++)
    tiles.push({
      input: await sharp(path.join(dir, `slide-${String(i).padStart(3, '0')}.png`))
        .resize(tw, th)
        .png()
        .toBuffer(),
      left: ((i - 1) % 3) * tw,
      top: Math.floor((i - 1) / 3) * th,
    });
  await sharp({
    create: {
      width: tw * 3,
      height: th * Math.ceil(tiles.length / 3),
      channels: 3,
      background: '#dedede',
    },
  })
    .composite(tiles)
    .png()
    .toFile(path.resolve('docs/screenshots', name + '-contact.png'));
  manifest.push({
    name,
    file: path.relative(process.cwd(), pptx).replaceAll('\\', '/'),
    slideCount: result.slideCount,
  });
  console.log(name, result.slideCount);
}
try {
  for (const [name, spec] of Object.entries({ academic, business, classroom, exam })) {
    await writeFile(`examples/${name}.json`, JSON.stringify({ spec }, null, 2) + '\n');
    await deliver(name, await call('create_presentation', { spec }));
  }
  await writeFile('examples/weekly.md', weekly);
  await deliver(
    'weekly',
    await call('markdown_to_presentation', { markdown: weekly, theme: 'minimal' }),
  );
  await schoolTemplate(path.resolve('examples/school-template.pptx'));
  await writeFile('examples/school-fill.json', JSON.stringify(schoolFill, null, 2) + '\n');
  await deliver(
    'school-defense',
    await call('fill_template', {
      input: path.resolve('examples/school-template.pptx'),
      ...schoolFill,
    }),
  );
  for (const [theme, source] of Object.entries({
    academic: 'academic',
    business: 'business',
    classroom: 'classroom',
    exam: 'exam',
    minimal: 'weekly',
  }))
    await copyFile(`docs/screenshots/${source}/slide-001.png`, `docs/themes/${theme}.png`);
  const english = await call('create_presentation', {
    spec: {
      title: 'Quarterly operating review',
      theme: 'business',
      slides: [
        {
          kind: 'chart',
          title: 'Revenue and margin improved together',
          chartType: 'combo',
          categories: ['Q1', 'Q2', 'Q3'],
          series: [
            { name: 'Revenue / CNY 10k', values: [1080, 1200, 1350], type: 'bar' },
            { name: 'Operating margin / %', values: [11.5, 12.4, 14.2], type: 'line' },
          ],
          unit: 'CNY 10k',
          lineUnit: '%',
          source: 'Fictional tea chain. Demonstration data, not a real company.',
        },
      ],
    },
  });
  await deliver('english', english);
  await mkdir('examples/showcase', { recursive: true });
  await writeFile(
    'examples/showcase/deck.json',
    JSON.stringify({ spec: showcase }, null, 2) + '\n',
  );
  await deliver('showcase', await call('create_presentation', { spec: showcase }));
  await writeFile('examples/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
} finally {
  await client.close();
}
