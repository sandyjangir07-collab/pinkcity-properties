import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { onCelebrate } from "../../lib/celebrate";
import CountUp from "./CountUp";

const CONFETTI = ["#B01F4F", "#DD5F88", "#EC8DAD", "#F4B8CB", "#8E1640", "#C93066"];

// A small seeded generator so the burst looks scattered but is the same each time.
function pieces(n) {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: n }, (_, i) => {
    const ang = -3.0 + rnd() * 2.86; // mostly upward
    const r = 90 + rnd() * 210;
    return {
      x: Math.cos(ang) * r,
      y: Math.sin(ang) * r * 0.9,
      rot: (rnd() - 0.5) * 600,
      w: 8 + Math.round(rnd() * 3),
      h: [9, 15, 18][Math.floor(rnd() * 3)],
      round: rnd() < 0.35,
      color: CONFETTI[i % CONFETTI.length],
    };
  });
}

// The "sold" moment: a pink ripple and confetti from the centre, then a card with a
// self-drawing check and, when we know it, the commission counting up.
export default function SaleCelebration() {
  const [detail, setDetail] = useState(null);
  const reduce = useReducedMotion();
  const bits = useMemo(() => pieces(26), []);

  useEffect(() => onCelebrate((d) => {
    setDetail({ ...d, id: Date.now() });
    try { navigator.vibrate?.(18); } catch { /* not supported */ }
  }), []);

  useEffect(() => {
    if (!detail) return undefined;
    const t = setTimeout(() => setDetail(null), 4800);
    return () => clearTimeout(t);
  }, [detail]);

  return (
    <AnimatePresence>
      {detail && (
        <motion.div
          key={detail.id}
          role="status"
          aria-live="polite"
          onClick={() => setDetail(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/30 px-6 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
        >
          {!reduce && (
            <>
              {[0, 0.18, 0.36].map((d) => (
                <motion.span
                  key={d}
                  aria-hidden
                  className="pointer-events-none absolute left-1/2 top-1/2 -ml-10 -mt-10 h-20 w-20 rounded-full border-2 border-[#DD5F88]"
                  initial={{ scale: 0.3, opacity: 0 }}
                  animate={{ scale: 6, opacity: [0, 0.55, 0] }}
                  transition={{ duration: 1.5, delay: 0.15 + d, ease: "easeOut" }}
                />
              ))}
              {bits.map((b, i) => (
                <motion.i
                  key={i}
                  aria-hidden
                  className="pointer-events-none absolute left-1/2 top-1/2"
                  style={{ width: b.w, height: b.h, background: b.color, borderRadius: b.round ? "50%" : 2 }}
                  initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                  animate={{ x: [0, b.x, b.x * 1.12], y: [0, b.y, b.y + 160], opacity: [0, 1, 1, 0], scale: [0.2, 1, 1], rotate: [0, b.rot, b.rot * 2] }}
                  transition={{ duration: 2.1, delay: 0.2, ease: "easeOut", times: [0, 0.45, 1] }}
                />
              ))}
            </>
          )}

          <motion.div
            className="glass relative w-full max-w-[340px] rounded-[30px] px-6 pb-6 pt-7 text-center shadow-[0_30px_60px_-24px_rgba(142,22,64,0.6)]"
            style={{ background: "rgba(255,250,252,0.94)" }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.94 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 22, delay: reduce ? 0 : 0.3 }}
          >
            <div className="relative mx-auto h-[76px] w-[76px]">
              {!reduce && (
                <motion.span
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-[#DD5F88]"
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1.9, opacity: [0, 0.5, 0] }}
                  transition={{ duration: 1.3, delay: 0.55, ease: "easeOut" }}
                />
              )}
              <motion.span
                className="pink-disc absolute inset-0 flex items-center justify-center rounded-full shadow-[0_14px_26px_-10px_rgba(142,22,64,0.7)]"
                initial={reduce ? false : { scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 340, damping: 16, delay: reduce ? 0 : 0.4 }}
              >
                <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <motion.path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    initial={reduce ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.45, delay: reduce ? 0 : 0.75, ease: [0.2, 0.7, 0.2, 1] }}
                  />
                </svg>
              </motion.span>
            </div>

            <h2 className="mt-[18px] font-display text-[30px] font-normal leading-[1.1] text-ink">{detail.title}</h2>
            {detail.subtitle && <p className="mt-1 text-[13.5px] text-ink/60">{detail.subtitle}</p>}

            {detail.amount != null && (
              <div className="mt-5 rounded-3xl bg-crimson/[0.07] px-3 pb-4 pt-3.5">
                <div className="text-[11.5px] font-semibold uppercase tracking-[0.13em] text-crimson">{detail.amountLabel || "Your commission"}</div>
                <div className="num mt-0.5 text-[44px] leading-[52px] text-crimson-deep">
                  <CountUp value={detail.amount} format={detail.amountFormat} delay={0.8} duration={1.2} />
                </div>
              </div>
            )}
            {detail.note && <p className="mt-4 text-[13px] text-ink/60">{detail.note}</p>}

            <button onClick={() => setDetail(null)} className="mt-5 h-[46px] w-full rounded-full bg-crimson text-[14.5px] font-semibold text-white active:scale-[0.98]">
              Done
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
