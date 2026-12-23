import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'academic-notes-build-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const path of ['scripts', 'index.html', 'styles.css', 'app.js', 'assets', 'data', 'demos']) {
    await cp(join(root, path), join(dir, path), { recursive: true });
  }
  return dir;
}

function build(dir) {
  return spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: dir, encoding: 'utf8' });
}

async function payload(dir) {
  const context = { window: {} };
  runInNewContext(await readFile(join(dir, 'dist/site-data.js'), 'utf8'), context);
  return JSON.parse(JSON.stringify(context.window.SITE_DATA));
}

for (const state of ['empty', 'missing notes directory', 'missing content directory']) {
  test(`build succeeds with ${state}`, async t => {
    const dir = await fixture(t);
    if (state === 'empty') await mkdir(join(dir, 'content/notes'), { recursive: true });
    if (state === 'missing notes directory') await mkdir(join(dir, 'content'));
    const result = build(dir);
    assert.equal(result.status, 0, result.stderr);
    const data = await payload(dir);
    assert.deepEqual(data.notes, []);
    assert.deepEqual(data.site, JSON.parse(await readFile(join(dir, 'data/site.json'), 'utf8')));
    assert.deepEqual(data.projects, JSON.parse(await readFile(join(dir, 'data/projects.json'), 'utf8')));
    assert.deepEqual(await readFile(join(dir, 'dist/assets/hero-photo.webp')), await readFile(join(dir, 'assets/hero-photo.webp')));
    assert.equal(await readFile(join(dir, 'dist/.nojekyll'), 'utf8'), '');
    for (const file of ['metropolis-hastings.html', 'mh-kernel.mjs']) {
      assert.equal(await readFile(join(dir, 'dist/demos', file), 'utf8'), await readFile(join(dir, 'demos', file), 'utf8'));
    }
  });
}

test('build preserves published Markdown and omits draft contents', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'content/notes'), { recursive: true });
  const body = '## 수식과 코드\n\n$x^2$\n\n$$\n\\frac{1}{2}\n$$\n\n```js\nconst x = "<tag>";\n```\n\n![사진](/assets/hero-photo.webp)';
  const published = `---\nslug: public-note\ntitle: 공개 글\ndraft: false\n---\n${body}\n`;
  const draft = '---\nslug: draft-note\ntitle: 초안\ndraft: true\n---\nDRAFT_SENTINEL';
  await writeFile(join(dir, 'content/notes/public.md'), published);
  await writeFile(join(dir, 'content/notes/draft.md'), draft);
  await writeFile(join(dir, 'content/notes/.gitkeep'), '');
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
  const data = await payload(dir);
  assert.equal(data.notes.length, 1);
  assert.equal(data.notes[0].body, body);
  assert.equal(data.notes[0].title, '공개 글');
  assert.doesNotMatch(await readFile(join(dir, 'dist/site-data.js'), 'utf8'), /DRAFT_SENTINEL/);
  assert.equal(await readFile(join(dir, 'content/notes/public.md'), 'utf8'), published);
  assert.equal(await readFile(join(dir, 'content/notes/draft.md'), 'utf8'), draft);
});

test('note-local images are published without rewriting Markdown or image bytes', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'content/notes/images'), { recursive: true });
  const body = '![Figure](images/diagram.png)\n\n$\\alpha$';
  const source = `---\nslug: illustrated\ntitle: Illustrated note\n---\n${body}\n`;
  const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0xff]);
  await writeFile(join(dir, 'content/notes/illustrated.md'), source);
  await writeFile(join(dir, 'content/notes/images/diagram.png'), bytes);
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal((await payload(dir)).notes[0].body, body);
  assert.deepEqual(await readFile(join(dir, 'dist/images/diagram.png')), bytes);
  assert.equal(await readFile(join(dir, 'content/notes/illustrated.md'), 'utf8'), source);
});

