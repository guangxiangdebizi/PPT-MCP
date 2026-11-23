import { marked, type Token } from 'marked';
import { deckSchema, DeckSpec, ToolError } from './schema.js';

function plain(s: string) {
  return s
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*|__|`|\*/g, '')
    .trim();
}
export function markdownDeck(
  markdown: string,
  theme: DeckSpec['theme'],
  lang: DeckSpec['lang'] = 'auto',
): DeckSpec {
  const tokens = marked.lexer(markdown),
    slides: any[] = [];
  const zh = lang === 'zh-CN' || (lang === 'auto' && /[\u3400-\u9fff]/u.test(markdown));
  let title = zh ? '演示文稿' : 'Presentation',
    current = '',
    body: Token[] = [];
  const flush = () => {
    if (!current && !body.length) return;
    const heading = current || title;
    let n = 0;
    const add = (s: any) => {
      slides.push({ title: heading + (n++ ? (zh ? ' · 续' : ' · Continued') : ''), ...s });
    };
    let pending: string[] = [];
    const bullets = () => {
      while (pending.length) add({ kind: 'bullets', items: pending.splice(0, 6) });
    };
    for (const t of body) {
      if (t.type === 'space') continue;
      if (t.type === 'list') {
        pending.push(...t.items.map((i: any) => plain(i.text)));
        continue;
      }
      if (t.type === 'paragraph' || t.type === 'text') {
        const images = Array.from(t.raw.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g));
        if (images.length) {
          bullets();
          for (const m of images)
            add({ kind: 'figure', image: m[2], alt: m[1] || heading, caption: m[1] });
          const rest = plain(t.raw.replace(/!\[[^\]]*\]\([^)]+\)/g, ''));
          if (rest) pending.push(rest);
        } else pending.push(plain(t.text));
        continue;
      }
      bullets();
      if (t.type === 'table')
        add({
          kind: 'table',
          columns: t.header.map((c: any) => plain(c.text)),
          rows: t.rows.map((r: any[]) => r.map((c) => plain(c.text))),
        });
      else if (t.type === 'blockquote') add({ kind: 'quote', quote: plain(t.text) });
      else if (t.type === 'code')
        add({ kind: 'code', code: t.text, language: t.lang || 'plaintext' });
      else if (t.type === 'heading') pending.push(plain(t.text));
      else if (t.type !== 'hr')
        throw new ToolError('UNSUPPORTED_MARKDOWN', `Unsupported Markdown block: ${t.type}.`);
    }
    bullets();
    if (!n) slides.push({ kind: 'section', title: heading });
    body = [];
  };
  for (const t of tokens) {
    if (t.type === 'heading' && t.depth === 1) {
      flush();
      title = plain(t.text);
      slides.push({ kind: 'cover', title });
      current = '';
    } else if (t.type === 'heading' && t.depth === 2) {
      flush();
      current = plain(t.text);
    } else body.push(t);
  }
  flush();
  return deckSchema.parse({ title, theme, lang, slides });
}
