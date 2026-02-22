import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Building,
  Printer,
  TrendingUp,
  DollarSign,
  ShoppingCart,
  Package,
  Calendar,
  FileText,
  BarChart3,
  Landmark,
  ArrowUpRight,
  ArrowDownRight,
  Receipt,
  Store,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Scale,
  Eye,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const COLORS = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#e11d48', '#0891b2', '#ca8a04', '#4f46e5', '#059669', '#dc2626'];

const fmt = (n: number) => {
  const val = Number(n);
  if (isNaN(val) || !isFinite(val)) return '0';
  return Math.round(val).toLocaleString('en-US');
};

const getPresetDates = (preset: string): { from: string; to: string } => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const toISO = (dt: Date) => dt.toISOString().split('T')[0];

  switch (preset) {
    case 'today': {
      const t = toISO(now);
      return { from: t, to: t };
    }
    case 'week': {
      const start = new Date(y, m, d - now.getDay());
      return { from: toISO(start), to: toISO(now) };
    }
    case 'month': {
      return { from: toISO(new Date(y, m, 1)), to: toISO(now) };
    }
    case 'quarter': {
      const qStart = new Date(y, Math.floor(m / 3) * 3, 1);
      return { from: toISO(qStart), to: toISO(now) };
    }
    case 'half': {
      const hStart = new Date(y, m < 6 ? 0 : 6, 1);
      return { from: toISO(hStart), to: toISO(now) };
    }
    case 'year': {
      return { from: toISO(new Date(y, 0, 1)), to: toISO(new Date(y, 11, 31)) };
    }
    default:
      return { from: '', to: '' };
  }
};

const TABS = [
  { id: 'summary', label: 'الملخص المالي', icon: 'FileText' },
  { id: 'charts', label: 'الرسوم البيانية', icon: 'BarChart3' },
  { id: 'monthly', label: 'التفاصيل الشهرية', icon: 'Calendar' },
  { id: 'accounting', label: 'الملخص المحاسبي', icon: 'Receipt' },
  { id: 'deficit', label: 'تقرير العجز', icon: 'Scale' },
];

const TAB_ICONS: Record<string, any> = {
  FileText, BarChart3, Calendar, Receipt, Scale,
};

