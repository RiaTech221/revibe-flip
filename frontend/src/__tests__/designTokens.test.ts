import test from 'node:test';
import assert from 'node:assert/strict';
import {
  designColors,
  designTypography,
  designSpacing,
  designRadii,
  designBreakpoints,
  getContrastRatio,
} from '../theme/tokens.ts';

test('US-39 Web : tous les couples texte/fond critiques respectent WCAG 2.1 AA (>= 4.5:1)', () => {
  const pairs: Array<[string, string, string]> = [
    ['white sur primary', designColors.white, designColors.primary],
    ['white sur primaryHover', designColors.white, designColors.primaryHover],
    ['primaryDark sur primaryLight', designColors.primaryDark, designColors.primaryLight],
    ['white sur secondary', designColors.white, designColors.secondary],
    ['white sur discount', designColors.white, designColors.discount],
    ['textPrimary sur surface', designColors.textPrimary, designColors.surface],
    ['textSecondary sur surface', designColors.textSecondary, designColors.surface],
    ['textMuted sur surface', designColors.textMuted, designColors.surface],
    ['white sur success', designColors.white, designColors.success],
    ['successText sur successLight', designColors.successText, designColors.successLight],
    ['white sur warning', designColors.white, designColors.warning],
    ['warningText sur warningLight', designColors.warningText, designColors.warningLight],
    ['white sur danger', designColors.white, designColors.danger],
    ['dangerText sur dangerLight', designColors.dangerText, designColors.dangerLight],
    ['white sur info', designColors.white, designColors.info],
    ['infoText sur infoLight', designColors.infoText, designColors.infoLight],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = getContrastRatio(fg, bg);
    assert.equal(
      ratio >= 4.5,
      true,
      `Contraste insuffisant pour ${label} (${fg} sur ${bg}) : ${ratio}:1 < 4.5:1`
    );
  }
});

test('US-39 Web : les échelles typographiques, espacements, rayons et breakpoints sont cohérents', () => {
  assert.equal(designTypography.fontFamilySans.includes('Plus Jakarta Sans'), true);
  assert.equal(designSpacing[4], 16);
  assert.equal(designRadii.lg, 16);
  assert.equal(designBreakpoints.lg, 1024);
});
