// src/components/ui/ConfirmDialog.jsx
//
// In-app replacement for window.confirm: a centred question on the ground
// surface, with the answer as a primary button and a quiet way out.
// Controlled: render with open + callbacks. ESC and backdrop click cancel.
import { useEffect } from 'react';
import { Button } from './primitives';

export const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(3,4,8,0.8)]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-[90vw] max-w-[480px] bg-ground border border-star/10 rounded ${danger ? 'border-l-2 border-l-halpha' : ''} px-8 py-7`}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className={`font-serif text-[24px] leading-tight mb-2 ${danger ? 'text-halpha' : 'text-star'}`}>{title}</h3>
        <p className="font-serif text-[16px] text-star-2 leading-relaxed mb-7">{message}</p>
        <div className="flex justify-end items-center gap-4">
          <Button variant="ghost" onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
};
