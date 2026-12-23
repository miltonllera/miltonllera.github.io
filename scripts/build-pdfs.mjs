import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const STYLE_PATH = join(ROOT, 'cv', 'pdf-style.css');
const PUBLIC_DIR = join(ROOT, 'public');

const DOCS = [
  { input: join(ROOT, 'cv', 'cv.md'), output: join(PUBLIC_DIR, 'cv.pdf'), title: 'Curriculum Vitae - Milton Llera Montero, PhD' },
  { input: join(ROOT, 'cv', 'resume.md'), output: join(PUBLIC_DIR, 'resume.pdf'), title: 'Resume - Milton Llera Montero, PhD' },
];

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const macCandidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  for (const candidate of macCandidates) {
    if (existsSync(candidate)) return candidate;
  }

  for (const bin of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const found = execFileSync('which', [bin], { encoding: 'utf8' }).trim();
      if (found) return found;
    } catch {
      // ignore missing binary
    }
  }

  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_PATH to its location.');
}

async function main() {
  const chrome = findChrome();
  const css = readFileSync(STYLE_PATH, 'utf8');
  const processor = await createMarkdownProcessor();
  const workDir = mkdtempSync(join(tmpdir(), 'build-pdfs-'));
  const userDataDir = join(workDir, 'chrome-profile');

  mkdirSync(PUBLIC_DIR, { recursive: true });
  mkdirSync(userDataDir, { recursive: true });

  try {
    for (const doc of DOCS) {
      const markdown = readFileSync(doc.input, 'utf8');
      const { code: bodyHtml } = await processor.render(markdown);
      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${doc.title}</title>
  <style>
${css}
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>
`;

      const tempHtmlPath = join(workDir, doc.output.split('/').pop().replace(/\.pdf$/, '.html'));
      writeFileSync(tempHtmlPath, html, 'utf8');

      execFileSync(
        chrome,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          `--user-data-dir=${userDataDir}`,
          '--no-pdf-header-footer',
          `--print-to-pdf=${doc.output}`,
          pathToFileURL(tempHtmlPath).href,
        ],
        { stdio: 'pipe' }
      );

      console.log(`Built ${doc.output} from ${doc.input}`);
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
