import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { sb } from "../lib/supabase";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { todayStr } from "../lib/dates";
import { waNumberFor } from "../lib/leadConstants";
import { Button } from "../components/ui/button";
import { Phone, MessageCircle, ChevronRight } from "lucide-react";
import { Pill } from "../components/ui/primitives";
import ScheduleVisitModal from "../components/leads/ScheduleVisitModal";
import LeadModals from "../components/leads/LeadModals";
import { leadAvailable } from "../lib/leadOpen";
import { BrandedLoader } from "../components/ui/BrandedLoader";

const STATUS_TONE = { done: "green", cancelled: "red", no_show: "red" };
const STATUS_LABEL = { done: "✓ Done", cancelled: "Cancelled", no_show: "No Show", scheduled: "Scheduled" };
const EASE = [0.22, 1, 0.36, 1];

export default function Schedule() {
  const { user, isAdmin } = useAuth();
  const showToast = useToast();
  const [filter, setFilter] = useState("upcoming");
  const [visits, setVisits] = useState(null);
  const [visitTarget, setVisitTarget] = useState(null);
  const [openLeadId, setOpenLeadId] = useState(null);

  // Tap a visit -> its lead: all the details and every note.
  async function openLead(v) {
    if (!v.lead_id) return;
    if (await leadAvailable(v.lead_id)) setOpenLeadId(v.lead_id);
    else showToast("This lead is no longer available.");
  }

  async function load() {
    const today = todayStr();
    let q = sb.from("scheduled_visits").select("*").order("visit_date", { ascending: true }).order("visit_time", { ascending: true });
    if (filter === "upcoming") q = q.gte("visit_date", today).in("status", ["scheduled"]);
    else if (filter === "done") q = q.eq("status", "done");
    else if (filter === "cancelled") q = q.in("status", ["cancelled", "no_show"]);
    if (!isAdmin) q = q.eq("created_by", user.id);
    const { data } = await q;
    setVisits(data || []);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function markDone(id) {
    await sb.from("scheduled_visits").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", id);
    showToast("✓ Marked as done!");
    load();
  }
  async function cancel(id) {
    if (!window.confirm("Cancel this visit?")) return;
    await sb.from("scheduled_visits").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", id);
    showToast("Visit cancelled.");
    load();
  }

  const today = todayStr();
  const todayVisits = (visits || []).filter((v) => v.visit_date === today && v.status === "scheduled");
  const rest = (visits || []).filter((v) => v.visit_date !== today);

  return (
    <div className="max-w-3xl mx-auto px-5 py-8">
      <div className="text-xs font-medium tracking-widest2 uppercase text-stone-500 mb-3">Site Visits</div>
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <h1 className="font-display text-[28px] text-ink">Visit Calendar</h1>
        <div className="flex gap-2">
          <select className="field-input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="upcoming">Upcoming</option>
            <option value="all">All</option>
            <option value="done">Done</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Button size="sm" onClick={() => setVisitTarget({ leadId: null, name: "", phone: "" })}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
            Schedule Visit
          </Button>
        </div>
      </div>

      {visits === null ? (
        <div className="flex justify-center py-16"><BrandedLoader size={24} /></div>
      ) : (
        <>
          {todayVisits.length > 0 && (
            <div className="mb-6">
              <div className="text-[11px] font-bold tracking-widest2 uppercase text-stone-500 mb-3">
                Today — {todayVisits.length} visit{todayVisits.length > 1 ? "s" : ""}
              </div>
              <div className="space-y-2.5">
                {todayVisits.map((v) => (
                  <SchedCard key={v.id} visit={v} isToday onDone={markDone} onCancel={cancel} onOpen={() => openLead(v)} />
                ))}
              </div>
            </div>
          )}

          {rest.length === 0 && todayVisits.length === 0 ? (
            <div className="bg-white rounded-3xl text-center py-16 text-ink/40">
              <div className="font-display text-[19px] text-ink">No visits found</div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rest.map((v) => <SchedCard key={v.id} visit={v} onDone={markDone} onCancel={cancel} onOpen={() => openLead(v)} />)}
            </div>
          )}
        </>
      )}

      <ScheduleVisitModal target={visitTarget} onClose={() => setVisitTarget(null)} onSaved={() => { setVisitTarget(null); load(); }} />
      <LeadModals leadId={openLeadId} onClose={() => setOpenLeadId(null)} onChanged={load} />
    </div>
  );
}

