import { ensureOperatorToken, operatorTokenPath } from './operator-token.mjs';

const token = ensureOperatorToken();
if (process.argv.includes('--path')) console.log(operatorTokenPath);
else if (process.argv.includes('--json')) console.log(JSON.stringify({ configured: token.length >= 32, tokenLength: token.length, path: operatorTokenPath }));
else process.stdout.write(`${token}\n`);
