import { useEffect, useState } from "react";
import { sb } from "../../lib/supabase";
import { useAuth } from "../../hooks/useAuth";
import { formatINR, formatDate } from "../../lib/utils";
import { groupSales, plotLabel, formatGaj, attachPayments, PAYMENT_COLUMNS } from "../../lib/sales";
import PaymentHistory from "./PaymentHistory";
import CommissionBalance from "../commissions/CommissionBalance";

// Home-screen card: every sale an admin has credited to the logged-in
// associate, with the total Gaj and the amount the admin entered for them.
export default function MySalesCard() {
  const { employee, isAdmin } = useAuth();
  const [sales, setSales] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [openKey, setOpenKey] = useState(null);

  useEffect(() => {
    if (!employee?.id) {
      setSales([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await sb
        .from("token_submissions")
        .select("id,sale_group_id,unit_id,buyer_name,associate_name,associate_employee_id,sale_amount,commission_amount,reviewed_at,closed_at,closed_by_name,listing_id,is_manual,manual_township,manual_plot_no,manual_plot_area,colony_units(unit_number,unit_size)")
        .eq("associate_employee_id", employee.id)
        .eq("status", "approved")
        .order("reviewed_at", { ascending: false });
      const list = data || [];
      const ids = [...new Set(list.map((d) => d.listing_id).filter(Boolean))];
      let titles = {};
      if (ids.length) {
        const { data: ls } = await sb.from("listings").select("id,title").in("id", ids);
        titles = Object.fromEntries((ls || []).map((l) => [l.id, l.title]));
      }
      let pays = [];
      if (list.length) {
        const { data: pd } = await sb.from("sale_payments").select(PAYMENT_COLUMNS).in("sale_row_id", list.map((d) => d.id));
        pays = pd || [];
      }
      if (cancelled) return;
      setSales(
        attachPayments(
          groupSales(
            list.map((d) => ({
              ...d,
              township: titles[d.listing_id] || d.manual_township || "",
              plotNo: d.colony_units?.unit_number || d.manual_plot_no || "",
              plotArea: d.colony_units?.unit_size || d.manual_plot_area || "",
            }))
          ),
          pays
        )
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [employee?.id]);

  if (!employee || sales === null) return null;
  if (isAdmin && sales.length === 0) return null;

  const now = new Date();
  const sameMonth = (iso) => {
    if (!iso) return false;
    const d = new Date(iso);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  };
  const totalGaj = sales.reduce((sum, s) => sum + s.totalGaj, 0);
  const totalAmount = sales.reduce((sum, s) => sum + s.commission, 0);
  const totalReceived = sales.reduce((sum, s) => sum + s.received, 0);
  const monthAmount = sales.filter((s) => sameMonth(s.reviewed_at)).reduce((sum, s) => sum + s.commission, 0);
  const visible = showAll ? sales : sales.slice(0, 5);

  const cell = "px-5 pb-4 pt-[18px]";
  const label = "text-[12px] font-medium text-ink/60";
  const big = "num mt-2.5 text-[34px] leading-none text-ink";

  return (
    <div className="mt-7">
      <div className="flex items-center justify-between px-1.5">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-ink/60">My sales</h3>
        {sales.length > 5 && (
          <button onClick={() => setShowAll((v) => !v)} className="min-h-[36px] text-[13px] font-semibold text-crimson">
            {showAll ? "Show less" : `View all ${sales.length}`}
          </button>
        )}
      </div>

      <div className="glass mt-1.5 overflow-hidden rounded-[26px]">
        <div className="grid grid-cols-2 border-b border-ink/[0.08]">
          <div className={`${cell} border-r border-ink/[0.08]`}>
            <div className={label}>Sales</div>
            <div className={big}>{sales.length}</div>
          </div>
          <div className={cell}>
            <div className={label}>Total Gaj</div>
            <div className={big}>{totalGaj.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</div>
          </div>
        </div>
        <CommissionBalance employeeId={employee.id} earned={totalAmount} monthEarned={monthAmount} canConfirm glass />
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <span className="text-[14px] text-ink/60">Received from clients</span>
          <span className="num whitespace-nowrap text-[19px] text-ink">{formatINR(totalReceived)}</span>
        </div>
      </div>

      <div className="mt-3 space-y-2.5">
        {sales.length === 0 && (
          <div className="glass rounded-3xl p-5 text-center text-[13px] text-ink/50">
            No sales yet. Sales your admin records for you will show up here.
          </div>
        )}
        {visible.map((s) => (
          <div key={s.key} className="glass rounded-3xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-medium text-ink">{s.buyer_name || "—"}</span>
                  {s.closed && <span className="shrink-0 rounded-full bg-crimson/10 px-2 py-0.5 text-[10px] font-semibold text-crimson-deep">Closed</span>}
                </div>
                {s.plots.map((p, i) => (
                  <div key={i} className="mt-0.5 text-[12px] text-ink/60">{plotLabel(p)}</div>
                ))}
                <div className="mt-1 text-[11px] text-ink/45">
                  {formatDate(s.reviewed_at)}
                  {s.plots.length > 1 ? ` · ${s.plots.length} plots · ${formatGaj(s.totalGaj)}` : ""}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="num whitespace-nowrap text-[17px] text-crimson">{formatINR(s.commission)}</div>
                <div className="text-[10.5px] text-ink/45">commission</div>
              </div>
            </div>
            <button
              onClick={() => setOpenKey(openKey === s.key ? null : s.key)}
              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-crimson/20 bg-crimson/[0.06] px-3 py-1 text-[11.5px] font-semibold text-crimson-deep"
            >
              {formatINR(s.received)} received{s.paymentCount > 0 ? ` · ${s.paymentCount} payment${s.paymentCount === 1 ? "" : "s"}` : ""}
              <span className="text-crimson/60">{openKey === s.key ? "▴" : "▾"}</span>
            </button>
            {openKey === s.key && <PaymentHistory sale={s} />}
          </div>
        ))}
      </div>
    </div>
  );
}
