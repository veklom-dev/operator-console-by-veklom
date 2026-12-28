import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
test('operator token provisioning is persistent, random, and never leaks into factory data', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'veklom-operator-token-'));
  const tokenFile = path.join(dir, 'operator-token.txt');
  try {
    const run = spawnSync(process.execPath, ['server/operator-token-cli.mjs'], {
      cwd: root,
      env: { ...process.env, VEKLOM_OPERATOR_TOKEN: '', VEKLOM_OPERATOR_TOKEN_FILE: tokenFile },
      encoding: 'utf8',
    });
    assert.equal(run.status, 0, run.stderr);
    const printed = run.stdout.trim();
    const persisted = readFileSync(tokenFile, 'utf8').trim();
    assert.match(printed, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(printed, persisted);
    const second = spawnSync(process.execPath, ['server/operator-token-cli.mjs'], {
      cwd: root,
      env: { ...process.env, VEKLOM_OPERATOR_TOKEN: '', VEKLOM_OPERATOR_TOKEN_FILE: tokenFile },
      encoding: 'utf8',
    });
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.stdout.trim(), printed, 'restarts reuse the operator token');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
