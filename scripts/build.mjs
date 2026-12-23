import { readFile, writeFile, readdir, mkdir, cp, rm } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const readJson = async (file) => JSON.parse(await readFile(join(root, file), 'utf8'));

// A small YAML frontmatter reader for the flat schema used by Pages CMS.
// Quoted scalars, booleans, comma-separated tags, and YAML block strings are supported.
function decodeScalar(s) {
  const value = s.trim();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return '';
  if (value[0] === '"') { try { return JSON.parse(value); } catch { return value.slice(1, -1); } }
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (value.startsWith('[') && value.endsWith(']')) return value.slice(1, -1).split(',').map(x=>decodeScalar(x));
  return value.replace(/\s+#.*$/, '');
}
// Store only repository-relative PDF paths so links also work under a Pages subpath.
function pdfFields({attachment, attachmentPages}) {
  if (typeof attachment !== 'string') return {};
  const path = attachment.trim().replace(/^\/assets\//, 'assets/');
  if (!path.startsWith('assets/') || !/\.pdf$/i.test(path)) return {};
  const validPart = part => !part.startsWith('.') && part === part.trim() && /^[\p{L}\p{M}\p{N}_ ().-]+$/u.test(part);
  if (!path.split('/').every(validPart)) return {};
  const fields = {attachment: path};
  const pages = Number(attachmentPages);
  if (typeof attachmentPages === 'string' && /^[1-9]\d*$/.test(attachmentPages) && Number.isSafeInteger(pages)) {
    fields.attachmentPages = pages;
  }
  return fields;
}

function parsePost(text, filename) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) throw new Error(`Missing YAML frontmatter in ${filename}`);
  const meta = {};
  const lines = match[1].split(/\r?\n/);
  for (let i=0; i<lines.length; i++) {
    const m = lines[i].match(/^([\w-]+):\s*(.*)$/);
    if (!m) continue;
    const [, key, raw] = m;
    if (/^[>|][-+]?\s*$/.test(raw)) {
      const block = [];
      while (i+1 < lines.length && (/^\s+/.test(lines[i+1]) || !lines[i+1])) block.push(lines[++i].replace(/^  /,''));
      meta[key] = block.join(raw.startsWith('>') ? ' ' : '\n').trimEnd();
    } else if (!raw.trim() && i+1<lines.length && /^\s+-\s/.test(lines[i+1])) {
      const list = [];
      while (i+1<lines.length && /^\s+-\s/.test(lines[i+1])) list.push(decodeScalar(lines[++i].replace(/^\s+-\s*/,'')));
      meta[key] = list;
    } else {
      // Pages CMS wraps plain and quoted scalars with indented continuations.
      let value = raw;
      while (i+1 < lines.length && /^\s+\S/.test(lines[i+1])) {
        value += ' ' + lines[++i].trim();
      }
      meta[key] = decodeScalar(value);
    }
  }
  const slug = String(meta.slug || filename.split('/').pop().replace(/\.md$/,'')).trim();
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Invalid slug: ${slug}`);
  if (!meta.title) throw new Error(`Missing title in ${filename}`);
  return {
    slug,
    title: String(meta.title),
    date: String(meta.date || '').slice(0,10),
    category: String(meta.category || 'probability'),
    summary: String(meta.summary || ''),
    ...pdfFields(meta),
    tags: (Array.isArray(meta.tags) ? meta.tags : String(meta.tags || '').split(',')).map(s=>String(s).trim()).filter(Boolean),
    draft: meta.draft === true || meta.draft === 'true',
    sample: meta.sample === true || meta.sample === 'true',
    body: text.slice(match[0].length).trim(),
    source: 'repo',
    course: String(meta.course || '').trim(),
    section: String(meta.section || '').trim(),
    chapter: String(meta.chapter || '').trim(),
    order: meta.order ?? null,
    published: meta.published === true || meta.published === 'true',
    featured: meta.featured === true || meta.featured === 'true'
  };
}

async function entriesAt(path, extension) {
  const entries = await readdir(join(root,path)).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return entries.filter(name => name.endsWith(extension)).sort();
}
async function readPosts(collection) {
  const dir = `content/${collection}`;
  const names = await entriesAt(dir, '.md');
  const posts = await Promise.all(names.map(async name => parsePost(await readFile(join(root,dir,name),'utf8'), `${dir}/${name}`)));
  if (new Set(posts.map(p=>p.slug)).size !== posts.length) throw new Error(`Duplicate slugs in ${dir}`);
  return posts;
}
// Legacy Course/Section/Chapter metadata is retained but does not control publishing.
// The retired content/courses files are intentionally left untouched and are not read.
const [notes, articles, site, projects] = await Promise.all([
  readPosts('notes'), readPosts('articles'), readJson('data/site.json'), readJson('data/projects.json')
]);
const publishedNotes = notes.filter(n => !n.draft);
const publishedArticles = articles.filter(a => a.published && !a.draft);
await rm(out,{recursive:true,force:true});
await mkdir(out,{recursive:true});
for(const name of ['styles.css','app.js']) await cp(join(root,name),join(out,name));
// Retain the Optdigits experiment for reproducibility outside the public build.
const retired = new Set(['studio.js','digit-model.js'].map(name => join(root,'assets',name)));
await cp(join(root,'assets'),join(out,'assets'),{recursive:true,filter:src=>!retired.has(src)});
// Keep images/ links valid both beside the source Markdown and under the Pages base path.
await cp(join(root,'content/notes/images'),join(out,'images'),{recursive:true}).catch(error=>{
  if(error.code!=='ENOENT') throw error;
});
await cp(join(root,'demos'),join(out,'demos'),{recursive:true});
// Draft contents must not be embedded in the public site's JavaScript payload.
const payload = JSON.stringify({site,projects,notes:publishedNotes,articles:publishedArticles});
// Give updated posts and project links a fresh URL in browsers with a cached copy.
const version = content => createHash('sha256').update(content).digest('hex').slice(0, 16);
const appVersion = version(await readFile(join(out, 'app.js')));
const indexHtml = await readFile(join(root, 'index.html'), 'utf8');
await writeFile(join(out, 'index.html'), indexHtml
  .replace('src="site-data.js"', `src="site-data.js?v=${version(payload)}"`)
  .replace('src="app.js"', `src="app.js?v=${appVersion}"`));
await writeFile(join(out,'site-data.js'),`/* Generated by scripts/build.mjs — edit data/ and content/ instead. */\nwindow.SITE_DATA = ${payload.replace(/</g,'\\u003c')};\n`);
await writeFile(join(out,'.nojekyll'),'');
console.log(`Built ${publishedNotes.length} notes, ${publishedArticles.length} articles, ${projects.length} projects → dist/`);
