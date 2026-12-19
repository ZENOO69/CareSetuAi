import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
        primary: 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]',
        success: 'bg-[var(--status-success-soft)] text-[var(--status-success)]',
        warning: 'bg-[var(--status-warning-soft)] text-[var(--status-warning)]',
        danger: 'bg-[var(--status-danger-soft)] text-[var(--status-danger)]',
        info: 'bg-[var(--status-info-soft)] text-[var(--status-info)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