test('Notes and Articles preserve CMS math source through repeated builds', async t => {
  const dir = await fixture(t);
  const body = String.raw`## 수식 원문

문장 안의 $p_\theta(x)$와 $\{1,2,3\}$.

$$
A=\begin{bmatrix}
1 & 2 & 3 \\
4 & 5 & 6 \\
7 & 8 & 9
\end{bmatrix}
$$

$$
\begin{aligned}
p_\theta(x) &\ge 0 \\
\int_{\mathbb{R}^d} p_\theta(x)\,\mathrm{d}x &= 1
\end{aligned}
$$

$$
f(x)=\begin{cases}
x^2 & x < 0 \\
\frac{1}{2} & x \ge 0
\end{cases}
$$

[demo:metropolis-hastings]

![사진](assets/hero-photo.webp)`;
  const sources = new Map();
  for (const collection of ['notes', 'articles']) {
    const path = join(dir, 'content', collection, 'math-source.md');
    const source = `---\nslug: math-source\ntitle: 수식 원문\npublished: true\ndraft: false\n---\n${body}\n`;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, source);
    sources.set(path, source);
  }
  for (let pass = 0; pass < 2; pass++) {
    const result = build(dir);
    assert.equal(result.status, 0, result.stderr);
    const data = await payload(dir);
    assert.equal(data.notes[0].body, body);
    assert.equal(data.articles[0].body, body);
    for (const [path, source] of sources) {
      assert.equal(await readFile(path, 'utf8'), source);
    }
  }
});

test('unexpected filesystem errors still fail the build', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'content'));
  await writeFile(join(dir, 'content/notes'), 'A file is not a notes directory.');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ENOTDIR/);
});

test('invalid notes still fail the build', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'content/notes'), { recursive: true });
  await writeFile(join(dir, 'content/notes/invalid.md'), 'Missing frontmatter');
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing YAML frontmatter/);
});

test('duplicate note slugs still fail the build', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir, 'content/notes'), { recursive: true });
  for (const name of ['first.md', 'second.md']) {
    await writeFile(join(dir, 'content/notes', name), '---\nslug: same-slug\ntitle: Duplicate\n---\nBody');
  }
  const result = build(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Duplicate slugs/);
});

async function put(dir, path, text) {
  await mkdir(dirname(join(dir,path)), {recursive:true});
  await writeFile(join(dir,path), typeof text==='string'?text:JSON.stringify(text));
}

test('PDF attachments keep relative paths and stay out of the JavaScript bundle', async t => {
  const dir = await fixture(t);
  const path = 'assets/notes/생성모델 01 (1).pdf';
  const bytes = '%PDF-1.7\nPDF_BYTES_SENTINEL\n%%EOF';
  await put(dir, path, bytes);
  await put(dir, 'content/notes/example.md', '---\ntitle: Notes\nattachment: "/' + path + '"\nattachmentPages: 14\n---\n');
  await put(dir, 'content/articles/example.md', '---\ntitle: Article\npublished: true\nattachment: ' + path + '\n---\nBody');
  await put(dir, 'content/notes/draft.md', '---\ntitle: Draft\ndraft: true\nattachment: assets/notes/draft.pdf\n---\n');
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
  const data = await payload(dir);
  assert.equal(data.notes.length, 1);
  assert.equal(data.notes[0].attachment, path);
  assert.equal(data.notes[0].attachmentPages, 14);
  assert.equal(data.articles[0].attachment, path);
  assert.equal(data.articles[0].attachmentPages, undefined);
  assert.equal(await readFile(join(dir, 'dist', path), 'utf8'), bytes);
  assert.doesNotMatch(await readFile(join(dir, 'dist/site-data.js'), 'utf8'), /PDF_BYTES_SENTINEL|draft\.pdf/);
});

