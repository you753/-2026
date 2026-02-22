import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { 
  FileText, 
  Printer, 
  User, 
  DollarSign,
  TrendingDown,
  Calendar,
  Minus,
  CreditCard,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface BranchEmployeeStatementProps {
  branchId: number;
}

export default function BranchEmployeeStatement({ branchId }: BranchEmployeeStatementProps) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const { toast } = useToast();

  // جلب بيانات الفرع
  const { data: branch } = useQuery<any>({
    queryKey: [`/api/branches/${branchId}`],
    enabled: !!branchId,
  });

  // جلب قائمة الموظفين المربوطين بالفرع
  const { data: employees = [] } = useQuery<any[]>({
    queryKey: [`/api/branches/${branchId}/employees`],
  });

  // جلب بيانات الموظف المحدد
  const { data: employeeData } = useQuery<any>({
    queryKey: [`/api/branches/${branchId}/employees`, selectedEmployeeId],
    select: (data: any[]) => data?.find((emp: any) => emp.id === selectedEmployeeId),
    enabled: !!selectedEmployeeId,
  });

  // فلترة البيانات حسب التاريخ
  const filterByDate = (items: any[]) => {
    if (!startDate && !endDate) return items;
    
    return items.filter((item: any) => {
      const itemDate = new Date(item.createdAt || item.date || item.dueDate);
      const start = startDate ? new Date(startDate) : null;
      const end = endDate ? new Date(endDate) : null;
      
      if (start && itemDate < start) return false;
      if (end && itemDate > end) return false;
      return true;
    });
  };

  // جلب جميع الخصومات وفلترتها للموظف المحدد
  const { data: allDeductions = [] } = useQuery<any[]>({
    queryKey: [`/api/branches/${branchId}/deductions`],
    select: (data: any[]) => data?.filter((d: any) => d.employeeId === selectedEmployeeId) || [],
    enabled: !!selectedEmployeeId,
  });
  const deductions = filterByDate(allDeductions);

  // جلب ديون الموظف
  const { data: allEmployeeDebts = [] } = useQuery<any[]>({
    queryKey: [`/api/branches/${branchId}/employee-debts`],
    select: (data: any[]) => data?.filter((d: any) => d.debtorId === selectedEmployeeId) || [],
    enabled: !!selectedEmployeeId,
  });
  const employeeDebts = filterByDate(allEmployeeDebts);

  // جلب رواتب الموظف
  const { data: allEmployeeSalaries = [] } = useQuery<any[]>({
    queryKey: [`/api/branches/${branchId}/salaries`],
    select: (data: any[]) => data?.filter((s: any) => s.employeeId === selectedEmployeeId) || [],
    enabled: !!selectedEmployeeId,
  });
  const employeeSalaries = filterByDate(allEmployeeSalaries);

  // حساب المجاميع
  const calculateTotals = () => {
    // حساب الخصومات من الراتب والدين
    let totalDeductionsFromSalary = 0;
    let deductionsFromDebt = 0;
    let salaryToDebtAmount = 0;
    
    deductions
      .filter((d: any) => d.status === 'active')
      .forEach((d: any) => {
        const amount = parseFloat(d.amount || '0');
        
        if (d.deductionType === 'salary_deduction') {
          totalDeductionsFromSalary += amount;
        } else if (d.deductionType === 'debt_deduction') {
          deductionsFromDebt += amount;
        } else if (d.deductionType === 'smart_deduction') {
          totalDeductionsFromSalary += amount;
        }
      });
    
    // الرصيد الافتتاحي (الراتب الأساسي المسجل للموظف)
    const baseSalary = parseFloat(employeeData?.salary || employeeData?.baseSalary || employeeData?.openingBalance || '0');
    
    // إجمالي الرواتب المسددة (الرصيد الإضافي)
    // نشمل جميع الرواتب ما عدا الملغاة
    const totalSalaries = employeeSalaries
      .filter((s: any) => s.status !== 'cancelled')
      .reduce((sum: number, s: any) => sum + parseFloat(s.amount || s.netSalary || '0'), 0);
    
    // إجمالي الرصيد = الرصيد الافتتاحي + الرواتب المسددة
    const totalBalance = baseSalary + totalSalaries;
    
    // إجمالي الديون الأصلية (المبلغ المتبقي من الديون)
    const originalDebts = employeeDebts
      .filter((d: any) => d.status === 'active')
      .reduce((sum: number, d: any) => sum + parseFloat(d.remainingAmount || d.amount || '0'), 0);
    
    // إجمالي الديون = الديون الأصلية + تحويل راتب لدين - خصومات من الدين
    const totalDebts = originalDebts + salaryToDebtAmount - deductionsFromDebt;
    
    // الباقي من الرصيد (إجمالي الرصيد - الخصومات من الراتب)
    const remainingSalary = totalBalance - totalDeductionsFromSalary;
    
    // المبلغ النهائي المستحق للموظف = الباقي من الرصيد
    // الدين لا يُخصم تلقائياً، يُخصم فقط عبر الخصومات اليدوية
    const finalAmount = remainingSalary;

    return {
      baseSalary,
      totalSalaries,
      totalBalance,
      totalDeductionsFromSalary,
      deductionsFromDebt,
      salaryToDebtAmount,
      totalDebts,
      remainingSalary,
      finalAmount,
      originalDebts
    };
  };

  const totals = selectedEmployeeId && employeeData ? calculateTotals() : null;

  // طباعة كشف الحساب - تصميم احترافي مثل كشف حساب العميل
  const handlePrint = () => {
    if (!employeeData || !totals) return;
    
    // جلب اسم الفرع الحالي
    const branchName = branch?.name || 'بوابة سوق البدو التجارية';
    
    // إنشاء قائمة الحركات المجمعة (رواتب + خصومات + ديون) مرتبة بالتاريخ
    const allTransactions: any[] = [];
    
    // إضافة الرصيد الافتتاحي كأول حركة
    if (totals.baseSalary > 0) {
      allTransactions.push({
        date: employeeData.createdAt || new Date().toISOString(),
        type: 'opening',
        details: 'رصيد افتتاحي',
        credit: totals.baseSalary,
        debit: 0
      });
    }
    
    // إضافة الرواتب المسددة (له - دائن)
    employeeSalaries
      .filter((s: any) => s.status !== 'cancelled')
      .forEach((salary: any) => {
        allTransactions.push({
          date: salary.createdAt || salary.paidDate,
          type: 'salary',
          details: `راتب ${salary.month || ''} ${salary.year || ''}`.trim() || 'راتب',
          credit: parseFloat(salary.amount || salary.netSalary || '0'),
          debit: 0
        });
      });
    
    // إضافة الخصومات (عليه - مدين)
    deductions.forEach((d: any) => {
      const deductionTypeLabels: any = {
        'smart_deduction': 'خصم ذكي',
        'salary_deduction': 'خصم من الراتب',
        'debt_deduction': 'خصم من الدين'
      };
      allTransactions.push({
        date: d.deductionDate || d.date || d.createdAt,
        type: 'deduction',
        details: deductionTypeLabels[d.deductionType] || d.description || 'خصم',
        credit: 0,
        debit: parseFloat(d.amount || '0')
      });
    });
    
    // إضافة الديون (عليه - مدين) - نستخدم المبلغ المتبقي وليس المبلغ الأصلي
    employeeDebts
      .filter((d: any) => d.status === 'active')
      .forEach((debt: any) => {
        // استخدام المبلغ المتبقي إذا كان متوفرًا، وإلا المبلغ الأصلي
        const debtAmount = parseFloat(debt.remainingAmount || debt.amount || '0');
        if (debtAmount > 0) {
          allTransactions.push({
            date: debt.date || debt.createdAt,
            type: 'debt',
            details: debt.description || 'دين',
            credit: 0,
            debit: debtAmount
          });
        }
      });
    
    // ترتيب الحركات حسب التاريخ
    allTransactions.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    // حساب الرصيد التراكمي - الدائن يُضاف، المدين يُخصم
    let runningBalance = 0;
    allTransactions.forEach(t => {
      // له (دائن) = إيجابي، عليه (مدين) = سلبي
      runningBalance = runningBalance + t.credit - t.debit;
      t.balance = runningBalance;
    });
    
    // حساب الإجماليات
    const totalCredit = allTransactions.reduce((sum, t) => sum + t.credit, 0);
    const totalDebit = allTransactions.reduce((sum, t) => sum + t.debit, 0);
    const finalBalance = runningBalance; // استخدام الرصيد النهائي المحسوب
    
    // تحديد حالة الرصيد النهائي - إذا كان سالبًا فالموظف مدين (عليه)
    const balanceStatus = finalBalance >= 0 ? 'له (دائن)' : 'عليه (مدين)';
    const balanceColor = finalBalance >= 0 ? '#059669' : '#dc2626';
    
    // تحويل المبلغ لنص عربي
    const getAmountInWords = (amount: number): string => {
      const absAmount = Math.abs(amount);
      if (absAmount === 0) return 'صفر';
      
      const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
      const tens = ['', 'عشر', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
      const hundreds = ['', 'مائة', 'مئتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
      const thousands = ['', 'ألف', 'ألفان', 'ثلاثة آلاف', 'أربعة آلاف', 'خمسة آلاف', 'ستة آلاف', 'سبعة آلاف', 'ثمانية آلاف', 'تسعة آلاف'];
      
      if (absAmount >= 1000) {
        const k = Math.floor(absAmount / 1000);
        const rest = absAmount % 1000;
        if (rest === 0) return (thousands[k] || `${k} ألف`) + ' ريال سعودي';
        return (thousands[k] || `${k} ألف`) + ' و' + getAmountInWords(rest).replace(' ريال سعودي', '') + ' ريال سعودي';
      }
      if (absAmount >= 100) {
        const h = Math.floor(absAmount / 100);
        const rest = absAmount % 100;
        if (rest === 0) return hundreds[h] + ' ريال سعودي';
        return hundreds[h] + ' و' + getAmountInWords(rest).replace(' ريال سعودي', '') + ' ريال سعودي';
      }
      if (absAmount >= 10) {
        const t = Math.floor(absAmount / 10);
        const o = absAmount % 10;
        if (o === 0) return tens[t] + ' ريال سعودي';
        return ones[o] + ' و' + tens[t] + ' ريال سعودي';
      }
      return ones[absAmount] + ' ريال سعودي';
    };

    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl">
        <head>
          <meta charset="UTF-8">
          <title>كشف حساب الموظف - ${employeeData.name}</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            @page { size: A4; margin: 0.8cm; }
            body {
              font-family: 'Arial', 'Tahoma', sans-serif;
              direction: rtl;
              background: white;
              color: #000;
              font-size: 11px;
              line-height: 1.4;
            }
            .page {
              max-width: 210mm;
              margin: 0 auto;
              padding: 15px;
              background: white;
              min-height: 297mm;
              position: relative;
            }
            
            /* Header */
            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              margin-bottom: 20px;
              border-bottom: 3px solid #1e88e5;
              padding-bottom: 15px;
            }
            .branch-name-section {
              text-align: center;
              width: 100%;
            }
            .branch-name {
              font-size: 36px;
              font-weight: bold;
              color: #1e88e5;
              margin-bottom: 15px;
            }
            .info-section {
              text-align: right;
              flex: 1;
            }
            .info-row {
              display: flex;
              justify-content: flex-end;
              gap: 10px;
              margin-bottom: 6px;
              font-size: 12px;
            }
            .info-label {
              color: #666;
            }
            .info-value {
              font-weight: bold;
              color: #1e88e5;
            }
            
            /* Title */
            .main-title {
              text-align: center;
              font-size: 22px;
              font-weight: bold;
              color: #1e88e5;
              margin-bottom: 20px;
              padding: 10px;
              background: linear-gradient(to right, transparent, #e3f2fd, transparent);
            }
            
            /* Table */
            .transactions-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 15px;
              border: 2px solid #1e88e5;
            }
            .transactions-table th {
              background: #1e88e5;
              color: white;
              padding: 10px 8px;
              text-align: center;
              font-size: 12px;
              font-weight: bold;
              border: 1px solid #1e88e5;
            }
            .transactions-table td {
              padding: 8px 6px;
              text-align: center;
              border: 1px solid #ccc;
              font-size: 11px;
            }
            .transactions-table tbody tr:nth-child(even) {
              background: #f8f9fa;
            }
            .transactions-table tbody tr:hover {
              background: #e3f2fd;
            }
            .col-num { width: 5%; }
            .col-date { width: 15%; }
            .col-details { width: 30%; text-align: right !important; padding-right: 10px !important; }
            .col-debit { width: 15%; }
            .col-credit { width: 15%; }
            .col-balance { width: 20%; font-weight: bold; }
            
            .amount-positive { color: #059669; }
            .amount-negative { color: #dc2626; }
            
            /* Totals Row */
            .totals-row {
              background: #1e88e5 !important;
              color: white !important;
              font-weight: bold;
              font-size: 12px;
            }
            .totals-row td {
              border-color: #1e88e5 !important;
              padding: 12px 8px;
            }
            
            /* Final Balance */
            .final-balance {
              text-align: center;
              padding: 15px;
              margin: 20px 0;
              border: 3px solid #1e88e5;
              border-radius: 8px;
              background: linear-gradient(to right, #e3f2fd, white, #e3f2fd);
            }
            .balance-label {
              font-size: 14px;
              color: #333;
              margin-bottom: 5px;
            }
            .balance-amount {
              font-size: 24px;
              font-weight: bold;
            }
            .balance-words {
              font-size: 12px;
              color: #666;
              margin-top: 5px;
              font-style: italic;
            }
            
            /* Footer */
            .footer {
              position: absolute;
              bottom: 15px;
              left: 15px;
              right: 15px;
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding-top: 10px;
              border-top: 2px solid #1e88e5;
              font-size: 10px;
              color: #666;
            }
            .page-info {
              text-align: center;
            }
            
            @media print {
              body { padding: 0; }
              .page { box-shadow: none; margin: 0; }
            }
          </style>
        </head>
        <body>
          <div class="page">
            <!-- Header -->
            <div class="branch-name-section">
              <div class="branch-name">${branchName}</div>
            </div>
            <div class="header">
              <div class="info-section">
                <div class="info-row">
                  <span class="info-value">${employeeData.name}</span>
                  <span class="info-label">اسم الحساب :-</span>
                </div>
                <div class="info-row">
                  <span class="info-value">${new Date(employeeData.createdAt || Date.now()).toLocaleDateString('en-GB').split('/').reverse().join('-')}</span>
                  <span class="info-label">تاريخ فتح الحساب :-</span>
                </div>
                <div class="info-row">
                  <span class="info-value">${employeeData.id || '-'}</span>
                  <span class="info-label">الرقم :-</span>
                </div>
                <div class="info-row">
                  <span class="info-value">${employeeData.position || 'موظف'}</span>
                  <span class="info-label">المسمى الوظيفي :-</span>
                </div>
              </div>
            </div>

            <!-- Title -->
            <div class="main-title">كشف حساب الموظف</div>

            <!-- Transactions Table -->
            <table class="transactions-table">
              <thead>
                <tr>
                  <th class="col-num">م</th>
                  <th class="col-date">التاريخ</th>
                  <th class="col-details">تفاصيل</th>
                  <th class="col-debit">عليه ( مدين )</th>
                  <th class="col-credit">له ( دائن )</th>
                  <th class="col-balance">الرصيد</th>
                </tr>
              </thead>
              <tbody>
                ${allTransactions.length > 0 ? allTransactions.map((t, index) => {
                  const tDate = t.date ? new Date(t.date) : new Date();
                  const dateStr = tDate.toLocaleDateString('en-GB').split('/').reverse().join('/') + '<br>' + tDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
                  const balanceClass = t.balance >= 0 ? 'amount-positive' : 'amount-negative';
                  const balanceDisplay = t.balance >= 0 
                    ? t.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })
                    : '-' + Math.abs(t.balance).toLocaleString('en-US', { minimumFractionDigits: 2 });
                  return `
                    <tr>
                      <td class="col-num">${index + 1}</td>
                      <td class="col-date">${dateStr}</td>
                      <td class="col-details">${t.details || ''}</td>
                      <td class="col-debit">${t.debit > 0 ? t.debit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '0.00'}</td>
                      <td class="col-credit">${t.credit > 0 ? t.credit.toLocaleString('en-US', { minimumFractionDigits: 2 }) : '0.00'}</td>
                      <td class="col-balance ${balanceClass}">${balanceDisplay}</td>
                    </tr>
                  `;
                }).join('') : `
                  <tr>
                    <td colspan="6" style="text-align: center; padding: 30px; color: #999;">لا توجد حركات</td>
                  </tr>
                `}
                
                <!-- Totals Row -->
                <tr class="totals-row">
                  <td colspan="3" style="text-align: right; padding-right: 15px;">إجمالي العمليات :</td>
                  <td>${totalDebit.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                  <td>${totalCredit.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>

            <!-- Final Balance -->
            <div class="final-balance">
              <div class="balance-label">الرصيد الحالي : ${balanceStatus} =</div>
              <div class="balance-amount" style="color: ${balanceColor};">
                ${finalBalance >= 0 
                  ? finalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })
                  : '-' + Math.abs(finalBalance).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </div>
              <div class="balance-words">(${getAmountInWords(Math.floor(Math.abs(finalBalance)))})</div>
            </div>

            <!-- Footer -->
            <div class="footer">
              <div>${new Date().toLocaleDateString('en-GB').split('/').reverse().join('/')} ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
              <div class="page-info">Page 1 of 1</div>
              <div>- By Smart Accountant</div>
            </div>
          </div>

          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 500);
            };
          </script>
        </body>
      </html>
    `;

    const printWindow = window.open('', '_blank', 'width=900,height=800');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <Card className="border-t-4 border-t-gray-900 shadow-lg">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-gray-900 p-3 rounded-xl shadow-lg">
                  <FileText className="h-6 w-6 text-white" />
                </div>
                <div>
                  <CardTitle className="text-2xl">كشف حساب الموظف</CardTitle>
                  <p className="text-gray-600 text-sm mt-1">عرض تفصيلي للراتب والخصومات والديون</p>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                {selectedEmployeeId && (
                  <Button
                    onClick={handlePrint}
                    className="bg-gray-900 hover:bg-gray-800 w-full"
                    data-testid="button-print"
                  >
                    <Printer className="h-4 w-4 ml-2" />
                    طباعة الكشف
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* اختيار الموظف */}
        <Card className="shadow-lg">
          <CardHeader className="bg-gray-100">
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5 text-gray-900" />
              اختيار الموظف
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6 space-y-4">
            <Select
              value={selectedEmployeeId?.toString() || ''}
              onValueChange={(value) => setSelectedEmployeeId(parseInt(value))}
            >
              <SelectTrigger className="w-full" data-testid="select-employee">
                <SelectValue placeholder="اختر الموظف لعرض كشف الحساب" />
              </SelectTrigger>
              <SelectContent>
                {employees.length === 0 ? (
                  <div className="p-4 text-center text-gray-500">
                    لا يوجد موظفين مربوطين بالفرع
                  </div>
                ) : (
                  employees.map((emp: any) => (
                    <SelectItem key={emp.id} value={emp.id.toString()}>
                      {emp.name} - {emp.position || 'موظف'}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>

            {/* فلترة التاريخ */}
            {selectedEmployeeId && (
              <div className="border-t pt-4">
                <div className="flex items-center gap-2 mb-3">
                  <Calendar className="h-4 w-4 text-gray-600" />
                  <p className="text-sm font-semibold text-gray-700">تصفية حسب التاريخ</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm text-gray-600">من تاريخ</label>
                    <Input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="border-gray-300"
                      data-testid="input-start-date"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm text-gray-600">إلى تاريخ</label>
                    <Input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="border-gray-300"
                      data-testid="input-end-date"
                    />
                  </div>
                </div>
                {(startDate || endDate) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                    }}
                    className="mt-3 w-full border-gray-900 text-gray-900 hover:bg-gray-100"
                  >
                    إعادة تعيين التاريخ
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* عرض كشف الحساب */}
        {selectedEmployeeId && employeeData && totals ? (
          <>
            {/* شريط الملخص المختصر */}
            <div className="bg-white border rounded-lg shadow p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold">{employeeData.name}</h2>
                <span className="text-sm text-gray-500">{new Date().toLocaleDateString('en-GB')}</span>
              </div>
              
              {/* جدول الملخص البسيط */}
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b">
                    <td className="py-2 text-gray-600">الرصيد الافتتاحي</td>
                    <td className="py-2 text-left font-semibold">{totals.baseSalary.toLocaleString('en-US')} ريال</td>
                    <td className="py-2 text-gray-600">الخصومات</td>
                    <td className="py-2 text-left font-semibold text-red-600">-{totals.totalDeductionsFromSalary.toLocaleString('en-US')} ريال</td>
                  </tr>
                  <tr className="border-b">
                    <td className="py-2 text-gray-600">الرواتب المسددة</td>
                    <td className="py-2 text-left font-semibold text-green-600">+{totals.totalSalaries.toLocaleString('en-US')} ريال</td>
                    <td className="py-2 text-gray-600">الديون المتبقية</td>
                    <td className="py-2 text-left font-semibold text-red-600">{totals.totalDebts.toLocaleString('en-US')} ريال</td>
                  </tr>
                  <tr className="bg-gray-100 font-bold">
                    <td className="py-3 text-gray-900">الرصيد النهائي</td>
                    <td className="py-3 text-left text-lg text-blue-600">{totals.remainingSalary.toLocaleString('en-US')} ريال</td>
                    <td colSpan={2}></td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* الخصومات - جدول مختصر */}
            {deductions.length > 0 && (
              <div className="bg-white border rounded-lg shadow p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Minus className="h-4 w-4" />
                  الخصومات ({deductions.length})
                </h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100 text-gray-700">
                      <th className="p-2 text-right">التاريخ</th>
                      <th className="p-2 text-right">النوع</th>
                      <th className="p-2 text-right">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deductions.slice(0, 5).map((d: any) => (
                      <tr key={d.id} className="border-b">
                        <td className="p-2">{new Date(d.deductionDate || d.date).toLocaleDateString('en-GB')}</td>
                        <td className="p-2">{d.deductionType === 'salary_deduction' ? 'خصم راتب' : d.deductionType === 'debt_deduction' ? 'خصم دين' : 'خصم'}</td>
                        <td className="p-2 font-semibold text-red-600">{parseFloat(d.amount).toLocaleString('en-US')} ر</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* الديون - جدول مختصر */}
            {employeeDebts.filter((d: any) => d.status === 'active').length > 0 && (
              <div className="bg-white border rounded-lg shadow p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <CreditCard className="h-4 w-4" />
                  الديون النشطة ({employeeDebts.filter((d: any) => d.status === 'active').length})
                </h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-100 text-gray-700">
                      <th className="p-2 text-right">التاريخ</th>
                      <th className="p-2 text-right">المبلغ الأصلي</th>
                      <th className="p-2 text-right">المتبقي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employeeDebts.filter((d: any) => d.status === 'active').slice(0, 5).map((debt: any) => (
                      <tr key={debt.id} className="border-b">
                        <td className="p-2">{debt.date ? new Date(debt.date).toLocaleDateString('en-GB') : '-'}</td>
                        <td className="p-2">{parseFloat(debt.amount || '0').toLocaleString('en-US')} ر</td>
                        <td className="p-2 font-semibold text-red-600">{parseFloat(debt.remainingAmount || debt.amount || '0').toLocaleString('en-US')} ر</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <Card className="shadow-lg">
            <CardContent className="p-12">
              <div className="text-center">
                <User className="h-24 w-24 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500 text-lg">اختر موظف لعرض كشف الحساب</p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
