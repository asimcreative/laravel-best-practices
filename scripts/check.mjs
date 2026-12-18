#!/usr/bin/env node
// Checks the Markdown in this repository. No dependencies: `npm test`.
//
// 1. Required files exist.
// 2. Every relative link [text](path) or [text](path#anchor) points to a file
//    that exists, and the #anchor matches a heading in that file
//    (GitHub-style heading slugs). Fenced code blocks and inline code are ignored.
// 3. Every fenced code block is closed.
// 4. Practices in docs/ are numbered 1, 2, 3, ... without gaps across chapters,
//    and each one has a Rule, a Why, a Bad example and a Good example,
//    each example followed by at least one code block.
// 5. Every chapter is linked from the README, the README's chapter table shows
//    each chapter's real practice range, its one-line list has every practice
//    with the same number, title and file, and every practice count in the
//    README (title, badge, headings) matches the total.

import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const IGNORED_DIRS = new Set(['node_modules', '.git']);

const REQUIRED_FILES = [
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'LICENSE-CODE',
  '.gitignore',
  'package.json',
  'docs/01-architecture-and-controllers.md',
  'docs/02-validation-and-form-requests.md',
  'docs/03-eloquent-and-database.md',
  'docs/04-performance.md',
  'docs/05-security.md',
  'docs/06-testing.md',
  'docs/07-apis.md',
  'docs/08-queues-and-jobs.md',
  'docs/09-config-and-env.md',
  'docs/10-blade-and-frontend.md',
  'docs/11-naming-conventions.md',
  'docs/12-code-style.md',
];

async function findMarkdown(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) out.push(...(await findMarkdown(join(dir, entry.name))));
    } else if (entry.name.toLowerCase().endsWith('.md')) {
      out.push(join(dir, entry.name));
    }
  }
  return out.sort();
}

/**
 * Splits Markdown into lines and marks which ones are inside fenced code.
 * Returns the prose with code blanked out (line numbers kept) and the fences found.
 */
