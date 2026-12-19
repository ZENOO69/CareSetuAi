import { cn } from '@/utils/cn';

interface CareSetuLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CareSetuLogoProps['size']>, string> = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-12 w-12 rounded-2xl',
  lg: 'h-20 w-20 rounded-3xl',
};

export function CareSetuLogo({ size = 'sm', className }: CareSetuLogoProps) {
  return (
    <img
      src="/caresetu-logo.jpg"
      alt="Elder Care AI logo"
      className={cn(
        'shrink-0 border border-[var(--border-subtle)] bg-[#061214] object-cover shadow-xs',
        SIZE_CLASSES[size],
        className,
      )}
    />
  );
}
