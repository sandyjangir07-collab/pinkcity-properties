import { useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Phone, CalendarDays, MapPinned, ChevronRight, Receipt } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useTaskCounts } from "../hooks/useTaskCounts";
import { useMyCalls } from "../hooks/useMyCalls";
import { DAILY_CALL_TARGET } from "../lib/calls";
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
    <Link to={to} className="group flex h-[156px] flex-col overflow-hidden rounded-[28px] border border-white/90 bg-white/90 shadow-[0_20px_32px_-20px_rgba(142,22,64,0.7)] transition-transform active:scale-[0.97]">
      <span className="flex h-[92px] items-center justify-between bg-gradient-to-br from-[#CF3B6F] via-[#A81D4C] to-[#8E1640] px-4 text-[#FBF6EE]">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-white/20"><Icon aria-hidden className="h-5 w-5" strokeWidth={1.9} /></span>
        <CountUp value={n} rollKey={`tile-${label}`} className="num text-[46px] leading-none tracking-[-0.035em]" />
      </span>
      <span aria-hidden className="h-[3px] bg-gradient-to-r from-[#F6DE8D] via-[#C9962A] to-[#F3D777]" />
      <span className="flex flex-1 items-center justify-between px-4">
        <span className="text-[17px] font-semibold leading-none text-ink">
          {label} <span className="text-[12.5px] font-normal text-ink/60">{sub}</span>
        </span>
        <ChevronRight aria-hidden className="h-[18px] w-[18px] text-crimson" strokeWidth={2.4} />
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

function Dashboard() {
  const { profile, isAdmin, employee } = useAuth();
  const { counts } = useTaskCounts();
  const myCalls = useMyCalls();
  const layout = useAttendanceLayout();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (profile?.full_name || "").split(" ")[0] || "there";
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

      <div className="mt-[18px] grid grid-cols-2 gap-2.5">
        <Rise delay={0.1}><Tile to="/leads" label="Leads" sub="new" Icon={Phone} n={counts?.newLeads} /></Rise>
        <Rise delay={0.16}><Tile to="/today" label="Today" sub="due" Icon={CalendarDays} n={due} /></Rise>
        <Rise delay={0.22}><Tile to={isAdmin ? "/sales" : `/employees/${employee?.id}`} label="Sales" sub="this month" Icon={Receipt} n={counts?.soldThisMonth} /></Rise>
        <Rise delay={0.28}><Tile to="/resale" label="Resale" sub="available" Icon={MapPinned} n={counts?.availableResale} /></Rise>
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
