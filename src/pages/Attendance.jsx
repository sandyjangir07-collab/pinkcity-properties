import { useCallback, useEffect, useMemo, useState } from "react";
import { MapPin, RefreshCw, Download, Plus, Trash2, Check } from "lucide-react";
import { sb } from "../lib/supabase";
import { useAuth } from "../hooks/useAuth";
import { useAttendance } from "../hooks/useAttendance";
import { useToast } from "../hooks/useToast";
import { Card, SectionTitle, Pill } from "../components/ui/primitives";
import { BrandedLoader } from "../components/ui/BrandedLoader";
import ConsentSheet from "../components/attendance/ConsentSheet";
import { fmtTime, fmtDay, fmtHours, fmtDistance, istDate, getPosition, locationErrorText, toCsv } from "../lib/attendance";

const sourceLabel = { auto: "Automatic", manual: "Checked on tap" };

// ---------- my attendance ----------
function MyAttendance() {
  const { user } = useAuth();
  const { consent, today, status, busy, checkNow, disable } = useAttendance();
  const [rows, setRows] = useState(null);
  const [sheet, setSheet] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("attendance").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(31);
    setRows(data || []);
  }, [user.id]);
  useEffect(() => {
    load();
  }, [load, today]);

  const msg =
    consent === false ? "Automatic attendance is off." :
    status.kind === "denied" || status.kind === "error" ? status.message :
    status.kind === "weak" ? `GPS is only accurate to ${status.accuracy} m right now. Try near a window or outdoors.` :
    status.kind === "no_locations" ? "No work location has been set up yet. Ask the admin to add one." :
    status.kind === "off_hours" ? "Attendance is only checked between 5 AM and 11 PM." :
    status.nearest && !status.nearest.inside ? `${fmtDistance(status.nearest.dist)} from ${status.nearest.name}.` :
    status.nearest?.inside ? `At ${status.nearest.name}.` : "";

  return (
    <>
      <Card>
        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-ink/45">Today · {fmtDay(istDate())}</div>
        {today ? (
          <div className="mt-2">
            <div className="font-display text-[26px] font-semibold leading-tight text-ink">{today.check_out_at ? "Present · left" : "Present"}</div>
            <div className="mt-1 text-[14px] text-ink/60">
              In {fmtTime(today.check_in_at)}{today.check_in_location ? ` at ${today.check_in_location}` : ""}
              {today.check_out_at ? ` · out ${fmtTime(today.check_out_at)} · ${fmtHours(today.hours_worked)}` : ""}
            </div>
          </div>
        ) : (
          <div className="mt-2">
            <div className="font-display text-[26px] font-semibold leading-tight text-ink">Not marked yet</div>
            <div className="mt-1 text-[14px] text-ink/60">{consent ? "You are marked automatically when you reach a work location." : "Turn on automatic attendance to be marked when you arrive."}</div>
          </div>
        )}
        {msg && <div className="mt-3 text-[12.5px] text-ink/45">{msg}</div>}
        <div className="mt-4 flex flex-wrap gap-2">
          {consent ? (
            <>
              <button onClick={checkNow} disabled={busy} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-crimson px-5 text-[13.5px] font-semibold text-white disabled:opacity-50">
                <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /> Check my location now
              </button>
              <button onClick={disable} className="min-h-[44px] rounded-full border border-ink/10 bg-white px-4 text-[13px] font-semibold text-ink/55">Turn off</button>
            </>
          ) : (
            <button onClick={() => setSheet(true)} className="min-h-[44px] rounded-full bg-crimson px-5 text-[13.5px] font-semibold text-white">Turn on automatic attendance</button>
          )}
        </div>
        <p className="mt-4 text-[11.5px] leading-relaxed text-ink/40">
          Your location is read only while PinkCity is open. Open the app when you arrive and you are marked within seconds. If you keep it open, leaving is recorded too.
        </p>
      </Card>

      <div className="mt-7"><SectionTitle>My last 31 days</SectionTitle></div>
      {rows === null ? (
        <div className="flex justify-center py-8"><BrandedLoader size={22} /></div>
      ) : rows.length === 0 ? (
        <Card className="text-center text-[13.5px] text-ink/50">No attendance recorded yet.</Card>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-ink/[0.06] bg-surface px-4 py-3">
              <div className="w-[84px] shrink-0 text-[13px] font-semibold text-ink">{fmtDay(r.date)}</div>
              <div className="min-w-0 flex-1 text-[12.5px] text-ink/55">
                {fmtTime(r.check_in_at)} – {r.check_out_at ? fmtTime(r.check_out_at) : "no check-out"}
                <span className="block truncate text-[11.5px] text-ink/35">{r.check_in_location || ""}{r.source ? ` · ${sourceLabel[r.source] || r.source}` : ""}</span>
              </div>
              <div className="shrink-0 text-[13px] font-semibold text-ink/70">{r.hours_worked != null ? fmtHours(r.hours_worked) : ""}</div>
            </div>
          ))}
        </div>
      )}
      <ConsentSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

