export interface ScrollLockState {
  count: number;
  originalOverflow: string | null;
}

export interface ScrollLockTransition {
  state: ScrollLockState;
  overflowToApply: string | null;
}

/**
 * Calcule l'index du prochain élément focalisable dans un piège de focus circulaire.
 */
export function getNextFocusIndex(
  currentIndex: number,
  count: number,
  shiftKey: boolean
): number | null {
  if (count <= 0) {
    return null;
  }
  if (count === 1) {
    return 0;
  }
  if (shiftKey) {
    if (currentIndex <= 0 || currentIndex >= count) {
      return count - 1;
    }
    return currentIndex - 1;
  }
  if (currentIndex < 0 || currentIndex >= count - 1) {
    return 0;
  }
  return currentIndex + 1;
}

export function pushModalToStack(stack: readonly string[], modalId: string): string[] {
  const withoutId = stack.filter((id) => id !== modalId);
  return [...withoutId, modalId];
}

export function removeModalFromStack(stack: readonly string[], modalId: string): string[] {
  return stack.filter((id) => id !== modalId);
}

/**
 * Indique si la modale est au sommet de la pile (seule autorisée à réagir à Échap).
 */
export function isTopModal(stack: readonly string[], modalId: string): boolean {
  return stack.length > 0 && stack[stack.length - 1] === modalId;
}

export function createScrollLockState(): ScrollLockState {
  return { count: 0, originalOverflow: null };
}

/**
 * Incrémente le compteur de verrouillage et mémorise le style d'origine au premier verrou.
 */
export function lockScroll(
  state: ScrollLockState,
  currentOverflow: string
): ScrollLockTransition {
  if (state.count <= 0) {
    return {
      state: { count: 1, originalOverflow: currentOverflow },
      overflowToApply: 'hidden',
    };
  }
  return {
    state: { count: state.count + 1, originalOverflow: state.originalOverflow },
    overflowToApply: 'hidden',
  };
}

/**
 * Décrémente le compteur sans passer sous zéro et ne restaure le style qu'à zéro.
 */
export function unlockScroll(state: ScrollLockState): ScrollLockTransition {
  if (state.count <= 0) {
    return {
      state: { count: 0, originalOverflow: null },
      overflowToApply: null,
    };
  }
  if (state.count === 1) {
    return {
      state: { count: 0, originalOverflow: null },
      overflowToApply: state.originalOverflow ?? '',
    };
  }
  return {
    state: { count: state.count - 1, originalOverflow: state.originalOverflow },
    overflowToApply: null,
  };
}
