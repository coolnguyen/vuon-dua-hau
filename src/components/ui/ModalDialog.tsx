import { useEffect, useRef, type ReactNode } from 'react';

export interface ModalDialogProps {
  open: boolean;
  labelledBy: string;
  theme?: 'dark' | 'light';
  /** Allow dismissing via Escape key or clicking backdrop scrim */
  dismissible?: boolean;
  onRequestClose?: () => void;
  testId?: string;
  /** Width & layout classes applied to the inner panel container */
  panelClassName?: string;
  children: ReactNode;
}

/**
 * Accessible native <dialog> top-layer modal primitive.
 * Handles showModal()/close(), backdrop dismissal, Escape sync, safe-area scroll,
 * and automatic focus restoration without manual focus-trap hacks.
 */
export function ModalDialog({
  open,
  labelledBy,
  theme = 'dark',
  dismissible = false,
  onRequestClose,
  testId,
  panelClassName = '',
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onRequestClose);

  useEffect(() => {
    onCloseRef.current = onRequestClose;
  }, [onRequestClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (document.activeElement instanceof HTMLElement && !dialog.contains(document.activeElement)) {
        previousFocusRef.current = document.activeElement;
      }
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
      if (dismissible) {
        dialog.setAttribute('closedby', 'any');
      } else {
        dialog.setAttribute('closedby', 'none');
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open, dismissible]);

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected && typeof prev.focus === 'function') {
        prev.focus();
      }
    };
  }, []);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      aria-modal="true"
      data-testid={testId}
      data-dialog-theme={theme}
      className="kvvl-dialog w-full"
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) {
          onCloseRef.current?.();
        }
      }}
      onClick={(e) => {
        if (dismissible && e.target === dialogRef.current) {
          onCloseRef.current?.();
        }
      }}
    >
      <div
        className={`mx-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain ${panelClassName}`}
      >
        {children}
      </div>
    </dialog>
  );
}
