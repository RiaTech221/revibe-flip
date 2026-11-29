/**
 * Validation du mot de passe à la création après OTP (US-01 / US-03)
 * Alignée sur AuthService.validatePasswordStrength (Backend) :
 * - Minimum 8 caractères
 * - Au moins une majuscule, une minuscule et un chiffre
 * - Confirmation identique
 */

export function validateNewPassword(
  password: string,
  confirmPassword: string
): string | null {
  if (!password || password.length < 8) {
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return 'Le mot de passe doit contenir au moins une majuscule, une minuscule et un chiffre.';
  }
  if (password !== confirmPassword) {
    return 'Les deux mots de passe ne correspondent pas.';
  }
  return null;
}
