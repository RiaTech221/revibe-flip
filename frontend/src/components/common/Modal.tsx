import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  createScrollLockState,
  getNextFocusIndex,
  isTopModal,
  lockScroll,
  pushModalToStack,
  removeModalFromStack,
  unlockScroll,
} from '../../utils/modalHelpers';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let openModalStack: string[] = [];
let scrollLockState = createScrollLockState();

function acquireBodyScrollLock(): void {
  if (typeof document === 'undefined') return;
  const result = lockScroll(scrollLockState, document.body.style.overflow);
  scrollLockState = result.state;
  if (result.overflowToApply !== null) {
    document.body.style.overflow = result.overflowToApply;
  }
}

function releaseBodyScrollLock(): void {
  if (typeof document === 'undefined') return;
  const result = unlockScroll(scrollLockState);
  scrollLockState = result.state;
  if (result.overflowToApply !== null) {
    document.body.style.overflow = result.overflowToApply;
  }
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  closeOnBackdropClick?: boolean;
  maxWidthClassName?: string;
}

/**
 * Modale accessible et réutilisable rendue en portail dans `document.body`.
 *
 * Règle : centrée (`max-w-lg`, hauteur max `85vh` avec défilement interne), empilable
 * (seule la modale la plus haute ferme sur Échap et le défilement de la page n'est restauré
 * qu'à la fermeture de la dernière modale).
 * Accessibilité : `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, piège de focus
 * (`Tab` / `Maj+Tab`), focus initial et restitution à l'élément déclencheur, `prefers-reduced-motion`.
 * Utilisation : passer `isOpen`, `onClose`, `title` et le contenu en `children` (avec `footer` optionnel).
 *
 * Point d'intégration : ConfirmModal, AuthModal, BecomeSellerModal et OfferPaymentModal
 * pourront être migrées progressivement vers ce composant.
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  headerActions,
  footer,
  children,
  closeOnBackdropClick = true,
  maxWidthClassName = 'max-w-lg',
}) => {
  const modalId = useId();
  const titleId = `${modalId}-title`;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    openModalStack = pushModalToStack(openModalStack, modalId);
    acquireBodyScrollLock();

    let closedByPopState = false;
    let pushedHistoryEntry = false;
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState({ ...currentState, __revibeModalId: modalId }, '');
      pushedHistoryEntry = true;
    }

    const handlePopState = () => {
      if (!isTopModal(openModalStack, modalId)) return;
      closedByPopState = true;
      onCloseRef.current();
    };

    const dialogEl = dialogRef.current;
    if (dialogEl) {
      const focusables = dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogEl.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopModal(openModalStack, modalId)) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        const currentIndex = focusables.indexOf(document.activeElement as HTMLElement);
        const nextIndex = getNextFocusIndex(currentIndex, focusables.length, event.shiftKey);

        event.preventDefault();
        if (nextIndex === null) {
          dialogRef.current.focus();
        } else {
          focusables[nextIndex].focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      openModalStack = removeModalFromStack(openModalStack, modalId);
      releaseBodyScrollLock();

      if (
        pushedHistoryEntry &&
        !closedByPopState &&
        typeof window !== 'undefined' &&
        window.history?.state?.__revibeModalId === modalId
      ) {
        window.history.back();
      }

      const previousEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previousEl && previousEl.isConnected) {
        previousEl.focus();
      }
    };
  }, [isOpen, modalId]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        aria-hidden="true"
        onClick={() => {
          if (closeOnBackdropClick) {
            onClose();
          }
        }}
        className="absolute inset-0 bg-black/55 backdrop-blur-2xs motion-safe:animate-fadeIn motion-reduce:animate-none motion-reduce:transition-none"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative z-10 w-full ${maxWidthClassName} max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-gray-150 flex flex-col overflow-hidden focus:outline-none motion-safe:animate-fadeIn motion-reduce:animate-none motion-reduce:transition-none`}
      >
        <div className="p-4 sm:p-5 border-b border-gray-150 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h3 id={titleId} className="font-black text-sm sm:text-base text-gray-900 truncate">
                {title}
              </h3>
              {subtitle && <p className="text-[11px] text-gray-500 truncate">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 rounded-xl text-gray-400 hover:text-purple-700 hover:bg-purple-50 transition-colors motion-reduce:transition-none cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>

        {footer && (
          <div className="p-4 sm:p-5 border-t border-gray-150 bg-white shrink-0">{footer}</div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
