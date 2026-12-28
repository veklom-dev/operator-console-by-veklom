import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const appData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
export const operatorTokenPath = process.env.VEKLOM_OPERATOR_TOKEN_FILE ||
  path.join(appData, 'Veklom', 'OperatorConsole', 'operator-token.txt');

function valid(token) {
  return typeof token === 'string' && token.trim().length >= 32;
}

export function readOperatorToken() {
  if (valid(process.env.VEKLOM_OPERATOR_TOKEN)) return process.env.VEKLOM_OPERATOR_TOKEN.trim();
  try {
    const token = readFileSync(operatorTokenPath, 'utf8').trim();
    return valid(token) ? token : null;
  } catch {
    return null;
  }
}

export function ensureOperatorToken() {
  const current = readOperatorToken();
  if (current) return current;
  mkdirSync(path.dirname(operatorTokenPath), { recursive: true, mode: 0o700 });
  const token = randomBytes(32).toString('base64url');
  try {
    writeFileSync(operatorTokenPath, `${token}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    return token;
  } catch (error) {
    if (error?.code === 'EEXIST') {
      const createdElsewhere = readOperatorToken();
      if (createdElsewhere) return createdElsewhere;
    }
    throw error;
  }
}
