import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, Lock, Share2, Copy, RotateCcw, Compass as CompassIcon } from "lucide-react";
import { useCompass, DIR_NAMES, DIR_SHORT, dirIndex } from "../hooks/useCompass";
import { useToast } from "../hooks/useToast";

const CREAM = "#FBF6EE";
const RED = "#FF5A7E";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const dms = (v, pos, neg) => {
  const hemi = v >= 0 ? pos : neg;
  const a = Math.abs(v);
  const d = Math.floor(a);
  const m = Math.floor((a - d) * 60);
  const s = Math.round(((a - d) * 60 - m) * 60);
  return `${d}°${m}′${s}″ ${hemi}`;
};

// One quiet location read for the coordinates line. Never blocks the compass; hidden if declined.
function usePlace() {
  const [place, setPlace] = useState(null);
  useEffect(() => {
    if (!("geolocation" in navigator)) return undefined;
    let live = true;
    navigator.geolocation.getCurrentPosition(
      (p) => live && setPlace({ lat: p.coords.latitude, lng: p.coords.longitude, alt: typeof p.coords.altitude === "number" ? p.coords.altitude : null }),
      () => {},
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 },
    );
    return () => { live = false; };
  }, []);
  return place;
}

// Apple-style degree ring (turns under a fixed marker), level bubble in the middle, brass-and-crimson finish.
function Dial({ turn, tilt, level }) {
  const marks = useMemo(() => {
    const out = [];
    for (let a = 0; a < 360; a += 2) {
      if (a % 30 === 0) continue;
      const big = a % 10 === 0;
      out.push(<line key={a} x1="170" y1="20" x2="170" y2={big ? 29 : 26} stroke={`rgba(251,246,238,${big ? 0.8 : 0.42})`} strokeWidth={big ? 1.8 : 1.2} strokeLinecap="round" transform={`rotate(${a} 170 170)`} />);
    }
    for (let a = 0; a < 360; a += 30) out.push(<line key={`b${a}`} x1="170" y1="20" x2="170" y2="36" stroke={CREAM} strokeWidth="4" strokeLinecap="round" transform={`rotate(${a} 170 170)`} />);
    return out;
  }, []);
  const up = (a) => ({ transformBox: "fill-box", transformOrigin: "center", transform: `rotate(${turn - a}deg)` });
  const bx = clamp(tilt.g, -30, 30) * 1.2;
  const by = clamp(tilt.b, -30, 30) * 1.2;
  return (
    <svg viewBox="-12 -26 364 386" className="block w-full overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="cmp-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6DE8D" /><stop offset=".45" stopColor="#C9962A" /><stop offset=".7" stopColor="#F3D777" /><stop offset="1" stopColor="#9C6E12" />
        </linearGradient>
        <radialGradient id="cmp-bub" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="rgba(255,255,255,.28)" /><stop offset="1" stopColor="rgba(255,255,255,.05)" /></radialGradient>
      </defs>
      <circle cx="170" cy="170" r="164" fill="rgba(255,255,255,.035)" />
      <g style={{ transformOrigin: "170px 170px", transform: `rotate(${-turn}deg)` }}>
        {marks}
        {Array.from({ length: 11 }, (_, i) => (i + 1) * 30).map((a) => (
          <g key={a} transform={`rotate(${a} 170 170)`}>
            <text x="170" y="-2" textAnchor="middle" dominantBaseline="central" fontFamily="Inter, sans-serif" fontWeight="400" fontSize="15" fill="rgba(251,246,238,.82)" style={up(a)}>{a}</text>
          </g>
        ))}
        <polygon points="170,-12 161,4 179,4" fill={RED} transform="translate(0,-6)" />
        {[[0, "N"], [90, "E"], [180, "S"], [270, "W"]].map(([a, l]) => (
          <g key={l} transform={`rotate(${a} 170 170)`}>
            <text x="170" y="80" textAnchor="middle" dominantBaseline="central" fontFamily="Fraunces, Georgia, serif" fontWeight="400" fontSize="26" fill={l === "N" ? "#FFB3C6" : CREAM} style={up(a)}>{l}</text>
          </g>
        ))}
      </g>
      <circle cx="170" cy="170" r="120" fill="none" stroke="url(#cmp-gold)" strokeWidth="1.6" opacity=".75" />
      <line x1="170" y1="104" x2="170" y2="236" stroke="rgba(251,246,238,.55)" strokeWidth="1" />
      <line x1="104" y1="170" x2="236" y2="170" stroke="rgba(251,246,238,.55)" strokeWidth="1" />
      <g style={{ transform: `translate(${bx}px, ${by}px)`, transition: "transform 120ms linear" }}>
        <circle cx="170" cy="170" r="42" fill="url(#cmp-bub)" stroke="rgba(251,246,238,.35)" strokeWidth="1" />
        <circle cx="170" cy="170" r="3.5" fill={CREAM} />
      </g>
      <circle cx="170" cy="170" r="46" fill="none" stroke="url(#cmp-gold)" strokeWidth="2.4" style={{ opacity: level ? 1 : 0, transition: "opacity 300ms", filter: "drop-shadow(0 0 8px rgba(243,215,119,.7))" }} />
      <rect x="167.5" y="-4" width="5" height="44" rx="2.5" fill="url(#cmp-gold)" style={{ filter: "drop-shadow(0 3px 5px rgba(0,0,0,.4))" }} />
    </svg>
  );
}

