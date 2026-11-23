# API reference / 参数

Tools use MCP `tools/call` arguments. Page numbers start at 1. Unknown input fields are rejected. No tool invokes a model.

## Shared contracts

`input`: local path (absolute or relative to server cwd), or public HTTPS URL. In HTTP mode all local inputs must resolve under `PPT_INPUT_DIR`. To edit returned output paths, place the artifact directory under this input root. Images also accept base64 `data:image/png|jpeg|webp|svg+xml;base64,...` URIs.

Success: `structuredContent:{ok:true,warnings:[],...result}` plus a one-line text summary.
Failure: `isError:true`, `structuredContent:{ok:false,warnings:[],error:{code,message,field?,retryable}}`. The SDK can reject invalid arguments before business execution.

Artifacts contain `{path,fileName,mimeType,bytes,sha256,downloadUrl?}`. The URL is omitted unless `PUBLIC_BASE_URL` is set. Files are stored in independent random directories. All edits write new files; source files remain intact.

Errors include `INVALID_ARGUMENT`, `INVALID_PPTX`, `FILE_NOT_FOUND`, `INVALID_RANGE`, `INVALID_PAGE`, `SHAPE_NOT_FOUND`, `NO_MATCH`, `VERSION_CONFLICT`, `MIXED_FORMAT`, `LAYOUT_OVERFLOW`, `LIMIT_EXCEEDED`, `BLOCKED_URL`, `PATH_OUTSIDE_INPUT`, `LAYOUT_NOT_FOUND`, `PLACEHOLDER_NOT_FOUND`, `RENDERER_UNAVAILABLE`, `EXPORT_TIMEOUT`.

## DeckSpec

`create_presentation({spec})`:

```ts
type DeckSpec = {
  title: string;
  theme?: "academic" | "business" | "classroom" | "exam" | "minimal"; // default minimal
  lang?: "auto" | "zh-CN" | "en"; // default auto; detect Chinese from visible slide content
  author?: string;
  slides: Slide[]; // 1–80 input slides; max 160 rendered pages
};
```

Every slide has `kind,title`, optional `notes,speakerPoints,source`. Source goes in the footer. Speaker points and notes remain in speaker notes. All content uses editable native objects, not whole-slide screenshots.

| kind                  | Payload                                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `cover`               | `subtitle?`, `eyebrow?`, `image?`, `alt?`, `institution?`, `date?`, `icon?`; image fills the right panel, otherwise an icon and institution/date |
| `section`             | `subtitle?`, `number?`                                                                                                                           |
| `ending`              | `subtitle?`                                                                                                                                      |
| `bullets`             | `items:string[]`, `icon?`, `takeaway?`                                                                                                           |
| `agenda`              | `items:string[]`                                                                                                                                 |
| `summary`             | `items:string[]`, `actions?:{task,owner,due}[]` (≤5)                                                                                             |
| `compare`             | `left,right:{heading,items:string[]}`                                                                                                            |
| `figure`              | `image,alt`, `caption?`, `fit?:"cover"\|"contain"`                                                                                               |
| `image_text`          | `image,alt,items`, `imageSide?:"left"\|"right"`, `fit?`                                                                                          |
| `gallery`             | `images:{image,alt,caption?,fit?}[]` (2–6)                                                                                                       |
| `team`                | `members:{name,role,description?,image?}[]` (1–4)                                                                                                |
| `stat`                | `stats:{value,label,detail?,icon?}[]` (1–4)                                                                                                      |
| `process`, `timeline` | `steps:{title,text?,icon?}[]` (3–6)                                                                                                              |
| `quote`               | `quote`, `attribution?`                                                                                                                          |
| `formula`             | `formula`, `variables:{symbol,meaning}[]` (1–6), `takeaway?`; centered editable formula with variable definitions                                |
| `table`               | `columns:string[]` (1–8), `rows:string[][]` (1–200), `takeaway?`                                                                                 |
| `comparison_table`    | `columns:string[]` (2–6), `rows:(string\|boolean)[][]`, `takeaway?`; booleans display as ✓/×                                                     |
| `question`            | `prompt,answer`, `choices?:string[]` (2–6), `reveal?:"next_slide"\|"notes"`                                                                      |
| `chart`               | `chartType,categories:string[],series:{name,values:number[],type?:"bar"\|"line"}[],unit,lineUnit?`                                               |
| `code`                | `code`, `language?` (highlight.js name), `caption?`                                                                                              |
| `swot`                | `strengths,weaknesses,opportunities,threats:string[]`                                                                                            |
| `matrix`              | `xLabel,yLabel`, `quadrants:{heading,items:string[]}[]` (exactly 4: top-left, top-right, bottom-left, bottom-right)                              |

