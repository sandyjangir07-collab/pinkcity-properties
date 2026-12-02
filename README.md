# PinkCity CRM (React/Vite)

Step one of the HTML → React migration: the Employee Management Module, reconstructed
to match the live `employees.html` feature-for-feature, **plus** the Plots & Token
Submission/Review workflow that wasn't ported yet.

This was rebuilt from scratch against the actual Supabase schema, RLS policies and
RPC definitions (not guessed), and the Plots/Token modals were ported line-for-line
from the production logic in `listing.html`, so the UI language, validation, and
approve/reject behavior should match exactly.

## What's here

- **Auth** — Google OAuth + email/password, matching `login.html`. Auto-links an
  employee record created by an admin to your account the first time you log in
  with that email.
- **Team Directory** (admin) — hierarchy-nested list, stat cards (Members, Fully
  Verified, Total Sales), add team member.
- **Self-signup** — `Create Your Profile` → `pending_review` → admin approval queue.
- **Employee Profile** — Identity (photo upload), Commission (₹/Gaj rate, slab
  history, deal-based totals), Compliance (Aadhaar/PAN/Police Verification upload +
  admin review), Personal Info, Employment, Hierarchy (request/approve), Activity.
- **Plots & Tokens** *(new)* — pick a project, see the plot grid (green/yellow/red),
  tap a green plot to submit a token (client + associate name + payment
  screenshot), admin taps a yellow plot to review it (approve with sale amount +
  credited associate, or reject with a reason). Approving flips the plot to Sold
  and feeds the employee's commission totals.
- **Admin: Pending Approvals** — profile approvals + hierarchy requests in one queue.
- **Admin: Commission Slabs** — create/deactivate ₹-per-Gaj slabs.

- **Attendance** *(new)* — automatic, geofenced attendance (`/attendance`, Home card). While the
  app is open it compares the phone's location with the work locations (`office_locations`):
  inside one = present (no button); outside for 10+ minutes after being in = check-out. The
  database trigger re-checks the distance, stamps its own clock and refuses anything outside
  the fence. Admin sees today's board, a monthly report (CSV) and manages the work locations.
  Limits: a web app can only read location while it is open; it can't detect a fake-GPS app.

- **3D Layouts** *(new)* — Menu → Property Inventory → 3D Layouts (also a "3D Map" button on
  Listings and Plots & Tokens). Opens the interactive 3D plot map inside the app and lets an
  associate share it. The map itself is the public website's page (`/layouts/<project>.html`, one
  copy for the app and for clients). Shared links open `pinkcityproperties.com/listing/<id>/plot-map`
  with `?a=<associate share code>`, so the client (no login, no app) sees that associate's name and
  number and the WhatsApp button goes to them; `?plot=N` opens a specific plot. Maps so far: Kailash Dham and Gulab Vihar III (its listing is saved as *pending*, so it stays
  off the public site until you set it active). To add another
  project: add it to `src/lib/layouts3d.js` and to `lib/plotLayouts.js` on the website.
  **Deploy the website first** (the app loads the map from it).

## Not carried over yet

- Employee-specific push notifications (`employee_notifications` table + `send-push`
  wiring) — still only exists in the HTML CRM.
- Document-expiry reminder cron.

## Setup

```bash
npm install
npm run dev
```

`.env` already has the project's Supabase URL and anon key (the anon key is safe to
ship client-side — every table is RLS-protected). Copy `.env.example` instead if you
ever need to point this at a different Supabase project.

## Getting this into GitHub + Vercel (so it doesn't happen again)

```bash
git init
git add .
git commit -m "Reconstruct Employee Management Module + Plots/Token workflow"
git branch -M main
git remote add origin https://github.com/sandyjangir07-collab/pinkcity-crm.git
git push -u origin main
```

Then in the Vercel dashboard: `pinkcity-crm` project → Settings → Git → Connect Git
Repository → pick this repo → confirm `main` as the Production branch. Every push
will auto-deploy from then on.

## Build

```bash
npm run build
```

Outputs to `dist/`. `vercel.json` isn't needed — Vite's default build output works
with Vercel's auto-detected framework preset.
