import { accentFill, penCircle } from './pen';
import Sketch from './Sketch';

/** A turntable with the arm on the record. */
export default function TurntableDrawing({ className }: { className?: string }) {
  return (
    <Sketch className={className} viewBox="0 0 240 180">
      <path d="M14 24 C80 21 170 25 227 22 C229 64 226 118 228 158 C160 161 80 157 13 159 C11 118 15 64 14 24" />
      <path d={penCircle(100, 91, 57)} />
      <path d={penCircle(100, 91, 44, 160)} />
      <path d={penCircle(100, 91, 31, 250)} />
      <circle cx="100" cy="91" r="15" fill={accentFill} stroke="none" />
      <circle cx="100" cy="91" r="1.5" fill="var(--signal)" stroke="none" />
      <path d={penCircle(196, 48, 10)} />
      <path d="M194 56 L172 112 L150 126" />
      <path d="M156 118 L143 126 L147 133 L160 125 Z" />
      <path d={penCircle(200, 138, 6)} />
      <path d={penCircle(180, 138, 6)} />
    </Sketch>
  );
}