There are 23 kinds: the original 22 plus `formula`. Lists contain 1–8 items. Body text is at least 16 pt; table headers 18 pt; footers and source captions at least 10 pt. Sparse tables grow and center vertically; `takeaway` reserves a conclusion strip. Code uses Consolas, 16 pt, max 17 lines / 78 measured character units per line. Shorten content or add pages when overflow is reported.

`lang` controls generated labels (ending, question, answer, action headers, continuation titles and notes headings). Auto chooses Chinese when visible slide content contains Chinese; otherwise English. Set it explicitly for bilingual material. User-provided text is never translated.

Chart types: `bar`, `line`, `pie`, `stacked_bar`, `combo`. Values must be finite, with series lengths equal to category count (≤24). Up to six series. Pie requires one nonnegative nonzero series. Combo needs bars and a line: by default the last series is the line, the others bars. Set `lineUnit` for the right axis. Charts contain editable data labels and an embedded Excel workbook.

`question.reveal=next_slide` (default) inserts an answer page; `notes` hides the answer in speaker notes. Creation returns `pages:[{inputIndex,pageStart,pageEnd}]`, with zero-based `inputIndex`. Paginated tables repeat their headers.

For vocabulary flashcards, add `question.vocabulary`:

```ts
{
  word: string; phonetic: string; partOfSpeech: string;
  cue: string; // cloze sentence or collocation; supply blanks, not the answer
  meanings: string[]; // 1–4 senses
  collocations: string; example: string; translation: string; memoryHook: string;
  index: number; total: number; // positive integers, index <= total
}
```

The front has a 60–66 pt word, phonetic transcription, part of speech, cue and progress. With `next_slide`, the back displays senses, collocations, example/translation and a memory hook. With `notes`, no back is generated; `answer` stays in notes. Content is supplied by the agent, not generated by the server. See [the 22-page example](../examples/exam.json).

## Markdown

`markdown_to_presentation({markdown,theme?,lang?})`: H1 cover, H2 page heading, list → bullets, pipe table → native table, image → figure, quote → quote, fenced code → code. Mixed blocks split into consecutive pages. Relative image paths use server cwd. Raw HTML is not executed; unsupported blocks return errors.

## Read and outline

```json
{
  "input": "examples/business.pptx",
  "range": { "start": 2, "end": 4 },
  "detail": "objects",
  "includeNotes": true,
  "extractImages": true,
  "includeLayouts": true
}
```

`read_presentation` returns `sha256,slideCount,slides,layouts?`. Defaults: `detail=objects`, notes/images enabled, layouts disabled. A slide has `page,title,wordCount,objects?,notes?`.

- Text: `{shapeId,type:"text",name,text,placeholder?}`.
- Table: `{shapeId,type:"table",rows}`.
- Chart: `{shapeId,type:"chart",chartId,series:[{name,categories,values}]}`.
- Image: `{shapeId,type:"image",mediaPart,alt,artifact}`; disable extraction to omit the artifact.
- Unknown graphics/OLE are labeled instead of inferred. External relationships are not followed.

Word count uses one per CJK ideograph and one per Latin/number token, including table cells and chart labels, excluding notes. Inherited master decorations are not duplicated in extracted slide text.

`outline_presentation({input})` returns all titles and word counts, without objects or extracted images.

## Patch text

```json
{
  "input": "examples/business.pptx",
  "expectedSha256": "<hash from read_presentation>",
  "changes": [
    {
      "page": 2,
      "shapeId": "3",
      "oldText": "旧标题",
      "newText": "新标题",
      "expectedMatches": 1
    }
  ]
}
```