test('PDF metadata excludes unsafe paths, non-PDF files, lists and invalid page counts', async t => {
  const dir = await fixture(t);
  const bad = ['https://example.org/a.pdf', '//assets/a.pdf', 'assets/../a.pdf',
    'assets/%2e%2e/a.pdf', 'assets/a.pdf?query', 'assets/a.html', 'assets/<b>.pdf', '[assets/a.pdf]'];
  for (const [i,path] of bad.entries()) {
    await put(dir, 'content/notes/path-' + i + '.md', '---\ntitle: Invalid\nattachment: ' + path + '\nattachmentPages: 1\n---\n');
  }
  for (const [i,count] of ['0', '-1', '1.5', 'true', '[2]', '9007199254740992'].entries()) {
    await put(dir, 'content/articles/count-' + i + '.md', '---\ntitle: Invalid count\npublished: true\nattachment: assets/notes/a.PDF\nattachmentPages: ' + count + '\n---\n');
  }
  const result = build(dir);
  assert.equal(result.status, 0, result.stderr);
  const data = await payload(dir);
  for (const note of data.notes) assert.equal(note.attachment, undefined);
  for (const post of data.articles) assert.equal(post.attachment, 'assets/notes/a.PDF');
  for (const post of [...data.notes, ...data.articles]) assert.equal(post.attachmentPages, undefined);
});

test('articles publish explicitly, isolate slugs from notes and preserve Markdown bytes', async t => {
  const dir=await fixture(t);
  const body=String.raw`## 수식

$\alpha$ and \(x\).

$$
\pi(x)=\frac{1}{Z} f(x)
$$

[demo:metropolis-hastings]

\`\`\`python
print("<tag>")
\`\`\`

![photo](/assets/hero-photo.webp)`;
  await put(dir,'content/notes/shared.md','---\nslug: shared\ntitle: Existing note\n---\nOriginal note');
  await put(dir,'content/articles/shared.md',`---\nslug: shared\ntitle: Article\npublished: true\nfeatured: true\ntags: [MCMC, Bayesian]\nsummary: >-\n  First line\n  Second line\n---\n${body}\n`);
  await put(dir,'content/articles/private.md','---\nslug: private\ntitle: Hidden\npublished: false\nfeatured: true\n---\nPRIVATE_SENTINEL');
  await put(dir,'content/articles/unset.md','---\nslug: unset\ntitle: Hidden too\n---\nUNSET_SENTINEL');
  await put(dir,'content/articles/draft.md','---\nslug: draft\ntitle: Draft\npublished: true\ndraft: true\n---\nDRAFT_ARTICLE_SENTINEL');
  const result=build(dir);assert.equal(result.status,0,result.stderr);
  const data=await payload(dir);
  assert.equal(data.notes[0].body,'Original note');
  assert.equal(data.articles.length,1);
  assert.equal(data.articles[0].body,body);
  assert.equal(data.articles[0].featured,true);
  assert.deepEqual(data.articles[0].tags,['MCMC','Bayesian']);
  assert.equal(data.articles[0].summary,'First line Second line');
  assert.doesNotMatch(await readFile(join(dir,'dist/site-data.js'),'utf8'), /PRIVATE_SENTINEL|UNSET_SENTINEL|DRAFT_ARTICLE_SENTINEL/);
});

for (const meta of [
  'course: absent',
  'course: cs229\nsection: absent',
  'course: generative-models\nsection: "1.1~1.2 "\nchapter: 1. Introduction to deep generative models.',
  'section: foundations\nchapter: basics'
]) {
  test(`legacy outline metadata cannot block publishing: ${meta.replaceAll('\n',' / ')}`, async t => {
    const dir=await fixture(t);
    const source=`---\nslug: newnote1\ntitle: GM chapter1 1.1~1.2\ncategory: generative\n${meta}\n---\n## Original section\n\n$X$\n\n[demo:metropolis-hastings]`;
    await put(dir,'content/notes/newnote1.md',source);
    const result=build(dir);assert.equal(result.status,0,result.stderr);
    const data=await payload(dir);
    assert.equal(data.notes.length,1);
    assert.equal(data.notes[0].category,'generative');
    assert.equal(data.notes[0].body,'## Original section\n\n$X$\n\n[demo:metropolis-hastings]');
    assert.equal(await readFile(join(dir,'content/notes/newnote1.md'),'utf8'),source);
  });
}

