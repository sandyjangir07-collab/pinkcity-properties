import { useLayoutEffect, useRef } from "react";
import { animate, useReducedMotion } from "framer-motion";

// Numbers that roll up to their value. The first time a given `rollKey` appears in a
// session it counts from 0; after that (and whenever the value changes) it eases from
// what is on screen, so moving between pages never replays the whole roll.
// With "reduce motion" on, the number simply appears.
const played = new Set();
const whole = (n) => String(Math.round(n));

export default function CountUp({ value, format = whole, duration = 1.1, delay = 0, rollKey, fallback = "–", className }) {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const shown = useRef(null); // number on screen, null while showing the fallback
  const isNum = typeof value === "number" && Number.isFinite(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!isNum) {
      shown.current = null;
      el.textContent = fallback;
      return undefined;
    }
    const first = shown.current == null;
    const skip = reduce || (first && rollKey && played.has(rollKey));
    const from = first ? 0 : shown.current;
    if (skip || from === value) {
      shown.current = value;
      el.textContent = format(value);
      if (rollKey) played.add(rollKey);
      return undefined;
    }
    el.textContent = format(from);
    const controls = animate(from, value, {
      duration: first ? duration : 0.6,
      delay: first ? delay : 0,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = format(v);
      },
      onComplete: () => {
        shown.current = value;
        el.textContent = format(value);
        if (rollKey) played.add(rollKey);
      },
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isNum, reduce]);

  return <span ref={ref} className={className}>{fallback}</span>;
}