Only ordinary text shapes. Same-format split runs are supported. Replacements cannot cross paragraphs, mixed-format runs, fields, or explicit line breaks. All changes must succeed before writing. Untouched uncompressed package parts remain identical. Zero matches or a hash conflict produces no artifact. Success includes `applied:[{page,shapeId,matches}]`.

## Slide operations

```ts
delete_slide({ input, page });
move_slide({ input, page, to }); // to is the final position
duplicate_slide({ input, page, at? }); // default after page
insert_slide({ input, at, slide, theme? }); // at=slideCount+1 appends
```

Insertion accepts exactly one rendered page: use `reveal:"notes"` for questions and keep tables short. Source accent1 color is inherited when present. Deep copies keep independent chart, media, and notes relationships while sharing immutable source design parts.

## Images, charts, notes

```ts
replace_image({ input, page, shapeId, image, fit?: 'cover' | 'contain' });
update_chart_data({ input, page, shapeId, categories, series: [{ name, values }] });
set_notes({ input, page, notes });
```

Get IDs from a fresh `read_presentation`. Chart updates keep series count and synchronize cached data, formulas, worksheet cells and table ranges in the embedded workbook. Category charts with embedded workbooks are supported; external Excel sources are never followed. Setting notes creates a notes part when needed.

## Templates

First read with `includeLayouts:true`, then use exact layout names and placeholder indexes:

```json
{
  "input": "examples/school-template.pptx",
  "variables": {
    "课程": "电力负荷预测",
    "学生": "陈同学",
    "日期": "2026 年 11 月"
  },
  "pages": [
    { "layout": "学校封面", "placeholders": [] },
    {
      "layout": "学校正文",
      "notes": "说明实验流程。",
      "placeholders": [
        { "type": "title", "text": "方法与实验设计" },
        { "type": "body", "text": "按时间划分数据。\n统一评价口径。" }
      ]
    }
  ]
}
```

`fill_template` keeps source masters, fonts, and logos. With `pages`, prototype slides are cloned in order; unused native layouts can also supply placeholders. Without `pages`, existing order is retained and only variables change. Variable replacement includes master/layout text.

Each fill selects `shapeId` or `type` (`title,body,pic,obj,subTitle`) and optional `index`. Set exactly one of `text` or `image`. Title matches `title/ctrTitle`; body matches `body/obj/subTitle`. Picture placeholders need explicit geometry. Text inherits native paragraph/run styling. The tool fills, rather than redesigns, the source template.

## Export

```ts
export_presentation({ input, format: 'pdf' });
export_presentation({ input, format: 'png', range?: { start, end } });
```

PDF exports the whole deck. PNG exports selected pages or all pages. Result: `artifacts:[{page?,artifact}],slideCount,cacheHit,renderer`. The tool is registered only with a detected renderer. Windows PowerPoint fallback requires Office and an interactive desktop account.

## Environment

| Variable                  | Default / purpose                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `MCP_TRANSPORT`           | `stdio` or `http`                                                                                                                        |
| `HOST`, `PORT`            | `127.0.0.1`, `3100`                                                                                                                      |
| `PPT_INPUT_DIR`           | Required for HTTP local inputs; include reusable output under this root                                                                  |
| `PPT_ARTIFACT_DIR`        | `./output`; random directory per artifact                                                                                                |
| `PUBLIC_BASE_URL`         | Optional public download base                                                                                                            |
| `PPT_MAX_CONCURRENT`      | `4` concurrent HTTP MCP requests                                                                                                         |
| `SOFFICE_PATH`            | Optional LibreOffice executable                                                                                                          |
| `PPT_FONT_PATH`           | Actual font file for measured wrapping                                                                                                   |
| `PPT_FONT_VERSION`        | `system-v1`; change after font upgrades                                                                                                  |
| `ALLOWED_HOSTS`           | Additional comma-separated reverse-proxy hostnames                                                                                       |
| `PPT_ALLOWED_HTTPS_HOSTS` | Optional exact HTTPS hostname allowlist; replaces public-IP checks for proxy/fake-IP DNS environments, and rejects every host not listed |
