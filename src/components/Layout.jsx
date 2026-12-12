import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ExternalLink, ChevronLeft, LogOut, Compass } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { TaskCountsProvider, useTaskCounts } from "../hooks/useTaskCounts";
import NotificationBell from "./NotificationBell";
import { NotificationOpenerProvider } from "./NotificationOpener";
import BottomNav, { TABS } from "./BottomNav";
import CallOutcomeWatcher from "./leads/CallOutcomeWatcher";
import { AttendanceProvider } from "../hooks/useAttendance";
import AttendancePrompt from "./attendance/AttendancePrompt";
import { NAV_LINKS as LINKS } from "../lib/navLinks";
import SaleCelebration from "./motion/SaleCelebration";
import { EXTRA_LABELS, activeTab } from "../lib/menuConfig";

const PUBLIC_SITE_URL = "https://pinkcityproperties.com";

// The four tab pages. Everything else is a page you "go into", so it gets a Back button.
const TAB_ROOTS = ["/", "/leads", "/tasks", "/menu"];

function LayoutInner() {
  const { isAdmin, signOut, profile } = useAuth();
  const { counts } = useTaskCounts();
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;
  const taskCount = counts?.actionTotal || 0;

  // An installed app has no browser Back button, so every page except the four
  // tabs gets one. (The resale detail/edit pages already carry their own back link.)
  const showBack = !TAB_ROOTS.includes(path) && !/^\/resale\/.+/.test(path);
  function goBack() {
    // Go back one step if there is an earlier page inside the app; otherwise Home.
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate("/");
  }

  const current = LINKS.find((l) => (l.end ? path === l.to : path.startsWith(l.to)));
  const pageLabel = current?.label || EXTRA_LABELS[path];
  const active = activeTab(path);

  return (
    <div className="relative isolate min-h-screen overflow-x-clip bg-[#FBF8F9] text-ink font-sans">
      {/* Pink wash with soft light behind the glass surfaces, on every page */}
      <div aria-hidden className="app-wash fixed inset-0 -z-20" />
      <div aria-hidden className="orb orb-a pointer-events-none fixed -left-[70px] top-10 -z-10 h-[270px] w-[270px] rounded-full bg-[#E0507F]/40 blur-[60px]" />
      <div aria-hidden className="orb orb-b pointer-events-none fixed -right-[90px] top-[300px] -z-10 h-[280px] w-[280px] rounded-full bg-crimson/20 blur-[70px]" />
      <div aria-hidden className="orb orb-c pointer-events-none fixed left-2.5 top-[560px] -z-10 h-[240px] w-[240px] rounded-full bg-[#F096B4]/40 blur-[60px]" />

      <header className="sticky top-0 z-40 bg-[#FBF1F5]/70 px-5 pt-3 pb-2 backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <a
            href={PUBLIC_SITE_URL}
            target="_blank"
            rel="noreferrer"
            className="pink-disc flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-1.5 transition-transform active:scale-90"
            aria-label="Go to website"
            title="Go to website"
          >
            <img src="/logo.png" alt="" className="w-full h-full object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
          </a>

          <span className="hidden font-display text-[19px] font-medium tracking-tight text-ink sm:inline">
            PinkCity<span className="text-crimson">.</span>
          </span>

          <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-crimson/10 px-3 text-[12.5px] font-semibold text-crimson-deep">
            {isAdmin ? "Admin" : "Team"}
          </span>

          {/* Larger screens: the same four tabs live in the header */}
          <nav aria-label="Main" className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex">
            {TABS.map(({ id, to, label, Icon }) => {
              const on = active === id;
              return (
                <Link
                  key={id}
                  to={to}
                  aria-current={on ? "page" : undefined}
                  className={`relative inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors ${on ? "bg-crimson/10 text-crimson" : "text-ink/60 hover:bg-ink/[0.05]"}`}
                >
                  <Icon className="h-4 w-4" /> {label}
                  {id === "tasks" && taskCount > 0 && <span className="rounded-full bg-crimson px-1.5 text-[10px] font-bold leading-[16px] text-white">{taskCount > 99 ? "99+" : taskCount}</span>}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
            {path === "/" && (
              <Link to="/compass" aria-label="Compass" className="glass flex h-10 w-10 items-center justify-center rounded-full text-crimson transition-transform active:scale-95">
                <Compass className="h-[21px] w-[21px]" strokeWidth={1.7} />
              </Link>
            )}
            <NotificationBell />
            <a
              href={PUBLIC_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-ink/60 hover:text-crimson transition-colors mx-1"
            >
              View Website
              <ExternalLink className="w-3 h-3" />
            </a>
            <span className="text-sm text-ink/50 hidden xl:block max-w-[140px] truncate">{profile?.full_name || profile?.email}</span>
            <button
              onClick={signOut}
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-2.5 text-[14px] font-medium text-ink/60 transition-colors hover:bg-crimson/[0.08] hover:text-crimson"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>

        {showBack && (
          <div className="flex items-center justify-between px-1 pt-1">
            <button
              onClick={goBack}
              aria-label="Go back"
              className="-ml-1 inline-flex min-h-[44px] items-center gap-0.5 rounded-full pr-4 text-[14.5px] font-semibold text-crimson transition-opacity active:opacity-60"
            >
              <ChevronLeft className="h-5 w-5" /> Back
            </button>
            {pageLabel && <span className="truncate pl-3 text-[13px] font-medium text-ink/45">{pageLabel}</span>}
          </div>
        )}
      </header>

      {/* room for the bottom tab bar on phones */}
      <div className="pb-[calc(100px+env(safe-area-inset-bottom))] md:pb-0">
        <Outlet />
      </div>

      {/* counts every tap on a lead's Call button, wherever it is in the app */}
      <CallOutcomeWatcher />
      <AttendancePrompt />

      <BottomNav pathname={path} taskCount={taskCount} />
      <SaleCelebration />
    </div>
  );
}

export default function Layout() {
  return (
    <TaskCountsProvider>
      <NotificationOpenerProvider>
        <AttendanceProvider>
          <LayoutInner />
        </AttendanceProvider>
      </NotificationOpenerProvider>
    </TaskCountsProvider>
  );
}
