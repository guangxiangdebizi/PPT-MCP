import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const fontkit = require('fontkit');
const candidates = [
  process.env.PPT_FONT_PATH,
  'C:/Windows/Fonts/msyh.ttc',
  '/System/Library/Fonts/PingFang.ttc',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
].filter(Boolean);
let font: any;
for (const candidate of candidates) {
  try {
    const loaded = fontkit.openSync(candidate);
    font = loaded.fonts?.[0] || loaded;
    break;
  } catch {}
}
const advances = new Map<string, number>();
export const metricWarning = font
  ? undefined
  : 'Chinese font file not found; layout uses conservative estimated glyph widths. Set PPT_FONT_PATH for measured layout.';
export function textUnits(s: string): number {
  return Array.from(s).reduce((sum, c) => {
    if (!advances.has(c))
      advances.set(
        c,
        font
          ? font.glyphForCodePoint(c.codePointAt(0)!).advanceWidth / font.unitsPerEm
          : /[^\x00-\xff]/.test(c)
            ? 1
            : /[MW@#]/.test(c)
              ? 0.85
              : /[il., :;'!|]/.test(c)
                ? 0.32
                : 0.59,
      );
    return sum + advances.get(c)!;
  }, 0);
}
