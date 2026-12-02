import * as React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { cn } from '@renderer/lib/utils';

export interface ProgressProps
  extends Omit<React.ComponentProps<typeof ProgressPrimitive.Root>, 'value'> {
  /** 0–100 for determinate progress; null/undefined for animated indeterminate progress. */
  value?: number | null;
  indicatorClassName?: string;
}

function Progress({
  className,
  indicatorClassName,
  value,
  ...props
}: ProgressProps): React.ReactNode {
  const isDeterminate = typeof value === 'number' && Number.isFinite(value);
  const clamped = isDeterminate ? Math.min(100, Math.max(0, value)) : null;

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={clamped}
      className={cn(
        'ns-progress-root bg-primary/20 relative h-2 w-full overflow-hidden rounded-full',
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          'ns-progress-indicator bg-primary h-full rounded-full',
          isDeterminate
            ? 'w-full flex-1 transition-all duration-300 ease-out'
            : 'ns-progress-indeterminate w-2/5',
          indicatorClassName
        )}
        style={clamped !== null ? { transform: `translateX(-${100 - clamped}%)` } : undefined}
      />
    </ProgressPrimitive.Root>
  );
}

export { Progress };
