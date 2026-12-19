import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-tight',
  {
    variants: {
      variant: {
        neutral:
          'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]',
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
