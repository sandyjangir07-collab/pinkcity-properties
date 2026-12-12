import { useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, ChevronRight, RefreshCw } from "lucide-react";
import { useAttendance } from "../../hooks/useAttendance";
import { fmtTime, fmtHours, fmtDistance } from "../../lib/attendance";
import ConsentSheet from "./ConsentSheet";

// Home layout helper: the normal "present today" states fit a half-width tile
// beside the calls ring; every other state needs more words, so it gets a full row.
export function useAttendanceLayout() {
  const { consent, today } = useAttendance();
  if (consent === undefined) return "none";
  return consent !== false && today ? "compact" : "wide";
}

// "9:42 am" -> ["9:42", "AM"]
const splitTime = (iso) => {
  const t = fmtTime(iso);
  const m = /^(.*?)\s*([ap]m)$/i.exec(t);
  return m ? [m[1], m[2].toUpperCase()] : [t, ""];
};

// Home: where attendance stands today, with nothing to tap in the normal case.
export default function AttendanceCard({ compact = false }) {
  const { consent, today, status, busy, checkNow } = useAttendance();
  const [sheet, setSheet] = useState(false);
  if (consent === undefined) return null;

  // ---- Compact tile: present (still in) or day done -------------------------------
  if (compact && consent !== false && today) {
    const open = !today.check_out_at;
    const [t, mer] = splitTime(open ? today.check_in_at : today.check_out_at);
    let sub = open ? today.check_in_location || "Checked in" : `${fmtTime(today.check_in_at)} to ${fmtTime(today.check_out_at)} · ${fmtHours(today.hours_worked)}`;
    if (open && status.away) sub += " · you look to be away";
    return (
      <Link to="/attendance" className="glass flex h-[120px] flex-col justify-between rounded-3xl px-4 py-3.5 transition-transform active:scale-[0.98]">
        <span className="inline-flex h-6 items-center gap-1.5 self-start rounded-full bg-crimson/10 px-2.5 text-[12px] font-semibold text-crimson-deep">
          <span className="h-[7px] w-[7px] rounded-full bg-crimson" />
          {open ? "Present" : "Day done"}
        </span>
        <span className="block min-w-0">
          <span className="num block text-[28px] leading-none text-ink">
            {t} <span className="font-sans text-[14px] font-medium tracking-normal">{mer}</span>
          </span>
          <span className="mt-1.5 line-clamp-2 block text-[12px] leading-snug text-ink/60">{sub}</span>
        </span>
      </Link>
    );
  }

  // ---- Full-width row: everything else -------------------------------------------
  let icon = "bg-crimson/10 text-crimson";
  let title;
  let sub;
  let action = null;

  if (consent === false) {
    title = "Automatic attendance is off";
    sub = "Turn it on and you are marked present when you reach the office or a site.";
    action = <button onClick={() => setSheet(true)} className="min-h-[40px] shrink-0 rounded-full bg-crimson px-4 text-[13px] font-semibold text-white">Turn on</button>;
  } else if (today && !today.check_out_at) {
    title = `Present since ${fmtTime(today.check_in_at)}`;
    sub = today.check_in_location ? `at ${today.check_in_location}` : "";
    if (status.away) sub += `${sub ? " · " : ""}you look to be away right now`;
  } else if (today) {
    title = `Present · left ${fmtTime(today.check_out_at)}`;
    sub = `${fmtTime(today.check_in_at)} to ${fmtTime(today.check_out_at)} · ${fmtHours(today.hours_worked)}`;
  } else if (status.kind === "denied" || status.kind === "error") {
    icon = "bg-crimson text-white";
    title = "Can't check your location";
    sub = status.message;
    action = <button onClick={checkNow} disabled={busy} className="min-h-[40px] shrink-0 rounded-full border border-crimson/25 bg-white/70 px-4 text-[13px] font-semibold text-crimson">Retry</button>;
  } else if (status.kind === "weak") {
    icon = "bg-crimson text-white";
    title = "Location not precise enough yet";
    sub = `The phone's GPS is only accurate to ${status.accuracy} m. It will try again by itself.`;
    action = <button onClick={checkNow} disabled={busy} className="min-h-[40px] shrink-0 rounded-full border border-crimson/25 bg-white/70 px-4 text-[13px] font-semibold text-crimson">Try now</button>;
  } else {
    icon = "bg-ink/[0.06] text-ink/50";
    title = status.kind === "off_hours" ? "Attendance runs 5 AM – 11 PM" : "Not at a work location yet";
    sub = status.nearest && !status.nearest.inside ? `${fmtDistance(status.nearest.dist)} from ${status.nearest.name}. You are marked present automatically when you arrive.` : "You are marked present automatically when you arrive.";
  }

  return (
    <>
      <div className="glass col-span-2 flex items-center gap-3 rounded-3xl p-4">
        <Link to="/attendance" className="flex min-w-0 flex-1 items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${icon}`}>{busy ? <RefreshCw className="h-5 w-5 animate-spin" /> : <MapPin className="h-5 w-5" />}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-ink">{title}</span>
            {sub && <span className="block text-[12px] leading-snug text-ink/60">{sub}</span>}
          </span>
          {!action && <ChevronRight className="h-4 w-4 shrink-0 text-ink/30" />}
        </Link>
        {action}
      </div>
      <ConsentSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}
