import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { JOURNEY, journeyStep } from "../../lib/leadNext";

const EASE = [0.2, 0.7, 0.2, 1];

// The five-step journey as a line that fills. It draws in when it first appears, and
// when a lead moves forward the newly reached segment fills with a small pop.
export default function JourneyBar({ status, tall = false, labels = false }) {
  const step = journeyStep(status);
  const prev = useRef(step);
  const mounted = useRef(false);
  const advanced = step > prev.current;
  useEffect(() => {
    prev.current = step;
    mounted.current = true;
  }, [step]);

  return (
    <div>
      <div className="grid grid-cols-5 gap-1" role="img" aria-label={step ? `Stage ${step} of 5, ${JOURNEY[step - 1]}` : "Lost"}>
        {JOURNEY.map((s, i) => (
          <span key={s} className={`relative block rounded-full bg-[#F1CBD7] ${tall ? "h-[5px]" : "h-1"}`}>
            <motion.span
              className="absolute inset-0 origin-left rounded-full bg-crimson"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: i < step ? 1 : 0, scaleY: advanced && i === step - 1 ? [1, 2.8, 1] : 1 }}
              transition={{ duration: 0.55, delay: mounted.current ? 0 : 0.08 + i * 0.07, ease: EASE }}
            />
          </span>
        ))}
      </div>
      {labels && (
        <div className="mt-2 grid grid-cols-5 gap-1 text-[10.5px] font-medium text-ink/45">
          {JOURNEY.map((j, i) => (
            <span key={j} className={`text-center transition-colors duration-300 ${i === step - 1 ? "font-semibold text-ink" : ""}`}>{j}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// "3 of 5 · Visit": the words slide when the stage changes.
export function StageWords({ step }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={step}
        className="inline-block"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.18 }}
      >
        {step ? `${step} of 5 · ${JOURNEY[step - 1]}` : "Lost"}
      </motion.span>
    </AnimatePresence>
  );
}
