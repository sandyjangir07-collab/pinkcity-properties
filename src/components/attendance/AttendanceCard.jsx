import { useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, ChevronRight, RefreshCw } from "lucide-react";
import { useAttendance } from "../../hooks/useAttendance";
import { fmtTime, fmtHours, fmtDistance } from "../../lib/attendance";
import ConsentSheet from "./ConsentSheet";

// Home: where attendance stands today, with nothing to tap in the normal case.
export default function AttendanceCard() {
  const { consent, today, status, busy, checkNow } = useAttendance();
  const [sheet, setSheet] = useState(false);
  if (consent === undefined) return null;

  let tone = "border-ink/[0.07] bg-white";
  let icon = "bg-ink/[0.06] text-ink/50";
  let title;
  let sub;
  let action = null;

  if (consent === false) {
    title = "Automatic attendance is off";
    sub = "Turn it on and you are marked present when you reach the office or a site.";
    action = <button onClick={() => setSheet(true)} className="min-h-[40px] shrink-0 rounded-full bg-crimson px-4 text-[13px] font-semibold text-white">Turn on</button>;
  } else if (today && !today.check_out_at) {
    tone = "border-forest/25 bg-forest/[0.07]";
    icon = "bg-forest/15 text-forest";
    title = `Present since ${fmtTime(today.check_in_at)}`;
    sub = today.check_in_location ? `at ${today.check_in_location}` : "";
    if (status.away) sub += `${sub ? " · " : ""}you look to be away right now`;
  } else if (today) {
    tone = "border-forest/25 bg-forest/[0.07]";
    icon = "bg-forest/15 text-forest";
    title = `Present · left ${fmtTime(today.check_out_at)}`;
    sub = `${fmtTime(today.check_in_at)} to ${fmtTime(today.check_out_at)} · ${fmtHours(today.hours_worked)}`;
  } else if (status.kind === "denied" || status.kind === "error") {
    tone = "border-ochre/40 bg-ochre/10";
    icon = "bg-ochre/25 text-[#7A5714]";
    title = "Can't check your location";
    sub = status.message;
    action = <button onClick={checkNow} disabled={busy} className="min-h-[40px] shrink-0 rounded-full border border-ink/10 bg-white px-4 text-[13px] font-semibold text-ink/70">Retry</button>;
  } else if (status.kind === "weak") {
    tone = "border-ochre/40 bg-ochre/10";
    icon = "bg-ochre/25 text-[#7A5714]";
    title = "Location not precise enough yet";
    sub = `The phone's GPS is only accurate to ${status.accuracy} m. It will try again by itself.`;
    action = <button onClick={checkNow} disabled={busy} className="min-h-[40px] shrink-0 rounded-full border border-ink/10 bg-white px-4 text-[13px] font-semibold text-ink/70">Try now</button>;
  } else {
    title = status.kind === "off_hours" ? "Attendance runs 5 AM – 11 PM" : "Not at a work location yet";
    sub = status.nearest && !status.nearest.inside ? `${fmtDistance(status.nearest.dist)} from ${status.nearest.name}. You are marked present automatically when you arrive.` : "You are marked present automatically when you arrive.";
  }

  return (
    <>
      <div className={`mt-4 flex items-center gap-3 rounded-[22px] border p-4 ${tone}`}>
        <Link to="/attendance" className="flex min-w-0 flex-1 items-center gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${icon}`}>{busy ? <RefreshCw className="h-5 w-5 animate-spin" /> : <MapPin className="h-5 w-5" />}</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-ink">{title}</span>
            {sub && <span className="block text-[12px] leading-snug text-ink/50">{sub}</span>}
          </span>
          {!action && <ChevronRight className="h-4 w-4 shrink-0 text-ink/30" />}
        </Link>
        {action}
      </div>
      <ConsentSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}
