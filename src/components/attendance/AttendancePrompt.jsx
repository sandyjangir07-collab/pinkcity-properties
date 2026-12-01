import { useEffect, useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { useAttendance } from "../../hooks/useAttendance";
import { istDate } from "../../lib/attendance";
import ConsentSheet from "./ConsentSheet";

const KEY = "pc_att_prompt_dismissed";

// Asks once per day (until they say yes) when a registered team member hasn't turned it on.
export default function AttendancePrompt() {
  const { isAdmin, employee } = useAuth();
  const { consent } = useAttendance();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (consent !== false || isAdmin || !employee || employee.profile_status === "pending_review") return undefined;
    let dismissed = null;
    try {
      dismissed = localStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    if (dismissed === istDate()) return undefined;
    const t = setTimeout(() => setOpen(true), 1500);
    return () => clearTimeout(t);
  }, [consent, isAdmin, employee]);

  function close() {
    setOpen(false);
    try {
      localStorage.setItem(KEY, istDate());
    } catch {
      /* ignore */
    }
  }
  return <ConsentSheet open={open} onClose={close} />;
}
