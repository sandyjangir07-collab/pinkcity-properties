import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Home as HomeIcon, Phone, ListChecks, LayoutGrid } from "lucide-react";
import { activeTab } from "../lib/menuConfig";

export const TABS = [
  { id: "home", to: "/", label: "Home", Icon: HomeIcon },
  { id: "leads", to: "/leads", label: "Leads", Icon: Phone },
  { id: "tasks", to: "/tasks", label: "Tasks", Icon: ListChecks },
  { id: "menu", to: "/menu", label: "Menu", Icon: LayoutGrid },
];

const badgeText = (n) => (n > 99 ? "99+" : String(n));

// Four tabs, always one tap away. On phones this floats at the bottom as a frosted
// pill; on larger screens the same tabs appear in the header (see Layout).
export default function BottomNav({ pathname, taskCount }) {
  const active = activeTab(pathname);
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-[18px] pb-[calc(12px+env(safe-area-inset-bottom))] md:hidden">
      <div className="glass-nav pointer-events-auto mx-auto flex max-w-md gap-0.5 rounded-[33px] p-2">
        {TABS.map(({ id, to, label, Icon }) => {
          const on = active === id;
          return (
            <Link
              key={id}
              to={to}
              aria-current={on ? "page" : undefined}
              className={`relative flex h-[50px] flex-1 flex-col items-center justify-center gap-[3px] rounded-full transition-all active:scale-95 ${on ? "text-crimson" : "text-ink/[0.58]"}`}
            >
              {on && (
                <motion.span
                  layoutId="tab-pill"
                  aria-hidden
                  className="absolute inset-0 rounded-full bg-crimson/10"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2 : 1.7} />
                {id === "tasks" && taskCount > 0 && (
                  <span className="absolute -right-3 -top-1.5 min-w-[19px] rounded-full bg-crimson px-1 text-center text-[10.5px] font-semibold leading-[15px] text-white ring-2 ring-white">{badgeText(taskCount)}</span>
                )}
              </span>
              <span className={`relative text-[10.5px] leading-none ${on ? "font-semibold" : "font-medium"}`}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
