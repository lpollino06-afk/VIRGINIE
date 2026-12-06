import { animate, useMotionValue, useReducedMotion, useTransform, motion } from 'motion/react';
import { useEffect } from 'react';

/** Nombre qui « défile » jusqu'à sa valeur (désactivé si l'utilisateur réduit les animations). */
export function AnimatedNumber({
  value,
  format,
  duration = 0.9,
}: {
  value: number;
  format: (v: number) => string;
  duration?: number;
}) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => format(v));

  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [value, reduce, duration, mv]);

  return <motion.span className="tabular">{text}</motion.span>;
}
