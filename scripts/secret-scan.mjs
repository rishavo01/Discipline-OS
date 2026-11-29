#!/usr/bin/env node
/**
 * Discipline OS — Lightweight Secret Scanner (Zero Dependencies)
 * Scans either staged Git files (`--staged`) or all Git-tracked + non-ignored source files.
 * NEVER prints actual matched secret values — reports only file path, line number, and rule ID.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const stagedOnly = process.argv.includes('--staged');

const FORBIDDEN_FILE_PATTERNS = [
  { id: 'forbidden-env-file', re: /(^|\/)\.env($|\.(?!example$|[^/]+\.example$))/i },
  { id: 'forbidden-clerk-dir', re: /(^|\/)\.clerk\//i },
  { id: 'forbidden-private-key-file', re: /\.(pem|key|p12|pfx)$/i },
  { id: 'forbidden-db-backup-file', re: /\.(dump|sql\.gz)$/i },
];

const CONTENT_RULES = [
  { id: 'clerk-secret-key', re: /\bsk_(?:test|live)_(?!REPLACE)[A-Za-z0-9]{10,}\b/ },
  { id: 'clerk-publishable-key-real', re: /\bpk_(?:test|live)_(?!REPLACE)[A-Za-z0-9]{16,}\b/ },
  { id: 'private-key-material', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { id: 'github-pat', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  {
    id: 'vite-forbidden-secret-var',
    re: /\bVITE_(?:CLERK_SECRET_KEY|DATABASE_URL|POSTGRES_PASSWORD|PRIVATE_KEY|SECRET_KEY)\b/,
  },
  {
    id: 'postgres-uri-credentials',
    re: /postgres(?:ql)?:\/\/[^:\s"']+:[^@\s"']+@[^/\s"']+/i,
  },
];

const SAFE_PLACEHOLDER_RE =
  /(REPLACE_ME|CHANGE_ME|USER:PASSWORD@HOST|placeholder:placeholder@localhost|ci_placeholder@localhost|discipline_os_user:dev@localhost|discipline_os_dev_password|\$\{POSTGRES_USER|\$\{POSTGRES_PASSWORD)/i;

const SKIP_FILES_RE =
  /(^|\/)(package-lock\.json|node_modules\/|dist\/|\.git\/|\.gitleaks\.toml$|scripts\/secret-scan\.mjs$)|\.(png|jpg|jpeg|webp|ico|svg|woff2?)$/i;

function getFilesToScan() {
  if (stagedOnly) {
    const out = execSync('git diff --cached --name-only --diff-filter=ACMR', {
      encoding: 'utf8',
    }).trim();
    return out ? out.split(/\r?\n/).filter(Boolean) : [];
  }

  // Tracked + untracked non-ignored files
  const out = execSync('git ls-files --cached --others --exclude-standard', {
    encoding: 'utf8',
  }).trim();
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

const files = getFilesToScan();
const findings = [];

for (const relPath of files) {
  const normalized = relPath.replace(/\\/g, '/');

  for (const rule of FORBIDDEN_FILE_PATTERNS) {
    if (rule.re.test(normalized)) {
      findings.push({ file: normalized, line: 0, rule: rule.id });
    }
  }

  if (SKIP_FILES_RE.test(normalized)) continue;
  const fullPath = path.resolve(process.cwd(), normalized);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) continue;

  let content;
  try {
    content = fs.readFileSync(fullPath, 'utf8');
  } catch {
    continue;
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (SAFE_PLACEHOLDER_RE.test(line)) continue;
    for (const rule of CONTENT_RULES) {
      if (rule.re.test(line)) {
        const varMatch = line.match(/^\s*([A-Z0-9_]+)\s*=/);
        findings.push({
          file: normalized,
          line: i + 1,
          rule: rule.id,
          variable: varMatch ? varMatch[1] : undefined,
        });
      }
    }
  }
}

if (findings.length > 0) {
  console.error(
    `[secret-scan] BLOCKED: Found ${findings.length} potential secret exposure(s) (values redacted):`
  );
  for (const f of findings) {
    const loc = f.line > 0 ? `${f.file}:${f.line}` : f.file;
    const extra = f.variable ? ` (variable: ${f.variable})` : '';
    console.error(`  - ${loc} [${f.rule}]${extra}`);
  }
  process.exit(1);
}

console.log(
  `[secret-scan] Passed (${files.length} ${stagedOnly ? 'staged' : 'repository'} file(s) scanned, 0 exposures).`
);
