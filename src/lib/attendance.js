// Helpers for automatic, geofenced attendance.
//
// How it works (and its honest limits): a web app can read the phone's location only
// while it is open. So the check runs when PinkCity is opened or comes back to the
// front, and every few minutes while it stays open. The server (a database trigger)
// then re-checks the distance to the nearest work location, stamps its own clock, and
// refuses anything outside the fence. It cannot detect a faked GPS app.

export const MIN_ACCURACY_M = 120; // ignore fixes less precise than this
export const TICK_MS = 3 * 60 * 1000; // re-check while the app stays open
export const EXIT_DWELL_MS = 10 * 60 * 1000; // must be outside this long before we record "left"
export const EXIT_STALE_MS = 40 * 60 * 1000; // older "first seen outside" markers are discarded
export const CONSENT_VERSION = 1;

/** Today's date in India, as YYYY-MM-DD (the attendance table is keyed by it). */
export function istDate(d = new Date()) {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

/** Auto marking only runs between 5 AM and 11 PM India time. */
export function withinHours(d = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(d));
  return h >= 5 && h < 23;
}

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** The work location you are inside, or else the closest one (with `dist` in metres and `inside`). */
export function nearestLocation(locations, lat, lng) {
  const withDist = (locations || []).map((l) => {
    const dist = haversine(lat, lng, l.lat, l.lng);
    return { ...l, dist, inside: dist <= l.radius_meters };
  });
  withDist.sort((a, b) => a.dist - a.radius_meters - (b.dist - b.radius_meters));
  return withDist[0] || null;
}

/** Promise wrapper around the browser's location call. Rejects with {code: 1|2|3|"unsupported"}. */
export function getPosition({ timeout = 20000, maximumAge = 20000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject({ code: "unsupported" });
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout, maximumAge });
  });
}

export async function permissionState() {
  try {
    if (!navigator.permissions?.query) return "unknown";
    const r = await navigator.permissions.query({ name: "geolocation" });
    return r.state; // granted | prompt | denied
  } catch {
    return "unknown";
  }
}

export function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
}

export function fmtDay(dateStr) {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

export function fmtHours(h) {
  if (h === null || h === undefined || h === "") return "—";
  const total = Math.round(Number(h) * 60);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return hh ? `${hh} h ${mm} m` : `${mm} m`;
}

export function fmtDistance(m) {
  if (m === null || m === undefined) return "";
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Plain-language reason for a location error. */
export function locationErrorText(code) {
  if (code === 1) return "Location is turned off for PinkCity. Turn it on in your phone's browser settings to mark attendance.";
  if (code === 2) return "Couldn't work out your location. Check that GPS is on.";
  if (code === 3) return "Getting your location took too long. Try again near a window or outdoors.";
  if (code === "unsupported") return "This browser can't share location.";
  return "Couldn't read your location.";
}

export function toCsv(rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(",")).join("\n");
}
