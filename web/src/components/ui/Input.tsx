import * as React from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', hasError = false, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        aria-invalid={hasError || undefined}
        className={cn(
          'flex h-11 w-full rounded-[var(--radius-md)] border bg-[var(--bg-surface)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
          hasError
            ? 'border-[var(--status-danger)] focus-visible:outline-[var(--status-danger)]'
            : 'border-[var(--border-strong)] hover:border-[var(--brand-primary)]',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
