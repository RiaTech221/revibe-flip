import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TURNSTILE_DEFAULT_BASE_URL,
  buildTurnstileConfig,
  buildTurnstileWebViewHtml,
  canSubmitWithTurnstile,
  extractTurnstileErrorMessage,
  getTurnstileBaseUrl,
  getTurnstileSiteKey,
  isTurnstileActive,
  parseTurnstileWebViewMessage,
} from '../utils/turnstileHelpers.ts';

test('Turnstile désactivé : aucune clé configurée -> parcours normal sans jeton', () => {
  const siteKey = getTurnstileSiteKey('');
  assert.equal(siteKey, '');
  assert.equal(isTurnstileActive(siteKey), false);
  assert.equal(canSubmitWithTurnstile(false, ''), true);
  assert.equal(canSubmitWithTurnstile(false, undefined), true);
  assert.equal(buildTurnstileConfig(undefined), undefined);
  assert.equal(buildTurnstileConfig('   '), undefined);
});

test('Turnstile activé : jeton requis et envoyé dans X-Turnstile-Token', () => {
  const siteKey = getTurnstileSiteKey(' 0x4AAAAAA_site_key ');
  assert.equal(siteKey, '0x4AAAAAA_site_key');
  assert.equal(isTurnstileActive(siteKey), true);

  // Refus côté client si jeton absent
  assert.equal(canSubmitWithTurnstile(true, ''), false);
  assert.equal(canSubmitWithTurnstile(true, '   '), false);

  // Autorisé une fois le jeton obtenu
  assert.equal(canSubmitWithTurnstile(true, 'cf-token-123'), true);
  assert.deepEqual(buildTurnstileConfig('cf-token-123'), {
    headers: { 'X-Turnstile-Token': 'cf-token-123' },
  });
});

test('buildTurnstileWebViewHtml et getTurnstileBaseUrl préparent le widget Cloudflare', () => {
  assert.equal(getTurnstileBaseUrl(undefined), TURNSTILE_DEFAULT_BASE_URL);
  assert.equal(getTurnstileBaseUrl('https://app.revibeflip.sn///'), 'https://app.revibeflip.sn');
  assert.equal(getTurnstileBaseUrl('invalid-url'), TURNSTILE_DEFAULT_BASE_URL);

  const html = buildTurnstileWebViewHtml('0x4AAAAAA_test');
  assert.match(html, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js\?render=explicit/);
  assert.match(html, /0x4AAAAAA_test/);
  assert.match(html, /ReactNativeWebView\.postMessage/);
});

test('parseTurnstileWebViewMessage gère token, expiration, erreur et JSON invalide', () => {
  assert.deepEqual(
    parseTurnstileWebViewMessage(JSON.stringify({ type: 'token', token: 'abc-xyz' })),
    { type: 'token', token: 'abc-xyz' }
  );
  assert.deepEqual(
    parseTurnstileWebViewMessage(JSON.stringify({ type: 'expired' })),
    { type: 'expired' }
  );
  assert.deepEqual(
    parseTurnstileWebViewMessage(JSON.stringify({ type: 'error', code: '110200' })),
    { type: 'error', code: '110200' }
  );
  assert.equal(parseTurnstileWebViewMessage('not-json'), null);
  assert.equal(parseTurnstileWebViewMessage(JSON.stringify({ type: 'token', token: '' })), null);
});

test('extractTurnstileErrorMessage affiche un message clair en cas de refus 403', () => {
  assert.equal(
    extractTurnstileErrorMessage(
      { response: { status: 403, data: { message: 'Vérification anti-bot requise ou invalide.' } } },
      "L'inscription a échoué."
    ),
    'Vérification anti-bot requise ou invalide.'
  );

  assert.match(
    extractTurnstileErrorMessage({ response: { status: 403 } }, "L'inscription a échoué."),
    /anti-bot/i
  );

  assert.equal(
    extractTurnstileErrorMessage({ response: { status: 500 } }, "L'inscription a échoué."),
    "L'inscription a échoué."
  );
});
