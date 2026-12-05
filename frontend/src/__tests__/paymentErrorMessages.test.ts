import test from 'node:test';
import assert from 'node:assert/strict';
import { describePaymentError } from '../utils/paymentErrorMessages.ts';

test('describePaymentError : couvre tous les cas métier et techniques connus', () => {
  const suspended = describePaymentError({
    status: 409,
    message: "Votre compte est actuellement suspendu. Impossible d'effectuer un paiement.",
  });
  assert.equal(suspended.canRetry, false);
  assert.equal(suspended.goTo, 'support');

  const notFound = describePaymentError({ status: 400, message: 'Commande non trouvée.' });
  assert.equal(notFound.canRetry, false);

  const forbidden = describePaymentError({
    status: 403,
    message: 'Vous ne pouvez payer que vos propres commandes.',
  });
  assert.equal(forbidden.canRetry, false);

  const alreadyPaid = describePaymentError({
    status: 409,
    message: 'Cette commande a déjà été payée.',
  });
  assert.equal(alreadyPaid.canRetry, false);
  assert.equal(alreadyPaid.goTo, 'order');

  const expired = describePaymentError({
    status: 409,
    message: "Le délai de réservation de cette commande a expiré. L'article a été remis en vente.",
  });
  assert.equal(expired.canRetry, false);
  assert.equal(expired.goTo, 'product');

  const offerNotAccepted = describePaymentError({
    status: 409,
    message: "Le paiement est impossible car l'offre n'a pas été acceptée.",
  });
  assert.equal(offerNotAccepted.canRetry, false);

  const alreadySold = describePaymentError({
    status: 409,
    message: 'Cet article a déjà été vendu.',
  });
  assert.equal(alreadySold.canRetry, false);

  const gatewayRefused = describePaymentError({
    status: 409,
    message: 'PayTech a refusé la demande de paiement : {"errors":["INTERNAL_CODE_999"]}',
  });
  assert.equal(gatewayRefused.canRetry, true);
  assert.equal(gatewayRefused.title.includes('INTERNAL_CODE_999'), false);
  assert.equal(gatewayRefused.action.includes('INTERNAL_CODE_999'), false);

  const tooMany = describePaymentError({ status: 429, retryAfterSeconds: 9999 });
  assert.equal(tooMany.canRetry, true);
  assert.equal(tooMany.action.includes('600'), true);

  const tooManyLow = describePaymentError({ status: 429, retryAfterSeconds: 0 });
  assert.equal(tooManyLow.action.includes('1'), true);

  const validation = describePaymentError({
    status: 400,
    message: 'Erreur de validation des champs.',
  });
  assert.equal(validation.canRetry, true);

  const network = describePaymentError({ network: true });
  assert.equal(network.canRetry, true);

  const server500 = describePaymentError({ status: 503 });
  assert.equal(server500.canRetry, true);
});

test('describePaymentError : ne renvoie jamais un message brut ou inconnu du serveur', () => {
  const rawPayTechJson = 'PayTech a refusé la demande de paiement : {"error":"secret_trace_xyz"}';
  const rawUnexpected = 'SQLSTATE[42000] unexpected_internal_payload_777';

  for (const raw of [rawPayTechJson, rawUnexpected, '']) {
    const res = describePaymentError({ status: 409, message: raw });
    if (raw) {
      assert.equal(res.title.includes(raw), false);
      assert.equal(res.action.includes(raw), false);
    }
    assert.equal(res.title.length > 0, true);
    assert.equal(res.action.length > 0, true);
  }

  const fallback = describePaymentError({});
  assert.equal(fallback.canRetry, true);
  assert.equal(
    fallback.action,
    "Le paiement n'a pas pu être lancé. Vous pouvez réessayer ou choisir un autre moyen."
  );
});
