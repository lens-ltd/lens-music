import { accentFill, penCircle } from './pen';
import Sketch from './Sketch';

/** A loupe held over the sleeve: someone looks before it goes out. */
export default function CheckDrawing({ className }: { className?: string }) {
  return (
    <Sketch className={className}>
      <path d="M31 27 C61 25 100 28 131 26 C132 57 130 96 132 127 C101 129 60 126 30 128 C29 97 32 57 31 27" />
      <path d="M47 50 L99 49 M47 65 L112 64 M47 80 L84 79" />
      <circle cx="132" cy="98" r="29" fill={accentFill} stroke="none" />
      <path d={penCircle(132, 98, 30)} />
      <path d="M154 121 L179 147" strokeWidth="3.5" />
      <path d="M118 98 L128 109 L147 87" stroke="var(--paper)" strokeWidth="2.5" />
    </Sketch>
  );
}
