'use strict';
// Invoke with: node --env-file=.env server/scripts/check-email.cjs
const { createEmailTransport } = require('../email-transport.cjs');
const email = createEmailTransport();
(async () => {
  if (!email.configured()) throw Object.assign(new Error('Email configuration is incomplete.'), { code: 'EMAIL_CONFIG' });
  await email.verify();
  console.log('Email authentication and SMTP connection verified. No email was sent.');
})().catch(error => { console.error('Email check failed:', error.code || 'EMAIL_CHECK'); process.exitCode = 1; });