test('retired course configuration is neither validated nor modified', async t => {
  const dir=await fixture(t);
  const source='{ incomplete legacy configuration';
  await put(dir,'content/courses/old.json',source);
  await put(dir,'content/notes/public.md','---\ntitle: Public\ncourse: old\n---\nBody');
  const result=build(dir);assert.equal(result.status,0,result.stderr);
  assert.equal((await payload(dir)).notes[0].course,'old');
  assert.equal(await readFile(join(dir,'content/courses/old.json'),'utf8'),source);
});

test('incomplete draft classifications stay out of the public payload', async t => {
  const dir=await fixture(t);
  await put(dir,'content/notes/draft.md','---\ntitle: Draft\ndraft: true\ncourse: future\nsection: future\n---\nPRIVATE_DRAFT');
  const result=build(dir);assert.equal(result.status,0,result.stderr);
  assert.deepEqual((await payload(dir)).notes,[]);
});

for (const value of ['-1', '1.5', 'not-a-number', 'true']) {
  test(`retired lecture order does not block publication: ${value}`, async t=>{
    const dir=await fixture(t);
    const source=`---\ntitle: Existing note\norder: ${value}\n---\nBody`;
    await put(dir,'content/notes/legacy.md',source);
    const result=build(dir);assert.equal(result.status,0,result.stderr);
    assert.equal((await payload(dir)).notes.length,1);
    assert.equal(await readFile(join(dir,'content/notes/legacy.md'),'utf8'),source);
  });
}

test('duplicate article slugs still fail the build', async t=>{
  const dir=await fixture(t);
  for(const file of ['a','b'])await put(dir,`content/articles/${file}.md`,'---\nslug: duplicate\ntitle: Duplicate\n---\nBody');
  assert.match(build(dir).stderr,/Duplicate slugs in content\/articles/);
});

test('empty article collection is valid; unexpected errors still fail', async t=>{
  const dir=await fixture(t);
  await mkdir(join(dir,'content/articles'),{recursive:true});
  let result=build(dir);assert.equal(result.status,0,result.stderr);
  assert.deepEqual((await payload(dir)).articles,[]);
  await rm(join(dir,'content/articles'),{recursive:true});
  await put(dir,'content/articles','Not a directory');
  result=build(dir);assert.notEqual(result.status,0);assert.match(result.stderr,/ENOTDIR/);
});

test('Pages CMS wrapped titles and summaries keep their full text', async t => {
  const dir = await fixture(t);
  await mkdir(join(dir,'content/notes'), { recursive:true });
  await writeFile(join(dir,'content/notes/wrapped.md'), `---
title: "Review: Based on
  Test Data"
summary: 한 줄과
  다음 줄.
tags: A, B
---
Keep this.
`);
  const result = build(dir);
  assert.equal(result.status,0,result.stderr);
  const [post] = (await payload(dir)).notes;
  assert.equal(post.title,'Review: Based on Test Data');
  assert.equal(post.summary,'한 줄과 다음 줄.');
  assert.deepEqual(post.tags,['A','B']);
  assert.equal(post.body,'Keep this.');
});

test('changing a project link refreshes the site data URL', async t => {
  const dir = await fixture(t);
  async function dataUrl() {
    const result = build(dir);
    assert.equal(result.status, 0, result.stderr);
    const html = await readFile(join(dir, 'dist/index.html'), 'utf8');
    const src = html.match(/src="(site-data\.js\?v=[a-f0-9]+)"/);
    assert.ok(src, 'The page should load versioned site data');
    return src[1];
  }

  const projects = join(dir, 'data/projects.json');
  await writeFile(projects, JSON.stringify([{ title: 'PixelCNN', url: '#/articles/pixel-ordering-mnist' }]));
  const before = await dataUrl();
  assert.equal(await dataUrl(), before);
  const githubUrl = 'https://github.com/songofluna/pixelcnn-mnist-ordering';
  await writeFile(projects, JSON.stringify([{ title: 'PixelCNN', url: '#/articles/pixel-ordering-mnist', githubUrl }]));
  assert.notEqual(await dataUrl(), before);
  assert.equal((await payload(dir)).projects[0].githubUrl, githubUrl);
});