function scan(markdown) {
  const lines = markdown.split('\n');
  const prose = [];
  const inCode = [];
  let fence = null;
  for (const line of lines) {
    const marker = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      inCode.push(true);
      prose.push('');
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !line.trim().slice(marker[1].length).trim()) {
        fence = null;
      }
      continue;
    }
    if (marker) {
      fence = marker[1];
      inCode.push(true);
      prose.push('');
      continue;
    }
    inCode.push(false);
    prose.push(line.replace(/(`+)[\s\S]*?\1/g, ''));
  }
  return { lines, prose, inCode, unclosedFence: fence !== null };
}

/** GitHub-style heading slug. */
function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replace(/ /g, '-');
}

function headingSlugs(markdown) {
  const slugs = new Set();
  const seen = new Map();
  const { lines, inCode } = scan(markdown);
  lines.forEach((line, i) => {
    if (inCode[i]) return;
    const match = line.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (!match) return;
    // Inline code keeps its text in the slug; links keep their label; emphasis markers go.
    const text = match[1]
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|__/g, '');
    const base = slugify(text);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    slugs.add(count === 0 ? base : `${base}-${count}`);
  });
  return slugs;
}

const problems = [];
const toRel = (file) => relative(root, file).replaceAll('\\', '/');

// 1. Required files
for (const file of REQUIRED_FILES) {
  const info = await stat(join(root, file)).catch(() => null);
  if (!info || !info.isFile()) problems.push(`missing required file: ${file}`);
}

const files = await findMarkdown(root);
const sources = new Map();
for (const file of files) sources.set(file, (await readFile(file, 'utf8')).replace(/\r\n/g, '\n'));

const slugCache = new Map();
async function slugsFor(file) {
  if (!slugCache.has(file)) {
    const source = sources.get(file) ?? (await readFile(file, 'utf8')).replace(/\r\n/g, '\n');
    slugCache.set(file, headingSlugs(source));
  }
  return slugCache.get(file);
}

// 2 and 3. Links, anchors and fences
let linkCount = 0;
for (const file of files) {
  const rel = toRel(file);
  const { prose, unclosedFence } = scan(sources.get(file));
  if (unclosedFence) problems.push(`${rel}: a fenced code block is never closed`);

  const linkRe = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
  for (let i = 0; i < prose.length; i += 1) {
    for (const match of prose[i].matchAll(linkRe)) {
      const target = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue; // http:, mailto:, ...
      linkCount += 1;
      const [pathPart, anchor] = target.split('#');
      const targetFile = pathPart ? resolve(dirname(file), decodeURIComponent(pathPart)) : file;
      const info = await stat(targetFile).catch(() => null);
      if (!info) {
        problems.push(`${rel}:${i + 1}: broken link "${target}" (file not found)`);
        continue;
      }
      if (anchor !== undefined && info.isFile() && targetFile.toLowerCase().endsWith('.md')) {
        const slugs = await slugsFor(targetFile);
        if (!slugs.has(decodeURIComponent(anchor).toLowerCase())) {
          problems.push(`${rel}:${i + 1}: broken anchor "#${anchor}" in "${target}"`);
        }
      }
    }
  }
}

// 4. Practice structure
const chapters = files.filter((file) => toRel(file).startsWith('docs/'));
const perChapter = [];
const allPractices = [];
let expected = 1;
for (const file of chapters) {
  const rel = toRel(file);
  const { lines, inCode } = scan(sources.get(file));
  const practices = [];
  lines.forEach((line, i) => {
    if (inCode[i]) return;
    const match = line.match(/^###\s+(\d+)\.\s+(.+)$/);
    if (match) practices.push({ number: Number(match[1]), title: match[2], start: i });
  });
  perChapter.push([rel, practices.length, practices[0]?.number, practices.at(-1)?.number]);
  for (const practice of practices) allPractices.push({ ...practice, rel });

  practices.forEach((practice, index) => {
    const label = `${rel}:${practice.start + 1}: practice ${practice.number}`;
    if (practice.number !== expected) problems.push(`${label} should be numbered ${expected}`);
    expected = practice.number + 1;

    const end = index + 1 < practices.length ? practices[index + 1].start : lines.length;
    const body = [];
    for (let i = practice.start + 1; i < end; i += 1) body.push({ text: lines[i], code: inCode[i] });
    const proseLine = (re) => body.findIndex((line) => !line.code && re.test(line.text));

    if (proseLine(/^\*\*Rule:\*\*\s+\S/) === -1) problems.push(`${label} has no "**Rule:**" line`);
    if (proseLine(/^\*\*Why:\*\*\s+\S/) === -1) problems.push(`${label} has no "**Why:**" line`);
    for (const [name, re] of [
      ['Bad', /^❌ \*\*Bad\*\*/],
      ['Good', /^✅ \*\*Good\*\*/],
    ]) {
      const at = proseLine(re);
      if (at === -1) {
        problems.push(`${label} has no "${name}" example`);
      } else if (!body.slice(at + 1).some((line) => line.code)) {
        problems.push(`${label}: the "${name}" example has no code block`);
      }
    }
  });
}

// 5. Every chapter is linked from the README
const readme = sources.get(join(root, 'README.md')) ?? '';
for (const file of chapters) {
  const rel = toRel(file);
  if (!readme.includes(`](${rel})`)) problems.push(`README.md does not link to ${rel}`);
}

const total = allPractices.length;
for (const [rel, count, first, last] of perChapter) {
  if (!count) continue;
  const row = readme.match(new RegExp(`^\\|[^|\\n]*\\|\\s*\\[[^\\]]*\\]\\(${rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*\\|\\s*(\\d+)-(\\d+)\\s*\\|`, 'm'));
  if (!row) problems.push(`README.md: the chapter table has no practice range for ${rel}`);
  else if (Number(row[1]) !== first || Number(row[2]) !== last) problems.push(`README.md: the chapter table says ${rel} has practices ${row[1]}-${row[2]}, it has ${first}-${last}`);
}
const listed = new Map();
for (const match of readme.matchAll(/^- \[(\d+)\. (.+)\]\((docs\/[^)#]+)#[^)]+\)\s*$/gm)) listed.set(Number(match[1]), { title: match[2], rel: match[3] });
for (const practice of allPractices) {
  const item = listed.get(practice.number);
  if (!item) problems.push(`README.md: practice ${practice.number} is missing from the one-line list`);
  else if (item.title !== practice.title || item.rel !== practice.rel) {
    problems.push(`README.md: the one-line list has "${practice.number}. ${item.title}" (${item.rel}), the chapter has "${practice.title}" (${practice.rel})`);
  }
}
for (const number of listed.keys()) {
  if (!allPractices.some((practice) => practice.number === number)) problems.push(`README.md: the one-line list has practice ${number}, which does not exist`);
}
for (const match of readme.matchAll(/\b(\d+)(?=(?: practical)?(?: Laravel)? best practices\b| practices in\b)|practices-(\d+)-|Practices: (\d+)/gi)) {
  const value = Number(match[1] ?? match[2] ?? match[3]);
  if (value !== total) problems.push(`README.md: says "${match[0]}", the chapters have ${total} practices`);
}

console.log('Practices per chapter:');
for (const [rel, count, first, last] of perChapter) {
  const range = count ? `${first}-${last}` : '-';
  console.log(`  ${String(count).padStart(3)}  ${range.padEnd(7)} ${rel}`);
}
console.log(`  ${String(expected - 1).padStart(3)}  total\n`);

console.log(`Checked ${files.length} Markdown files and ${linkCount} relative links.`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.log(`  - ${problem}`);
  process.exit(1);
}
console.log('All links resolve, required files exist and every practice is complete.');
