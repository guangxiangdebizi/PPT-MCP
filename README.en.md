# PPT-MCP 3

Turn structured content, Markdown, business data, or an institutional PPTX template into an editable presentation.
Create, read, patch, update charts, and export previews with five themes and no model API key.

[中文](README.md) · [API reference](docs/API.md) · [Examples](examples/) · [Apache-2.0](LICENSE)

![Real PowerPoint export: editable combo chart](docs/screenshots/english/slide-001.png)

## Install

Node.js ≥20. Creation, reading, and editing do not require Office.

```sh
git clone https://github.com/guangxiangdebizi/PPT-MCP
cd PPT-MCP
npm ci
npm run build
npm start
```

Uses the official stable [MCP TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk): server 2.4.0, Node adapter 2.1.2, test client 2.4.0. Versions were verified against npm and pinned in the lockfile.

### stdio

Replace the absolute path with your checkout location. stdout carries MCP messages only.

```json
{
  "mcpServers": {
    "ppt": {
      "command": "node",
      "args": ["D:/Business/kuku-upgrade/PPT-MCP/build/index.js"],
      "env": {
        "MCP_TRANSPORT": "stdio",
        "PPT_ARTIFACT_DIR": "D:/Business/kuku-upgrade/PPT-MCP/output"
      }
    }
  }
}
```

### Stateless Streamable HTTP

PowerShell:

```powershell
$env:MCP_TRANSPORT="http"
$env:HOST="127.0.0.1"
$env:PORT="3100"
$env:PPT_INPUT_DIR="$PWD/input"
$env:PPT_ARTIFACT_DIR="$PWD/input/output"
$env:PUBLIC_BASE_URL="http://127.0.0.1:3100"
New-Item -ItemType Directory -Force input | Out-Null
npm start
```

```json
{ "mcpServers": { "ppt": { "url": "http://127.0.0.1:3100/mcp" } } }
```

`GET /health` reports version and renderer. Artifacts include `path`, `bytes`, `sha256`, and `downloadUrl` only when `PUBLIC_BASE_URL` is set. Downloads use `/files/<random-id>/<filename>`. To edit returned paths in HTTP mode, keep output under the configured input root, as above.

## Create in one call

Call `create_presentation`:

```json
{
  "spec": {
    "title": "Quarterly review",
    "theme": "business",
    "slides": [
      {
        "kind": "cover",
        "title": "Quarterly review",
        "subtitle": "Revenue and margin"
      },
      {
        "kind": "chart",
        "title": "Revenue increased by 15",
        "chartType": "bar",
        "categories": ["Q1", "Q2"],
        "series": [{ "name": "Revenue", "values": [120, 135] }],
        "unit": "CNY 10k",
        "source": "User-provided table",
        "notes": "Explain the reporting period."
      }
    ]
  }
}
```

Or call `markdown_to_presentation` with `{ "markdown": "# Weekly report\n\n## Delivered\n- Editable charts\n- Template filling", "theme": "minimal" }`. H1 creates a cover; H2 starts a section. Lists, tables, images, quotes, and fenced code select layouts automatically. Mixed blocks become consecutive slides without dropping content.

## Tools

| Tool                              | Result                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `list_themes`                     | Theme scenarios, fonts, colors, real PNG thumbnails                          |
| `create_presentation`             | Editable deck plus input-to-output page mapping                              |
| `markdown_to_presentation`        | Whole deck from Markdown                                                     |
| `fill_template`                   | Native layout/placeholder filling and `{{variable}}` replacement             |
| `read_presentation`               | Slide order, shape IDs, tables, chart data, extracted images, notes, layouts |
| `outline_presentation`            | Titles and per-slide word counts                                             |
| `patch_presentation`              | Hash-checked, shape-scoped text replacement                                  |
| `delete_slide`, `move_slide`      | Remove or reorder slides                                                     |
| `duplicate_slide`, `insert_slide` | Deep copies or generated pages using the source accent                       |
| `replace_image`                   | Replace a picture with cover/contain fitting                                 |
| `update_chart_data`               | Update native chart caches and embedded workbook together                    |
| `set_notes`                       | Replace or create speaker notes                                              |
| `export_presentation`             | PDF / page PNGs; registered only with an available renderer                  |

All edits create new files. Responses include structured JSON and a short summary. [API reference](docs/API.md) covers 23 layouts, payloads, and errors.

## Themes and samples

`academic`, `business`, `classroom`, `exam`, `minimal`: 16:9 layouts, page numbers, source footers. Titles start at 30 pt with a 24 pt floor; body text at least 16 pt; table headers 18 pt, cells 16 pt, source footers at least 10 pt. Sparse tables grow and center; `takeaway` adds a conclusion strip. Long tables paginate with repeated headers. Other overflow returns `LAYOUT_OVERFLOW`.

