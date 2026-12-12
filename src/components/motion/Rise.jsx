import { motion, useReducedMotion } from "framer-motion";

// Home's entrance: sections fade up one after another. It plays once per app session;
// after that Home appears at once so moving between tabs stays quick.
export const intro = { done: false };

export default function Rise({ delay = 0, className, children, as = "div" }) {
  const M = motion[as] || motion.div;
  const reduce = useReducedMotion();
  return (
    <M
      className={className}
      initial={intro.done || reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      {children}
    </M>
  );
}
