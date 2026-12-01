import { useState } from "react";
import { MapPin } from "lucide-react";
import { Sheet, SheetHeader } from "../ui/Sheet";
import { useAttendance } from "../../hooks/useAttendance";

// What we collect, in plain words, before anyone's location is ever read.
export default function ConsentSheet({ open, onClose }) {
  const { enable } = useAttendance();
  const [working, setWorking] = useState(false);

  async function turnOn() {
    setWorking(true);
    const ok = await enable();
    setWorking(false);
    if (ok) onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} maxWidth="max-w-md">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-crimson/10 text-crimson"><MapPin className="h-6 w-6" /></span>
      <SheetHeader title="Mark attendance automatically" sub="No more Present button. When you are at the office or a site, your attendance is marked for you." />
      <ul className="space-y-2.5 text-[13.5px] leading-relaxed text-ink/70">
        <li><b className="text-ink">When it looks:</b> only while PinkCity is open on your phone, between 5 AM and 11 PM. It does not follow you in the background.</li>
        <li><b className="text-ink">What is saved:</b> the time you arrive and which work location it was, and the time you leave. Your path and where you go afterwards are not saved.</li>
        <li><b className="text-ink">Who sees it:</b> you, and the admin.</li>
        <li><b className="text-ink">Your phone will ask</b> for location permission. Choose “Allow” (on iPhone, “Allow While Using App”) and keep “Precise location” on.</li>
        <li>You can turn this off any time from Attendance.</li>
      </ul>
      <button disabled={working} onClick={turnOn} className="mt-6 min-h-[50px] w-full rounded-full bg-crimson text-[14.5px] font-semibold text-white shadow-[0_3px_16px_rgba(157,29,76,0.28)] disabled:opacity-50">{working ? "Turning on…" : "Turn on automatic attendance"}</button>
      <button onClick={onClose} className="mt-2 w-full min-h-[44px] rounded-full text-[13.5px] font-semibold text-ink/55">Not now</button>
    </Sheet>
  );
}
