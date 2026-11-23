import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  deckSchema,
  slideSchema,
  fileRef,
  imageRef,
  rangeSchema,
  themeId,
  chartData,
  ToolError,
} from './schema.js';
import { hash, inputBytes, putArtifact } from './files.js';
import { renderDeck } from './deck/render.js';
import { themes, FONT_FALLBACKS } from './deck/themes.js';
import { openPackage, NS, elements } from './ooxml/package.js';
import { readDeck } from './ooxml/read.js';
import { layouts, fillTemplate } from './ooxml/template.js';
import { patch, reorder, importSlide, replaceImage, updateChart, setNotes } from './ooxml/edit.js';
import { markdownDeck } from './markdown.js';
import { exportDeck } from './export.js';

const artifact = z.object({
  path: z.string(),
  fileName: z.string(),
  bytes: z.number(),
  sha256: z.string(),
  mimeType: z.string(),
  downloadUrl: z.string().optional(),
});
const countOut = { artifact: artifact.optional(), slideCount: z.number().optional() };
const input = { input: fileRef },
  page = z.number().int().positive(),
  id = z.string().min(1);
const unknownObject = z.record(z.string(), z.unknown());
const readOut = {
  sha256: z.string().optional(),
  slideCount: z.number().optional(),
  slides: z.array(unknownObject).optional(),
  layouts: z.array(unknownObject).optional(),
};
export function createServer(withExport: boolean) {
  const server = new McpServer({ name: 'PPT-MCP', version: '3.0.0' });
  function tool(
    name: string,
    description: string,
    schema: any,
    out: any,
    run: (args: any) => Promise<any>,
  ) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema,
        outputSchema: z.object({
          ok: z.boolean(),
          warnings: z.array(z.string()),
          error: z
            .object({
              code: z.string(),
              message: z.string(),
              field: z.string().optional(),
              retryable: z.boolean(),
            })
            .optional(),
          ...out,
        }),
        annotations: {
          readOnlyHint: ['read_presentation', 'outline_presentation', 'list_themes'].includes(name),
          destructiveHint: false,
          openWorldHint: true,
        },
      },
      async (args: any) => {
        try {
          const result = await run(schema.parse(args));
          return {
            content: [
              {
                type: 'text' as const,
                text: `${name} 完成${result.slideCount ? `，共 ${result.slideCount} 页` : ''}。`,
              },
            ],
            structuredContent: { ok: true, warnings: [], ...result },
          };
        } catch (e) {
          const error =
            e instanceof ToolError
              ? e
              : e instanceof z.ZodError
                ? new ToolError(
                    'INVALID_ARGUMENT',
                    e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
                  )
                : new ToolError('OPERATION_FAILED', e instanceof Error ? e.message : String(e));
          return {
            isError: true,
            content: [{ type: 'text' as const, text: `${error.code}: ${error.message}` }],
            structuredContent: {
              ok: false,
              warnings: [],
              error: {
                code: error.code,
                message: error.message,
                ...(error.field ? { field: error.field } : {}),
                retryable: error.retryable,
              },
            },
          };
        }
      },
    );
  }
  const save = async (pkg: Awaited<ReturnType<typeof openPackage>>, name: string, extra = {}) => ({
    artifact: await putArtifact(await pkg.bytes(), name + '.pptx'),
    slideCount: pkg.slides().length,
    ...extra,
  });
  tool(
    'list_themes',
    '列出五套主题、场景、字体与真实渲染缩略图。',
    z.object({}).strict(),
    { themes: z.array(unknownObject).optional() },
    async () => {
      const result = [];
      for (const [key, t] of Object.entries(themes)) {
        const thumb = await readFile(
          fileURLToPath(new URL(`../docs/themes/${key}.png`, import.meta.url)),
        ).catch(() => undefined);
        result.push({
          id: key,
          name: t.name,
          description: t.description,
          scenarios: t.use,
          fonts: FONT_FALLBACKS,
          colors: { background: t.bg, text: t.ink, accent: t.accent },
          thumbnail: thumb ? await putArtifact(thumb, key + '.png', 'image/png') : undefined,
        });
      }
      return { themes: result };
    },
  );
  tool(
    'create_presentation',
    '按 DeckSpec 一次生成可编辑中文 PPTX。kind 决定版式；表格自动分页；question 可下一页揭答。返回页码映射和文件。',
    z.object({ spec: deckSchema }).strict(),
    { ...countOut, pages: z.array(unknownObject).optional() },
    async ({ spec }) => {
      const r = await renderDeck(spec);
      return {
        artifact: await putArtifact(r.buffer, spec.title + '.pptx'),
        slideCount: r.slideCount,
        pages: r.pages,
        warnings: r.warnings,
      };
    },
  );
  tool(
    'markdown_to_presentation',
    'Markdown 一步成稿：# 封面，## 分页标题；列表、表格、图片、引用、代码块自动排版。混合内容拆为连续页。',
    z
      .object({
        markdown: z.string().min(1).max(100000),
        theme: themeId.default('minimal'),
        lang: deckSchema.shape.lang,
      })
      .strict(),
    { ...countOut, pages: z.array(unknownObject).optional() },
    async ({ markdown, theme, lang }) => {
      const spec = markdownDeck(markdown, theme, lang),
        r = await renderDeck(spec);
      return {
        artifact: await putArtifact(r.buffer, spec.title + '.pptx'),
        slideCount: r.slideCount,
        pages: r.pages,
        warnings: r.warnings,
      };
    },
  );
  tool(
    'read_presentation',
    '按真实页序读取 PPTX。objects 含 shapeId、原生表格、图表缓存和抽取图片；includeLayouts 给出模板布局名与占位符。页码从 1 起。',
    z
      .object({
        ...input,
        range: rangeSchema.optional(),
        includeNotes: z.boolean().default(true),
        detail: z.enum(['outline', 'objects']).default('objects'),
        extractImages: z.boolean().default(true),
        includeLayouts: z.boolean().default(false),
      })
      .strict(),
    readOut,
    async (args) => {
      const bytes = await inputBytes(args.input),
        pkg = await openPackage(bytes);
      return {
        sha256: hash(bytes),
        ...(await readDeck(pkg, {
          ...args,
          extractImages: args.detail === 'objects' && args.extractImages,
        })),
        ...(args.includeLayouts ? { layouts: layouts(pkg) } : {}),
      };
    },
  );
  tool(
    'outline_presentation',
    '只读整套标题大纲和每页字数，不导出图片。适合先看结构再修改。',
    z.object(input).strict(),
    readOut,
    async ({ input }) => {
      const bytes = await inputBytes(input);
      return {
        sha256: hash(bytes),
        ...(await readDeck(await openPackage(bytes), { detail: 'outline', extractImages: false })),
      };
    },
  );
  tool(
    'patch_presentation',
    '按页和 shapeId 替换普通文本；校验原 SHA-256、原文和命中数。保留 run 格式，拒绝跨混合格式/字段替换，原件不变。',
    z
      .object({
        ...input,
        expectedSha256: z.string().regex(/^[a-f0-9]{64}$/),
        changes: z
          .array(
            z
              .object({
                page,
                shapeId: id,
                oldText: z.string().min(1),
                newText: z.string(),
                expectedMatches: z.number().int().positive(),
              })
              .strict(),
          )
          .min(1)
          .max(100),
      })
      .strict(),
    { ...countOut, applied: z.array(unknownObject).optional() },
    async (args) => {
      const b = await inputBytes(args.input),
        pkg = await openPackage(b);
      const applied = patch(pkg, b, args.expectedSha256, args.changes);
      return save(pkg, 'patched', { applied });
    },
  );
  tool(
    'delete_slide',
    '删除指定页并写新 PPTX，至少保留一页。',
    z.object({ ...input, page }).strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      reorder(p, 'delete', a.page);
      return save(p, 'deleted');
    },
  );
  tool(
    'move_slide',
    '移动一页到最终目标页码 to（从 1 起），其余页保持相对顺序。',
    z.object({ ...input, page, to: page }).strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      reorder(p, 'move', a.page, a.to);
      return save(p, 'reordered');
    },
  );
  tool(
    'duplicate_slide',
    '深复制一页到 at（默认紧接原页），图表、备注和图片关系独立。',
    z.object({ ...input, page, at: page.optional() }).strict(),
    countOut,
    async (a) => {
      const b = await inputBytes(a.input),
        p = await openPackage(b);
      importSlide(p, await openPackage(b), a.page, a.at || a.page + 1, true);
      return save(p, 'duplicated');
    },
  );
  tool(
    'insert_slide',
    '按 kind 在 at 之前插入一页（末尾用总页数+1）；沿用原稿主题色。question 揭答和分页表格须用 create。',
    z
      .object({ ...input, at: page, slide: slideSchema, theme: themeId.default('minimal') })
      .strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      const firstTheme = Array.from(p.parts.keys()).find((n) =>
        /^ppt\/theme\/theme[^/]*\.xml$/.test(n),
      );
      const td = firstTheme ? p.doc(firstTheme) : undefined;
      const color = td
        ? elements(elements(td, NS.a, 'accent1')[0] || td, NS.a, 'srgbClr')[0]?.getAttribute('val')
        : undefined;
      const r = await renderDeck(
        { title: a.slide.title, theme: a.theme, slides: [a.slide] },
        color || undefined,
      );
      if (r.slideCount !== 1)
        throw new ToolError(
          'INVALID_OPERATION',
          'insert_slide requires exactly one rendered slide; use reveal=notes or fewer table rows.',
        );
      importSlide(p, await openPackage(r.buffer), 1, a.at);
      return save(p, 'inserted');
    },
  );
  tool(
    'replace_image',
    '替换指定图片对象，保持位置与尺寸；cover 等比裁切，contain 完整显示。',
    z
      .object({
        ...input,
        page,
        shapeId: id,
        image: imageRef,
        fit: z.enum(['cover', 'contain']).default('cover'),
      })
      .strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      await replaceImage(p, a.page, a.shapeId, a.image, a.fit);
      return save(p, 'image-replaced');
    },
  );
  tool(
    'update_chart_data',
    '更新指定原生分类图表的数据缓存与嵌入 Excel 工作簿；保留图表样式和系列数。支持 bar/line/pie/stacked_bar/combo。',
    z.object({ ...input, page, shapeId: id, ...chartData }).strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      await updateChart(p, a.page, a.shapeId, a.categories, a.series);
      return save(p, 'chart-updated');
    },
  );
  tool(
    'set_notes',
    '设置指定页演讲者备注，未有备注时新增 notes part，原稿不变。',
    z.object({ ...input, page, notes: z.string().max(20000) }).strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      setNotes(p, a.page, a.notes);
      return save(p, 'notes-updated');
    },
  );
  tool(
    'fill_template',
    '保留机构 PPTX 的 logo、母版和字体；替换 {{变量}}，或按原生 layout 名和占位符填充新稿。先 read(includeLayouts=true) 查看布局。',
    z
      .object({
        ...input,
        variables: z.record(z.string(), z.string()).default({}),
        pages: z
          .array(
            z
              .object({
                layout: z.string(),
                notes: z.string().optional(),
                placeholders: z
                  .array(
                    z
                      .object({
                        shapeId: id.optional(),
                        type: z.enum(['title', 'body', 'pic', 'obj', 'subTitle']).optional(),
                        index: z.string().optional(),
                        text: z.string().optional(),
                        image: imageRef.optional(),
                      })
                      .strict()
                      .refine(
                        (v) => (v.shapeId || v.type) && (v.text !== undefined) !== !!v.image,
                        'Set shapeId/type and exactly one of text/image.',
                      ),
                  )
                  .default([]),
              })
              .strict(),
          )
          .min(1)
          .max(80)
          .optional(),
      })
      .strict(),
    countOut,
    async (a) => {
      const p = await openPackage(await inputBytes(a.input));
      await fillTemplate(p, a.variables, a.pages);
      return save(p, 'template-filled');
    },
  );
  if (withExport)
    tool(
      'export_presentation',
      '从最终 PPTX 导出 PDF 或逐页 PNG。优先 LibreOffice，Windows 回退 PowerPoint；重复相同请求命中缓存。',
      z
        .object({ ...input, format: z.enum(['pdf', 'png']), range: rangeSchema.optional() })
        .strict(),
      {
        artifacts: z.array(unknownObject).optional(),
        slideCount: z.number().optional(),
        cacheHit: z.boolean().optional(),
        renderer: z.string().optional(),
      },
      async (a) => exportDeck(await inputBytes(a.input), a.format, a.range),
    );
  return server;
}
