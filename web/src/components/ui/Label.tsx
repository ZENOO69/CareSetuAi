import * as React from 'react';
import { cn } from '@/utils/cn';

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn('block text-sm font-semibold text-[var(--text-primary)]', className)}
      {...props}
    />
  );
}
