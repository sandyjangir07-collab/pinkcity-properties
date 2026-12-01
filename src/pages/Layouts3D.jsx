import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Box, Share2, Link2, Copy, ExternalLink, MessageCircle, ChevronRight } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { Sheet, SheetHeader } from "../components/ui/Sheet";
import { shareOrCopy, waLink } from "../lib/resale";
import { LAYOUTS_3D, layoutByKey, mapShareText, publicMapUrl, viewerSrc } from "../lib/layouts3d";

function Option({ Icon, title, hint, onClick, href }) {
  const cls = "flex min-h-[64px] w-full items-center gap-3.5 rounded-2xl border border-ink/10 bg-white px-4 py-3 text-left no-underline transition active:scale-[0.99]";
  const body = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-50 text-stone-600"><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] font-semibold text-ink">{title}</span>
        <span className="block truncate text-[12px] text-ink/45">{hint}</span>
      </span>
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" onClick={onClick} className={cls}>{body}</a>
  ) : (
    <button onClick={onClick} className={cls}>{body}</button>
  );
}

// Every way to send the map to a client. The link carries the associate's own code, so the page
// the client opens shows THEIR name and number.
function ShareMapSheet({ open, onClose, layout, link, contactName, contactPhone }) {
  const showToast = useToast();
  const text = mapShareText(layout, link, { contactName, contactPhone });

  async function send() {
    const r = await shareOrCopy(text, `${layout.name} — 3D plot map`);
    if (r === "copied") showToast("✓ Copied. Paste it in WhatsApp.");
    if (r === "failed") showToast("Couldn't share. Please try again.");
    if (r !== "cancelled" && r !== "failed") onClose();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      showToast("✓ Link copied.");
    } catch {
      showToast("Couldn't copy the link.");
    }
  }
  return (
    <Sheet open={open} onClose={onClose} maxWidth="max-w-md">
      <SheetHeader title="Share the 3D map" sub={`${layout.name} · clients open it in any browser, nothing to install`} />
      <div className="space-y-2.5">
        <Option Icon={Share2} title="Send link" hint={contactName ? `Shows your name and number (${contactName})` : "Opens the live 3D map"} onClick={send} />
        <Option Icon={MessageCircle} title="Send on WhatsApp" hint="Choose the client's chat" href={waLink("", text)} onClick={onClose} />
        <Option Icon={Copy} title="Copy link" hint={link.replace(/^https?:\/\//, "")} onClick={copy} />
        <Option Icon={ExternalLink} title="Show on this phone, full screen" hint="Opens the client's view without the app around it" href={link} onClick={onClose} />
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-ink/45">
        Tip: open a plot in the map and use its own Share button to send that exact plot. The link opens right on it.
      </p>
    </Sheet>
  );
}

function LayoutViewer({ layout }) {
  const { employee, profile } = useAuth();
  const [shareOpen, setShareOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const frameRef = useRef(null);
  const code = employee?.share_code || "";
  const link = publicMapUrl(layout, code);
  const contactName = employee?.full_name || profile?.full_name || "";
  const contactPhone = employee?.mobile || "";

  // The map asks to fill the whole screen (iPhone has no real full screen for a frame, so the
  // frame is stretched over the app instead). Only the map's own window may ask.
  useEffect(() => {
    function onMsg(e) {
      if (e.source !== frameRef.current?.contentWindow || e.data?.kd !== "fs") return;
      setFull(!!e.data.on);
      e.source.postMessage({ kd: "fs-ack", on: !!e.data.on }, "*");
    }
    function onKey(e) {
      if (e.key === "Escape") {
        setFull(false);
        frameRef.current?.contentWindow?.postMessage({ kd: "fs-exit" }, "*");
      }
    }
    window.addEventListener("message", onMsg);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="px-4 pt-1 pb-2 max-w-6xl mx-auto">
      <div className="flex items-center gap-3 py-2">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[20px] leading-tight text-ink truncate">{layout.name}</h1>
          <p className="text-[12px] text-ink/45 truncate">3D plot map · live availability</p>
        </div>
        <button
          onClick={() => setShareOpen(true)}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-crimson px-5 text-[14px] font-semibold text-white shadow-[0_3px_10px_-3px_rgba(176,31,79,0.55)] transition-transform active:scale-95"
        >
          <Share2 className="h-4 w-4" /> Share
        </button>
      </div>
      <div
        className={full ? "bg-white" : "relative overflow-hidden rounded-2xl border border-ink/10 bg-white"}
        style={full ? { position: "fixed", left: 0, top: 0, width: "100%", height: "100dvh", zIndex: 100 } : { height: "max(420px, calc(100dvh - 268px))" }}
      >
        {!loaded && <div className="absolute inset-0 flex items-center justify-center text-sm text-ink/40">Loading the 3D map…</div>}
        <iframe
          src={viewerSrc(layout, code)}
          title={`${layout.name} 3D plot map`}
          ref={frameRef}
          onLoad={() => setLoaded(true)}
          allow="fullscreen"
          className="relative block h-full w-full"
        />
      </div>
      <ShareMapSheet open={shareOpen} onClose={() => setShareOpen(false)} layout={layout} link={link} contactName={contactName} contactPhone={contactPhone} />
    </div>
  );
}

export default function Layouts3D() {
  const { layoutKey } = useParams();
  if (layoutKey) {
    const layout = layoutByKey(layoutKey);
    return layout ? <LayoutViewer layout={layout} /> : <Navigate to="/layouts" replace />;
  }
  // One project today: go straight to it, so showing a client is a single tap.
  if (LAYOUTS_3D.length === 1) return <Navigate to={`/layouts/${LAYOUTS_3D[0].key}`} replace />;
  return (
    <div className="px-4 pt-3 max-w-2xl mx-auto space-y-3">
      <h1 className="font-display text-[22px] text-ink">3D Layouts</h1>
      {LAYOUTS_3D.map((l) => (
        <Link key={l.key} to={`/layouts/${l.key}`} className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white p-4 no-underline">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-100 text-violet-600"><Box className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink">{l.name}</span>
            <span className="block truncate text-xs text-ink/45">{l.area}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-ink/30" />
        </Link>
      ))}
    </div>
  );
}
