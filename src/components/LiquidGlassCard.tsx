import type { ReactNode } from 'react';
import { useRef } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { LIQUID_SPRING, computeSpecularGlint } from '../utils/motionPresets';

interface LiquidGlassCardProps {
  children: ReactNode;
  variant?: 'light' | 'dark' | 'elevated';
  interactive?: boolean;
  hoverLift?: boolean;
  className?: string;
  initialDelay?: number;
  layout?: boolean;
}

export function LiquidGlassCard({
  children,
  variant = 'light',
  interactive = true,
  hoverLift = true,
  className = '',
  initialDelay = 0,
  layout = false,
}: LiquidGlassCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawOpacity = useMotionValue(0);

  const glintX = useSpring(rawX, { stiffness: 260, damping: 28 });
  const glintY = useSpring(rawY, { stiffness: 260, damping: 28 });
  const glintOpacity = useSpring(rawOpacity, { stiffness: 300, damping: 30 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || prefersReduced || e.pointerType !== 'mouse' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const ratioX = (e.clientX - rect.left) / rect.width;
    const ratioY = (e.clientY - rect.top) / rect.height;
    const offset = computeSpecularGlint(ratioX, ratioY, 52, 2);
    rawX.set(offset.xPx);
    rawY.set(offset.yPx);
    rawOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
    rawOpacity.set(0);
  };

  const surfaceClass =
    variant === 'dark'
      ? 'liquid-glass-dark'
      : variant === 'elevated'
        ? 'liquid-glass-elevated'
        : 'liquid-glass';

  return (
    <motion.div
      ref={cardRef}
      layout={layout}
      initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.988 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        ...LIQUID_SPRING,
        delay: initialDelay,
        opacity: { duration: 0.18, delay: initialDelay },
      }}
      whileHover={hoverLift && !prefersReduced ? { y: -4, scale: 1.006 } : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative overflow-hidden ${surfaceClass} ${className}`}
    >
      {interactive && !prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{
            x: glintX,
            y: glintY,
            opacity: glintOpacity,
          }}
          className={`pointer-events-none absolute -top-24 -left-24 w-56 h-56 rounded-full blur-2xl ${
            variant === 'dark'
              ? 'bg-gradient-to-br from-white/18 via-[#D4A34F]/15 to-transparent'
              : 'bg-gradient-to-br from-white/80 via-[#F6DFB2]/35 to-transparent'
          }`}
        />
      )}
      {children}
    </motion.div>
  );
}
