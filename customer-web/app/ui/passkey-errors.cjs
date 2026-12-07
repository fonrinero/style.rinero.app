 'use strict';
function requirePasskeySupport(browser = globalThis) {
  if (!browser.isSecureContext || !browser.PublicKeyCredential || !browser.navigator?.credentials) {
    const error = new Error('Passkeys are unavailable in this browser. Use email and password, or open this site in Safari or Chrome over HTTPS.');
    error.name = 'PasskeyUnavailableError';
    throw error;
  }
}
function passkeyMessage(error, fallback) {
  if (error?.name === 'PasskeyUnavailableError') return error.message;
  if (error?.name === 'NotAllowedError' || error?.code === 'ERROR_PASSTHROUGH_SEE_CAUSE' && error?.cause?.name === 'NotAllowedError') return 'Passkey sign-in was cancelled, timed out, or no matching passkey was available. Try your saved passkey on your phone, or choose email and password.';
  if (error?.name === 'InvalidStateError') return 'A passkey already exists on this device. Choose sign in and use that passkey.';
  if (error?.name === 'SecurityError') return 'This browser could not use a passkey for this website. Open https://style.rinero.app directly, or use email and password.';
  return fallback;
}
module.exports = {requirePasskeySupport, passkeyMessage};
