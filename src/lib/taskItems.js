// What needs the user's action right now, from the live counts. Used by the Home
// teaser and the Tasks tab, so both always agree.
export function actionItems(c, isAdmin) {
  if (!c) return [];
  const items = [
    { key: "overdue", n: c.overdue, label: "Overdue follow-ups", hint: "Leads you meant to call back", to: "/today", tone: "red" },
    { key: "followups", n: c.followupsToday, label: "Follow-ups due today", hint: "Calls and WhatsApps for today", to: "/today", tone: "amber" },
    { key: "visits", n: c.visitsToday, label: "Site visits today", hint: "On your calendar for today", to: "/schedule", tone: "teal" },
    { key: "payouts", n: c.payoutsToConfirm, label: "Payouts to confirm", hint: "Tell the admin you received them", to: "/", tone: "emerald" },
  ];
  if (isAdmin) {
    items.push(
      { key: "tokens", n: c.tokensPending, label: "Token reviews", hint: "Waiting for your approval", to: "/tasks#tokens", tone: "violet" },
      { key: "approvals", n: c.profilesPending + c.hierarchyPending, label: "Approvals", hint: "New profiles and hierarchy requests", to: "/approvals", tone: "emerald" },
      { key: "listings", n: c.listingsPending, label: "Listings to approve", hint: "Submitted by the team", to: "/listings", tone: "blue" },
      { key: "requests", n: c.resaleRequests, label: "Resale requests", hint: "Corrections and availability updates", to: "/resale", tone: "teal" },
      { key: "disputes", n: c.payoutDisputes, label: "Payouts reported not received", hint: "An associate says it didn't arrive", to: "/commissions", tone: "red" }
    );
  }
  return items.filter((i) => i.n > 0);
}

// Pink only: urgent items get the deep pink, everything else a soft pink tint.
const URGENT = { bg: "bg-crimson/[0.08]", ring: "border-crimson/25", icon: "bg-crimson text-white", chip: "bg-crimson/15 text-crimson-deep" };
const SOFT = { bg: "bg-white/60", ring: "border-crimson/10", icon: "bg-crimson/10 text-crimson", chip: "bg-crimson/10 text-crimson-deep" };
export const TONE_CLASSES = { red: URGENT, amber: SOFT, teal: SOFT, emerald: SOFT, violet: SOFT, blue: SOFT };