// ---------- admin: today's board ----------
function TeamToday() {
  const [data, setData] = useState(null);
  useEffect(() => {
    (async () => {
      const [{ data: emps }, { data: att }, { data: cons }] = await Promise.all([
        sb.from("employees").select("id,user_id,full_name,designation").eq("status", "active").eq("profile_status", "approved").not("user_id", "is", null).order("full_name"),
        sb.from("attendance").select("*").eq("date", istDate()),
        sb.from("attendance_consents").select("user_id"),
      ]);
      setData({ emps: emps || [], att: Object.fromEntries((att || []).map((a) => [a.user_id, a])), on: new Set((cons || []).map((c) => c.user_id)) });
    })();
  }, []);
  if (!data) return null;
  const present = data.emps.filter((e) => data.att[e.user_id]);
  const absent = data.emps.filter((e) => !data.att[e.user_id]);
  const enrolled = data.emps.filter((e) => data.on.has(e.user_id)).length;
  return (
    <>
      <div className="mt-9"><SectionTitle action={<Pill tone={enrolled === data.emps.length ? "green" : "yellow"}>{enrolled} of {data.emps.length} have auto attendance on</Pill>}>Team today</SectionTitle></div>
      <Card className="!p-0 overflow-hidden">
        <div className="border-b border-ink/[0.06] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-forest">Present · {present.length}</div>
        {present.length === 0 && <div className="px-5 py-4 text-[13px] text-ink/45">Nobody marked yet.</div>}
        {present.map((e) => {
          const a = data.att[e.user_id];
          return (
            <div key={e.id} className="flex items-center gap-3 border-b border-ink/[0.05] px-5 py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold text-ink">{e.full_name}</div>
                <div className="truncate text-[12px] text-ink/45">{a.check_in_location || "—"}</div>
              </div>
              <div className="shrink-0 text-right text-[12.5px] text-ink/60">
                {fmtTime(a.check_in_at)}
                <div className="text-[11.5px] text-ink/40">{a.check_out_at ? `left ${fmtTime(a.check_out_at)}` : "at work"}</div>
              </div>
            </div>
          );
        })}
        <div className="border-y border-ink/[0.06] bg-ink/[0.02] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.14em] text-ink/45">Not marked · {absent.length}</div>
        {absent.map((e) => (
          <div key={e.id} className="flex items-center gap-3 border-b border-ink/[0.05] px-5 py-3 last:border-0">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[14px] font-semibold text-ink">{e.full_name}</div>
              <div className="truncate text-[12px] text-ink/45">{e.designation || ""}</div>
            </div>
            {!data.on.has(e.user_id) && <Pill tone="yellow">Auto attendance off</Pill>}
          </div>
        ))}
      </Card>
    </>
  );
}

