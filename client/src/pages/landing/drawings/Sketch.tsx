import type { ReactNode } from 'react';

interface SketchProps {
  children: ReactNode;
  viewBox?: string;
  className?: string;
}

/** Frame for the landing page's pen drawings: one stroke weight, round ends, ink colour from the text colour. */
export default function Sketch({ children, viewBox = '0 0 200 160', className }: SketchProps) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}
