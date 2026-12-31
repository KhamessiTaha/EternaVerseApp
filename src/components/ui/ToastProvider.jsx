// src/components/ui/ToastProvider.jsx
//
// App-wide notifications, replacing browser alert()s. Mount once at the app
// root; any component can then call:
//   const toast = useToast();
//   toast("Universe deleted", "success");
// Toasts stack bottom-right, auto-dismiss, and dismiss on click.
import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { pushToast } from './toastQueue.js';

const ToastContext = createContext(() => {});

export const useToast = () => useContext(ToastContext);

// One 2px rule in the variant's colour carries the meaning; the body stays
// the same quiet ground as every sheet.
const VARIANT_RULE = {
  success: 'border-oiii',
  error: 'border-halpha',
  info: 'border-hbeta',
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message, variant = 'info', duration = 4000) => {
    const id = ++idRef.current;
    setToasts((prev) => pushToast(prev, { id, message, variant }));
    if (duration) setTimeout(() => dismiss(id), duration);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2 items-end pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === 'error' ? 'alert' : 'status'}
            onClick={() => dismiss(t.id)}
            className={`pointer-events-auto cursor-pointer bg-ground border-l-2 ${VARIANT_RULE[t.variant] || VARIANT_RULE.info} rounded-r px-4 py-3 font-cond text-[15px] leading-snug text-star max-w-sm shadow-[0_8px_24px_rgba(0,0,0,.45)]`}
            style={{ animation: 'toast-in 0.22s ease-out' }}
          >
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
