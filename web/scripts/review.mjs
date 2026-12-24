// Checks the web app, then refills ui-review/ with a picture of each screen and an index.html to look through them.
// Usage, from web/: node scripts/review.mjs [--pictures]   (--pictures skips build, lint and tests)
// Needs no server: the walk starts its own mock on port 5175. ui-review/ is not committed.
import { execSync } from 'node:child_process';
import { readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(web, 'ui-review');
const run = command => {
  console.log(`\n> ${command}`);
  try {
    execSync(command, { cwd: web, stdio: 'inherit' });
  } catch {
    console.error(`\nFAILED: ${command}\nThe steps after it did not run.`);
    process.exit(1);
  }
};

if (!process.argv.includes('--pictures')) ['npm run build', 'npm run lint', 'npm run test:e2e'].forEach(run);
await rm(output, { recursive: true, force: true });
run('npx playwright test --config mock-local/playwright.config.ts --reporter=line');

const inOrder = (a, b) => a.localeCompare(b, 'en', { numeric: true });
let body = '';
let count = 0;
for (const folder of (await readdir(output)).sort(inOrder)) {
  const files = (await readdir(path.join(output, folder))).sort(inOrder);
  count += files.length;
  body += `<h2>${folder}</h2>\n${files.map(file => `<figure><a href="${folder}/${file}"><img src="${folder}/${file}" alt="" loading="lazy"></a><figcaption>${file}</figcaption></figure>`).join('\n')}\n`;
}
await writeFile(path.join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><title>UI review</title>
<style>body{font:16px system-ui;margin:24px}figure{display:inline-block;vertical-align:top;margin:0 16px 24px 0}img{height:420px;border:1px solid #999}</style>
<h1>UI review</h1>\n${body}</html>\n`);
console.log(`\nAll passed. ${count} pictures: open ui-review/index.html`);
