export function Card({ children, className = "" }) {
  return <div className={`glass rounded-3xl p-6 ${className}`}>{children}</div>;
}

export function StatCard({ label, value, tone = "stone", Icon, className = "" }) {
  const tones = {
    stone: "from-white/80 to-crimson/[0.07] text-crimson",
    jali: "from-white/80 to-crimson/[0.07] text-crimson",
    brass: "from-white/80 to-crimson/[0.07] text-crimson",
    emerald: "from-white/80 to-crimson/[0.07] text-crimson",
  };
  return (
    <div className={`rounded-2xl border border-white/80 shadow-[0_12px_28px_-20px_rgba(142,22,64,0.45)] bg-gradient-to-br ${tones[tone]} p-4 transition-transform hover:-translate-y-0.5 ${className}`}>
      {Icon && <Icon className="w-4 h-4 mb-2 opacity-70" />}
      <div className="font-display text-[22px] font-semibold leading-none text-ink">{value}</div>
      <div className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-ink/40 mt-1.5">{label}</div>
    </div>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="font-display text-[19px] font-medium text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Pill({ children, tone = "neutral" }) {
  const tones = {
    neutral: "bg-ink/[0.05] text-ink/50",
    green: "bg-emerald-50 text-emerald-700",
    yellow: "bg-amber-50 text-amber-700",
    red: "bg-red-50 text-red-600",
    stone: "bg-stone-50 text-stone-600",
  };
  return <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${tones[tone]}`}>{children}</span>;
}
