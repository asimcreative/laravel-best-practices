#!/usr/bin/env node
// Runs `php -l` on every fenced ```php block in README.md and docs/.
//
// Many snippets are not complete files, so each block is tried in up to three forms:
//   1. as a file (with `<?php` added when it is missing),
//   2. inside a class, for snippets that show one or more methods,
//   3. inside an array, for snippets that show array entries (rules, config, casts).
// A block fails only if none of the forms is valid PHP.
//
// PHP 8.3+ lints many files in one process, which is much faster; older versions
// are called once per file. If `php` is not available, the script warns and exits 0.

import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const PHP = process.env.PHP_BINARY || 'php';

let versionId;
try {
  const { stdout } = await run(PHP, ['-r', 'echo PHP_VERSION_ID;']);
  versionId = Number(stdout.trim());
} catch {
  console.warn(`Skipping PHP lint: "${PHP}" was not found. Install PHP or set PHP_BINARY.`);
  process.exit(0);
}

const FORMS = [
  ['file', (code) => (/^\s*<\?php/.test(code) ? code : `<?php\n${code}\n`)],
  ['class', (code) => `<?php\nclass LintWrapper__\n{\n${code}\n}\n`],
  ['array', (code) => `<?php\n$lintWrapper__ = [\n${code}\n];\n`],
];

async function markdownFiles() {
  const docs = (await readdir(join(root, 'docs')))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => join(root, 'docs', name));
  return [join(root, 'README.md'), ...docs];
}

function extractPhpBlocks(markdown) {
  const blocks = [];
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let current = null;
  let fence = null;
  lines.forEach((line, i) => {
    const marker = line.match(/^\s*(```+|~~~+)\s*([\w-]*)\s*$/);
    if (!fence) {
      if (marker) {
        fence = marker[1];
        current = marker[2].toLowerCase() === 'php' ? { line: i + 1, code: [] } : null;
      }
      return;
    }
    if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2]) {
      if (current) blocks.push({ line: current.line, code: current.code.join('\n') });
      fence = null;
      current = null;
      return;
    }
    if (current) current.code.push(line);
  });
  return blocks;
}

const dir = await mkdtemp(join(tmpdir(), 'lint-php-'));

/** Lints the given sources. Returns an array of error messages (null = valid). */
async function lintAll(sources, pass) {
  const names = sources.map((_, i) => `p${pass}-${i}.php`);
  await Promise.all(sources.map((source, i) => writeFile(join(dir, names[i]), source)));

  const lintOne = async (names) => {
    try {
      const { stdout, stderr } = await run(PHP, ['-d', 'display_errors=1', '-l', ...names], { cwd: dir, maxBuffer: 16 * 1024 * 1024 });
      return `${stdout}\n${stderr}`;
    } catch (error) {
      return `${error.stdout || ''}\n${error.stderr || ''}`;
    }
  };

  let output;
  if (versionId >= 80300) {
    output = await lintOne(names);
  } else {
    output = (await Promise.all(names.map((name) => lintOne([name])))).join('\n');
  }

  const lines = output.split(/\r?\n/);
  return names.map((name) => {
    if (lines.some((line) => line.trim() === `No syntax errors detected in ${name}`)) return null;
    const message = lines.find((line) => line.includes(` in ${name} on line `));
    return (message || `could not lint ${name}`).replace(` in ${name}`, '').trim();
  });
}

const jobs = [];
for (const file of await markdownFiles()) {
  const rel = relative(root, file).replaceAll('\\', '/');
  const source = await readFile(file, 'utf8');
  for (const block of extractPhpBlocks(source)) jobs.push({ rel, ...block, errors: [] });
}

const passedAs = Object.fromEntries(FORMS.map(([name]) => [name, 0]));
let pending = jobs;
try {
  for (const [pass, [name, wrap]] of FORMS.entries()) {
    if (!pending.length) break;
    const results = await lintAll(pending.map((job) => wrap(job.code)), pass);
    const stillFailing = [];
    pending.forEach((job, i) => {
      if (results[i] === null) {
        passedAs[name] += 1;
      } else {
        job.errors.push(`${name.padEnd(5)}: ${results[i]}`);
        stillFailing.push(job);
      }
    });
    pending = stillFailing;
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}

const summary = FORMS.map(([name]) => `${passedAs[name]} as ${name}`).join(', ');
console.log(`Linted ${jobs.length} PHP code blocks with php -l (PHP ${Math.floor(versionId / 10000)}.${Math.floor(versionId / 100) % 100}): ${summary}.`);
if (pending.length) {
  console.log(`\n${pending.length} block(s) are not valid PHP:`);
  for (const job of pending) {
    console.log(`  - ${job.rel}:${job.line}`);
    for (const error of job.errors) console.log(`      ${error}`);
  }
  process.exit(1);
}
console.log('Every PHP code block is syntactically valid.');
