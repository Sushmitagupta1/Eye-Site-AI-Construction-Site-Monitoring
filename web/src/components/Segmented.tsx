"use client";

import { motion } from "framer-motion";

const SPRING = { type: "spring" as const, stiffness: 500, damping: 35 };

/** A pill-style segmented control: one shared sliding gradient highlight
 * behind whichever option is active (Framer Motion layoutId). `light`
 * switches the inactive-state styling for use on a light background. */
export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  labels,
  layoutId,
  light,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
  layoutId: string;
  light?: boolean;
}) {
  return (
    <div className={`inline-flex gap-1 rounded-full p-1 ${light ? "glass-light" : "glass"}`}>
      {options.map((opt) => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={`relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-medium capitalize transition-colors active:scale-95 ${
            value === opt
              ? "text-white"
              : light
                ? "text-[#6b5c7a] hover:text-[#2b2230]"
                : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          {value === opt && (
            <motion.span
              layoutId={layoutId}
              transition={SPRING}
              className="absolute inset-0 rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 shadow-[0_2px_12px_rgba(139,92,246,0.45)]"
            />
          )}
          <span className="relative z-10">{labels?.[opt] ?? opt}</span>
        </button>
      ))}
    </div>
  );
}