// ---------- admin: month report ----------
function MonthReport() {
  const [month, setMonth] = useState(istDate().slice(0, 7));
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      setRows(null);
      const start = `${month}-01`;
      const d = new Date(`${month}-01T00:00:00`);
      const end = istDate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
      const { data } = await sb.from("attendance").select("*").gte("date", start).lte("date", end).order("date");
      if (alive) setRows(data || []);
    })();
    return () => {
      alive = false;
    };
  }, [month]);

  const summary = useMemo(() => {
    const by = {};
    (rows || []).forEach((r) => {
      const k = r.user_id;
      by[k] = by[k] || { name: r.user_name || "—", days: 0, hours: 0, withHours: 0 };
      by[k].days += 1;
      if (r.hours_worked != null) {
        by[k].hours += Number(r.hours_worked);
        by[k].withHours += 1;
      }
    });
    return Object.values(by).sort((a, b) => b.days - a.days);
  }, [rows]);

  function download() {
    const head = ["Date", "Name", "Check-in", "Check-out", "Hours", "Location", "How"];
    const body = (rows || []).map((r) => [r.date, r.user_name, r.check_in_at ? fmtTime(r.check_in_at) : "", r.check_out_at ? fmtTime(r.check_out_at) : "", r.hours_worked ?? "", r.check_in_location || "", sourceLabel[r.source] || r.source || ""]);
    const blob = new Blob([toCsv([head, ...body])], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `attendance-${month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <>
      <div className="mt-9"><SectionTitle>Monthly report</SectionTitle></div>
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <input type="month" value={month} max={istDate().slice(0, 7)} onChange={(e) => e.target.value && setMonth(e.target.value)} className="field-input !min-h-[44px] !w-auto" aria-label="Month" />
          <button onClick={download} disabled={!rows?.length} className="ml-auto inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/10 bg-white px-4 text-[13px] font-semibold text-ink/70 disabled:opacity-40">
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
        {rows === null ? (
          <div className="flex justify-center py-6"><BrandedLoader size={20} /></div>
        ) : summary.length === 0 ? (
          <div className="mt-4 text-[13px] text-ink/45">No attendance in this month.</div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="text-[10.5px] uppercase tracking-[0.1em] text-ink/40">
                  <th className="pb-2 font-semibold">Name</th>
                  <th className="pb-2 text-right font-semibold">Days</th>
                  <th className="pb-2 text-right font-semibold">Avg hours</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={s.name} className="border-t border-ink/[0.06]">
                    <td className="py-2.5 font-semibold text-ink">{s.name}</td>
                    <td className="py-2.5 text-right tabular-nums">{s.days}</td>
                    <td className="py-2.5 text-right tabular-nums text-ink/60">{s.withHours ? fmtHours(s.hours / s.withHours) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[11.5px] text-ink/40">Average hours counts only days with a recorded check-out.</p>
          </div>
        )}
      </Card>
    </>
  );
}

// ---------- admin: work locations ----------
function Locations() {
  const { reloadLocations } = useAttendance();
  const toast = useToast();
  const [locs, setLocs] = useState(null);
  const [draft, setDraft] = useState({});
  const [adding, setAdding] = useState({ name: "", radius: 150 });
  const [gps, setGps] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb.from("office_locations").select("*").order("created_at");
    setLocs(data || []);
    setDraft(Object.fromEntries((data || []).map((l) => [l.id, { name: l.name, radius: l.radius_meters }])));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function here() {
    setGps(true);
    try {
      const p = await getPosition({ maximumAge: 0 });
      return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
    } catch (e) {
      toast(locationErrorText(e?.code));
      return null;
    } finally {
      setGps(false);
    }
  }
  async function done(error, msg) {
    if (error) return toast(error.message);
    toast(msg);
    await load();
    reloadLocations();
  }
  async function save(l) {
    const d = draft[l.id];
    const radius = Math.max(30, Math.min(2000, parseInt(d.radius, 10) || l.radius_meters));
    done((await sb.from("office_locations").update({ name: d.name.trim() || l.name, radius_meters: radius, updated_at: new Date().toISOString() }).eq("id", l.id)).error, "Saved.");
  }
  async function moveHere(l) {
    const p = await here();
    if (!p) return;
    done((await sb.from("office_locations").update({ lat: p.lat, lng: p.lng, updated_at: new Date().toISOString() }).eq("id", l.id)).error, `Moved to where you are now (accurate to ${Math.round(p.acc)} m).`);
  }
  async function remove(l) {
    if (locs.length <= 1) return toast("Keep at least one work location.");
    done((await sb.from("office_locations").delete().eq("id", l.id)).error, "Removed.");
  }
  async function add() {
    if (!adding.name.trim()) return toast("Give the location a name.");
    const p = await here();
    if (!p) return;
    const radius = Math.max(30, Math.min(2000, parseInt(adding.radius, 10) || 150));
    const { error } = await sb.from("office_locations").insert({ name: adding.name.trim(), lat: p.lat, lng: p.lng, radius_meters: radius });
    if (!error) setAdding({ name: "", radius: 150 });
    done(error, `Added at where you are now (accurate to ${Math.round(p.acc)} m).`);
  }

  return (
    <>
      <div className="mt-9"><SectionTitle>Work locations</SectionTitle></div>
      <p className="-mt-2 mb-3 text-[12.5px] text-ink/45">Staff are marked present inside any of these circles. To add a site, stand at it and tap Add here.</p>
      <Card className="space-y-4">
        {locs === null ? (
          <div className="flex justify-center py-4"><BrandedLoader size={20} /></div>
        ) : (
          locs.map((l) => (
            <div key={l.id} className="rounded-2xl border border-ink/[0.06] p-3.5">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-crimson" />
                <input className="field-input !min-h-[42px] flex-1" value={draft[l.id]?.name ?? ""} onChange={(e) => setDraft({ ...draft, [l.id]: { ...draft[l.id], name: e.target.value } })} aria-label="Location name" />
                <input className="field-input !min-h-[42px] !w-[84px]" inputMode="numeric" value={draft[l.id]?.radius ?? ""} onChange={(e) => setDraft({ ...draft, [l.id]: { ...draft[l.id], radius: e.target.value } })} aria-label="Radius in metres" />
                <span className="text-[12px] text-ink/40">m</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink/40">
                <span className="tabular-nums">{l.lat.toFixed(5)}, {l.lng.toFixed(5)}</span>
                <span className="ml-auto" />
                <button onClick={() => moveHere(l)} disabled={gps} className="rounded-full border border-ink/10 bg-white px-3 py-1.5 font-semibold text-ink/65">Set to where I am</button>
                <button onClick={() => save(l)} className="inline-flex items-center gap-1 rounded-full bg-crimson px-3 py-1.5 font-semibold text-white"><Check className="h-3.5 w-3.5" /> Save</button>
                <button onClick={() => remove(l)} aria-label={`Remove ${l.name}`} className="rounded-full p-2 text-ink/40 hover:bg-ink/[0.05]"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))
        )}
        <div className="flex items-center gap-2 border-t border-ink/[0.06] pt-4">
          <input className="field-input !min-h-[42px] flex-1" placeholder="New location, e.g. Kailash Dham site" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} aria-label="New location name" />
          <input className="field-input !min-h-[42px] !w-[84px]" inputMode="numeric" value={adding.radius} onChange={(e) => setAdding({ ...adding, radius: e.target.value })} aria-label="Radius in metres" />
          <button onClick={add} disabled={gps} className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-crimson px-4 text-[13px] font-semibold text-white disabled:opacity-50"><Plus className="h-4 w-4" /> Add here</button>
        </div>
      </Card>
    </>
  );
}

export default function Attendance() {
  const { isAdmin } = useAuth();
  return (
    <div className="mx-auto max-w-2xl px-5 py-8">
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-600">PinkCity Properties &amp; Consultants</div>
      <h1 className="mt-2 font-display text-[34px] font-semibold leading-[0.98] tracking-tight text-ink">Attendance</h1>
      <p className="mb-6 mt-2.5 text-[13.5px] text-ink/50">Marked automatically when you are at a work location.</p>
      <MyAttendance />
      {isAdmin && (
        <>
          <TeamToday />
          <MonthReport />
          <Locations />
        </>
      )}
    </div>
  );
}
