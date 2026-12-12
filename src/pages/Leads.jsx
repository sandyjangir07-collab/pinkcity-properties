import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useAnimationControls, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Phone, MessageCircle, Search, Plus, Trash2, Clock, ChevronDown, CheckCheck, Star } from "lucide-react";
import { sb } from "../lib/supabase";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { STATUS_TEXT, SOURCE_LABELS, isStaleLead, timeAgo, waNumberFor } from "../lib/leadConstants";
import { leadScore } from "../lib/leadScore";
import { journeyStep, isOpenLead, isHot, nextAction, needsFollowUp, buildQueue, tomorrowMorning, visitLabel } from "../lib/leadNext";
import LeadFormModal from "../components/leads/LeadFormModal";
import LeadDetailModal from "../components/leads/LeadDetailModal";
import LeadListsSheet from "../components/leads/LeadListsSheet";
import { fetchLists, fetchMemberships, createList, addToList, removeFromList, DEFAULT_LIST_NAME } from "../lib/leadLists";
import ScheduleVisitModal from "../components/leads/ScheduleVisitModal";
import ScheduleCallModal from "../components/leads/ScheduleCallModal";
import { useWindowEvent } from "../hooks/useWindowEvent";
import { useMyCalls } from "../hooks/useMyCalls";
import { NOTES_EVENT, DAILY_CALL_TARGET } from "../lib/calls";
import { BrandedLoader } from "../components/ui/BrandedLoader";
import JourneyBar from "../components/leads/JourneyBar";

const EASE = [0.22, 1, 0.36, 1];

// Small label shown on each lead row. Only one is shown; the most important wins.
const TAG_TONE = {
  hot: "bg-crimson/10 text-[#8E1640]",
  dup: "bg-crimson/10 text-crimson-deep",
  admin: "bg-crimson text-white",
  shared: "bg-crimson/[0.07] text-crimson-deep",
  stale: "bg-crimson/10 text-crimson-deep",
  source: "bg-crimson/[0.06] text-crimson-deep",
};

function leadTag(l, hot) {
  if (l.previous_owner_name) return { text: "Restored", tone: TAG_TONE.admin };
  if (hot) return { text: "Hot", tone: TAG_TONE.hot };
  if (l.possible_duplicate_of) return { text: "Possible dup", tone: TAG_TONE.dup };
  if (l.assigned_to) return { text: "Shared", tone: TAG_TONE.shared };
  if (isStaleLead(l)) return { text: "Stale", tone: TAG_TONE.stale };
  return { text: SOURCE_LABELS[l.source] || (l.source === "manual" ? "Manual" : "Lead"), tone: TAG_TONE.source };
}

