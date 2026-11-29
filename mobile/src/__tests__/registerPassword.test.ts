import test from 'node:test';
import assert from 'node:assert/strict';
import { validateNewPassword } from '../utils/passwordHelpers.ts';

test('US-01 : rejette un mot de passe trop court (< 8 caractères)', () => {
  assert.equal(
    validateNewPassword('Abc123', 'Abc123'),
    'Le mot de passe doit contenir au moins 8 caractères.'
  );
  assert.equal(
    validateNewPassword('', ''),
    'Le mot de passe doit contenir au moins 8 caractères.'
  );
});

test('US-01 : exige au moins une majuscule, une minuscule et un chiffre', () => {
  assert.equal(
    validateNewPassword('abcdefgh', 'abcdefgh'),
    'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.'
  );
  assert.equal(
    validateNewPassword('abcdefg1', 'abcdefg1'),
    'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.'
  );
  assert.equal(
    validateNewPassword('ABCDEFG1', 'ABCDEFG1'),
    'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.'
  );
  assert.equal(
    validateNewPassword('12345678', '12345678'),
    'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.'
  );
});

test('US-01 : rejette si la confirmation ne correspond pas', () => {
  assert.equal(
    validateNewPassword('Passer123!', 'Passer124!'),
    'Les deux mots de passe ne correspondent pas.'
  );
});

test('US-01 : accepte un mot de passe valide avec confirmation identique', () => {
  assert.equal(validateNewPassword('Passer123!', 'Passer123!'), null);
  assert.equal(validateNewPassword('Revibe2026', 'Revibe2026'), null);
});