`lang` is `auto` (default), `zh-CN`, or `en`. Fixed labels follow the selected/detected language; user content is not translated. Covers accept `image`, or `institution`, `date` and `icon`. The new `formula` kind centers an editable formula with `variables` definitions. `question.vocabulary` creates large-word flashcards with pronunciation, progress, cloze cue and a separate answer containing senses, collocations, example/translation and a memory hook.

Chinese font order: Microsoft YaHei, PingFang SC, Noto Sans CJK SC through host fallback. `PPT_FONT_PATH` selects a font file for measured wrapping; missing fonts produce an estimation warning. Images accept local files, public HTTPS, and base64 data URIs. Lucide names are kebab-case; [license notices](THIRD_PARTY_NOTICES.md).

Every preview below is a real PowerPoint render:

- [Academic meeting, 9 slides](examples/academic.pptx): original-paper Transformer results; [preview](docs/screenshots/academic-contact.png).
- [Tea-chain review, 8 slides](examples/business.pptx): fictional data and combo chart; [preview](docs/screenshots/business-contact.png).
- [Buoyancy lesson, 10 slides](examples/classroom.pptx): question followed by its answer; [preview](docs/screenshots/classroom-contact.png).
- [Vocabulary cards, 22 slides](examples/exam.pptx): cover, ten question/answer pairs, and a one-page review table; [preview](docs/screenshots/exam-contact.png).
- [School-style defense, 7 slides](examples/school-defense.pptx): dark-blue branding, emblem placeholder, header/footer and native table preserved from the [self-made template](examples/school-template.pptx); [fill request](examples/school-fill.json), [preview](docs/screenshots/school-defense-contact.png).
- [Markdown report, 6 slides](examples/weekly.pptx): [source](examples/weekly.md), [preview](docs/screenshots/weekly-contact.png).
- [English chart](examples/english.pptx): shown above.
- [Campus cafe plan, all 23 layouts](examples/showcase/showcase.pptx): [replay input](examples/showcase/deck.json). The original 22 kinds plus `formula`, each used once in one coherent Chinese deck:

![All layouts: real PowerPoint contact sheet, Chinese campus cafe example](docs/screenshots/showcase-contact.png)

## Export and deployment

LibreOffice (`soffice` or `SOFFICE_PATH`) is preferred; PNGs require Poppler `pdftoppm`. Jobs get separate temporary directories and profiles. Windows falls back to PowerPoint COM. Cache keys include input hash, format, range, renderer version, and `PPT_FONT_VERSION`; change this variable after font updates.

```sh
docker build -t ppt-mcp .
docker run --rm -p 3100:3100 -e PUBLIC_BASE_URL=http://localhost:3100 -e PPT_INPUT_DIR=/data -v ./input:/data/input:ro -v ./output:/data/output ppt-mcp
```

Kuku AI configures `MCP_TRANSPORT=http`, `HOST=0.0.0.0`, `PORT`, input/output roots, and `PUBLIC_BASE_URL`. The agent organizes and checks content. The gateway supplies HTTPS, authentication, download access control, and retention; random URLs are not identity authentication.

HTTP local inputs are realpath-confined to `PPT_INPUT_DIR`. Remote inputs require public HTTPS, no redirects, a 20-second timeout, a 30 MiB limit, and at most two retries on 429/5xx. ZIP expansion is limited to 150 MiB / 10,000 parts. Default concurrency is four; overload returns retryable 503. The server never calls a model.
For fake-IP proxy DNS, set `PPT_ALLOWED_HTTPS_HOSTS` to an exact hostname allowlist instead of public-IP validation; all unlisted hosts are then rejected.

```sh
npm test
npm run examples
```

Tests use real SDK clients over stdio and HTTP, call every registered tool, read outputs back, verify downloads/workbooks/editing scope/templates and a live HTTPS image. Render-enabled runs export PNG/PDF and reopen edited files. The examples command uses Windows PowerPoint to rebuild `docs/screenshots/`.

## Limits

- Unencrypted PPTX only; no semantic editing of legacy PPT, macros, SmartArt, OLE, animations, or scanned text.
- Text patches reject mixed-format spans, fields, and paragraph-internal line breaks; picture placeholders need explicit geometry.
- Chart updates retain series count and require embedded category-chart workbooks; unrelated formulas are not recalculated.
- Font substitution and renderer differences affect wrapping; regenerate previews after changes.
- Academic results are attributed, business data are fictional, and the school-style template is not an official institutional design.
