import type { ComponentProps } from 'react';

export default function Svg(props: ComponentProps<'svg'>) { return <svg {...props} />; }
export function Defs(props: ComponentProps<'defs'>) { return <defs {...props} />; }
export function LinearGradient(props: ComponentProps<'linearGradient'>) { return <linearGradient {...props} />; }
export function Stop(props: ComponentProps<'stop'>) { return <stop {...props} />; }
export function Path(props: ComponentProps<'path'>) { return <path {...props} />; }
export function Line(props: ComponentProps<'line'>) { return <line {...props} />; }
export function Circle({ rotation, originX, originY, strokeDasharray, ...props }: Omit<ComponentProps<'circle'>, 'strokeDasharray'> & {
  rotation?: number; originX?: number; originY?: number; strokeDasharray?: number[];
}) {
  return <circle {...props} strokeDasharray={strokeDasharray?.join(' ')} transform={rotation ? `rotate(${rotation} ${originX ?? 0} ${originY ?? 0})` : undefined} />;
}
