import { accentFill } from './pen';
import Sketch from './Sketch';

const sleeve = (x: number, y: number) =>
  `M${x} ${y} C${x + 13} ${y - 1} ${x + 27} ${y + 1} ${x + 40} ${y} L${x + 41} ${y + 40} L${x - 1} ${y + 41} Z`;

/** Sleeves on a shop rack, the new one among them. */
export default function StoresDrawing({ className }: { className?: string }) {
  return (
    <Sketch className={className}>
      <path d="M19 16 C20 60 18 100 20 146 M181 15 C180 60 182 100 180 146" />
      <path d="M20 73 C70 71 130 75 180 72 M20 133 C70 131 130 135 180 132" />
      <path d={sleeve(84, 28)} fill={accentFill} stroke="none" />
      <path d={sleeve(32, 30)} />
      <path d={sleeve(132, 29)} />
      <path d={sleeve(30, 90)} />
      <path d={sleeve(80, 89)} />
      <path d={sleeve(130, 90)} />
      <path d="M96 49 L102 56 L113 42" stroke="var(--paper)" strokeWidth="2.25" />
    </Sketch>
  );
}
