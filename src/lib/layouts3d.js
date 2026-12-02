import { PUBLIC_SITE } from "./resale";

// Projects that have an interactive 3D plot map. The map itself lives on the public website
// (one copy, so a fix there shows up in the app and in every shared link). It reads plot
// availability live, so a plot marked Sold or Token Received in the CRM changes colour on it.
export const LAYOUTS_3D = [
  {
    key: "kailash-dham",
    listingId: "eda85989-2f45-451b-902d-14a5046ea3ac",
    name: "Kailash Dham",
    area: "Village Keshyawala, near Muhana Mandi, Ring Road, Sanganer, Jaipur",
    viewer: "/layouts/kailash-dham.html",
  },
  {
    key: "gulab-vihar-3",
    listingId: "e1436121-d3f6-4038-bd09-234002ba6a37",
    name: "Gulab Vihar III",
    area: "Village Peepla Bharatsingh, Tehsil Sanganer, Jaipur",
    viewer: "/layouts/gulab-vihar-3.html",
  },
];

export const layoutByKey = (key) => LAYOUTS_3D.find((l) => l.key === key) || null;
export const layoutByListingId = (id) => LAYOUTS_3D.find((l) => l.listingId === id) || null;

/** The link a client opens (no login, no app). `ref` is the sharing associate's code, so the page shows their name and number. */
export function publicMapUrl(layout, ref, plot) {
  const q = new URLSearchParams();
  if (ref) q.set("a", ref);
  if (plot) q.set("plot", String(plot));
  const qs = q.toString();
  return `${PUBLIC_SITE}/listing/${layout.listingId}/plot-map${qs ? `?${qs}` : ""}`;
}

/** The map as shown inside the app. `share` makes its own Share buttons produce the public client link, not an app link. */
export function viewerSrc(layout, ref) {
  return `${PUBLIC_SITE}${layout.viewer}?embed=1&theme=light&share=${encodeURIComponent(publicMapUrl(layout, ref))}`;
}

export function mapShareText(layout, link, { contactName, contactPhone } = {}) {
  return [
    "PinkCity Properties & Consultants",
    `${layout.name} — see every plot in 3D with its size, area and live availability:`,
    link,
    contactName ? "" : null,
    contactName ? `${contactName}${contactPhone ? ` · ${contactPhone}` : ""}` : null,
  ]
    .filter((x) => x !== null)
    .join("\n");
}
