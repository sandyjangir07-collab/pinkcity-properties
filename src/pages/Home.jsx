import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Phone, CalendarDays, MapPinned, ChevronRight, Receipt, CheckCircle2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useTaskCounts } from "../hooks/useTaskCounts";
import { useMyCalls } from "../hooks/useMyCalls";
import { DAILY_CALL_TARGET } from "../lib/calls";
import { actionItems } from "../lib/taskItems";
import NotRegistered from "./NotRegistered";
import PendingApprovalNotice from "./PendingApprovalNotice";
import MySalesCard from "../components/sales/MySalesCard";
import AttendanceCard, { useAttendanceLayout } from "../components/attendance/AttendanceCard";
import { BrandedLoader } from "../components/ui/BrandedLoader";
import CountUp from "../components/motion/CountUp";
import Rise, { intro } from "../components/motion/Rise";

// Four shortcuts for daily sales work. Everything else lives in the Menu
// (Listings and Plots & Tokens are under Property Inventory).
function Tile({ to, label, sub, Icon, n }) {
  return (
    <Link to={to} className="glass flex h-[88px] flex-col justify-between rounded-3xl px-4 pb-3.5 pt-[13px] transition-transform active:scale-[0.97]">
      <span className="flex items-start justify-between">
        <span className="pink-disc flex h-[34px] w-[34px] items-center justify-center rounded-full"><Icon aria-hidden className="h-[17px] w-[17px]" strokeWidth={1.9} /></span>
        <CountUp value={n} rollKey={`tile-${label}`} className="num text-[30px] leading-none text-ink" />
      </span>
      <span className="text-[15px] font-medium leading-none text-ink">
        {label} <span className="text-[12px] font-normal text-ink/60">{sub}</span>
      </span>
    </Link>
  );
}

