import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { connectStdio } from '../scripts/client.mjs';
import { exam } from '../scripts/example-content.mjs';
import { showcase } from '../scripts/showcase.mjs';
import { openPackage, NS, elements } from '../build/ooxml/package.js';
import { slideSchema } from '../build/schema.js';

test(
  'design: language, five themes, cover images, formula and 10-word flashcards read back',
  { timeout: 180000 },
  async () => {
    const { client, call } = await connectStdio({
      PPT_ARTIFACT_DIR: path.resolve('tests/tmp/design'),
    });
    const read = async (result) =>
      call('read_presentation', { input: result.artifact.path, extractImages: false });
    const visible = (slide) => slide.objects.map((o) => o.text || '').join('\n');
    try {
      const showcaseKinds = showcase.slides.map((s) => s.kind).sort();
      assert.deepEqual(showcaseKinds, slideSchema.options.map((s) => s.shape.kind.value).sort());
      assert.equal(showcaseKinds.length, 23);
      const all = await call('create_presentation', { spec: showcase });
      const allRead = await read(all);
      assert.equal(allRead.slideCount, 23);
      assert.ok(
        allRead.slides[0].objects.some((o) => o.type === 'image' && o.alt === '自绘咖啡杯插图'),
      );
      assert.match(visible(allRead.slides.at(-1)), /谢谢/);
      assert.ok(!allRead.slides.some((s) => /THANK|THINK|BUSINESS/.test(visible(s))));
      const formula = allRead.slides.find((s) => s.title.includes('盈亏平衡'));
      assert.match(visible(formula), /日均保本杯数 = 日固定成本 ÷ 单杯毛利/);
      assert.match(visible(formula), /售价减豆、奶、杯材/);
      const pkg = await openPackage(await readFile(all.artifact.path));
      for (const part of pkg.slides()) {
        const doc = pkg.doc(part);
        for (const shape of elements(doc, NS.p, 'sp')) {
          const off = elements(shape, NS.a, 'off')[0];
          const y = Number(off?.getAttribute('y') || 0) / 914400;
          const sizes = elements(shape, NS.a, 'rPr')
            .map((n) => Number(n.getAttribute('sz')) / 100)
            .filter(Boolean);
          assert.ok(
            sizes.every((n) => n >= (y >= 6.68 ? 10 : 16)),
            `${part}: font floor`,
          );
        }
        for (const tbl of elements(doc, NS.a, 'tbl'))
          assert.ok(
            elements(tbl, NS.a, 'rPr').every(
              (n) => !n.hasAttribute('sz') || Number(n.getAttribute('sz')) >= 1600,
            ),
          );
      }
      for (const theme of ['academic', 'business', 'classroom', 'exam', 'minimal']) {
        const made = await call('create_presentation', {
          spec: {
            title: '中文主题回归',
            theme,
            slides: [
              {
                kind: 'cover',
                title: '中文封面',
                institution: '课程教研组',
                date: '2026 年 11 月',
              },
              {
                kind: 'bullets',
                title: '四项要点',
                items: ['明确任务', '核对材料', '完成计算', '检查结论'],
                takeaway: '先计算，再验证。',
              },
              {
                kind: 'process',
                title: '六步流程',
                steps: ['读取', '整理', '计算', '核对', '生成', '交付'].map((title) => ({
                  title,
                  text: '使用一致的\n输入与口径',
                })),
              },
              {
                kind: 'table',
                title: '居中表格',
                columns: ['项目', '结果'],
                rows: [['原生表格', '可编辑']],
              },
              {
                kind: 'table',
                title: '结论条表格',
                columns: ['项目', '结果'],
                rows: [['验证', '完成']],
                takeaway: '结果已读回。',
              },
              { kind: 'ending', title: '欢迎交流' },
            ],
          },
        });
        const content = await read(made);
        assert.equal(content.slideCount, 6);
        assert.match(visible(content.slides[0]), /课程教研组/);
        assert.match(visible(content.slides.at(-1)), /谢谢/);
        assert.doesNotMatch(
          content.slides.map(visible).join(''),
          /ACADEMIC|BUSINESS|CLASSROOM|EXAM|MINIMAL|THANK|THINK/,
        );
      }
      for (const lang of ['auto', 'en', 'zh-CN']) {
        const result = await call('create_presentation', {
          spec: {
            title: 'English only',
            lang,
            slides: [
              { kind: 'cover', title: 'English only' },
              {
                kind: 'question',
                title: 'Question',
                prompt: 'What comes next?',
                answer: 'The answer',
                reveal: 'next_slide',
              },
              {
                kind: 'summary',
                title: 'Actions',
                items: ['Review'],
                actions: [{ task: 'Read', owner: 'Team', due: 'Monday' }],
              },
              { kind: 'ending', title: 'Discussion' },
            ],
          },
        });
        const content = await read(result);
        assert.equal(content.slideCount, 5);
        if (lang === 'zh-CN') assert.match(visible(content.slides.at(-1)), /谢谢/);
        else {
          assert.match(visible(content.slides.at(-1)), /THANK\nYOU/);
          assert.ok(content.slides.every((s) => !/[\u3400-\u9fff]/u.test(visible(s))));
          assert.equal(content.slides[2].title, 'Answer and explanation');
          assert.deepEqual(content.slides[3].objects.find((o) => o.type === 'table').rows[0], [
            'Action',
            'Owner',
            'Due',
          ]);
        }
      }
      const md = await call('markdown_to_presentation', {
        markdown:
          '# English report\n\n## Mixed content\n- Review the draft\n\n> Ship editable output.',
        lang: 'en',
      });
      const mdRead = await read(md);
      assert.equal(mdRead.slideCount, 3);
      assert.equal(mdRead.slides[2].title, 'Mixed content · Continued');
      assert.ok(mdRead.slides.every((s) => !/[\u3400-\u9fff]/u.test(visible(s))));
      const cards = await call('create_presentation', { spec: exam });
      const cardRead = await read(cards);
      assert.equal(cards.slideCount, 22);
      const cardPkg = await openPackage(await readFile(cards.artifact.path));
      for (let i = 0; i < 10; i++) {
        const question = cardRead.slides[1 + 2 * i],
          answer = cardRead.slides[2 + 2 * i];
        const v = exam.slides[i + 1].vocabulary;
        assert.equal(question.title, v.word);
        assert.match(visible(question), /先想再翻页/);
        assert.ok(visible(question).includes(v.phonetic));
        assert.ok(visible(question).includes(`${String(i + 1).padStart(2, '0')} / 10`));
        const compact = (text) => text.replace(/\s/g, '');
        assert.ok(compact(visible(answer)).includes(compact(v.translation)));
        assert.ok(compact(visible(answer)).includes(compact(v.memoryHook)));
        assert.ok(
          !v.cue.toLowerCase().includes(v.word.toLowerCase()),
          'Cue must not reveal the tested word',
        );
        assert.ok(
          elements(cardPkg.doc(cardPkg.slides()[1 + 2 * i]), NS.a, 'rPr').some(
            (n) => Number(n.getAttribute('sz')) >= 6000,
          ),
        );
      }
      const summaryRows = cardRead.slides.at(-1).objects.find((o) => o.type === 'table').rows;
      assert.equal(summaryRows.length, 11);
      assert.deepEqual(
        summaryRows.slice(1).map((r) => r[0]),
        exam.slides.slice(1, 11).map((s) => s.vocabulary.word),
      );
    } finally {
      await client.close();
    }
  },
);
