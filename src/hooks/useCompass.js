import { useCallback, useEffect, useRef, useState } from "react";

export const DIR_NAMES = ["North", "North-East", "East", "South-East", "South", "South-West", "West", "North-West"];
export const DIR_SHORT = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const dirIndex = (deg) => Math.round((((deg % 360) + 360) % 360) / 45) % 8;

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// Which way the phone points, from the orientation angles (alpha is measured from north).
// A flat phone points with its top edge; an upright phone points with its back (the camera side).
// Use whichever of the two has the stronger horizontal component, so it works at any tilt.
export function headingFromEuler(alpha, beta, gamma) {
  const a = rad(alpha), b = rad(beta), g = rad(gamma);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  const topE = -sa * cb, topN = ca * cb;
  const backE = -(ca * sg + sa * sb * cg), backN = -(sa * sg - ca * sb * cg);
  const useTop = Math.hypot(topE, topN) >= Math.hypot(backE, backN);
  const e = useTop ? topE : backE, n = useTop ? topN : backN;
  if (Math.hypot(e, n) < 0.05) return null;
  return (deg(Math.atan2(e, n)) + 360) % 360;
}

// Live compass from the phone's sensors.
// state: "starting" | "needs-permission" | "active" | "denied" | "unsupported"
export function useCompass() {
  const [state, setState] = useState("starting");
  const [view, setView] = useState({ heading: null, turn: 0, steady: false, quality: null, tilt: { b: 0, g: 0 }, level: false });
  const cleanup = useRef(() => {});
  const s = useRef({ sx: 0, sy: 0, init: false, turn: 0, last: null, samples: [], acc: null, raf: 0, got: false });

  const onHeading = useCallback((h, accuracy, beta, gamma) => {
    const st = s.current;
    st.got = true;
    st.acc = accuracy ?? null;
    if (typeof beta === "number" && typeof gamma === "number") st.tilt = { b: beta, g: gamma };
    const now = performance.now();
    // smooth on the circle so 359° → 1° never swings the long way round
    const x = Math.cos(rad(h)), y = Math.sin(rad(h));
    if (!st.init) { st.sx = x; st.sy = y; st.init = true; }
    else { st.sx += (x - st.sx) * 0.22; st.sy += (y - st.sy) * 0.22; }
    const smooth = (deg(Math.atan2(st.sy, st.sx)) + 360) % 360;
    // unwrap so the dial turns by the shortest way
    if (st.last == null) st.turn = smooth;
    else { let d = smooth - (st.last % 360); if (d > 180) d -= 360; if (d < -180) d += 360; st.turn += d; }
    st.last = smooth;
    // steadiness: spread of the raw readings over the last 1.5 s
    st.samples.push({ t: now, x, y });
    while (st.samples.length && now - st.samples[0].t > 1500) st.samples.shift();
    let steady = false, spread = null;
    if (st.samples.length >= 12) {
      const mx = st.samples.reduce((a, p) => a + p.x, 0) / st.samples.length;
      const my = st.samples.reduce((a, p) => a + p.y, 0) / st.samples.length;
      const R = Math.min(1, Math.hypot(mx, my));
      spread = R > 0.9999 ? 0 : deg(Math.sqrt(-2 * Math.log(R)));
      steady = spread < 2.5;
    }
    let quality = null;
    if (spread != null) {
      quality = spread < 3 ? "good" : spread < 7 ? "fair" : "poor";
      if (accuracy != null && accuracy >= 0) {
        if (accuracy > 25) quality = "poor";
        else if (accuracy > 15 && quality === "good") quality = "fair";
      }
    }
    if (!st.raf) {
      st.raf = requestAnimationFrame(() => {
        st.raf = 0;
        const t = st.tilt || { b: 0, g: 0 };
        setView({ heading: st.last, turn: st.turn, steady, quality, tilt: t, level: Math.abs(t.b) < 10 && Math.abs(t.g) < 10 });
      });
    }
  }, []);

  const attach = useCallback(() => {
    cleanup.current();
    const handlers = [];
    const add = (name, fn) => { window.addEventListener(name, fn, true); handlers.push([name, fn]); };
    if ("ondeviceorientationabsolute" in window) {
      add("deviceorientationabsolute", (e) => {
        if (e.alpha == null || e.beta == null || e.gamma == null) return;
        const h = headingFromEuler(e.alpha, e.beta, e.gamma);
        if (h != null) onHeading(h, null, e.beta, e.gamma);
      });
    } else {
      add("deviceorientation", (e) => {
        if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
          onHeading(e.webkitCompassHeading, e.webkitCompassAccuracy, e.beta, e.gamma);
        } else if (e.absolute && e.alpha != null && e.beta != null && e.gamma != null) {
          const h = headingFromEuler(e.alpha, e.beta, e.gamma);
          if (h != null) onHeading(h, null, e.beta, e.gamma);
        }
      });
    }
    setState("active");
    // no readings at all after a moment: this device has no compass (a laptop, say)
    const t = setTimeout(() => { if (!s.current.got) setState("unsupported"); }, 2500);
    cleanup.current = () => { clearTimeout(t); handlers.forEach(([n, f]) => window.removeEventListener(n, f, true)); };
  }, [onHeading]);

  // iPhones ask for permission, and only from a tap
  const enable = useCallback(async () => {
    try {
      const res = await window.DeviceOrientationEvent.requestPermission();
      if (res === "granted") attach(); else setState("denied");
    } catch {
      setState("denied");
    }
  }, [attach]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.DeviceOrientationEvent === "undefined") { setState("unsupported"); return undefined; }
    if (typeof window.DeviceOrientationEvent.requestPermission === "function") setState("needs-permission");
    else attach();
    return () => { cleanup.current(); if (s.current.raf) cancelAnimationFrame(s.current.raf); };
  }, [attach]);

  return { state, enable, ...view };
}
