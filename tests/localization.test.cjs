const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const folders = ['customer-web/app/ui', 'business-portal/app', 'customer-app', 'server'];

for (const folder of folders) {
  const { languageCode, translate, userMessage } = require(path.join(root, folder, 'translate.cjs'));
  const messages = require(path.join(root, folder, 'messages.json'));
  test(`${folder}: all supported languages have matching keys and placeholders`, () => {
    assert.deepEqual(Object.keys(messages.el).sort(), Object.keys(messages.es).sort());
    for (const [code, dictionary] of Object.entries(messages)) {
      for (const [source, target] of Object.entries(dictionary)) {
        assert.ok(target.trim(), `${code}: ${source}`);
        assert.deepEqual((source.match(/\{\w+\}/g) || []).sort(), (target.match(/\{\w+\}/g) || []).sort(), `${code}: ${source}`);
      }
    }
  });
  test(`${folder}: locale fallback, language switching and personal values`, () => {
    assert.equal(languageCode('el-GR,el;q=0.9'), 'el');
    assert.equal(languageCode('es-ES'), 'es');
    assert.equal(languageCode('fr-FR'), 'en');
    assert.equal(languageCode(null), 'en');
    assert.equal(userMessage(new Error('Vendor-specific error detail'), 'Please try again.'), 'Please try again.');
    assert.equal(userMessage(new Error('Sign in first.')), 'Sign in first.');
    assert.equal(translate('en', 'Sign in'), 'Sign in');
    assert.notEqual(translate('el', 'Sign in'), 'Sign in');
    assert.notEqual(translate('es', 'Sign in'), 'Sign in');
    assert.equal(translate('en', translate('el', 'Sign in')), 'Sign in');
    assert.equal(translate('es', translate('el', 'Sign in')), translate('es', 'Sign in'));
    assert.equal(translate('el', 'Unknown user name'), 'Unknown user name');
    const name = 'Alex García <local>';
    for (const code of ['en', 'el', 'es']) {
      assert.ok(translate(code, 'Hello, {name}.', { name }).includes(name));
      assert.ok(translate(code, 'Cancel your {service} appointment at {business}?', { service: 'Cut', business: 'Rinero' }).includes('Rinero'));
      assert.equal(translate(code, ' services ').startsWith(' '), true);
    }
  });
}

test('verification emails use the requested language without contacting SMTP', async () => {
  const source = fs.readFileSync(path.join(root, 'server/server.js'), 'utf8');
  const start = source.indexOf('async function sendEmailVerification(');
  const end = source.indexOf('\nasync function requestEmailVerification', start);
  const captured = [];
  const { translate, languageCode } = require('../server/translate.cjs');
  const context = vm.createContext({
    process: { env: { SMTP_PORT: '587', SMTP_HOST: 'smtp.test.invalid', STYLE_EMAIL_FROM: 'no-reply@example.invalid' } },
    emailTransport: { sendMail: async message => captured.push(message) },
    smtpConfigured: () => true,
    URL, publicUrl: new URL('https://style.rinero.app'), emailVerificationMinutes: 15,
    translate, languageCode
  });
  vm.runInContext(source.slice(start, end) + ';globalThis.sendEmailVerification=sendEmailVerification;', context);
  for (const language of ['en', 'el', 'es']) {
    await context.sendEmailVerification('person@example.invalid', 'test-token', '123456', language);
    const message = captured.at(-1);
    assert.equal(message.to, 'person@example.invalid');
    assert.equal(message.subject, translate(language, 'Verify your Style by Rinero email'));
    assert.ok(message.text.includes(`?lang=${language}&flow=customer#token=test-token`));
    assert.ok(message.html.includes(`<html lang="${language}">`));
    assert.ok(message.text.includes('123456'));
    assert.ok(!message.text.includes('{minutes}'));
  }
});
