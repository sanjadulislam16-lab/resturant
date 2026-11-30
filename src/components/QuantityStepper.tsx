import { motion } from 'motion/react';
import { Minus, Plus } from 'lucide-react';

interface QuantityStepperProps {
  quantity: number;
  onDecrement: () => void;
  onIncrement: () => void;
  itemName?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: {
    wrapper: 'gap-1.5 border border-[#E0E3D9] rounded-lg p-0.5',
    btn: 'w-7 h-7 rounded',
    icon: 'w-3.5 h-3.5',
    value: 'w-6 text-xs',
  },
  md: {
    wrapper: 'gap-1.5 border border-white/80 bg-white/70 rounded-xl p-1',
    btn: 'w-8 h-8 rounded-lg',
    icon: 'w-4 h-4',
    value: 'w-7 text-sm',
  },
  lg: {
    wrapper: 'gap-2 border border-white/85 bg-white/80 rounded-xl p-1 shadow-xs',
    btn: 'w-9 h-9 rounded-lg text-[#143326]',
    icon: 'w-4 h-4',
    value: 'w-8 text-sm',
  },
} as const;

export function QuantityStepper({
  quantity,
  onDecrement,
  onIncrement,
  itemName,
  size = 'md',
}: QuantityStepperProps) {
  const styles = SIZE_CLASSES[size];
  const decLabel = itemName ? `Decrease quantity of ${itemName}` : 'Decrease quantity';
  const incLabel = itemName ? `Increase quantity of ${itemName}` : 'Increase quantity';

  return (
    <div className={`flex items-center ${styles.wrapper}`}>
      <motion.button
        whileTap={{ scale: 0.88 }}
        type="button"
        onClick={onDecrement}
        aria-label={decLabel}
        className={`${styles.btn} flex items-center justify-center hover:bg-[#EFF1EB] transition-colors`}
      >
        <Minus className={styles.icon} />
      </motion.button>
      <span className={`${styles.value} text-center font-mono font-semibold tabular-nums`}>
        {quantity}
      </span>
      <motion.button
        whileTap={{ scale: 0.88 }}
        type="button"
        onClick={onIncrement}
        aria-label={incLabel}
        className={`${styles.btn} flex items-center justify-center hover:bg-[#EFF1EB] transition-colors`}
      >
        <Plus className={styles.icon} />
      </motion.button>
    </div>
  );
}
