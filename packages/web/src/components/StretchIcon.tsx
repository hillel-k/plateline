import { forwardRef } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

/** A figure reaching up in a side lunge, drawn to match the lucide icons beside it. */
export const StretchIcon = forwardRef<SVGSVGElement, LucideProps>(({ strokeWidth = 2, ...props }, ref) => (
  <svg ref={ref} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <circle cx="12" cy="4" r="2" />
    {/* arms reaching up and out */}
    <path d="m4 5 4.5 5h7L20 5" />
    {/* trunk, then a wide side lunge */}
    <path d="M12 10v5" />
    <path d="M3 21h2l7-6 5 2v4" />
  </svg>
)) as LucideIcon;