function SchedCard({ visit: v, isToday, onDone, onCancel, onOpen }) {
  const d = new Date(v.visit_date + "T00:00:00");
  const day = d.getDate();
  const mon = d.toLocaleDateString("en-IN", { month: "short" }).toUpperCase();
  const waNum = waNumberFor(v.client_phone);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE }}
      className="bg-white rounded-3xl p-4 flex gap-3.5 items-center"
    >
      {/* The date and the details open the lead (when the visit belongs to one); the buttons on the right keep their own jobs. */}
      <div
        role={v.lead_id ? "button" : undefined}
        tabIndex={v.lead_id ? 0 : undefined}
        aria-label={v.lead_id ? `Open lead: ${v.client_name}` : undefined}
        onClick={v.lead_id ? onOpen : undefined}
        onKeyDown={v.lead_id ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } } : undefined}
        className={`flex min-w-0 flex-1 items-center gap-3.5 ${v.lead_id ? "cursor-pointer transition-opacity active:opacity-70" : ""}`}
      >
      <div className={`text-center shrink-0 rounded-2xl px-3 py-2 min-w-[56px] ${isToday ? "bg-stone-600 text-sand" : "bg-stone-50 text-ink"}`}>
        <div className="font-display text-[21px] leading-none">{day}</div>
        <div className="text-[10px] font-semibold mt-1">{mon}</div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-ink">{v.client_name}{v.client_phone ? ` · ${v.client_phone}` : ""}</div>
        <div className="text-xs text-ink/45 mt-0.5">{v.listing_title || "—"}</div>
        <div className="flex gap-1.5 flex-wrap items-center mt-2">
          <Pill>🕐 {v.visit_time}</Pill>
          {v.status !== "scheduled" && <Pill tone={STATUS_TONE[v.status] || "neutral"}>{STATUS_LABEL[v.status]}</Pill>}
          {v.notes && <span className="text-xs text-ink/40">{v.notes}</span>}
        </div>
        {v.lead_id && <div className="mt-1.5 text-[11px] font-semibold text-stone-600">View lead &amp; notes</div>}
      </div>
      {v.lead_id && <ChevronRight className="h-4 w-4 shrink-0 text-ink/25" />}
      </div>
      <div className="flex flex-col gap-1.5 items-end shrink-0">
        {v.client_phone && (
          <div className="flex gap-1.5">
            <a href={`tel:${v.client_phone}`} className="w-8 h-8 rounded-full bg-stone-50 flex items-center justify-center active:scale-90 transition-transform" title="Call"><Phone className="w-3.5 h-3.5 text-ink/60" /></a>
            <a href={`https://wa.me/${waNum}`} target="_blank" rel="noreferrer" className="w-8 h-8 rounded-full bg-stone-50 flex items-center justify-center active:scale-90 transition-transform" title="WhatsApp"><MessageCircle className="w-3.5 h-3.5 text-ink/60" /></a>
          </div>
        )}
        {v.status === "scheduled" && (
          <div className="flex gap-1.5">
            <button onClick={() => onDone(v.id)} className="text-[11px] font-semibold text-crimson bg-crimson/[0.06] border border-crimson/20 rounded-full px-2.5 py-1.5">✓ Done</button>
            <button onClick={() => onCancel(v.id)} className="text-[11px] font-semibold text-crimson bg-crimson/[0.06] border border-crimson/20 rounded-full px-2.5 py-1.5">Cancel</button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