const glass = "border border-white/[0.18] bg-white/[0.09] backdrop-blur-xl";

export default function Compass() {
  const navigate = useNavigate();
  const showToast = useToast();
  const { state, enable, heading, turn, steady, quality, tilt, level } = useCompass();
  const place = usePlace();
  const [locked, setLocked] = useState(null); // { heading, turn, place }
  const [note, setNote] = useState("");

  const shown = locked ? locked.heading : heading;
  const shownTurn = locked ? locked.turn : turn;
  const idx = shown == null ? null : dirIndex(shown);
  const degrees = shown == null ? null : Math.round(shown) % 360;
  const live = state === "active" && heading != null;
  const showDial = state === "starting" || state === "active";

  const chip = !live ? "Waiting for the sensor…"
    : quality === "poor" ? "Jumpy · wave the phone in a figure 8"
    : !level ? "Keep the phone flat…"
    : !steady ? "Move slowly…"
    : "Level · steady · ready";
  const ready = live && level && steady && quality !== "poor";

  const coords = (pl) => (pl ? `${dms(pl.lat, "N", "S")}  ${dms(pl.lng, "E", "W")}` : null);
  const text = locked
    ? [
        `Plot faces ${DIR_NAMES[dirIndex(locked.heading)]} (${Math.round(locked.heading) % 360}°)`,
        note.trim(),
        locked.place ? `Location: ${locked.place.lat.toFixed(5)}, ${locked.place.lng.toFixed(5)}` : "",
        "Phone-compass check on site · PinkCity Real Estate",
      ].filter(Boolean).join("\n")
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied");
    } catch {
      showToast("Couldn't copy. Select the text and copy it instead.");
    }
  }
  function goBack() {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate("/menu");
  }

  return (
    <div
      className="fixed inset-0 z-[70] overflow-y-auto text-[#FBF6EE]"
      style={{ background: "radial-gradient(120% 70% at 50% 24%, #A81D4C 0%, #6E0F31 46%, #2A0613 100%)" }}
    >
      <div className="pointer-events-none absolute -left-16 top-16 h-[510px] w-[510px] rounded-full" style={{ background: "radial-gradient(circle, rgba(246,130,170,.38), rgba(246,130,170,0) 68%)" }} />
      <div className="relative mx-auto flex min-h-full max-w-md flex-col px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))]">
        <div className="relative flex h-[38px] items-center">
          <button onClick={goBack} aria-label="Back" className={`${glass} inline-flex h-[38px] items-center gap-0.5 rounded-full pl-2 pr-3.5 text-[13.5px] font-medium active:opacity-70`}>
            <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={1.9} /> Menu
          </button>
          <span className="pointer-events-none absolute inset-x-0 text-center text-[11.5px] font-semibold uppercase tracking-[0.2em] text-[#F6C9D6]">{locked ? "Reading locked" : "Compass"}</span>
        </div>

        {showDial && (
          <div className="mx-auto mt-4 transition-[width] duration-500 ease-out" style={{ width: locked ? "62%" : "100%", maxWidth: 364 }}>
            <Dial turn={shownTurn} tilt={locked ? { b: 0, g: 0 } : tilt} level={locked ? true : level} />
          </div>
        )}

        {showDial && !locked && (
          <>
            <div className="mt-3 text-center">
              <div className="inline-flex items-baseline justify-center gap-3.5">
                <span className="text-[84px] font-extralight leading-none tracking-[-0.045em] tabular-nums">{degrees == null ? "—" : `${degrees}°`}</span>
                {idx != null && <span className="text-[84px] font-extralight leading-none tracking-[-0.02em]">{DIR_SHORT[idx]}</span>}
              </div>
              <div className="mt-2 h-7 font-display text-[22px] leading-7 text-[#F6C9D6]">{idx == null ? "Finding north…" : DIR_NAMES[idx]}</div>
              {place && (
                <div className="mt-3 text-[16px] font-medium tracking-[0.02em] text-[#FBF6EE]/90 tabular-nums">{coords(place)}</div>
              )}
              {place && place.alt != null && <div className="mt-1.5 text-[14px] text-[#FBF6EE]/60">{Math.round(place.alt)} m elevation</div>}
            </div>

            <div className="mt-5 flex h-[34px] justify-center">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={chip}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className={`${glass} inline-flex items-center gap-2 rounded-full px-4 text-[12.5px] ${ready ? "font-semibold text-[#FBF6EE]" : "font-medium text-[#FBF6EE]/75"}`}
                >
                  <span className={`h-[7px] w-[7px] rounded-full ${ready ? "bg-[#F3D777]" : "bg-[#FBF6EE]/45"}`} />
                  {chip}
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="relative mt-5">
              {ready && (
                <motion.span
                  className="pointer-events-none absolute inset-0 rounded-full border-[3px] border-[#F6C9D6]"
                  initial={{ opacity: 0.6, scaleX: 1, scaleY: 1 }}
                  animate={{ opacity: 0, scaleX: 1.1, scaleY: 1.5 }}
                  transition={{ duration: 1.6, ease: "easeOut", repeat: Infinity }}
                />
              )}
              <button
                disabled={!live}
                onClick={() => setLocked({ heading, turn, place })}
                className="relative inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-full bg-[#FBF6EE] text-[15.5px] font-semibold text-crimson shadow-[0_16px_30px_-14px_rgba(0,0,0,.6)] transition active:scale-[0.99] disabled:opacity-40"
              >
                <Lock className="h-[19px] w-[19px]" /> Lock this reading
              </button>
            </div>
            <p className="mt-4 text-center text-[11.5px] text-[#F6C9D6]/60">Phone-sensor reading, about ±10–15°</p>
          </>
        )}

        {state === "needs-permission" && (
          <div className={`${glass} mt-10 rounded-[28px] p-6 text-center`}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><CompassIcon className="h-7 w-7 text-[#F6C9D6]" /></span>
            <div className="mt-4 text-[16px] font-semibold">Turn on the compass</div>
            <p className="mt-1.5 text-[13px] leading-snug text-[#FBF6EE]/65">Your iPhone will ask to use motion and orientation. It is only used on this screen, to read which way the phone points.</p>
            <button onClick={enable} className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#FBF6EE] text-[15px] font-semibold text-crimson active:scale-[0.99]">Turn on compass</button>
          </div>
        )}

        {state === "denied" && (
          <div className={`${glass} mt-10 rounded-[28px] p-6 text-center`}>
            <div className="text-[16px] font-semibold">Compass is blocked</div>
            <p className="mt-1.5 text-[13px] leading-snug text-[#FBF6EE]/65">Allow Motion &amp; Orientation for this site in your browser or phone settings, then reload this page.</p>
          </div>
        )}

        {state === "unsupported" && (
          <div className={`${glass} mt-10 rounded-[28px] p-6 text-center`}>
            <div className="text-[16px] font-semibold">No compass on this device</div>
            <p className="mt-1.5 text-[13px] leading-snug text-[#FBF6EE]/65">Open the CRM on your phone to use the compass. Laptops and desktops don't have the sensor.</p>
          </div>
        )}

        <AnimatePresence>
          {locked && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.2, 0.7, 0.2, 1] }}
              className="mt-4"
            >
              <div className={`${glass} rounded-[30px] p-5`}>
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#FBF6EE]/50">This plot faces</div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-display text-[36px] leading-[1.1] tracking-[-0.01em]">{DIR_NAMES[dirIndex(locked.heading)]}</span>
                  <span className="text-[18px] font-extralight text-[#F6C9D6]">{Math.round(locked.heading) % 360}°</span>
                </div>
                {locked.place && <div className="mt-1 text-[12.5px] text-[#FBF6EE]/55 tabular-nums">{coords(locked.place)}</div>}
                <div className="mt-3.5 flex gap-1.5" aria-label="Direction">
                  {DIR_SHORT.map((d, i) => (
                    <span key={d} className={`flex h-[30px] flex-1 items-center justify-center rounded-full text-[11.5px] font-semibold ${i === dirIndex(locked.heading) ? "bg-[#FBF6EE] text-crimson" : "border border-white/15 bg-white/[0.07] text-[#FBF6EE]/55"}`}>{d}</span>
                  ))}
                </div>
                <label className="mt-4 block">
                  <span className="sr-only">Note</span>
                  <input
                    className="h-[50px] w-full rounded-2xl border border-white/20 bg-white/10 px-3.5 text-[14px] text-[#FBF6EE] outline-none placeholder:text-[#FBF6EE]/45 focus:border-[#F3D777]/70"
                    placeholder="Note (optional): colony, plot no."
                    value={note}
                    maxLength={80}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <div className="mt-4 flex gap-2.5">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full bg-[#FBF6EE] text-[14.5px] font-semibold text-crimson active:scale-[0.99]"
                  >
                    <Share2 className="h-[18px] w-[18px]" /> Share on WhatsApp
                  </a>
                  <button onClick={copy} aria-label="Copy reading" className={`${glass} flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-full active:scale-[0.97]`}>
                    <Copy className="h-[19px] w-[19px]" />
                  </button>
                </div>
              </div>
              <button onClick={() => { setLocked(null); setNote(""); }} className="mx-auto mt-4 flex min-h-[44px] items-center gap-2 text-[13.5px] font-semibold text-[#F6C9D6]">
                <RotateCcw className="h-[17px] w-[17px]" /> Measure again
              </button>
              <p className="mx-auto mt-1 max-w-[300px] text-center text-[11.5px] leading-snug text-[#F6C9D6]/55">Phone-sensor check, accurate to about 10–15°. Not a certified measurement.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
