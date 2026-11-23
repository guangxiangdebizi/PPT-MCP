import { z } from 'zod';

export const themeId = z.enum(['academic', 'business', 'classroom', 'exam', 'minimal']);
export const fileRef = z
  .string()
  .min(1)
  .describe('Local path, or public https URL; HTTP local paths must be under PPT_INPUT_DIR.');
export const imageRef = z
  .string()
  .min(1)
  .describe('PNG/JPEG/WebP/SVG local path, public https URL, or data:image/...;base64,...');
const text = z.string().min(1);
const items = z.array(text).min(1).max(8);
const common = {
  title: text.max(160),
  notes: z.string().max(12000).optional(),
  speakerPoints: z.string().max(12000).optional(),
  source: z.string().max(240).optional(),
};
const page = <K extends string, T extends z.ZodRawShape>(kind: K, fields: T) =>
  z.object({ kind: z.literal(kind), ...common, ...fields }).strict();
const icon = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .optional()
  .describe('Lucide kebab-case icon name, e.g. target, chart-no-axes-combined, book-open.');
const picture = { image: imageRef, alt: text, fit: z.enum(['cover', 'contain']).default('cover') };
const column = z.object({ heading: text, items }).strict();
export const chartData = {
  categories: z.array(text).min(1).max(24),
  series: z
    .array(
      z
        .object({
          name: text,
          values: z.array(z.number().finite()).min(1).max(24),
          type: z.enum(['bar', 'line']).optional(),
        })
        .strict(),
    )
    .min(1)
    .max(6),
};
const step = z.object({ title: text, text: z.string().default(''), icon }).strict();
export const slideSchema = z
  .discriminatedUnion('kind', [
    page('cover', {
      subtitle: z.string().optional(),
      eyebrow: z.string().optional(),
      image: imageRef.optional(),
      alt: z.string().optional(),
      institution: z.string().optional(),
      date: z.string().optional(),
      icon,
    }),
    page('section', { subtitle: z.string().optional(), number: z.string().optional() }),
    page('ending', { subtitle: z.string().optional() }),
    page('bullets', { items, icon, takeaway: z.string().optional() }),
    page('agenda', { items }),
    page('summary', {
      items,
      actions: z
        .array(z.object({ task: text, owner: text, due: text }).strict())
        .max(5)
        .optional(),
    }),
    page('compare', { left: column, right: column }),
    page('figure', { ...picture, caption: z.string().optional() }),
    page('image_text', { ...picture, items, imageSide: z.enum(['left', 'right']).default('left') }),
    page('gallery', {
      images: z
        .array(z.object({ ...picture, caption: z.string().optional() }).strict())
        .min(2)
        .max(6),
    }),
    page('team', {
      members: z
        .array(
          z
            .object({
              name: text,
              role: text,
              description: z.string().optional(),
              image: imageRef.optional(),
            })
            .strict(),
        )
        .min(1)
        .max(4),
    }),
    page('chart', {
      chartType: z.enum(['bar', 'line', 'pie', 'stacked_bar', 'combo']),
      ...chartData,
      unit: text,
      lineUnit: z.string().optional(),
    }),
    page('table', {
      columns: z.array(text).min(1).max(8),
      rows: z.array(z.array(z.string())).min(1).max(200),
      takeaway: z.string().optional(),
    }),
    page('comparison_table', {
      columns: z.array(text).min(2).max(6),
      rows: z
        .array(z.array(z.union([z.string(), z.boolean()])))
        .min(1)
        .max(100),
      takeaway: z.string().optional(),
    }),
    page('question', {
      prompt: text,
      choices: z.array(text).min(2).max(6).optional(),
      answer: text,
      reveal: z.enum(['next_slide', 'notes']).default('next_slide'),
      vocabulary: z
        .object({
          word: text,
          phonetic: text,
          partOfSpeech: text,
          cue: text,
          meanings: z.array(text).min(1).max(4),
          collocations: text,
          example: text,
          translation: text,
          memoryHook: text,
          index: z.number().int().positive(),
          total: z.number().int().positive(),
        })
        .strict()
        .optional(),
    }),
    page('stat', {
      stats: z
        .array(z.object({ value: text, label: text, detail: z.string().optional(), icon }).strict())
        .min(1)
        .max(4),
    }),
    page('process', { steps: z.array(step).min(3).max(6) }),
    page('timeline', { steps: z.array(step).min(3).max(6) }),
    page('quote', { quote: text, attribution: z.string().optional() }),
    page('formula', {
      formula: text,
      variables: z
        .array(z.object({ symbol: text, meaning: text }).strict())
        .min(1)
        .max(6),
      takeaway: z.string().optional(),
    }),
    page('code', {
      code: text.max(5000),
      language: z.string().default('plaintext'),
      caption: z.string().optional(),
    }),
    page('swot', { strengths: items, weaknesses: items, opportunities: items, threats: items }),
    page('matrix', { xLabel: text, yLabel: text, quadrants: z.array(column).length(4) }),
  ])
  .superRefine((s, ctx) => {
    if (s.kind === 'question' && s.vocabulary && s.vocabulary.index > s.vocabulary.total)
      ctx.addIssue({
        code: 'custom',
        path: ['vocabulary', 'index'],
        message: 'index must be <= total.',
      });
    if (s.kind === 'chart') {
      s.series.forEach((v, i) => {
        if (v.values.length !== s.categories.length)
          ctx.addIssue({
            code: 'custom',
            path: ['series', i, 'values'],
            message: 'Series length must equal categories length.',
          });
      });
      if (
        s.chartType === 'combo' &&
        (s.series.length < 2 ||
          (s.series.every((v) => v.type) && !s.series.some((v) => v.type === 'line')))
      )
        ctx.addIssue({
          code: 'custom',
          path: ['series'],
          message: 'Combo requires bar and line series.',
        });
      if (
        s.chartType === 'pie' &&
        (s.series.length !== 1 ||
          s.series[0].values.some((v) => v < 0) ||
          !s.series[0].values.some((v) => v > 0))
      )
        ctx.addIssue({ code: 'custom', message: 'Pie requires one nonnegative, nonzero series.' });
    }
    if (s.kind === 'table' || s.kind === 'comparison_table')
      s.rows.forEach((r, i) => {
        if (r.length !== s.columns.length)
          ctx.addIssue({
            code: 'custom',
            path: ['rows', i],
            message: 'Row width must equal columns length.',
          });
      });
  });
export const deckSchema = z
  .object({
    title: text.max(160),
    theme: themeId.default('minimal'),
    lang: z
      .enum(['auto', 'zh-CN', 'en'])
      .default('auto')
      .describe('auto detects Chinese from visible content; override for bilingual decks.'),
    slides: z.array(slideSchema).min(1).max(80),
    author: z.string().optional(),
  })
  .strict();
export type DeckSpec = z.infer<typeof deckSchema>;
export type SlideSpec = z.infer<typeof slideSchema>;
export const rangeSchema = z
  .object({ start: z.number().int().positive(), end: z.number().int().positive() })
  .strict()
  .refine((v) => v.end >= v.start, 'end must be >= start');
export class ToolError extends Error {
  constructor(
    public code: string,
    message: string,
    public field?: string,
    public retryable = false,
  ) {
    super(message);
  }
}
export function requireThat(
  ok: unknown,
  code: string,
  message: string,
  field?: string,
): asserts ok {
  if (!ok) throw new ToolError(code, message, field);
}
