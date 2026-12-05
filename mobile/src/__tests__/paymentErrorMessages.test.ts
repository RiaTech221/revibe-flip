import test from 'node:test';
import assert from 'node:assert/strict';
import { describePaymentError } from '../utils/paymentErrorMessages.ts';

test('describePaymentError (mobile) : couvre tous les cas et ne fuit jamais le texte brut', () => {
  assert.equal(
    describePaymentError({ status: 409, message: 'Votre compte est actuellement suspendu.' }).canRetry,
    false
  );
  assert.equal(
    describePaymentError({ status: 409, message: 'Cette commande a déjà été payée.' }).goTo,
    'order'
  );
  assert.equal(
    describePaymentError({
      status: 409,
      message: 'Cette commande est expirée ou annulée.',
    }).goTo,
    'product'
  );
  assert.equal(
    describePaymentError({ status: 429, retryAfterSeconds: 45 }).action.includes('45'),
    true
  );

  const rawJson = 'PayTech a refusé la demande de paiement : {"errors":["RAW_TOKEN_42"]}';
  const out = describePaymentError({ status: 409, message: rawJson });
  assert.equal(out.canRetry, true);
  assert.equal(out.title.includes('RAW_TOKEN_42'), false);
  assert.equal(out.action.includes('RAW_TOKEN_42'), false);

  const fallback = describePaymentError({});
  assert.equal(
    fallback.action,
    "Le paiement n'a pas pu être lancé. Vous pouvez réessayer ou choisir un autre moyen."
  );
});
