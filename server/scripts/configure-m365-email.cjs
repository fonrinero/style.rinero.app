'use strict';
// Run interactively on the API server. No credential is written until SMTP verification succeeds.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { randomUUID } = require('node:crypto');
const { createEmailTransport } = require('../email-transport.cjs');
const ROOT = path.resolve(__dirname, '../..');
const file = path.join(ROOT, '.env');
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function ask(label, hidden = false) {
  return new Promise((resolve, reject) => {
    process.stdout.write(label);
    let value = '';
    process.stdin.setRawMode(true); process.stdin.resume();
    function finish(error) {
      process.stdin.off('keypress', keypress); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n');
      if (error) reject(error); else resolve(value);
    }
    function keypress(text, key = {}) {
      if (key.ctrl && (key.name === 'c' || key.name === 'd')) return finish(new Error('Cancelled.'));
      if (key.name === 'return' || key.name === 'enter') return finish();
      if (key.name === 'backspace' || key.name === 'delete') { if (value) { value = value.slice(0,-1); if (!hidden) process.stdout.write('\b \b'); } return; }
      if (!text || key.ctrl || key.meta || /[\x00-\x1f\x7f]/.test(text)) return;
      value += text; if (!hidden) process.stdout.write(text);
    }
    process.stdin.on('keypress', keypress);
  });
}
async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run this command in your interactive server terminal.');
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Expected a regular project .env file.');
  readline.emitKeypressEvents(process.stdin);
  const tenant = (await ask('Directory (tenant) ID: ')).trim();
  const client = (await ask('Application (client) ID: ')).trim();
  const secret = await ask('Client secret VALUE (hidden): ', true);
  if (!GUID.test(tenant) || !GUID.test(client)) throw new Error('Both IDs must be valid UUIDs.');
  if (!secret || /[\s"\\]/.test(secret)) throw new Error('The client secret is empty or has unsupported characters. Copy the secret VALUE exactly.');
  const values = { SMTP_AUTH_MODE: 'microsoft_oauth', SMTP_HOST: 'smtp.office365.com', SMTP_PORT: '587', SMTP_SECURE: 'false', SMTP_USER: 'support@rinero.app',
    STYLE_EMAIL_FROM: 'Style by Rinero <support@rinero.app>', M365_TENANT_ID: tenant, M365_CLIENT_ID: client, M365_CLIENT_SECRET: secret };
  process.stdout.write('Checking Microsoft OAuth and SMTP authentication…\n');
  await createEmailTransport({ env: values }).verify();
  const original = fs.readFileSync(file, 'utf8');
  const lines = original.split(/\r?\n/).filter(line => {
    const key = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1];
    return !key || !Object.hasOwn(values, key);
  });
  for (const [key, value] of Object.entries(values)) lines.push(`${key}="${value}"`);
  const backup = `${file}.before-m365-${new Date().toISOString().replace(/[:.]/g,'-')}`;
  const temporary = `${file}.m365-${randomUUID()}`;
  fs.writeFileSync(backup, original, { flag: 'wx', mode: 0o600 });
  try { fs.writeFileSync(temporary, lines.join('\n').replace(/\n+$/, '\n'), { flag: 'wx', mode: 0o600 }); fs.renameSync(temporary, file); }
  finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  console.log('Microsoft SMTP OAuth verified. Email settings saved; other settings preserved.');
  console.log('A protected .env backup was created. The API still needs to be restarted.');
}
main().catch(error => { console.error('Setup stopped:', error.code || error.message); process.exitCode = 1; });
