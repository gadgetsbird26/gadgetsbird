import { useMemo } from 'react';
import { BarChart3, Package, TrendingUp, Truck } from 'lucide-react';
import { ResellerOrder } from '../types';
import { formatMoney } from '../lib/media';

interface ProfitAnalyticsCardProps {
  orders: ResellerOrder[];
  currencySymbol: string;
  title?: string;
  lang?: 'bn' | 'en';
  darkMode?: boolean;
}

function getOrderMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object' && ts !== null) {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export function ProfitAnalyticsCard({
  orders,
  currencySymbol,
  title,
  lang = 'bn',
  darkMode = false,
}: ProfitAnalyticsCardProps) {
  const t = (bn: string, en: string) => (lang === 'bn' ? bn : en);

  const stats = useMemo(() => {
    const activeOrders = orders.filter((o) => o.orderStatus !== 'cancelled');
    const totalSales = activeOrders.reduce((s, o) => s + Number(o.resellerUnitPrice || 0), 0);
    const totalPackaging = activeOrders.reduce((s, o) => s + Number(o.packagingCharge || 0), 0);
    const totalDelivery = activeOrders.reduce((s, o) => s + Number(o.deliveryFee || 0), 0);
    const totalProfit = activeOrders.reduce((s, o) => s + Number(o.profitAmount || 0), 0);
    const deliveredProfit = activeOrders
      .filter((o) => o.orderStatus === 'delivered')
      .reduce((s, o) => s + Number(o.profitAmount || 0), 0);

    // Build last 6 months buckets
    const now = new Date();
    const buckets: Array<{
      key: string;
      label: string;
      sales: number;
      packaging: number;
      profit: number;
      count: number;
    }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'short' });
      buckets.push({ key, label, sales: 0, packaging: 0, profit: 0, count: 0 });
    }
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));

    for (const o of activeOrders) {
      const ms = getOrderMs(o.createdAt);
      if (!ms) continue;
      const d = new Date(ms);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const b = bucketMap.get(key);
      if (b) {
        b.sales += Number(o.resellerUnitPrice || 0);
        b.packaging += Number(o.packagingCharge || 0);
        b.profit += Math.max(0, Number(o.profitAmount || 0));
        b.count += 1;
      }
    }

    const maxMetric = Math.max(
      1,
      ...buckets.map((b) => Math.max(b.sales, b.profit, b.packaging))
    );

    return {
      totalSales,
      totalPackaging,
      totalDelivery,
      totalProfit,
      deliveredProfit,
      buckets,
      maxMetric,
      activeCount: activeOrders.length,
    };
  }, [orders, lang]);

  const cardCls = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-[#DDD5F0] text-[#1D1829]';

  return (
    <div className={`border rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 ${cardCls}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-indigo-50 text-[#4F46E5] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold">
              {title || t('প্যাকেজিং খরচ ও নিট লাভের রিপোর্ট', 'Packaging Cost & Net Profit Report')}
            </h3>
            <p className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-[#6E6687]'}`}>
              {t(
                `মোট ${stats.activeCount}টি সক্রিয় অর্ডার (বাতিল বাদে) · গত ৬ মাসের হিসাব`,
                `${stats.activeCount} active orders (excl. cancelled) · Last 6 months`
              )}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
          <TrendingUp className="w-3.5 h-3.5" />
          {t('সম্পন্ন লাভ:', 'Delivered:')}{' '}
          {formatMoney(stats.deliveredProfit, currencySymbol)}
        </span>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: t('মোট বিক্রি', 'Total Sales'),
            value: formatMoney(stats.totalSales, currencySymbol),
            icon: <BarChart3 className="w-3.5 h-3.5 text-[#4F46E5]" />,
            tone: darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-[#FAF8FE] border-[#E5DFF3]',
            valCls: darkMode ? 'text-white' : 'text-[#1D1829]',
          },
          {
            label: t('মোট প্যাকেজিং খরচ', 'Total Packaging'),
            value: formatMoney(stats.totalPackaging, currencySymbol),
            icon: <Package className="w-3.5 h-3.5 text-amber-600" />,
            tone: darkMode ? 'bg-amber-950/30 border-amber-800/50' : 'bg-amber-50/70 border-amber-200',
            valCls: darkMode ? 'text-amber-300' : 'text-amber-800',
          },
          {
            label: t('মোট ডেলিভারি চার্জ', 'Total Delivery'),
            value: formatMoney(stats.totalDelivery, currencySymbol),
            icon: <Truck className="w-3.5 h-3.5 text-sky-600" />,
            tone: darkMode ? 'bg-sky-950/30 border-sky-800/50' : 'bg-sky-50/70 border-sky-200',
            valCls: darkMode ? 'text-sky-300' : 'text-sky-800',
          },
          {
            label: t('সম্ভাব্য নিট লাভ', 'Net Profit'),
            value: formatMoney(stats.totalProfit, currencySymbol),
            icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />,
            tone: darkMode ? 'bg-emerald-950/30 border-emerald-800/50' : 'bg-emerald-50/70 border-emerald-200',
            valCls: darkMode ? 'text-emerald-300' : 'text-emerald-700',
          },
        ].map((kpi) => (
          <div key={kpi.label} className={`rounded-xl border p-3 ${kpi.tone}`}>
            <p className={`text-[11px] flex items-center gap-1.5 font-medium ${darkMode ? 'text-slate-300' : 'text-[#574F6E]'}`}>
              {kpi.icon}
              <span className="truncate">{kpi.label}</span>
            </p>
            <p className={`text-base sm:text-lg font-mono font-extrabold mt-1 ${kpi.valCls}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* 6-Month Bar Chart */}
      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className={`font-semibold ${darkMode ? 'text-slate-300' : 'text-[#574F6E]'}`}>
            {t('মাসিক চার্ট (বিক্রি / লাভ / প্যাকেজিং)', 'Monthly Chart (Sales / Profit / Packaging)')}
          </span>
          <div className="flex items-center gap-3 text-[10px] font-medium">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#4F46E5]" />
              {t('বিক্রি', 'Sales')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              {t('লাভ', 'Profit')}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-400" />
              {t('প্যাকেজিং', 'Pack')}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-32 pt-3 border-t border-dashed border-slate-200/70">
          {stats.buckets.map((b) => {
            const sPct = b.sales > 0 ? Math.max(8, Math.round((b.sales / stats.maxMetric) * 100)) : 2;
            const pPct = b.profit > 0 ? Math.max(8, Math.round((b.profit / stats.maxMetric) * 100)) : 2;
            const pkPct = b.packaging > 0 ? Math.max(8, Math.round((b.packaging / stats.maxMetric) * 100)) : 2;
            return (
              <div
                key={b.key}
                className="flex flex-col items-center gap-1.5 h-full justify-end"
                title={`${b.label}: বিক্রি ${formatMoney(b.sales, currencySymbol)} | লাভ ${formatMoney(b.profit, currencySymbol)} | প্যাকেজিং ${formatMoney(b.packaging, currencySymbol)} (${b.count} অর্ডার)`}
              >
                <div className="flex items-end justify-center gap-1 w-full h-24">
                  <div
                    className="w-2.5 sm:w-3.5 rounded-t bg-[#4F46E5] transition-all"
                    style={{ height: `${sPct}%` }}
                  />
                  <div
                    className="w-2.5 sm:w-3.5 rounded-t bg-emerald-500 transition-all"
                    style={{ height: `${pPct}%` }}
                  />
                  <div
                    className="w-2.5 sm:w-3.5 rounded-t bg-amber-400 transition-all"
                    style={{ height: `${pkPct}%` }}
                  />
                </div>
                <span className={`text-[10px] font-semibold truncate ${darkMode ? 'text-slate-400' : 'text-[#574F6E]'}`}>
                  {b.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
