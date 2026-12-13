import { useEffect, useId, useRef } from 'react';

/**
 * Hook partagé pour garantir la fermeture cohérente des modales et tiroirs (US-44) :
 * - Touche Échap (Escape)
 * - Bouton retour mobile (interception `popstate` via `history.pushState`)
 * - Verrouillage du défilement de l'arrière-plan tant que la modale est ouverte
 */
export function useModalDismiss(isOpen: boolean, onClose: () => void): void {
  const modalId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let closedByPopState = false;
    let pushedHistory = false;
    if (window.history?.pushState) {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState({ ...currentState, __revibeDismissId: modalId }, '');
      pushedHistory = true;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    const handlePopState = () => {
      closedByPopState = true;
      onCloseRef.current();
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      document.body.style.overflow = prevOverflow;

      if (
        pushedHistory &&
        !closedByPopState &&
        window.history?.state?.__revibeDismissId === modalId
      ) {
        window.history.back();
      }
    };
  }, [isOpen, modalId]);
}