function Stat({ to, value, label, tone = "text-ink", last }) {
  const cls = `block min-w-0 flex-1 px-3 pb-3 pt-4 ${last ? "" : "border-r border-ink/[0.08]"}`;
  const body = (
    <>
      <div className={`num text-[30px] leading-none ${tone}`}><CountUp value={value} rollKey={`stat-${label}`} /></div>
      <div className="mt-2 text-[11px] font-medium leading-tight text-ink/60">{label}</div>
    </>
  );
  return to ? <Link to={to} className={`${cls} transition-opacity active:opacity-60`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function CallsTile({ calls, wide }) {
  const n = calls?.calls;
  const frac = n == null ? 0 : Math.min(n / DAILY_CALL_TARGET, 1);
  const C = 2 * Math.PI * 28;
  const left = n == null ? null : Math.max(DAILY_CALL_TARGET - n, 0);
  return (
    <Link to="/calls" className={`glass flex h-[120px] items-center gap-3 rounded-3xl px-4 py-3.5 transition-transform active:scale-[0.98] ${wide ? "col-span-2" : ""}`}>
      <span className="relative h-[68px] w-[68px] shrink-0">
        <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden>
          <circle cx="34" cy="34" r="28" fill="none" stroke="#F9E8EE" strokeWidth="7" />
          <motion.circle cx="34" cy="34" r="28" fill="none" stroke="#B01F4F" strokeWidth="7" strokeLinecap="round" transform="rotate(-90 34 34)" initial={{ strokeDasharray: `0 ${C}` }} animate={{ strokeDasharray: `${C * frac} ${C}` }} transition={{ duration: 1.1, delay: 0.5, ease: [0.2, 0.7, 0.2, 1] }} />
        </svg>
        <span className="num absolute inset-0 flex items-center justify-center text-[22px] text-ink"><CountUp value={n} rollKey="calls" delay={0.5} /></span>
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-ink">{wide ? "Calls made today" : "Calls"}</span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-ink/60">
          {left === 0 ? "Goal reached" : wide && left ? `${left} to reach the goal of ${DAILY_CALL_TARGET}` : `of ${DAILY_CALL_TARGET} goal`}
        </span>
      </span>
    </Link>
  );
}

const SEG = ["bg-crimson", "bg-crimson/55", "bg-crimson/25", "bg-crimson/10"];

function Attention({ total, items }) {
  const top = items.slice(0, 3);
  const restN = items.slice(3).reduce((s, i) => s + i.n, 0);
  const segs = [...top.map((i) => ({ n: i.n, label: `${i.n} ${i.label.toLowerCase()}` })), ...(restN ? [{ n: restN, label: `${restN} other` }] : [])];

  if (total === 0) {
    return (
      <Link to="/tasks" className="glass mt-[18px] flex items-center gap-3.5 rounded-[28px] px-5 py-4 transition-transform active:scale-[0.99]">
        <span className="pink-disc flex h-11 w-11 shrink-0 items-center justify-center rounded-full"><CheckCircle2 className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-ink">You're all caught up</span>
          <span className="block text-[12px] text-ink/60">Nothing needs your attention right now.</span>
        </span>
        <ChevronRight className="h-[18px] w-[18px] shrink-0 text-crimson" strokeWidth={2.2} />
      </Link>
    );
  }
  return (
    <Link to="/tasks" className="glass mt-[18px] block rounded-[28px] bg-gradient-to-br from-white/85 to-[#F9E2EB]/80 px-5 pb-4 pt-3.5 transition-transform active:scale-[0.99]">
      <span className="flex items-center gap-3.5">
        <CountUp value={total} rollKey="attention" duration={1.3} className="num text-[54px] leading-none tracking-[-0.035em] text-crimson" />
        <span className="min-w-0 flex-1 text-[15px] font-medium leading-tight text-ink">
          thing{total === 1 ? "" : "s"} need{total === 1 ? "s" : ""}
          <br />your attention
        </span>
        <span className="pink-disc flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full"><ChevronRight className="h-[17px] w-[17px]" strokeWidth={2.2} /></span>
      </span>
      <span className="mt-3.5 flex h-1.5 gap-[3px]" aria-hidden>
        {segs.map((s, i) => (
          <motion.span
            key={i}
            className={`${SEG[i]} first:rounded-l-full last:rounded-r-full`}
            style={{ flex: s.n, originX: 0 }}
            initial={intro.done ? false : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, delay: 0.35 + i * 0.12, ease: [0.2, 0.7, 0.2, 1] }}
          />
        ))}
      </span>
      <span className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-ink/60">
        {segs.map((s, i) => (
          <span key={i} className="inline-flex items-center gap-1.5">
            <span className={`h-[7px] w-[7px] rounded-full ${SEG[i]}`} />
            {s.label}
          </span>
        ))}
      </span>
    </Link>
  );
}

function Dashboard() {
  const { profile, isAdmin, employee } = useAuth();
  const { counts } = useTaskCounts();
  const myCalls = useMyCalls();
  const layout = useAttendanceLayout();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (profile?.full_name || "").split(" ")[0] || "there";
  const items = actionItems(counts, isAdmin);
  const total = counts?.actionTotal || 0;
  const due = counts ? (counts.followupsToday || 0) + (counts.overdue || 0) : undefined;

  // The entrance plays once per session; later visits to Home appear at once.
  useEffect(() => {
    const t = setTimeout(() => { intro.done = true; }, 2200);
    return () => { clearTimeout(t); intro.done = true; };
  }, []);

  return (
    <div className="mx-auto max-w-2xl px-5 pb-8 pt-4">
      <Rise className="text-center">
        <div className="text-[12px] font-medium uppercase tracking-[0.14em] text-crimson">
          {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        </div>
        <h1 className="mt-2 font-display text-[34px] font-normal leading-[1.08] tracking-[-0.01em] text-ink">
          {greeting}, <span className="text-crimson">{firstName}.</span>
        </h1>
      </Rise>

      {counts && <Rise delay={0.08}><Attention total={total} items={items} /></Rise>}

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Rise delay={0.2}><Tile to="/leads" label="Leads" sub="new" Icon={Phone} n={counts?.newLeads} /></Rise>
        <Rise delay={0.26}><Tile to="/today" label="Today" sub="due" Icon={CalendarDays} n={due} /></Rise>
        <Rise delay={0.32}><Tile to={isAdmin ? "/sales" : `/employees/${employee?.id}`} label="Sales" sub="this month" Icon={Receipt} n={counts?.soldThisMonth} /></Rise>
        <Rise delay={0.38}><Tile to="/resale" label="Resale" sub="available" Icon={MapPinned} n={counts?.availableResale} /></Rise>
      </div>

      {/* Today at a glance */}
      <Rise delay={0.44} className="glass mt-3 flex overflow-hidden rounded-3xl px-1.5">
        <Stat to="/today" value={counts?.followupsToday} label="Follow‑ups" />
        <Stat to="/today" value={counts?.overdue} label="Overdue" tone="text-crimson" />
        <Stat to="/schedule" value={counts?.visitsToday} label="Visits" />
        <Stat to={isAdmin ? "/sales" : undefined} value={counts?.soldThisMonth} label="Sold this month" last />
      </Rise>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Rise delay={0.5} className={layout === "wide" ? "col-span-2" : ""}><CallsTile calls={myCalls} wide={layout === "wide"} /></Rise>
        {layout !== "none" && <Rise delay={0.56}><AttendanceCard compact={layout === "compact"} /></Rise>}
      </div>

      <Rise delay={0.62}><MySalesCard /></Rise>
    </div>
  );
}

export default function Home() {
  const { isAdmin, employee, loading } = useAuth();

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-5 py-20 flex justify-center">
        <BrandedLoader size={24} />
      </div>
    );
  }
  if (!isAdmin && !employee) return <NotRegistered />;
  if (!isAdmin && employee.profile_status === "pending_review") return <PendingApprovalNotice />;
  return <Dashboard />;
}
