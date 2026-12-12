// Tiny event bus: any screen can call celebrateSale() and the host mounted in Layout
// (components/motion/SaleCelebration.jsx) plays the "sold" moment.
const listeners = new Set();

// detail: { title, subtitle?, amountLabel?, amount?, amountFormat?, note? }
export function celebrateSale(detail) {
  listeners.forEach((fn) => fn(detail));
}

export function onCelebrate(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
