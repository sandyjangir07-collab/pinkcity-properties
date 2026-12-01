import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { sb } from "../lib/supabase";
import { useAuth } from "./useAuth";
import { useToast } from "./useToast";
import {
  MIN_ACCURACY_M, TICK_MS, EXIT_DWELL_MS, EXIT_STALE_MS, CONSENT_VERSION,
  istDate, withinHours, nearestLocation, getPosition, permissionState, fmtTime, locationErrorText,
} from "../lib/attendance";

// Automatic attendance. While PinkCity is open, this quietly compares the phone's location
// with the work locations: inside one -> checked in (no button); outside for a while after
// being in -> checked out. Everything the server will accept is re-verified there.

const AttendanceContext = createContext(null);
const LOCATIONS_TTL = 30 * 60 * 1000;

export function AttendanceProvider({ children }) {
  const { user, profile, employee, isAdmin, loading } = useAuth();
  const toast = useToast();
  const uid = user?.id;

  const [consent, setConsent] = useState(undefined); // undefined = loading, true/false
  const [today, setToday] = useState(null); // today's attendance row, if any
  const [locations, setLocations] = useState([]);
  const [status, setStatus] = useState({ kind: "idle" });
  const [busy, setBusy] = useState(false);

  const running = useRef(false);
  const lastRun = useRef(0);
  const locsAt = useRef(0);
  const locsRef = useRef([]);

  const displayName = employee?.full_name || profile?.full_name || profile?.email || user?.email || "";

  // ---- consent ----
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!uid) {
        setConsent(undefined);
        setToday(null);
        return;
      }
      try {
        const { data } = await sb.from("attendance_consents").select("user_id").eq("user_id", uid).maybeSingle();
        if (alive) setConsent(!!data);
      } catch (e) {
        console.error("consent load failed", e);
        if (alive) setConsent(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid]);

  const loadLocations = useCallback(async (force = false) => {
    if (!force && Date.now() - locsAt.current < LOCATIONS_TTL && locsRef.current.length) return locsRef.current;
    const { data } = await sb.from("office_locations").select("*").order("created_at");
    locsRef.current = data || [];
    locsAt.current = Date.now();
    setLocations(locsRef.current);
    return locsRef.current;
  }, []);

  const loadToday = useCallback(async () => {
    if (!uid) return null;
    const { data } = await sb.from("attendance").select("*").eq("user_id", uid).eq("date", istDate()).maybeSingle();
    setToday(data || null);
    return data || null;
  }, [uid]);

  // The exit marker remembers when we FIRST saw you outside, so a quick step out is not "left".
  const exitKey = () => `pc_att_exit_${uid}_${istDate()}`;
  const readExit = () => {
    try {
      const v = Number(localStorage.getItem(exitKey()));
      return v || null;
    } catch {
      return null;
    }
  };
  const writeExit = (t) => {
    try {
      if (t) localStorage.setItem(exitKey(), String(t));
      else localStorage.removeItem(exitKey());
    } catch {
      /* private mode: fall back to "first time seen" each run, which just delays check-out */
    }
  };

  /** One pass: read location, compare with the fences, act. `manual` ignores throttling and hours. */
  const check = useCallback(
    async ({ manual = false, auto = false } = {}) => {
      if (!uid || running.current) return;
      if (!manual) {
        if (document.visibilityState !== "visible") return;
        if (!withinHours()) {
          setStatus((s) => (s.kind === "present" || s.kind === "left" ? s : { kind: "off_hours" }));
          return;
        }
        if (Date.now() - lastRun.current < 45 * 1000) return;
      }
      running.current = true;
      lastRun.current = Date.now();
      setBusy(true);
      try {
        const [locs, row] = await Promise.all([loadLocations(manual), loadToday()]);
        if (!locs.length) {
          setStatus({ kind: "no_locations" });
          return;
        }

        let pos;
        try {
          pos = await getPosition();
        } catch (e) {
          setStatus({ kind: e?.code === 1 ? "denied" : "error", message: locationErrorText(e?.code) });
          return;
        }
        const { latitude: lat, longitude: lng, accuracy } = pos.coords;
        if (accuracy > MIN_ACCURACY_M) {
          setStatus({ kind: "weak", accuracy: Math.round(accuracy), row });
          return;
        }

        const near = nearestLocation(locs, lat, lng);
        const base = { nearest: near, accuracy: Math.round(accuracy), at: Date.now() };

        if (near.inside) {
          writeExit(null);
          if (!row) {
            const { data, error } = await sb
              .from("attendance")
              .insert({ user_id: uid, user_name: displayName, check_in_lat: lat, check_in_lng: lng, check_in_accuracy_m: accuracy, source: manual && !auto ? "manual" : "auto" })
              .select()
              .single();
            if (error) {
              if (error.code === "23505") {
                await loadToday();
              } else {
                setStatus({ kind: "error", message: error.message });
                return;
              }
            } else {
              setToday(data);
              toast(`Attendance marked · ${near.name} · ${fmtTime(data.check_in_at)}`);
              setStatus({ kind: "present", ...base, row: data });
              return;
            }
          } else if (row.check_out_at) {
            // back at work after leaving: the last exit is the one that counts
            const { data } = await sb.from("attendance").update({ check_out_at: null }).eq("id", row.id).select().single();
            if (data) setToday(data);
            setStatus({ kind: "present", ...base, row: data || row });
            return;
          }
          setStatus({ kind: "present", ...base, row: row || undefined });
          return;
        }

        // outside every work location
        if (row && !row.check_out_at) {
          const first = readExit();
          const now = Date.now();
          if (!first || now - first > EXIT_STALE_MS) {
            writeExit(now); // start the clock; confirm on a later pass
          } else if (now - first >= EXIT_DWELL_MS) {
            const { data, error } = await sb
              .from("attendance")
              .update({ check_out_at: new Date(first).toISOString(), check_out_lat: lat, check_out_lng: lng, check_out_accuracy_m: accuracy })
              .eq("id", row.id)
              .select()
              .single();
            if (!error && data) {
              writeExit(null);
              setToday(data);
              toast(`Check-out recorded · ${fmtTime(data.check_out_at)}`);
              setStatus({ kind: "left", ...base, row: data });
              return;
            }
          }
          setStatus({ kind: "present", ...base, row, away: true });
          return;
        }
        setStatus({ kind: row ? "left" : "outside", ...base, row: row || undefined });
      } catch (e) {
        console.error("attendance check failed", e);
        setStatus({ kind: "error", message: "Couldn't update attendance. Will try again." });
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uid, displayName, loadLocations, loadToday]
  );

  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  }, [check]);

  // Run on open, on coming back to the front, on reconnect, and every few minutes while open.
  useEffect(() => {
    if (!uid || loading || consent !== true) return undefined;
    const run = () => checkRef.current({});
    const first = setTimeout(run, 1200);
    const iv = setInterval(run, TICK_MS);
    const onVis = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", run);
    window.addEventListener("online", run);
    return () => {
      clearTimeout(first);
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
    };
  }, [uid, loading, consent]);

  // Have the status ready on pages that show it even before consent (so "turn on" can show the day so far).
  useEffect(() => {
    if (uid && consent === false) loadToday().catch(() => {});
  }, [uid, consent, loadToday]);

  const enable = useCallback(async () => {
    if (!uid) return false;
    const { error } = await sb.from("attendance_consents").upsert({ user_id: uid, version: CONSENT_VERSION, accepted_at: new Date().toISOString() });
    if (error) {
      toast(error.message);
      return false;
    }
    setConsent(true);
    setTimeout(() => checkRef.current({ manual: true, auto: true }), 200); // triggers the phone's location prompt
    return true;
  }, [uid, toast]);

  const disable = useCallback(async () => {
    if (!uid) return;
    const { error } = await sb.from("attendance_consents").delete().eq("user_id", uid);
    if (error) {
      toast(error.message);
      return;
    }
    setConsent(false);
    setStatus({ kind: "idle" });
    toast("Automatic attendance is off.");
  }, [uid, toast]);

  const value = {
    consent, today, locations, status, busy, isAdmin,
    enable, disable,
    checkNow: () => check({ manual: true }),
    reload: loadToday,
    reloadLocations: () => loadLocations(true),
    permission: permissionState,
  };
  return <AttendanceContext.Provider value={value}>{children}</AttendanceContext.Provider>;
}

export function useAttendance() {
  const ctx = useContext(AttendanceContext);
  if (!ctx) throw new Error("useAttendance must be used within AttendanceProvider");
  return ctx;
}