export default function BranchReports() {
  const currentYear = new Date().getFullYear();
  const [periodPreset, setPeriodPreset] = useState<string>('year');
  const [fromDate, setFromDate] = useState<string>(() => getPresetDates('year').from);
  const [toDate, setToDate] = useState<string>(() => getPresetDates('year').to);
  const [activeTab, setActiveTab] = useState<string>('summary');

  const handlePresetChange = (val: string) => {
    setPeriodPreset(val);
    if (val !== 'custom') {
      const { from, to } = getPresetDates(val);
      setFromDate(from);
      setToDate(to);
    }
  };

  const queryParams = `from=${fromDate}&to=${toDate}`;

  const { data, isLoading } = useQuery<any>({
    queryKey: ['/api/branches/all/consolidated-report', fromDate, toDate],
    queryFn: async () => {
      const res = await fetch(`/api/branches/all/consolidated-report?${queryParams}`);
      return res.json();
    },
    enabled: !!fromDate && !!toDate,
  });

  const { data: deficitData, isLoading: deficitLoading } = useQuery<any>({
    queryKey: ['/api/branches/all/deficit-report', fromDate, toDate],
    queryFn: async () => {
      const res = await fetch(`/api/branches/all/deficit-report?${queryParams}`);
      return res.json();
    },
    enabled: !!fromDate && !!toDate,
  });

  const [expandedBranch, setExpandedBranch] = useState<number | null>(null);

  const branches = data?.branches || [];
  const totals = data?.grandTotals || {};
  const deficitBranches = deficitData?.branches || [];
  const deficitTotals = deficitData?.grandTotals || {};

  const chartData = useMemo(() => {
    if (!branches.length) return [];
    return MONTHS_AR.map((month, i) => {
      const entry: any = { month };
      branches.forEach((b: any) => {
        entry[b.name] = b.monthlySales[i] || 0;
      });
      return entry;
    });
  }, [branches]);

  const branchComparisonData = useMemo(() => {
    return branches.map((b: any) => ({
      name: b.name,
      المبيعات: b.totalSales,
      المشتريات: b.totalPurchases,
      المصروفات: b.totalExpenses,
    }));
  }, [branches]);

  const pieData = useMemo(() => {
    return branches.map((b: any, i: number) => ({
      name: b.name,
      value: b.totalSales,
      fill: COLORS[i % COLORS.length],
    }));
  }, [branches]);

  const printReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const branchRows = branches.map((b: any) => `
      <tr>
        <td style="font-weight:bold;background:#f8f9fa;">${b.name}</td>
        <td>${fmt(b.totalSales)}</td>
        <td>${fmt(b.totalPurchases)}</td>
        <td>${fmt(b.totalExpenses)}</td>
        <td>${fmt(b.grossIncome)}</td>
        <td>${fmt(b.netIncome)}</td>
        <td>${fmt(b.totalInventoryCost)}</td>
        <td>${fmt(b.totalInventoryValue)}</td>
        <td>${fmt(b.zakatAmount)}</td>
      </tr>
    `).join('');

    const monthlyRows = MONTHS_AR.map((m, i) => {
      const cols = branches.map((b: any) => `<td>${fmt(b.monthlySales[i])}</td>`).join('');
      const total = branches.reduce((s: number, b: any) => s + (b.monthlySales[i] || 0), 0);
      return `<tr><td style="font-weight:bold;">${m}</td>${cols}<td style="font-weight:bold;background:#f0f0f0;">${fmt(total)}</td></tr>`;
    }).join('');

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>التقرير الموحد للفروع - من ${fromDate} إلى ${toDate}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Arial', 'Tahoma', sans-serif; margin: 0; color: #000; font-size: 11px; }
            .header { text-align: center; border-bottom: 3px double #000; padding: 10px 0; margin-bottom: 15px; }
            .header h1 { margin: 0 0 5px 0; font-size: 20px; }
            .header h2 { margin: 0; font-size: 14px; color: #333; font-weight: normal; }
            table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10px; }
            th, td { border: 1px solid #000; padding: 5px 8px; text-align: center; }
            th { background: #1a1a2e; color: #fff; font-weight: bold; }
            .section-title { font-size: 14px; font-weight: bold; margin: 15px 0 8px 0; border-right: 4px solid #1a1a2e; padding-right: 10px; }
            .totals-row td { background: #e8e8e8; font-weight: bold; }
            .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
            .summary-card { border: 2px solid #000; padding: 8px; text-align: center; }
            .summary-card .label { font-size: 9px; color: #333; }
            .summary-card .value { font-size: 16px; font-weight: bold; }
            .footer { text-align: center; margin-top: 15px; padding-top: 8px; border-top: 2px solid #000; font-size: 9px; color: #666; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>التقرير المالي الموحد لجميع الفروع</h1>
            <h2>الفترة: من ${new Date(fromDate).toLocaleDateString('en-GB')} إلى ${new Date(toDate).toLocaleDateString('en-GB')}</h2>
          </div>

          <div class="summary-grid">
            <div class="summary-card"><div class="label">إجمالي المبيعات</div><div class="value">${fmt(totals.totalSales)} ر.س</div></div>
            <div class="summary-card"><div class="label">إجمالي المشتريات</div><div class="value">${fmt(totals.totalPurchases)} ر.س</div></div>
            <div class="summary-card"><div class="label">صافي الدخل</div><div class="value">${fmt(totals.netIncome)} ر.س</div></div>
            <div class="summary-card"><div class="label">إجمالي الزكاة</div><div class="value">${fmt(totals.zakatAmount)} ر.س</div></div>
          </div>

          <div class="section-title">الملخص المالي التفصيلي لكل فرع</div>
          <table>
            <thead>
              <tr>
                <th>الفرع</th>
                <th>إجمالي المبيعات</th>
                <th>إجمالي المشتريات</th>
                <th>المصروفات</th>
                <th>إجمالي الدخل</th>
                <th>صافي الدخل</th>
                <th>تكلفة المخزون</th>
                <th>قيمة المخزون</th>
                <th>الزكاة المستحقة</th>
              </tr>
            </thead>
            <tbody>
              ${branchRows}
              <tr class="totals-row">
                <td>الإجمالي</td>
                <td>${fmt(totals.totalSales)}</td>
                <td>${fmt(totals.totalPurchases)}</td>
                <td>${fmt(totals.totalExpenses)}</td>
                <td>${fmt(totals.grossIncome)}</td>
                <td>${fmt(totals.netIncome)}</td>
                <td>${fmt(totals.totalInventoryCost)}</td>
                <td>${fmt(totals.totalInventoryValue)}</td>
                <td>${fmt(totals.zakatAmount)}</td>
              </tr>
            </tbody>
          </table>

          <div class="section-title">المبيعات الشهرية لكل فرع</div>
          <table>
            <thead>
              <tr>
                <th>الشهر</th>
                ${branches.map((b: any) => `<th>${b.name}</th>`).join('')}
                <th>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              ${monthlyRows}
            </tbody>
          </table>

          <div class="footer">
            تاريخ إصدار التقرير: ${new Date().toLocaleDateString('en-GB')} - ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 500);
  };

  const printDeficitReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const deficitRows = deficitBranches.map((b: any, idx: number) => `
      <tr>
        <td style="font-weight:bold;background:#f8f9fa;">${idx + 1}</td>
        <td style="font-weight:bold;">${b.name}</td>
        <td style="color:green;">${fmt(b.totalSales)}</td>
        <td style="color:red;">${fmt(b.totalExpenses)}</td>
        <td style="color:purple;">${fmt(b.totalReceipts)}</td>
        <td style="color:blue;font-weight:bold;">${fmt(b.totalDeducted || (b.totalExpenses + b.totalReceipts))}</td>
        <td style="font-weight:bold;color:${b.deficit > 0 ? 'red' : b.deficit < 0 ? 'green' : 'blue'};background:${b.deficit > 0 ? '#fff0f0' : b.deficit < 0 ? '#f0fff0' : '#f0f0ff'};">
          ${b.deficit === 0 ? '0' : (b.deficit > 0 ? '-' : '+') + fmt(Math.abs(b.deficit))}
        </td>
        <td style="font-weight:bold;color:${b.deficit > 0 ? 'red' : b.deficit < 0 ? 'green' : 'blue'};">
          ${b.deficitStatus}
        </td>
      </tr>
      ${b.expensesByCategory.length > 0 ? `
        <tr><td colspan="8" style="background:#fef2f2;padding:5px;">
          <strong>تفاصيل المصاريف:</strong>
          ${b.expensesByCategory.map((c: any) => `${c.category}: ${fmt(c.total)} ر.س`).join(' | ')}
        </td></tr>
      ` : ''}
    `).join('');

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>تقرير العجز المالي - من ${fromDate} إلى ${toDate}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: 'Arial', 'Tahoma', sans-serif; margin: 0; color: #000; font-size: 11px; }
            .header { text-align: center; border-bottom: 3px double #000; padding: 10px 0; margin-bottom: 15px; }
            .header h1 { margin: 0 0 5px 0; font-size: 20px; }
            .header h2 { margin: 0; font-size: 14px; color: #333; font-weight: normal; }
            table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 10px; }
            th, td { border: 1px solid #000; padding: 5px 8px; text-align: center; }
            th { background: #1a1a2e; color: #fff; font-weight: bold; }
            .totals-row td { background: #e8e8e8; font-weight: bold; }
            .summary-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 10px 0; }
            .summary-card { border: 2px solid #000; padding: 8px; text-align: center; }
            .summary-card .label { font-size: 9px; color: #333; }
            .summary-card .value { font-size: 16px; font-weight: bold; }
            .formula { text-align: center; margin: 15px 0; font-size: 13px; padding: 10px; border: 2px dashed #333; background: #f9f9f9; }
            .footer { text-align: center; margin-top: 15px; padding-top: 8px; border-top: 2px solid #000; font-size: 9px; color: #666; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>تقرير العجز المالي للفروع</h1>
            <h2>الفترة: من ${new Date(fromDate).toLocaleDateString('en-GB')} إلى ${new Date(toDate).toLocaleDateString('en-GB')}</h2>
          </div>

          <div class="formula">
            <strong>معادلة العجز:</strong> المبيعات - (المصاريف اليومية + سندات قبض المبيعات) = العجز / الفائض
            <br><small>إذا الناتج = 0 فالفرع متوازن | إذا موجب = عجز | إذا سالب = فائض</small>
          </div>

          <div class="summary-grid">
            <div class="summary-card"><div class="label">إجمالي المبيعات</div><div class="value" style="color:green;">${fmt(deficitTotals.totalSales)} ر.س</div></div>
            <div class="summary-card"><div class="label">المصاريف اليومية</div><div class="value" style="color:red;">${fmt(deficitTotals.totalExpenses)} ر.س</div></div>
            <div class="summary-card"><div class="label">سندات قبض المبيعات</div><div class="value" style="color:purple;">${fmt(deficitTotals.totalReceipts)} ر.س</div></div>
            <div class="summary-card"><div class="label">إجمالي المخصوم (مصاريف + سندات)</div><div class="value" style="color:blue;">${fmt(deficitTotals.totalDeducted || (deficitTotals.totalExpenses + deficitTotals.totalReceipts))} ر.س</div></div>
            <div class="summary-card" style="border-color:${deficitTotals.totalDeficit > 0 ? 'red' : deficitTotals.totalDeficit < 0 ? 'green' : 'blue'};"><div class="label">${deficitTotals.totalDeficit > 0 ? 'إجمالي العجز' : deficitTotals.totalDeficit < 0 ? 'إجمالي الفائض' : 'متوازن'}</div><div class="value" style="color:${deficitTotals.totalDeficit > 0 ? 'red' : deficitTotals.totalDeficit < 0 ? 'green' : 'blue'};">${deficitTotals.totalDeficit === 0 ? '0' : fmt(Math.abs(deficitTotals.totalDeficit))} ر.س</div></div>
          </div>

          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>الفرع</th>
                <th>المبيعات</th>
                <th>المصاريف اليومية</th>
                <th>سندات قبض المبيعات</th>
                <th>إجمالي المخصوم</th>
                <th>العجز / الفائض</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              ${deficitRows}
              <tr class="totals-row">
                <td colspan="2">الإجمالي</td>
                <td>${fmt(deficitTotals.totalSales)}</td>
                <td>${fmt(deficitTotals.totalExpenses)}</td>
                <td>${fmt(deficitTotals.totalReceipts)}</td>
                <td>${fmt(deficitTotals.totalDeducted || (deficitTotals.totalExpenses + deficitTotals.totalReceipts))}</td>
                <td style="color:${deficitTotals.totalDeficit > 0 ? 'red' : deficitTotals.totalDeficit < 0 ? 'green' : 'blue'};">${deficitTotals.totalDeficit === 0 ? '0' : fmt(Math.abs(deficitTotals.totalDeficit))}</td>
                <td>${deficitTotals.totalDeficit > 0 ? 'عجز إجمالي' : deficitTotals.totalDeficit < 0 ? 'فائض إجمالي' : 'متوازن'}</td>
              </tr>
            </tbody>
          </table>

          <div class="footer">
            تاريخ إصدار التقرير: ${new Date().toLocaleDateString('en-GB')} - ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => printWindow.print(), 500);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]" dir="rtl">
        <div className="text-center space-y-4">
          <div className="animate-spin w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full mx-auto" />
          <p className="text-gray-500 text-lg">جاري تحميل التقرير الموحد...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto space-y-6" dir="rtl">
      {/* Header */}
      <div className="bg-gradient-to-l from-slate-900 via-blue-900 to-slate-900 rounded-xl p-5 text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="bg-white/10 backdrop-blur-sm p-2.5 rounded-xl">
              <BarChart3 className="h-7 w-7 text-blue-300" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold">التقرير الموحد لجميع الفروع</h1>
              <p className="text-blue-200 text-sm">تحليل مالي شامل ومقارنة أداء الفروع</p>
            </div>
          </div>
          <Button onClick={printReport} variant="outline" size="sm" className="bg-white/10 border-white/20 text-white hover:bg-white/20">
            <Printer className="h-4 w-4 ml-2" />
            طباعة التقرير
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'today', label: 'اليوم' },
              { value: 'week', label: 'الأسبوع' },
              { value: 'month', label: 'الشهر' },
              { value: 'quarter', label: 'ربع سنوي' },
              { value: 'half', label: 'نصف سنوي' },
              { value: 'year', label: 'سنوي' },
              { value: 'custom', label: 'مخصص' },
            ].map(p => (
              <button
                key={p.value}
                onClick={() => handlePresetChange(p.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  periodPreset === p.value
                    ? 'bg-blue-500 text-white shadow-lg'
                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-blue-200">من</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setPeriodPreset('custom'); }}
                className="bg-white/10 border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white [color-scheme:dark]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label className="text-xs text-blue-200">إلى</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => { setToDate(e.target.value); setPeriodPreset('custom'); }}
                className="bg-white/10 border border-white/20 rounded-lg px-2.5 py-1.5 text-xs text-white [color-scheme:dark]"
              />
            </div>
          </div>
        </div>
      </div>

      {branches.length === 0 ? (
        <Card className="p-12">
          <div className="text-center text-gray-500 space-y-3">
            <Building className="h-16 w-16 mx-auto text-gray-300" />
            <h3 className="text-xl font-semibold">لا توجد فروع</h3>
            <p>قم بإضافة فروع أولاً لعرض التقرير الموحد</p>
          </div>
        </Card>
      ) : (
        <>
          {/* Quick Navigation Tabs */}
          <div className="bg-white rounded-xl shadow-sm border p-1.5 flex flex-wrap gap-1">
            {TABS.map(tab => {
              const Icon = TAB_ICONS[tab.icon];
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? 'bg-slate-800 text-white shadow-md'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                  {tab.id === 'deficit' && deficitTotals.totalDeficit > 0 && (
                    <span className="bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full mr-1">{deficitTotals.branchesWithDeficit}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Grand Totals Cards - Always visible */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-blue-600 font-medium">عدد الفروع</p>
                    <p className="text-2xl font-bold text-blue-800">{branches.length}</p>
                  </div>
                  <div className="bg-blue-500/10 p-2.5 rounded-lg">
                    <Store className="h-5 w-5 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-green-600 font-medium">إجمالي المبيعات</p>
                    <p className="text-xl font-bold text-green-800">{fmt(totals.totalSales)}</p>
                    <p className="text-xs text-green-500">ر.س</p>
                  </div>
                  <div className="bg-green-500/10 p-2.5 rounded-lg">
                    <DollarSign className="h-5 w-5 text-green-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-orange-600 font-medium">إجمالي المشتريات</p>
                    <p className="text-xl font-bold text-orange-800">{fmt(totals.totalPurchases)}</p>
                    <p className="text-xs text-orange-500">ر.س</p>
                  </div>
                  <div className="bg-orange-500/10 p-2.5 rounded-lg">
                    <ShoppingCart className="h-5 w-5 text-orange-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-purple-600 font-medium">قيمة المخزون</p>
                    <p className="text-xl font-bold text-purple-800">{fmt(totals.totalInventoryValue)}</p>
                    <p className="text-xs text-purple-500">ر.س</p>
                  </div>
                  <div className="bg-purple-500/10 p-2.5 rounded-lg">
                    <Package className="h-5 w-5 text-purple-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-amber-50 to-amber-100 border-amber-200">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-amber-600 font-medium">الزكاة المستحقة</p>
                    <p className="text-xl font-bold text-amber-800">{fmt(totals.zakatAmount)}</p>
                    <p className="text-xs text-amber-500">ر.س (2.5%)</p>
                  </div>
                  <div className="bg-amber-500/10 p-2.5 rounded-lg">
                    <Landmark className="h-5 w-5 text-amber-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* TAB: Summary */}
          {activeTab === 'summary' && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <FileText className="h-5 w-5 text-blue-600" />
                التفاصيل المالية لكل فرع
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-800 text-white text-xs">
                      <th className="p-2.5 text-right border border-slate-700 sticky right-0 bg-slate-800 z-10">#</th>
                      <th className="p-2.5 text-right border border-slate-700">الفرع</th>
                      <th className="p-2.5 text-center border border-slate-700">المبيعات</th>
                      <th className="p-2.5 text-center border border-slate-700">المشتريات</th>
                      <th className="p-2.5 text-center border border-slate-700">المصروفات</th>
                      <th className="p-2.5 text-center border border-slate-700">إجمالي الدخل</th>
                      <th className="p-2.5 text-center border border-slate-700">صافي الدخل</th>
                      <th className="p-2.5 text-center border border-slate-700">المخزون</th>
                      <th className="p-2.5 text-center border border-slate-700">قيمة المخزون</th>
                      <th className="p-2.5 text-center border border-slate-700">العملاء</th>
                      <th className="p-2.5 text-center border border-slate-700">الموردين</th>
                      <th className="p-2.5 text-center border border-slate-700">الزكاة</th>
                      <th className="p-2.5 text-center border border-slate-700">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branches.map((b: any, idx: number) => (
                      <tr key={b.id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-blue-50 transition-colors`}>
                        <td className="p-2.5 border text-center">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ background: COLORS[idx % COLORS.length] }}>
                            {idx + 1}
                          </span>
                        </td>
                        <td className="p-2.5 border font-semibold text-gray-800">{b.name}</td>
                        <td className="p-2.5 border text-center text-green-700 font-medium">{fmt(b.totalSales)}</td>
                        <td className="p-2.5 border text-center text-orange-700 font-medium">{fmt(b.totalPurchases)}</td>
                        <td className="p-2.5 border text-center text-red-600 font-medium">{fmt(b.totalExpenses)}</td>
                        <td className="p-2.5 border text-center text-blue-700 font-medium">{fmt(b.grossIncome)}</td>
                        <td className={`p-2.5 border text-center font-bold ${b.netIncome >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{fmt(b.netIncome)}</td>
                        <td className="p-2.5 border text-center">{b.totalProductCount}</td>
                        <td className="p-2.5 border text-center text-purple-700 font-medium">{fmt(b.totalInventoryValue)}</td>
                        <td className="p-2.5 border text-center">{b.clientsCount}</td>
                        <td className="p-2.5 border text-center">{b.suppliersCount}</td>
                        <td className="p-2.5 border text-center text-amber-700 font-medium">{fmt(b.zakatAmount)}</td>
                        <td className="p-2.5 border text-center">
                          <Badge variant={b.netIncome >= 0 ? 'default' : 'destructive'} className="text-xs px-2 py-0.5">
                            {b.netIncome >= 0 ? 'ربح' : 'خسارة'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold text-xs">
                      <td className="p-2.5 border" colSpan={2}>الإجمالي</td>
                      <td className="p-2.5 border text-center text-green-800">{fmt(totals.totalSales)}</td>
                      <td className="p-2.5 border text-center text-orange-800">{fmt(totals.totalPurchases)}</td>
                      <td className="p-2.5 border text-center text-red-700">{fmt(totals.totalExpenses)}</td>
                      <td className="p-2.5 border text-center text-blue-800">{fmt(totals.grossIncome)}</td>
                      <td className={`p-2.5 border text-center ${totals.netIncome >= 0 ? 'text-emerald-800' : 'text-red-700'}`}>{fmt(totals.netIncome)}</td>
                      <td className="p-2.5 border text-center">{branches.reduce((s: number, b: any) => s + b.totalProductCount, 0)}</td>
                      <td className="p-2.5 border text-center text-purple-800">{fmt(totals.totalInventoryValue)}</td>
                      <td className="p-2.5 border text-center">{branches.reduce((s: number, b: any) => s + b.clientsCount, 0)}</td>
                      <td className="p-2.5 border text-center">{branches.reduce((s: number, b: any) => s + b.suppliersCount, 0)}</td>
                      <td className="p-2.5 border text-center text-amber-800">{fmt(totals.zakatAmount)}</td>
                      <td className="p-2.5 border"></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          )}

          {/* TAB: Charts */}
          {activeTab === 'charts' && (
          <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bar Chart - Branch Comparison */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <BarChart3 className="h-5 w-5 text-blue-600" />
                  مقارنة أداء الفروع
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={branchComparisonData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" tickFormatter={(v) => fmt(v)} />
                    <YAxis dataKey="name" type="category" width={100} />
                    <Tooltip formatter={(value: any) => `${fmt(value)} ر.س`} />
                    <Legend />
                    <Bar dataKey="المبيعات" fill="#16a34a" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="المشتريات" fill="#ea580c" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="المصروفات" fill="#dc2626" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Pie Chart - Sales Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <DollarSign className="h-5 w-5 text-green-600" />
                  توزيع المبيعات بين الفروع
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={120}
                      paddingAngle={3}
                      dataKey="value"
                      label={({ name, percent }: any) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    >
                      {pieData.map((entry: any, index: number) => (
                        <Cell key={index} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any) => `${fmt(value)} ر.س`} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          </>
          )}

          {/* TAB: Monthly */}
          {activeTab === 'monthly' && (
          <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <TrendingUp className="h-5 w-5 text-blue-600" />
                المبيعات الشهرية لكل فرع
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={(v) => fmt(v)} />
                  <Tooltip formatter={(value: any) => `${fmt(value)} ر.س`} />
                  <Legend />
                  {branches.map((b: any, i: number) => (
                    <Line
                      key={b.id}
                      type="monotone"
                      dataKey={b.name}
                      stroke={COLORS[i % COLORS.length]}
                      strokeWidth={2}
                      dot={{ r: 4 }}
                      activeDot={{ r: 6 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Calendar className="h-5 w-5 text-blue-600" />
                جدول المبيعات الشهرية التفصيلي
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      <th className="p-3 text-right border border-slate-700">الشهر</th>
                      {branches.map((b: any) => (
                        <th key={b.id} className="p-3 text-center border border-slate-700">{b.name}</th>
                      ))}
                      <th className="p-3 text-center border border-slate-700 bg-slate-900">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MONTHS_AR.map((month, i) => {
                      const monthTotal = branches.reduce((s: number, b: any) => s + (b.monthlySales[i] || 0), 0);
                      return (
                        <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                          <td className="p-3 font-semibold border">{month}</td>
                          {branches.map((b: any) => (
                            <td key={b.id} className="p-3 text-center border">
                              {b.monthlySales[i] > 0 ? fmt(b.monthlySales[i]) : '-'}
                            </td>
                          ))}
                          <td className="p-3 text-center font-bold border bg-blue-50 text-blue-800">
                            {monthTotal > 0 ? fmt(monthTotal) : '-'}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="bg-slate-100 font-bold">
                      <td className="p-3 border">الإجمالي السنوي</td>
                      {branches.map((b: any) => (
                        <td key={b.id} className="p-3 text-center border text-green-700">{fmt(b.totalSales)}</td>
                      ))}
                      <td className="p-3 text-center border bg-green-100 text-green-800">{fmt(totals.totalSales)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          </>
          )}

          {/* TAB: Accounting */}
          {activeTab === 'accounting' && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Receipt className="h-5 w-5 text-purple-600" />
                الملخص المحاسبي الشامل
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-800 text-white">
                      <th className="p-3 text-right border border-slate-700">البند</th>
                      {branches.map((b: any) => (
                        <th key={b.id} className="p-3 text-center border border-slate-700">{b.name}</th>
                      ))}
                      <th className="p-3 text-center border border-slate-700 bg-slate-900">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: 'إجمالي المبيعات', key: 'totalSales', color: 'text-green-700', totalKey: 'totalSales' },
                      { label: 'إجمالي المشتريات', key: 'totalPurchases', color: 'text-orange-700', totalKey: 'totalPurchases' },
                      { label: 'المصروفات التشغيلية', key: 'totalExpenses', color: 'text-red-700', totalKey: 'totalExpenses' },
                      { label: 'إجمالي الدخل', key: 'grossIncome', color: 'text-blue-700', totalKey: 'grossIncome' },
                      { label: 'صافي الدخل', key: 'netIncome', color: '', totalKey: 'netIncome' },
                      { label: 'تكلفة المخزون', key: 'totalInventoryCost', color: 'text-gray-700', totalKey: 'totalInventoryCost' },
                      { label: 'قيمة المخزون (بسعر البيع)', key: 'totalInventoryValue', color: 'text-purple-700', totalKey: 'totalInventoryValue' },
                      { label: 'عدد المنتجات', key: 'totalProductCount', color: 'text-blue-600', totalKey: null },
                      { label: 'عدد العملاء', key: 'clientsCount', color: 'text-blue-600', totalKey: null },
                      { label: 'عدد الموردين', key: 'suppliersCount', color: 'text-blue-600', totalKey: null },
                      { label: 'وعاء الزكاة', key: 'zakatBase', color: 'text-amber-700', totalKey: null },
                      { label: 'الزكاة المستحقة (2.5%)', key: 'zakatAmount', color: 'text-amber-800', totalKey: 'zakatAmount' },
                    ].map((row, idx) => (
                      <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="p-3 font-semibold border">{row.label}</td>
                        {branches.map((b: any) => {
                          const val = b[row.key] || 0;
                          const isNeg = row.key === 'netIncome' && val < 0;
                          return (
                            <td key={b.id} className={`p-3 text-center border font-medium ${isNeg ? 'text-red-600' : row.color}`}>
                              {['totalProductCount', 'clientsCount', 'suppliersCount'].includes(row.key)
                                ? val
                                : `${fmt(val)} ر.س`}
                            </td>
                          );
                        })}
                        <td className="p-3 text-center font-bold border bg-blue-50">
                          {row.totalKey
                            ? `${fmt(totals[row.totalKey])} ر.س`
                            : fmt(branches.reduce((s: number, b: any) => s + (b[row.key] || 0), 0))
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
          )}

          {/* TAB: Deficit */}
          {activeTab === 'deficit' && (
          <div>
            <div className="bg-gradient-to-l from-red-900 via-red-800 to-slate-900 rounded-xl p-5 text-white mb-6">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="bg-white/10 backdrop-blur-sm p-2.5 rounded-xl">
                    <Scale className="h-7 w-7 text-red-300" />
                  </div>
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold">تقرير العجز المالي للفروع</h2>
                    <p className="text-red-200 text-sm">المبيعات مقابل المصاريف وسندات القبض المستلمة</p>
                  </div>
                </div>
                <Button onClick={printDeficitReport} variant="outline" size="sm" className="bg-white/10 border-white/20 text-white hover:bg-white/20">
                  <Printer className="h-4 w-4 ml-2" />
                  طباعة تقرير العجز
                </Button>
              </div>
            </div>

            {deficitLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin w-8 h-8 border-4 border-red-500 border-t-transparent rounded-full" />
                <p className="text-gray-500 mr-3">جاري تحليل العجز...</p>
              </div>
            ) : deficitBranches.length > 0 ? (
              <>
                {/* Formula explanation */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4 text-center text-sm">
                  <span className="font-bold text-amber-800">معادلة العجز:</span>
                  <span className="text-amber-700 mr-2">المبيعات - (المصاريف اليومية + سندات قبض المبيعات) = العجز / الفائض</span>
                  <br />
                  <span className="text-xs text-amber-600">إذا الناتج = 0 فالفرع متوازن | إذا موجب = عجز | إذا سالب = فائض</span>
                </div>

                {/* Deficit Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
                  <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
                    <CardContent className="p-3">
                      <p className="text-xs text-green-600 font-medium">إجمالي المبيعات</p>
                      <p className="text-lg font-bold text-green-800">{fmt(deficitTotals.totalSales)}</p>
                      <p className="text-xs text-green-500">ر.س</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
                    <CardContent className="p-3">
                      <p className="text-xs text-red-600 font-medium">المصاريف اليومية</p>
                      <p className="text-lg font-bold text-red-800">{fmt(deficitTotals.totalExpenses)}</p>
                      <p className="text-xs text-red-500">ر.س</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
                    <CardContent className="p-3">
                      <p className="text-xs text-purple-600 font-medium">سندات قبض المبيعات</p>
                      <p className="text-lg font-bold text-purple-800">{fmt(deficitTotals.totalReceipts)}</p>
                      <p className="text-xs text-purple-500">ر.س</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
                    <CardContent className="p-3">
                      <p className="text-xs text-blue-600 font-medium">إجمالي المخصوم</p>
                      <p className="text-lg font-bold text-blue-800">{fmt(deficitTotals.totalDeducted || (deficitTotals.totalExpenses + deficitTotals.totalReceipts))}</p>
                      <p className="text-xs text-blue-500">مصاريف + سندات</p>
                    </CardContent>
                  </Card>
                  <Card className={`bg-gradient-to-br ${deficitTotals.totalDeficit > 0 ? 'from-red-50 to-red-100 border-red-300' : deficitTotals.totalDeficit < 0 ? 'from-green-50 to-green-100 border-green-300' : 'from-blue-50 to-blue-100 border-blue-300'}`}>
                    <CardContent className="p-3">
                      <p className={`text-xs font-medium ${deficitTotals.totalDeficit > 0 ? 'text-red-600' : deficitTotals.totalDeficit < 0 ? 'text-green-600' : 'text-blue-600'}`}>
                        {deficitTotals.totalDeficit > 0 ? 'إجمالي العجز' : deficitTotals.totalDeficit < 0 ? 'إجمالي الفائض' : 'متوازن'}
                      </p>
                      <p className={`text-lg font-bold ${deficitTotals.totalDeficit > 0 ? 'text-red-800' : deficitTotals.totalDeficit < 0 ? 'text-green-800' : 'text-blue-800'}`}>
                        {deficitTotals.totalDeficit === 0 ? '0' : fmt(Math.abs(deficitTotals.totalDeficit))}
                      </p>
                      <p className={`text-xs ${deficitTotals.totalDeficit > 0 ? 'text-red-500' : deficitTotals.totalDeficit < 0 ? 'text-green-500' : 'text-blue-500'}`}>ر.س</p>
                    </CardContent>
                  </Card>
                  <Card className="bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
                    <CardContent className="p-3">
                      <p className="text-xs text-slate-600 font-medium">حالة الفروع</p>
                      <div className="flex items-center gap-2 mt-1">
                        {deficitTotals.branchesWithDeficit > 0 && (
                          <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold">{deficitTotals.branchesWithDeficit} عجز</span>
                        )}
                        {deficitTotals.branchesWithSurplus > 0 && (
                          <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded font-bold">{deficitTotals.branchesWithSurplus} فائض</span>
                        )}
                        {deficitTotals.branchesBalanced > 0 && (
                          <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-bold">{deficitTotals.branchesBalanced} متوازن</span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {/* Deficit Detail Table */}
                <Card className="mb-6">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                      تفاصيل العجز لكل فرع
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-collapse">
                        <thead>
                          <tr className="bg-slate-800 text-white text-xs">
                            <th className="p-2.5 text-right border border-slate-700">#</th>
                            <th className="p-2.5 text-right border border-slate-700">الفرع</th>
                            <th className="p-2.5 text-center border border-slate-700">المبيعات</th>
                            <th className="p-2.5 text-center border border-slate-700">المصاريف اليومية</th>
                            <th className="p-2.5 text-center border border-slate-700">سندات قبض المبيعات</th>
                            <th className="p-2.5 text-center border border-slate-700">إجمالي المخصوم</th>
                            <th className="p-2.5 text-center border border-slate-700">العجز / الفائض</th>
                            <th className="p-2.5 text-center border border-slate-700">الحالة</th>
                            <th className="p-2.5 text-center border border-slate-700">التفاصيل</th>
                          </tr>
                        </thead>
                        <tbody>
                          {deficitBranches.map((b: any, idx: number) => (
                            <>
                              <tr key={b.id} className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-blue-50 transition-colors`}>
                                <td className="p-2.5 border text-center">
                                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold" style={{ background: COLORS[idx % COLORS.length] }}>
                                    {idx + 1}
                                  </span>
                                </td>
                                <td className="p-2.5 border font-semibold text-gray-800">{b.name}</td>
                                <td className="p-2.5 border text-center text-green-700 font-medium">{fmt(b.totalSales)}</td>
                                <td className="p-2.5 border text-center text-red-600 font-medium">{fmt(b.totalExpenses)}</td>
                                <td className="p-2.5 border text-center text-purple-700 font-medium">{fmt(b.totalReceipts)}</td>
                                <td className="p-2.5 border text-center text-blue-700 font-bold">{fmt(b.totalDeducted || (b.totalExpenses + b.totalReceipts))}</td>
                                <td className={`p-2.5 border text-center font-bold ${b.deficit > 0 ? 'text-red-700 bg-red-50' : b.deficit < 0 ? 'text-green-700 bg-green-50' : 'text-blue-700 bg-blue-50'}`}>
                                  {b.deficit === 0 ? '0' : (b.deficit > 0 ? '-' : '+') + fmt(Math.abs(b.deficit))}
                                </td>
                                <td className="p-2.5 border text-center">
                                  {b.deficit > 0 ? (
                                    <Badge className="bg-red-100 text-red-700 hover:bg-red-200 text-xs">
                                      <XCircle className="h-3 w-3 ml-1" />
                                      عجز
                                    </Badge>
                                  ) : b.deficit < 0 ? (
                                    <Badge className="bg-green-100 text-green-700 hover:bg-green-200 text-xs">
                                      <CheckCircle className="h-3 w-3 ml-1" />
                                      فائض
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-200 text-xs">
                                      <CheckCircle className="h-3 w-3 ml-1" />
                                      متوازن
                                    </Badge>
                                  )}
                                </td>
                                <td className="p-2.5 border text-center">
                                  <button
                                    onClick={() => setExpandedBranch(expandedBranch === b.id ? null : b.id)}
                                    className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    {expandedBranch === b.id ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                  </button>
                                </td>
                              </tr>
                              {expandedBranch === b.id && (
                                <tr key={`${b.id}-details`}>
                                  <td colSpan={9} className="p-0 border">
                                    <div className="bg-slate-50 p-4 space-y-4">
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Expense Categories */}
                                        <div>
                                          <h4 className="font-bold text-sm text-gray-700 mb-2 flex items-center gap-1">
                                            <Receipt className="h-4 w-4 text-red-500" />
                                            تفاصيل المصاريف ({b.expensesCount} عملية)
                                          </h4>
                                          {b.expensesByCategory.length > 0 ? (
                                            <table className="w-full text-xs border-collapse">
                                              <thead>
                                                <tr className="bg-red-100">
                                                  <th className="p-2 text-right border">الفئة</th>
                                                  <th className="p-2 text-center border">المبلغ</th>
                                                </tr>
                                              </thead>
                                              <tbody>
                                                {b.expensesByCategory.map((cat: any, ci: number) => (
                                                  <tr key={ci} className={ci % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                    <td className="p-2 border">{cat.category}</td>
                                                    <td className="p-2 border text-center text-red-600 font-medium">{fmt(cat.total)} ر.س</td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                          ) : (
                                            <p className="text-xs text-gray-400">لا توجد مصاريف في هذه الفترة</p>
                                          )}
                                        </div>
                                        {/* Receipt Vouchers Details */}
                                        <div>
                                          <h4 className="font-bold text-sm text-gray-700 mb-2 flex items-center gap-1">
                                            <FileText className="h-4 w-4 text-purple-500" />
                                            سندات قبض المبيعات ({b.receiptsCount} سند)
                                          </h4>
                                          {b.receiptsDetails.length > 0 ? (
                                            <div className="max-h-48 overflow-y-auto">
                                              <table className="w-full text-xs border-collapse">
                                                <thead className="sticky top-0">
                                                  <tr className="bg-purple-100">
                                                    <th className="p-2 text-right border">رقم السند</th>
                                                    <th className="p-2 text-center border">المبلغ</th>
                                                    <th className="p-2 text-center border">التاريخ</th>
                                                    <th className="p-2 text-right border">البيان</th>
                                                  </tr>
                                                </thead>
                                                <tbody>
                                                  {b.receiptsDetails.map((r: any, ri: number) => (
                                                    <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                                                      <td className="p-2 border">{r.receiptNumber}</td>
                                                      <td className="p-2 border text-center text-purple-700 font-medium">{fmt(r.amount)} ر.س</td>
                                                      <td className="p-2 border text-center">{new Date(r.date).toLocaleDateString('en-GB')}</td>
                                                      <td className="p-2 border text-xs">{r.description}</td>
                                                    </tr>
                                                  ))}
                                                </tbody>
                                              </table>
                                            </div>
                                          ) : (
                                            <p className="text-xs text-gray-400">لا توجد سندات قبض في هذه الفترة</p>
                                          )}
                                        </div>
                                      </div>
                                      {/* Summary for this branch */}
                                      <div className="bg-white rounded-lg p-3 border-2 border-dashed border-gray-300">
                                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                                          <div className="text-center">
                                            <p className="text-gray-500">المبيعات</p>
                                            <p className="font-bold text-green-700 text-sm">{fmt(b.totalSales)} ر.س</p>
                                          </div>
                                          <div className="text-center">
                                            <p className="text-gray-500">المصاريف</p>
                                            <p className="font-bold text-red-700 text-sm">- {fmt(b.totalExpenses)} ر.س</p>
                                          </div>
                                          <div className="text-center">
                                            <p className="text-gray-500">المتوقع تسليمه</p>
                                            <p className="font-bold text-blue-700 text-sm">= {fmt(b.expectedAmount)} ر.س</p>
                                          </div>
                                          <div className="text-center">
                                            <p className="text-gray-500">سندات القبض</p>
                                            <p className="font-bold text-purple-700 text-sm">- {fmt(b.totalReceipts)} ر.س</p>
                                          </div>
                                          <div className={`text-center p-2 rounded-lg ${b.deficit > 0 ? 'bg-red-100' : b.deficit < 0 ? 'bg-green-100' : 'bg-blue-100'}`}>
                                            <p className={b.deficit > 0 ? 'text-red-500' : b.deficit < 0 ? 'text-green-500' : 'text-blue-500'}>
                                              {b.deficit > 0 ? 'العجز' : b.deficit < 0 ? 'الفائض' : 'الرصيد'}
                                            </p>
                                            <p className={`font-bold text-sm ${b.deficit > 0 ? 'text-red-800' : b.deficit < 0 ? 'text-green-800' : 'text-blue-800'}`}>
                                              = {fmt(Math.abs(b.deficit))} ر.س
                                            </p>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </>
                          ))}
                          {/* Totals Row */}
                          <tr className="bg-slate-800 text-white font-bold text-xs">
                            <td colSpan={2} className="p-2.5 border border-slate-700 text-right">الإجمالي</td>
                            <td className="p-2.5 border border-slate-700 text-center">{fmt(deficitTotals.totalSales)}</td>
                            <td className="p-2.5 border border-slate-700 text-center">{fmt(deficitTotals.totalExpenses)}</td>
                            <td className="p-2.5 border border-slate-700 text-center">{fmt(deficitTotals.expectedAmount)}</td>
                            <td className="p-2.5 border border-slate-700 text-center">{fmt(deficitTotals.totalReceipts)}</td>
                            <td className={`p-2.5 border border-slate-700 text-center ${deficitTotals.totalDeficit > 0 ? 'text-red-300' : 'text-green-300'}`}>
                              {deficitTotals.totalDeficit > 0 ? '-' : '+'}{fmt(Math.abs(deficitTotals.totalDeficit))}
                            </td>
                            <td className="p-2.5 border border-slate-700 text-center">
                              {deficitTotals.totalDeficit > 0 ? 'عجز إجمالي' : deficitTotals.totalDeficit < 0 ? 'فائض إجمالي' : 'متوازن'}
                            </td>
                            <td className="p-2.5 border border-slate-700"></td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>

                {/* Deficit Visual Chart */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <BarChart3 className="h-5 w-5 text-red-600" />
                      مقارنة العجز بين الفروع
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={350}>
                      <BarChart data={deficitBranches.map((b: any) => ({
                        name: b.name,
                        المبيعات: b.totalSales,
                        المصاريف: b.totalExpenses,
                        'سندات القبض': b.totalReceipts,
                        العجز: Math.abs(b.deficit),
                      }))} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" tickFormatter={(v) => fmt(v)} />
                        <YAxis type="category" dataKey="name" width={120} />
                        <Tooltip formatter={(v: number) => `${fmt(v)} ر.س`} />
                        <Legend />
                        <Bar dataKey="المبيعات" fill="#16a34a" radius={[0, 4, 4, 0]} />
                        <Bar dataKey="المصاريف" fill="#dc2626" radius={[0, 4, 4, 0]} />
                        <Bar dataKey="سندات القبض" fill="#9333ea" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </>
            ) : null}
          </div>
          )}

        </>
      )}
    </div>
  );
}
