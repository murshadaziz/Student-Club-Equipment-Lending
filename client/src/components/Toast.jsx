import { useEffect } from 'react';

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => {
      onDismiss();
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div aria-live="polite" aria-atomic="true">
      {toast && (
        <div className={`toast ${toast.kind === 'err' ? 'err' : 'ok'}`} role="status">
          <span>{toast.message}</span>
          <button
            type="button"
            className="ghost sm"
            onClick={onDismiss}
            aria-label="Dismiss notification"
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
