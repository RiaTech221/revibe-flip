import test from 'node:test';
import assert from 'node:assert/strict';
import {
  designColors,
  designSpacing,
  designRadii,
  getContrastRatio,
} from '../theme/tokens.ts';
import { colors } from '../theme/colors.ts';

test('US-39 Mobile : les couleurs mobiles sont alignées sur les tokens et respectent WCAG 2.1 AA', () => {
  assert.equal(colors.primary, designColors.primary);
  assert.equal(colors.secondary, designColors.secondary);
  assert.equal(colors.textPrimary, designColors.textPrimary);
  assert.equal(colors.background, designColors.background);

  const pairs: Array<[string, string, string]> = [
    ['white sur primary', designColors.white, designColors.primary],
    ['primaryDark sur primaryLight', designColors.primaryDark, designColors.primaryLight],
    ['white sur secondary', designColors.white, designColors.secondary],
    ['textPrimary sur surface', designColors.textPrimary, designColors.surface],
    ['textSecondary sur surface', designColors.textSecondary, designColors.surface],
    ['successText sur successLight', designColors.successText, designColors.successLight],
    ['warningText sur warningLight', designColors.warningText, designColors.warningLight],
    ['dangerText sur dangerLight', designColors.dangerText, designColors.dangerLight],
    ['infoText sur infoLight', designColors.infoText, designColors.infoLight],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = getContrastRatio(fg, bg);
    assert.equal(
      ratio >= 4.5,
      true,
      `Contraste mobile insuffisant pour ${label} (${fg} sur ${bg}) : ${ratio}:1 < 4.5:1`
    );
  }
});

test('US-39 Mobile : espacements et rayons identiques au Web', () => {
  assert.equal(designSpacing[4], 16);
  assert.equal(designRadii.lg, 16);
  assert.equal(designRadii['2xl'], 24);
});
