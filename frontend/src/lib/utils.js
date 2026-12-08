import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Class-name merge helper matching shadcn/uilora `@/lib/utils` convention.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
