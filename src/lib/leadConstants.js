export const STATUS_LABELS = {
  new: "🔵 New",
  contacted: "🟡 Contacted",
  visit_scheduled: "🟠 Visit Sched.",
  visit_done: "🟣 Visit Done",
  negotiating: "🔴 Negotiating",
  closed: "🟢 Closed",
  lost: "⚫ Lost",
};
export const STATUS_TEXT = {
  new: "New",
  contacted: "Contacted",
  visit_scheduled: "Visit Sched.",
  visit_done: "Visit Done",
  negotiating: "Negotiating",
  closed: "Closed",
  lost: "Lost",
};
export const STATUS_DOT = {
  new: "#F4B8CB",
  contacted: "#EC8DAD",
  visit_scheduled: "#DD5F88",
  visit_done: "#C93066",
  negotiating: "#B01F4F",
  closed: "#8E1640",
  lost: "#1a1414",
};
export const SOURCE_LABELS = {
  whatsapp: "WhatsApp",
  visit_form: "Visit Form",
  consultation: "Consultation",
  manual: "Manual",
  referral: "Referral",
  loan_calculator: "Loan Offer",
  resale_public: "Resale Page",
};

export function timeAgo(dateStr) {
  if (!dateStr) return "";
  const ms = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return days + "d ago";
  return Math.floor(days / 30) + "mo ago";
}

export function isStaleLead(lead) {
  return (
    ["contacted", "visit_scheduled", "visit_done", "negotiating"].includes(lead.status) &&
    lead.updated_at &&
    Date.now() - new Date(lead.updated_at).getTime() > 3 * 24 * 60 * 60 * 1000
  );
}

export function waNumberFor(phone) {
  const digits = (phone || "").replace(/\D/g, "");
  return digits.length === 10 ? "91" + digits : digits;
}
