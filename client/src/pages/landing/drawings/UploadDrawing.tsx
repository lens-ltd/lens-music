import { accentFill } from './pen';
import Sketch from './Sketch';

/** A record going into its sleeve; the sleeve front carries the sound. */
export default function UploadDrawing({ className }: { className?: string }) {
  return (
    <Sketch className={className}>
      <path d="M72 68 A12 12 0 0 0 72 93 Z" fill={accentFill} stroke="none" />
      <path d="M73 37 C44 36 29 58 29 80 C29 104 46 124 73 123" />
      <path d="M72 51 C54 52 44 65 44 80 C44 96 54 108 72 109" />
      <path d="M72 31 C101 29 141 32 171 30 C172 61 170 101 172 130 C141 132 100 129 71 131 C70 100 73 61 72 31" />
      <path d="M96 82 L104 68 L112 95 L121 58 L130 102 L139 71 L148 86" />
    </Sketch>
  );
}
