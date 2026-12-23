#!/usr/bin/env node
// RBAC-7: access is decided by permissions, never by the name of a role.
// This fails when application code mentions a role by name or reads a
// `roleName`. Role names are data: they belong in the seed definitions, the
// migrations that carry them, and tests.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const ROOTS = ['api/src', 'client/src'];
const ALLOWED = [
  /^api\/src\/constants\/system-roles\.constants\.ts$/, // the definitions
  /^api\/src\/migrations\//, // carry roles by name, once
  /^api\/src\/seeds\//,
  /\.(spec|test)\.tsx?$/,
  /^client\/src\/i18n\/messages\.ts$/,
  /^api\/src\/constants\/delivery\.constants\.ts$/, // event sources, not roles
  /^api\/src\/constants\/workspace\.constants\.ts$/, // workspace types, not roles
  /^client\/src\/types\/models\/workspace\.types\.ts$/,
];
const ROLE_NAMES = [
  'SUPER_ADMIN', 'GENERAL_USER', 'USER_ADMIN', 'ROLE_ADMIN',
  'ADMIN', 'REVIEWER', 'VERIFIER', 'OPERATIONS', 'FINANCE', 'ARTIST',
];
// A role name as a whole string literal ('ADMIN', "REVIEWER"), or any read of roleName.
const PATTERNS = [
  new RegExp(`(['"\`])(${ROLE_NAMES.join('|')})\\1`),
  /\broleName\b/,
];
// The same word where it means something else.
const NOT_A_ROLE = [
  /source\s*[!=]==?\s*['"]ADMIN['"]/, // who triggered a delivery event
];

const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry)) files.push(path);
  }
};
ROOTS.forEach((dir) => walk(join(root, dir)));

const findings = [];
for (const file of files) {
  const name = relative(root, file);
  if (ALLOWED.some((pattern) => pattern.test(name))) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      if (NOT_A_ROLE.some((pattern) => pattern.test(line))) return;
      if (PATTERNS.some((pattern) => pattern.test(line))) {
        findings.push(`${name}:${index + 1}: ${line.trim().slice(0, 140)}`);
      }
    });
}

if (findings.length > 0) {
  console.error('Role names in application code (decide by permission instead):\n');
  console.error(findings.join('\n'));
  process.exit(1);
}
console.log(`check:roles: no role names in ${files.length} files.`);