function initialsOf(name) {
  return (name || "?").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

function snoozeKey(userId) {
  return `pc_leads_snooze_${userId}`;
}
function readSnooze(userId) {
  try {
    const raw = JSON.parse(localStorage.getItem(snoozeKey(userId)) || "{}");
    const now = Date.now();
    return Object.fromEntries(Object.entries(raw).filter(([, until]) => until > now));
  } catch {
    return {};
  }
}

export default function Leads() {
  const { user, isAdmin } = useAuth();
  const showToast = useToast();
  const [leads, setLeads] = useState(null);
  const [visits, setVisits] = useState({});
  const [filter, setFilter] = useState("All");
  const [showStages, setShowStages] = useState(false);
  const [lists, setLists] = useState([]); // this person's own lists (private)
  const [listMap, setListMap] = useState(() => new Map()); // leadId -> [listId]
  const [listsLead, setListsLead] = useState(null); // lead whose "add to list" sheet is open
  const [owner, setOwner] = useState("all"); // admin only: show the leads one team member added
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showDeleted, setShowDeleted] = useState(false);
  const [deletedLeads, setDeletedLeads] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [restoringAll, setRestoringAll] = useState(false);
  const [snoozed, setSnoozed] = useState(() => readSnooze(user?.id));
  const [heroIdx, setHeroIdx] = useState(0);
  const slideDir = useRef(0); // -1 = came from the right (swiped left), 1 = from the left
  const justDragged = useRef(false);
  const heroControls = useAnimationControls();
  const reduceMotion = useReducedMotion();
  const dragX = useMotionValue(0);
  const heroRotate = useTransform(dragX, [-320, 0, 320], [-12, 0, 12]);
  const seenIds = useRef(null); // lead ids already on screen, to spot ones that arrive later
  const lastLoad = useRef(Date.now());
  const [fresh, setFresh] = useState(() => new Set());

  const [formTarget, setFormTarget] = useState(null);
  const [detailLeadId, setDetailLeadId] = useState(null);
  const [visitTarget, setVisitTarget] = useState(null);
  const [callTarget, setCallTarget] = useState(null);

  async function load() {
    lastLoad.current = Date.now();
    let q = sb.from("leads").select("*").is("deleted_at", null).order("created_at", { ascending: false });
    if (!isAdmin) q = q.or(`created_by.eq.${user.id},assigned_to.eq.${user.id}`);
    const { data } = await q;
    setLeads(data || []);
    // Booked visits, so "Confirm visit" and the visit date can be shown. Failing just hides them.
    const { data: v } = await sb
      .from("scheduled_visits")
      .select("lead_id,visit_date,visit_time,status")
      .eq("status", "scheduled")
      .not("lead_id", "is", null)
      .order("visit_date", { ascending: true });
    const map = {};
    (v || []).forEach((row) => {
      if (!map[row.lead_id]) map[row.lead_id] = row; // soonest first
    });
    setVisits(map);
    const [ls, mm] = await Promise.all([fetchLists(), fetchMemberships()]);
    setLists(ls);
    setListMap(mm);
  }

  // Star on a row. With one list (or none yet) it is a one-tap toggle; with several it opens the picker.
  async function starLead(lead) {
    if (lists.length > 1) return setListsLead(lead);
    let list = lists[0];
    if (!list) {
      const { data, error } = await createList(DEFAULT_LIST_NAME, []);
      if (error || !data) return showToast("Couldn't create your Favourites list.");
      list = data;
      setLists([data]);
    }
    const inList = (listMap.get(lead.id) || []).includes(list.id);
    const flip = (on) =>
      setListMap((prev) => {
        const m = new Map(prev);
        const cur = new Set(m.get(lead.id) || []);
        if (on) cur.add(list.id); else cur.delete(list.id);
        m.set(lead.id, [...cur]);
        return m;
      });
    flip(!inList);
    const { error } = inList ? await removeFromList(list.id, lead.id) : await addToList(list.id, lead.id);
    if (error) {
      flip(inList);
      showToast("Couldn't update your list. Try again.");
    } else if (!inList) {
      showToast(`★ ${lead.name} added to ${list.name}`);
    }
  }

  async function loadDeleted() {
    const { data } = await sb.from("leads").select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false });
    setDeletedLeads(data || []);
  }

  async function restoreLead(id) {
    // Restored leads stay visible to the admin only; the team member who deleted it does not get it back.
    const { error } = await sb.from("leads").update({ deleted_at: null, deleted_by: null, deleted_by_name: null }).eq("id", id);
    if (error) return showToast(error.message);
    showToast("✓ Lead restored. It is yours now and only you can see it.");
    loadDeleted();
    refresh();
  }

  async function restoreAll() {
    setRestoringAll(true);
    const { data, error } = await sb
      .from("leads")
      .update({ deleted_at: null, deleted_by: null, deleted_by_name: null })
      .not("deleted_at", "is", null)
      .select("id");
    setRestoringAll(false);
    setConfirmAll(false);
    if (error) return showToast(error.message);
    showToast(`✓ Restored ${data?.length || 0} leads. They are yours now and only you can see them.`);
    loadDeleted();
    refresh();
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  // A lead that shows up after the list is already on screen gets a short glow and a NEW tag.
  useEffect(() => {
    if (leads === null) return undefined;
    if (seenIds.current === null) {
      seenIds.current = new Set(leads.map((l) => l.id));
      return undefined;
    }
    const added = leads.filter((l) => !seenIds.current.has(l.id)).map((l) => l.id);
    leads.forEach((l) => seenIds.current.add(l.id));
    if (!added.length) return undefined;
    setFresh((prev) => new Set([...prev, ...added]));
    const t = setTimeout(() => setFresh((prev) => {
      const n = new Set(prev);
      added.forEach((id) => n.delete(id));
      return n;
    }), 9000);
    return () => clearTimeout(t);
  }, [leads]);

  // Coming back to the app after a while picks up leads that arrived in the meantime.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 60000) setRefreshKey((k) => k + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (isAdmin && showDeleted) loadDeleted();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDeleted]);

  const allScored = useMemo(() => (leads || []).map((l) => ({ ...l, _score: leadScore(l) })), [leads]);
  // Who added the leads (admin filter), most leads first. Leads without an owner are grouped as "Website / unassigned".
  const owners = useMemo(() => {
    if (!isAdmin) return [];
    const m = new Map();
    allScored.forEach((l) => {
      const key = l.created_by || "none";
      const cur = m.get(key) || { id: key, name: l.created_by ? l.created_by_name || "Unnamed" : "Website / unassigned", n: 0 };
      cur.n += 1;
      m.set(key, cur);
    });
    return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  }, [allScored, isAdmin]);
  const ownerValid = owner === "all" || owners.some((o) => o.id === owner);
  useEffect(() => {
    if (filter.startsWith("list:") && filter !== "list:none" && leads !== null && !lists.some((l) => `list:${l.id}` === filter)) setFilter("All");
  }, [lists, filter, leads]);
  const scored = useMemo(
    () => (isAdmin && owner !== "all" && ownerValid ? allScored.filter((l) => (l.created_by || "none") === owner) : allScored),
    [allScored, owner, ownerValid, isAdmin]
  );
  const actions = useMemo(() => {
    const m = {};
    scored.forEach((l) => (m[l.id] = nextAction(l, visits[l.id])));
    return m;
  }, [scored, visits]);

  const counts = useMemo(() => {
    const c = {};
    Object.keys(STATUS_TEXT).forEach((s) => (c[s] = scored.filter((l) => l.status === s).length));
    return c;
  }, [scored]);

  const openCount = scored.filter(isOpenLead).length;
  const hotCount = scored.filter((l) => isHot(l, l._score)).length;
  const followCount = scored.filter((l) => needsFollowUp(actions[l.id])).length;
  const sharedCount = scored.filter((l) => l.assigned_to).length;

  const term = search.trim().toLowerCase();
  const visible = scored.filter((l) => {
    const matchesQ =
      !term ||
      (l.name || "").toLowerCase().includes(term) ||
      (l.phone || "").toLowerCase().includes(term) ||
      (l.preferred_location || "").toLowerCase().includes(term) ||
      ("pc" + l.lead_number).includes(term.replace(/\s/g, ""));
    if (!matchesQ) return false;
    if (filter === "All") return true;
    if (filter === "Hot") return isHot(l, l._score);
    if (filter === "FollowUp") return needsFollowUp(actions[l.id]);
    if (filter === "Shared") return !!l.assigned_to;
    if (filter.startsWith("list:")) return (listMap.get(l.id) || []).includes(filter.slice(5));
    return l.status === filter;
  });

  const queue = useMemo(() => buildQueue(scored, visits, snoozed), [scored, visits, snoozed]);
  const safeIdx = Math.min(heroIdx, Math.max(queue.length - 1, 0));
  const hero = queue[safeIdx];

  const heroId = hero ? hero.lead.id : null;
  useEffect(() => {
    if (!heroId) return;
    const d = slideDir.current;
    heroControls.start(
      d === 0
        ? { opacity: [0, 1], y: [22, 0], scale: [0.94, 1], x: [0, 0], transition: { duration: 0.42, ease: EASE } } // the next card rises from the stack
        : { opacity: [0, 1], x: [d * 48, 0], y: 0, scale: 1, transition: { duration: 0.28, ease: EASE } }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroId]);

  function goTo(i) {
    if (i < 0 || i >= queue.length || i === safeIdx) return;
    slideDir.current = i > safeIdx ? 1 : -1;
    setHeroIdx(i);
  }
  function onHeroDragEnd(_, info) {
    // The click that ends a swipe can arrive before this handler, so "dragging" is set in onDragStart.
    setTimeout(() => (justDragged.current = false), 150);
    if (info.offset.x < -60 || info.velocity.x < -450) goTo(safeIdx + 1);
    else if (info.offset.x > 60 || info.velocity.x > 450) goTo(safeIdx - 1);
  }

  function refresh() {
    setRefreshKey((k) => k + 1);
  }
  useWindowEvent(NOTES_EVENT, refresh);
  const myCalls = useMyCalls();

  async function snoozeLead(lead) {
    const next = { ...readSnooze(user.id), [lead.id]: tomorrowMorning() };
    try {
      localStorage.setItem(snoozeKey(user.id), JSON.stringify(next));
    } catch {
      /* private mode: still hides it for this visit */
    }
    // The card flies off to the left, then the next one rises from the stack behind it.
    if (!reduceMotion) await heroControls.start({ x: -380, opacity: 0, transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } });
    slideDir.current = reduceMotion ? 1 : 0;
    setSnoozed(next);
    showToast(`We'll bring ${lead.name} back tomorrow morning.`);
  }

  function openVisit(l) {
    setVisitTarget({ leadId: l.id, name: l.name, phone: l.phone, editId: null, existing: null });
  }

  const filters = [
    { id: "All", label: "All", n: scored.length },
    ...(lists.length
      ? lists.map((l) => ({ id: `list:${l.id}`, label: l.name, color: l.color, n: scored.filter((x) => (listMap.get(x.id) || []).includes(l.id)).length }))
      : [{ id: "list:none", label: DEFAULT_LIST_NAME, color: "#E36E92", n: 0 }]),
    { id: "Hot", label: "Hot", n: hotCount },
    { id: "FollowUp", label: "Follow up", n: followCount },
    ...(sharedCount > 0 || filter === "Shared" ? [{ id: "Shared", label: "Shared", n: sharedCount }] : []),
    { id: "new", label: "New", n: counts.new || 0 },
  ];
  const stageFilterActive = Object.keys(STATUS_TEXT).includes(filter) && filter !== "new";
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long" });

  return (
    <div className="max-w-2xl mx-auto pb-44 md:pb-28">
      <section className="px-5 pt-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12.5px] font-medium text-ink/55">
              {today} · {openCount} open · {hotCount} hot
              {myCalls && <> · <Link to="/calls" className="font-semibold text-crimson">{myCalls.calls}/{DAILY_CALL_TARGET} calls today</Link></>}
            </div>
            <h1 className="mt-1.5 font-display text-[30px] font-medium leading-[1.05] tracking-tight text-ink">What needs you now</h1>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowDeleted((s) => !s)}
              className={`shrink-0 mt-1 flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                showDeleted ? "bg-crimson/[0.06] text-crimson border border-crimson/20" : "border border-ink/10 text-ink/50"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {showDeleted ? "Back to leads" : "Deleted"}
            </button>
          )}
        </div>
        {showDeleted && (
          <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/50">
            Deleted by your team — restore any of these if they were removed by mistake.
          </p>
        )}
      </section>

      {showDeleted ? (
        <section className="mt-6 px-5">
          {deletedLeads === null ? (
            <div className="flex justify-center py-16"><BrandedLoader size={28} /></div>
          ) : deletedLeads.length === 0 ? (
            <div className="rounded-[28px] border border-dashed border-ink/15 bg-white/60 p-9 text-center">
              <p className="font-display text-[19px] text-ink">Nothing deleted</p>
              <p className="mt-1.5 text-xs text-ink/45">Deleted leads will show up here, recoverable any time.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-[22px] border border-ink/10 bg-white p-3.5 shadow-soft">
                <p className="min-w-0 text-[13px] text-ink/60">
                  <b className="font-semibold text-ink">{deletedLeads.length}</b> deleted {deletedLeads.length === 1 ? "lead" : "leads"}. Restored leads become yours, with the previous owner noted.
                </p>
                {confirmAll ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <button onClick={() => setConfirmAll(false)} disabled={restoringAll} className="min-h-[40px] rounded-full border border-ink/10 px-3.5 text-xs font-semibold text-ink/60">Cancel</button>
                    <button onClick={restoreAll} disabled={restoringAll} className="min-h-[40px] rounded-full bg-crimson px-4 text-xs font-semibold text-white active:scale-95 transition-transform disabled:opacity-60">
                      {restoringAll ? "Restoring…" : `Yes, restore ${deletedLeads.length}`}
                    </button>
                  </div>
                ) : (
                  <button onClick={() => setConfirmAll(true)} className="min-h-[40px] shrink-0 rounded-full bg-ink px-4 text-xs font-semibold text-cream active:scale-95 transition-transform">Restore all</button>
                )}
              </div>
              {deletedLeads.map((l) => (
                <div key={l.id} className="rounded-[22px] border border-crimson/20 bg-crimson/[0.06] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-ink truncate">{l.name} <span className="text-[11px] font-medium text-ink/35">PC{l.lead_number}</span></div>
                      <div className="text-[11.5px] text-ink/45 mt-0.5">
                        {l.phone}{l.preferred_location ? ` · ${l.preferred_location}` : ""}
                      </div>
                      <div className="text-[11px] text-crimson mt-1.5">
                        Deleted by {l.deleted_by_name || "—"} · {timeAgo(l.deleted_at)}
                      </div>
                    </div>
                    <button
                      onClick={() => restoreLead(l.id)}
                      className="shrink-0 rounded-full bg-stone-600 text-sand text-xs font-semibold px-4 py-2.5 active:scale-95 transition-transform"
                    >
                      Restore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {leads !== null && !term && (
            <section className="mt-5 px-5">
              {hero ? (
                <div className="relative" style={{ marginBottom: Math.min(queue.length - 1, 2) * 12 }}>
                  {queue.length > 2 && <span aria-hidden className="absolute inset-x-8 top-0 h-full rounded-[28px] bg-gradient-to-br from-crimson/45 to-crimson-deep/45" style={{ transform: "translateY(26px)" }} />}
                  {queue.length > 1 && <span aria-hidden className="absolute inset-x-4 top-0 h-full rounded-[28px] bg-gradient-to-br from-crimson/70 to-crimson-deep/70 shadow-[0_16px_28px_-18px_rgba(142,22,64,0.6)]" style={{ transform: "translateY(13px)" }} />}
                <motion.div
                  animate={heroControls}
                  style={{ x: dragX, rotate: heroRotate }}
                  drag={queue.length > 1 ? "x" : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.35}
                  onDragStart={() => (justDragged.current = true)}
                  onDragEnd={onHeroDragEnd}
                  onClickCapture={(e) => { if (justDragged.current) { e.preventDefault(); e.stopPropagation(); } }}
                  className="relative cursor-grab select-none overflow-hidden rounded-[28px] bg-gradient-to-br from-crimson to-crimson-deep p-[18px] text-cream shadow-[0_24px_40px_-22px_rgba(142,22,64,0.65)]"
                >
                  <span aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(217,184,118,0.38),rgba(217,184,118,0)_70%)]" />
                  <div className="relative flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#FAD9E1]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FAD9E1]" />
                      {hero.lead.status === "visit_done" ? "Follow up · visit done" : hero.action.kind === "call" ? "Call next" : "Do next"}
                    </div>
                    {queue.length > 1 && (queue.length <= 6 ? (
                      <div className="flex items-center gap-1.5">
                        {queue.map((q, i) => (
                          <button
                            key={q.lead.id}
                            onClick={() => goTo(i)}
                            aria-label={`Show ${i + 1} of ${queue.length}`}
                            className="flex h-6 items-center"
                          >
                            <span className={`h-1 rounded-full transition-all ${i === safeIdx ? "w-[18px] bg-cream" : "w-1.5 bg-cream/40"}`} />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] font-semibold tabular-nums text-cream/80">{safeIdx + 1} / {queue.length}</div>
                    ))}
                  </div>
                  <button onClick={() => setDetailLeadId(hero.lead.id)} className="relative mt-3 block w-full text-left">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate font-display text-[27px] font-medium leading-[1.1]">{hero.lead.name}</span>
                      <span className="shrink-0 text-xs font-semibold text-[#FAD9E1]">PC{hero.lead.lead_number}</span>
                    </span>
                    <span className="mt-1 block truncate text-[13px] text-[#F6DCE4]">
                      {[hero.lead.budget && `₹${String(hero.lead.budget).replace(/^₹/, "")}`, hero.lead.preferred_location, `Score ${hero.lead._score}`].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                  <div className="relative mt-3 inline-flex max-w-full items-center gap-2 rounded-xl bg-cream/[0.14] px-3 py-1.5 text-xs">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0">{hero.action.reason}</span>
                  </div>
                  <div className="relative mt-4 flex gap-2">
                    {hero.action.kind === "call" ? (
                      <a
                        href={`tel:${hero.lead.phone}`}
                        data-lead-id={hero.lead.id}
                        data-lead-name={hero.lead.name || ""}
                        className="call-pulse flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-cream text-sm font-semibold text-crimson-deep active:scale-[0.98] transition-transform"
                      >
                        <Phone className="h-4 w-4" /> {hero.action.label}
                      </a>
                    ) : (
                      <button
                        onClick={() => (hero.action.kind === "visit" ? openVisit(hero.lead) : setDetailLeadId(hero.lead.id))}
                        className="flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-cream text-sm font-semibold text-crimson-deep active:scale-[0.98] transition-transform"
                      >
                        {hero.action.label}
                      </button>
                    )}
                    <a
                      href={`https://wa.me/${waNumberFor(hero.lead.phone)}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`WhatsApp ${hero.lead.name}`}
                      className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-cream/45 bg-cream/[0.12]"
                    >
                      <MessageCircle className="h-[18px] w-[18px]" />
                    </a>
                    <button
                      onClick={() => snoozeLead(hero.lead)}
                      className="h-[46px] shrink-0 rounded-full border border-cream/45 px-4 text-[13px] font-medium"
                    >
                      Later
                    </button>
                  </div>
                </motion.div>
                </div>
              ) : scored.length > 0 && openCount > 0 ? (
                <div className="flex items-center gap-3.5 rounded-[28px] border border-ink/[0.06] bg-white p-5 shadow-soft">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-crimson/[0.06] text-crimson"><CheckCheck className="h-5 w-5" /></span>
                  <div>
                    <p className="font-display text-[18px] font-medium text-ink">You're all caught up</p>
                    <p className="mt-0.5 text-[12.5px] text-ink/55">Nothing urgent right now. Snoozed leads return tomorrow morning.</p>
                  </div>
                </div>
              ) : null}
            </section>
          )}

          <section className="mt-5 px-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, locality…"
                className="w-full rounded-2xl border border-crimson/15 bg-white/70 py-3.5 pl-11 pr-4 text-sm font-medium text-ink outline-none transition-all placeholder:text-ink/40 focus:border-stone-400 focus:ring-4 focus:ring-stone-500/10"
              />
            </div>
          </section>

          {isAdmin && owners.length > 1 && (
            <section className="mt-3 px-5">
              <label className="relative block">
                <span className="sr-only">Show leads added by</span>
                <select
                  value={ownerValid ? owner : "all"}
                  onChange={(e) => { setOwner(e.target.value); setHeroIdx(0); }}
                  className={`w-full appearance-none rounded-2xl border py-3 pl-4 pr-10 text-sm font-semibold outline-none transition-all focus:ring-4 focus:ring-stone-500/10 ${
                    owner !== "all" && ownerValid ? "border-ink bg-crimson text-white" : "border-crimson/15 bg-white/70 text-ink"
                  }`}
                >
                  <option value="all">Added by: Everyone ({allScored.length})</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>Added by: {o.name} ({o.n})</option>
                  ))}
                </select>
                <ChevronDown className={`pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 ${owner !== "all" && ownerValid ? "text-cream" : "text-ink/45"}`} />
              </label>
            </section>
          )}

          <section className="mt-3">
            <div className="flex gap-2 overflow-x-auto no-scrollbar px-5 pb-1">
              {filters.map((f) => {
                const active = filter === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFilter(f.id)}
                    className={`relative shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors active:scale-95 ${
                      active ? "text-white" : "border border-crimson/15 bg-white/70 text-ink/75"
                    }`}
                  >
                    {active && <motion.span layoutId="lead-filter-pill" aria-hidden className="absolute inset-0 rounded-full bg-crimson shadow-[0_8px_16px_-8px_rgba(142,22,64,0.6)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <span className="relative">
                      {f.color && <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px" style={{ color: f.color, fill: f.color }} />}
                      {f.label} <span className="ml-0.5 opacity-60">{f.n}</span>
                    </span>
                  </button>
                );
              })}
              <button
                onClick={() => setShowStages((s) => !s)}
                aria-expanded={showStages}
                className={`relative inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2.5 text-xs font-semibold transition-colors active:scale-95 ${
                  stageFilterActive ? "text-white" : "border border-crimson/15 bg-white/70 text-ink/75"
                }`}
              >
                {stageFilterActive && <motion.span layoutId="lead-filter-pill" aria-hidden className="absolute inset-0 rounded-full bg-crimson shadow-[0_8px_16px_-8px_rgba(142,22,64,0.6)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative inline-flex items-center gap-1">
                  {stageFilterActive ? STATUS_TEXT[filter] : "Stage"}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showStages ? "rotate-180" : ""}`} />
                </span>
              </button>
            </div>
            {showStages && (
              <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar px-5 pb-1">
                {Object.keys(STATUS_TEXT).map((s) => (
                  <button
                    key={s}
                    onClick={() => setFilter(s)}
                    className={`relative shrink-0 rounded-full px-3.5 py-2 text-[11.5px] font-semibold transition-colors active:scale-95 ${
                      filter === s ? "text-white" : "border border-crimson/15 bg-white text-ink/60"
                    }`}
                  >
                    {filter === s && <motion.span layoutId="lead-stage-pill" aria-hidden className="absolute inset-0 rounded-full bg-crimson" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                    <span className="relative">{STATUS_TEXT[s]} <span className="ml-0.5 opacity-60">{counts[s] || 0}</span></span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="mt-4 px-5">
            {leads === null ? (
              <div className="flex justify-center py-16"><BrandedLoader size={28} /></div>
            ) : visible.length === 0 ? (
              <div className="rounded-[28px] border border-dashed border-ink/15 bg-white/60 p-9 text-center">
                <img src="/logo.png" alt="" className="w-12 h-12 object-contain mx-auto mb-3 opacity-25" />
                <p className="font-display text-[19px] text-ink">No leads here</p>
                <p className="mt-1.5 text-xs text-ink/45">Try another filter or clear your search.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <AnimatePresence>
                {visible.map((l, i) => (
                  <LeadCard
                    key={l.id}
                    lead={l}
                    index={i}
                    userId={user.id}
                    isAdmin={isAdmin}
                    lists={lists}
                    inLists={listMap.get(l.id) || []}
                    onStar={() => starLead(l)}
                    action={actions[l.id]}
                    visit={visits[l.id]}
                    onOpen={() => setDetailLeadId(l.id)}
                    onVisit={() => openVisit(l)}
                    fresh={fresh.has(l.id)}
                  />
                ))}
                </AnimatePresence>
              </div>
            )}
          </section>
        </>
      )}

      <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-30 bg-gradient-to-t from-[#FCF3F6]/90 from-40% to-transparent px-5 pb-4 pt-8 pointer-events-none md:bottom-0">
        <div className="mx-auto flex max-w-md justify-center">
          <button
            onClick={() => setFormTarget("new")}
            className="pointer-events-auto flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-crimson px-8 text-sm font-semibold text-white shadow-[0_14px_28px_-12px_rgba(142,22,64,0.6)] transition-transform active:scale-[0.97]"
          >
            <Plus className="h-[17px] w-[17px]" />
            Add lead
          </button>
        </div>
      </div>

      <LeadFormModal
        target={formTarget}
        onClose={() => setFormTarget(null)}
        onSaved={() => {
          setFormTarget(null);
          refresh();
        }}
      />
      <LeadDetailModal
        leadId={detailLeadId}
        onClose={() => setDetailLeadId(null)}
        onChanged={refresh}
        onOpenLead={(id) => setDetailLeadId(id)}
        onEdit={(id) => {
          setDetailLeadId(null);
          setFormTarget(id);
        }}
        onScheduleVisit={(t) => setVisitTarget(t)}
        onScheduleCall={(t) => setCallTarget(t)}
        onDeleted={() => {
          setDetailLeadId(null);
          refresh();
        }}
      />
      <ScheduleVisitModal target={visitTarget} onClose={() => setVisitTarget(null)} onSaved={() => { setVisitTarget(null); refresh(); }} />
      <ScheduleCallModal target={callTarget} onClose={() => setCallTarget(null)} onSaved={() => setCallTarget(null)} />
      <LeadListsSheet open={!!listsLead} lead={listsLead} onClose={() => setListsLead(null)} onChanged={refresh} />
    </div>
  );
}

function LeadCard({ lead: l, index, userId, isAdmin, lists, inLists, onStar, action, visit, onOpen, onVisit, fresh }) {
  // When the stage changes while the card is on screen, a pink light sweeps across it once.
  const prevStatus = useRef(l.status);
  const [sweep, setSweep] = useState(0);
  useEffect(() => {
    if (prevStatus.current !== l.status) setSweep((k) => k + 1);
    prevStatus.current = l.status;
  }, [l.status]);
  const hot = isHot(l, l._score);
  const tag = leadTag(l, hot);
  const inListColor = (lists.find((x) => inLists.includes(x.id)) || {}).color;
  const waNum = waNumberFor(l.phone);
  const step = journeyStep(l.status);
  const withLine = l.assigned_to
    ? l.assigned_to === userId
      ? `from ${(l.created_by_name || "owner").split(" ")[0]}`
      : `with ${(l.assigned_to_name || "colleague").split(" ")[0]}`
    : "";
  const byLine = l.previous_owner_name
    ? `was ${l.previous_owner_name.split(" ")[0]}'s`
    : isAdmin && l.created_by && l.created_by !== userId && l.created_by_name
    ? `by ${l.created_by_name.split(" ")[0]}`
    : "";
  const sub = [l.budget && `₹${String(l.budget).replace(/^₹/, "")}`, l.preferred_location, byLine, withLine].filter(Boolean).join(" · ");
  const stageText =
    l.status === "lost"
      ? "Lost"
      : l.status === "visit_scheduled" && visit
      ? `${step} of 5 · Visit ${visitLabel(visit)}`
      : `${step} of 5 · ${STATUS_TEXT[l.status] || l.status}${l.status === "contacted" || l.status === "new" ? ` ${timeAgo(l.updated_at || l.created_at).toLowerCase()}` : ""}`;

  return (
    <motion.div
      layout={index < 30 ? "position" : false}
      initial={fresh ? { opacity: 0, y: -22, scale: 0.95 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
      transition={fresh ? { type: "spring", stiffness: 300, damping: 24 } : { duration: 0.3, delay: (index % 10) * 0.03, ease: EASE, layout: { type: "spring", stiffness: 380, damping: 36 } }}
      onClick={onOpen}
      className="relative cursor-pointer overflow-hidden rounded-[22px] border border-crimson/15 bg-white/70 px-4 py-3.5 transition-shadow hover:shadow-soft"
    >
      {fresh && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[22px] ring-2 ring-inset ring-[#DD5F88]"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0, 0.8, 0] }}
          transition={{ duration: 2.4, delay: 0.25 }}
        />
      )}
      {sweep > 0 && (
        <motion.span
          key={sweep}
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#DD5F88]/30 to-transparent"
          initial={{ x: "-110%" }}
          animate={{ x: "110%" }}
          transition={{ duration: 0.9, ease: "easeInOut" }}
        />
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-[15.5px] font-semibold text-ink">{l.name}</span>
            <span className="shrink-0 text-[11px] font-semibold text-crimson-deep">PC{l.lead_number}</span>
            {fresh && (
              <span className="relative shrink-0 self-center overflow-hidden rounded-full bg-crimson px-1.5 py-[2px] text-[9px] font-bold leading-none tracking-[0.1em] text-white">
                NEW
                <motion.i aria-hidden className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent" initial={{ x: "-120%" }} animate={{ x: "260%" }} transition={{ duration: 0.9, delay: 0.6, repeat: 2, repeatDelay: 1.2 }} />
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-xs text-ink/55">{sub || l.phone}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`rounded-[10px] px-2.5 py-[3px] text-[10.5px] font-semibold uppercase tracking-[0.06em] ${tag.tone}`}>{tag.text}</span>
          <span
            className={`inline-flex h-[38px] w-[38px] items-center justify-center rounded-full text-[13px] font-semibold ${hot ? "bg-crimson/10 text-crimson" : "bg-crimson/[0.07] text-ink"}`}
            aria-label={`Lead score ${l._score}`}
          >
            {l._score}
          </span>
        </div>
      </div>

      <div className="mt-3"><JourneyBar status={l.status} /></div>

      <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate text-[11px] text-ink/55">{stageText}</span>
        <button
          onClick={onStar}
          aria-label={inLists.length ? `Lists for ${l.name}` : `Add ${l.name} to a list`}
          aria-pressed={inLists.length > 0}
          className="inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-full bg-crimson/10 px-[7px] active:scale-90 transition-transform"
        >
          {lists.length > 1 && inLists.length > 1 && (
            <span className="flex gap-0.5">
              {lists.filter((x) => inLists.includes(x.id)).slice(0, 3).map((x) => (
                <span key={x.id} className="h-1.5 w-1.5 rounded-full" style={{ background: x.color }} />
              ))}
            </span>
          )}
          <Star
            className="h-3.5 w-3.5"
            style={inListColor ? { color: inListColor, fill: inListColor } : { color: "#C43868" }}
          />
        </button>
        <a
          href={`tel:${l.phone}`}
          data-lead-id={l.id}
          data-lead-name={l.name || ""}
          aria-label={`Call ${l.name}`}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-crimson/[0.06] text-crimson"
        >
          <Phone className="h-3.5 w-3.5" />
        </a>
        <a
          href={`https://wa.me/${waNum}`}
          target="_blank"
          rel="noreferrer"
          aria-label={`WhatsApp ${l.name}`}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-crimson/[0.06] text-crimson"
        >
          <MessageCircle className="h-3.5 w-3.5" />
        </a>
        {action && action.kind === "call" && (
          <a
            href={`tel:${l.phone}`}
            data-lead-id={l.id}
            data-lead-name={l.name || ""}
            className="shrink-0 pl-1 text-xs font-semibold text-crimson"
          >
            {action.label} →
          </a>
        )}
        {action && action.kind === "visit" && (
          <button onClick={onVisit} className="shrink-0 pl-1 text-xs font-semibold text-crimson">{action.label} →</button>
        )}
        {action && action.kind === "open" && (
          <button onClick={onOpen} className="shrink-0 pl-1 text-xs font-semibold text-crimson">{action.label} →</button>
        )}
      </div>
    </motion.div>
  );
}
