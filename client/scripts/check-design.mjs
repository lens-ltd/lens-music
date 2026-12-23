// Fails when a class or value that the design system bans appears in
// client/src (spec section 8, "Keeping it from drifting back").
//
//   node scripts/check-design.mjs          # check, exit 1 on a violation
//   node scripts/check-design.mjs --counts # print totals per rule only
//
// A deliberate exception goes in scripts/check-design.allowlist.json as
// { "<rule id>": ["src/path/File.tsx", ...] } with the reason in the PR.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const allowlist = JSON.parse(
  await readFile(path.join(root, 'scripts', 'check-design.allowlist.json'), 'utf8'),
);

// The only files that may round to 8px: the field chrome and the button.
const FIELD_AND_BUTTON_FILES = ['src/components/ui/button.tsx', 'src/index.css'];

/** @type {{ id: string, why: string, pattern: RegExp, files?: RegExp, skip?: string[] }[]} */
const RULES = [
  { id: 'arbitrary-text-size', why: 'use a type-* utility', pattern: /text-\[\d[\d.]*(px|rem)\]/g },
  { id: 'heavy-weight', why: 'regular weight carries everything; type-emphasis is the one exception', pattern: /\bfont-(medium|semibold|bold|extrabold|black)\b/g },
  { id: 'accent-stripe', why: 'no left accent stripes', pattern: /\bborder-l-(?!0\b)[\w\[(]/g },
  { id: 'thick-border', why: 'a line is one hairline', pattern: /\bborder(-[trblxy])?-(2|4|8|\[[2-9]px\])\b/g },
  { id: 'shadow', why: 'shadows are for menus and modals: shadow-(--shadow-menu) or shadow-(--shadow-modal)', pattern: /(?<![\w-])shadow-(?!\(--shadow-menu\)|\(--shadow-modal\)|\(--ring-signal\)|\(--ring-danger\)|none\b)[\w\[(]/g },
  { id: 'large-radius', why: 'rounded-md is the default; nothing rounds further than 8px', pattern: /\brounded(-[trbl]{1,2})?-(xl|2xl|3xl|4xl)\b/g },
  { id: 'radius-lg-outside-controls', why: 'rounded-lg is for fields and buttons only', pattern: /\brounded(-[trbl]{1,2})?-lg\b/g, skip: FIELD_AND_BUTTON_FILES },
  { id: 'gradient', why: 'no gradients', pattern: /gradient/gi },
  { id: 'uppercase', why: 'sentence case everywhere', pattern: /\buppercase\b/g, files: /\.(tsx|css)$/ },
  { id: 'old-font', why: 'Google Sans is the only family', pattern: /DM Sans/g },
  { id: 'form-width-cap', why: 'forms and editor columns fill the page, up to its 1280px limit', pattern: /\bw-full max-w-(\[720px\]|180|2xl|3xl)(?![\w-])/g, files: /src\/pages\/.*\.tsx$/ },
  { id: 'right-aligned-actions', why: 'end a form or modal with ActionRow: Cancel far left, main action far right', pattern: /<footer[^>]*justify-end/g },
  { id: 'old-domain', why: 'the domain is lens.rw; use CONTACT_EMAIL', pattern: /lensmusic\.rw/g },
  { id: 'hex-colour', why: 'use a colour token from index.css', pattern: /#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?\b(?![\w-])/g, files: /\.tsx$/ },
];

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(tsx?|css)$/.test(entry.name) && !/\.(spec|test|d)\.tsx?$/.test(entry.name)) yield full;
  }
}

const violations = [];
for await (const file of walk(srcDir)) {
  const relative = path.relative(root, file).split(path.sep).join('/');
  const lines = (await readFile(file, 'utf8')).split('\n');
  for (const rule of RULES) {
    if (rule.files && !rule.files.test(relative)) continue;
    if (rule.skip?.includes(relative)) continue;
    if (allowlist[rule.id]?.includes(relative)) continue;
    lines.forEach((line, index) => {
      // Comments explain the rules and may name what they ban.
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const match of line.matchAll(rule.pattern)) {
        violations.push({ rule, file: relative, line: index + 1, text: match[0] });
      }
    });
  }
}

const byRule = new Map();
for (const v of violations) byRule.set(v.rule.id, (byRule.get(v.rule.id) ?? 0) + 1);

if (process.argv.includes('--counts')) {
  for (const rule of RULES) console.log(`${String(byRule.get(rule.id) ?? 0).padStart(4)}  ${rule.id}`);
  process.exit(0);
}

if (violations.length === 0) {
  console.log('Design check passed.');
  process.exit(0);
}

for (const v of violations) {
  console.error(`${v.file}:${v.line}  ${v.text}  [${v.rule.id}] ${v.rule.why}`);
}
console.error(`\n${violations.length} design violation(s). See docs/plan-dec-delivery-ui.md, section 8.`);
process.exit(1);
