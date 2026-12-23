import { accentFill } from './pen';
import Sketch from './Sketch';

/** A crate of sleeves: a label's artists kept together. */
export default function CrateDrawing({ className }: { className?: string }) {
  return (
    <Sketch className={className}>
      <path d="M40 82 L43 40 L86 37 L87 81" />
      <path d="M73 81 L77 28 L121 30 L119 80 Z" fill={accentFill} stroke="none" />
      <path d="M106 80 L109 42 L152 45 L150 80" />
      <path d="M134 80 L139 55 L166 59 L163 80" />
      <path d="M24 82 C70 80 130 83 177 80 L168 142 C130 144 70 141 33 143 Z" />
      <path d="M27 102 C70 100 130 103 174 100 M30 122 C70 120 130 123 171 120" />
      <path d="M88 111 C96 110 104 112 113 111" strokeWidth="3.5" />
    </Sketch>
  );
}
