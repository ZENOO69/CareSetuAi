import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useUIStore } from '@/stores/uiStore';
import type { ToastVariant } from '@/types/domain';
import { cn } from '@/utils/cn';

const variantStyles: Record<ToastVariant, string> = {
  info: 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]',
  success: 'border-[var(--status-success)] bg-[var(--status-success-soft)] text-[var(--status-success)]',
  warning: 'border-[var(--status-warning)] bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
  error: 'border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-[var(--status-danger)]',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case 'success':
      return <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />;
    case 'warning':
      return <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />;
    case 'error':
      return <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />;
    default:
      return <Info className="h-5 w-5 shrink-0" aria-hidden="true" />;
  }
}

export function ToastViewport() {
  const toasts = useUIStore((s) => s.toasts);
  const dismissToast = useUIStore((s) => s.dismissToast);

  return (
    <div
      role="region"
      aria-live="polite"
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-[var(--radius-lg)] border p-4 shadow-[var(--shadow-md)]',
              variantStyles[toast.variant],
            )}
          >
            <ToastIcon variant={toast.variant} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description && <p className="mt-0.5 text-sm opacity-90">{toast.description}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:bg-black/10 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
