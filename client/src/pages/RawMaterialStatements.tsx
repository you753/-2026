import { useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ClipboardList, Eye, Printer, ArrowRight, Search } from 'lucide-react';

interface Supplier {
  id: number;
  name: string;
  supplierType: string;
  phone?: string;
  email?: string;
  city?: string;
  address?: string;
  balance: number;
  materialsBalance: number;
  openingBalance?: number;
}

interface Purchase {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  quantity: number;
  totalAmount: number;
  paymentMethod: string;
}

interface Disburse {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  quantity: number;
  purpose: string;
}

interface Payment {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  amount: number;
  paymentMethod: string;
}

interface Transaction {
  date: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  type: 'purchase' | 'disburse' | 'payment' | 'opening';
}

export default function RawMaterialStatements() {
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const printRef = useRef<HTMLDivElement>(null);

  const { data: suppliers = [], isLoading } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const { data: purchases = [] } = useQuery<Purchase[]>({
    queryKey: [`/api/raw-material-purchases`],
    enabled: !!selectedSupplier,
  });

  const { data: disburses = [] } = useQuery<Disburse[]>({
    queryKey: [`/api/raw-material-disburse`],
    enabled: !!selectedSupplier,
  });

  const { data: payments = [] } = useQuery<Payment[]>({
    queryKey: [`/api/raw-material-supplier-payments`],
    enabled: !!selectedSupplier,
  });

  const getSupplierTypeName = (type: string) => {
    const types: Record<string, string> = {
      'embroidery': 'تطريز',
      'sewing': 'خياطة',
      'raw_materials': 'مورد خامات'
    };
    return types[type] || type;
  };

  const formatDate = (date: any): string => {
    if (!date) return '-';
    if (typeof date === 'string') return date.split('T')[0];
    if (date instanceof Date) return date.toISOString().split('T')[0];
    if (typeof date === 'object' && date !== null) {
      try {
        return new Date(date).toISOString().split('T')[0];
      } catch {
        return '-';
      }
    }
    return '-';
  };

  const getTransactions = (): Transaction[] => {
    if (!selectedSupplier) return [];
    
    const transactions: Transaction[] = [];
    
    // إضافة الرصيد الافتتاحي إذا كان موجوداً
    const openingBalance = Number(selectedSupplier.openingBalance) || 0;
    if (openingBalance !== 0) {
      transactions.push({
        date: '-',
        reference: '-',
        description: 'الرصيد الافتتاحي',
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: 0,
        type: 'opening'
      });
    }
    
    // فواتير الشراء للمورد المحدد (مدين - زيادة الرصيد)
    const supplierPurchases = purchases.filter((p: any) => p.supplierId === selectedSupplier.id);
    supplierPurchases.forEach(p => {
      if (p.paymentMethod === 'credit') {
        transactions.push({
          date: formatDate(p.invoiceDate),
          reference: `INV-${p.invoiceNumber}`,
          description: `فاتورة شراء رقم ${p.invoiceNumber}`,
          debit: Number(p.totalAmount),
          credit: 0,
          balance: 0,
          type: 'purchase'
        });
      }
    });

    // سندات صرف المواد للمورد (عهدة مواد)
    const supplierDisburses = disburses.filter((d: any) => d.supplierId === selectedSupplier.id);
    supplierDisburses.forEach(d => {
      transactions.push({
        date: formatDate(d.voucherDate),
        reference: `DIS-${d.voucherNumber}`,
        description: `سند صرف مواد - ${d.purpose === 'embroidery' ? 'تطريز' : d.purpose === 'sewing' ? 'خياطة' : 'أخرى'}`,
        debit: 0,
        credit: 0,
        balance: 0,
        type: 'disburse'
      });
    });

    // سندات الدفع للمورد (دائن - خصم من الرصيد)
    const supplierPayments = payments.filter((p: any) => p.supplierId === selectedSupplier.id);
    supplierPayments.forEach(p => {
      transactions.push({
        date: formatDate(p.voucherDate),
        reference: `PAY-${p.voucherNumber}`,
        description: `سند صرف للمورد - ${p.paymentMethod === 'cash' ? 'نقدي' : p.paymentMethod === 'bank' ? 'تحويل بنكي' : 'شيك'}`,
        debit: 0,
        credit: Number(p.amount),
        balance: 0,
        type: 'payment'
      });
    });

    // فصل الرصيد الافتتاحي عن العمليات الأخرى
    const openingTrans = transactions.filter(t => t.type === 'opening');
    const otherTrans = transactions.filter(t => t.type !== 'opening');
    
    // ترتيب العمليات الأخرى حسب التاريخ
    otherTrans.sort((a, b) => a.date.localeCompare(b.date));

    // فلترة حسب التاريخ من-إلى (لا تفلتر الرصيد الافتتاحي)
    const filteredByDate = otherTrans.filter(t => {
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;
      return true;
    });

    // دمج الرصيد الافتتاحي مع العمليات المفلترة
    const allTransactions = [...openingTrans, ...filteredByDate];

    // حساب الرصيد التراكمي
    let runningBalance = 0;
    allTransactions.forEach(t => {
      runningBalance += t.debit - t.credit;
      t.balance = runningBalance;
    });

    return allTransactions;
  };

  const handlePrint = () => {
    const printContent = printRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <title>كشف حساب مورد</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 20px; direction: rtl; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #1a365d; padding-bottom: 15px; }
          .header h1 { color: #1a365d; font-size: 24px; margin-bottom: 5px; }
          .header h2 { color: #4a5568; font-size: 16px; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px; background: #f7fafc; padding: 15px; border-radius: 8px; }
          .info-item { display: flex; gap: 10px; }
          .info-label { font-weight: bold; color: #4a5568; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th { background: #1a365d; color: white; padding: 10px; text-align: right; font-size: 12px; }
          td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
          tr:nth-child(even) { background: #f7fafc; }
          .debit { color: #c53030; }
          .credit { color: #2f855a; }
          .total-row { background: #edf2f7 !important; font-weight: bold; }
          .footer { margin-top: 30px; text-align: center; color: #718096; font-size: 12px; }
          @media print { body { padding: 10px; } }
        </style>
      </head>
      <body>
        ${printContent.innerHTML}
        <div class="footer">
          <p>تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</p>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  const transactions = getTransactions();
  const totalDebit = transactions.reduce((sum, t) => sum + t.debit, 0);
  const totalCredit = transactions.reduce((sum, t) => sum + t.credit, 0);

  const filteredSuppliers = suppliers.filter(s => 
    s.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (selectedSupplier) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <Card>
          <CardHeader className="border-b">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="sm" onClick={() => setSelectedSupplier(null)}>
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <ClipboardList className="h-6 w-6 text-gray-600" />
                <CardTitle>كشف حساب المورد: {selectedSupplier.name}</CardTitle>
              </div>
              <Button onClick={handlePrint}>
                <Printer className="h-4 w-4 ml-2" />
                طباعة
              </Button>
            </div>
            <div className="flex items-center gap-4 mt-4 pt-4 border-t">
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">من:</span>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-40"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">إلى:</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-40"
                />
              </div>
              {(dateFrom || dateTo) && (
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => { setDateFrom(''); setDateTo(''); }}
                >
                  مسح الفلتر
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div ref={printRef}>
              <div className="header text-center mb-6 pb-4 border-b-2 border-gray-800">
                <h1 className="text-2xl font-bold text-gray-800 mb-1">{selectedSupplier.name}</h1>
                <h2 className="text-gray-600">كشف حساب مورد</h2>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-6 bg-gray-50 p-4 rounded-lg text-sm">
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">اسم المورد:</span>
                  <span>{selectedSupplier.name}</span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">رقم الهاتف:</span>
                  <span>{selectedSupplier.phone || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">النوع:</span>
                  <span>{getSupplierTypeName(selectedSupplier.supplierType)}</span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">المدينة:</span>
                  <span>{selectedSupplier.city || '-'}</span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">تاريخ الكشف:</span>
                  <span>{new Date().toLocaleDateString('ar-SA')}</span>
                </div>
                <div className="flex gap-2">
                  <span className="font-bold text-gray-600">الفترة:</span>
                  <span>كامل الحساب</span>
                </div>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-gray-800 text-white">
                    <tr>
                      <th className="text-right p-3">التاريخ</th>
                      <th className="text-right p-3">المرجع</th>
                      <th className="text-right p-3">البيان</th>
                      <th className="text-right p-3">مدين</th>
                      <th className="text-right p-3">دائن</th>
                      <th className="text-right p-3">الرصيد</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t, index) => (
                      <tr key={index} className="border-t hover:bg-gray-50">
                        <td className="p-3">{t.date}</td>
                        <td className="p-3">{t.reference}</td>
                        <td className="p-3">{t.description}</td>
                        <td className="p-3 text-red-600">{t.debit > 0 ? t.debit.toLocaleString() : '-'}</td>
                        <td className="p-3 text-green-600">{t.credit > 0 ? t.credit.toLocaleString() : '-'}</td>
                        <td className="p-3 font-medium">{t.balance.toLocaleString()}</td>
                      </tr>
                    ))}
                    <tr className="bg-gray-200 font-bold border-t-2 border-gray-400">
                      <td className="p-3" colSpan={3}>الإجمالي</td>
                      <td className="p-3 text-red-600">{totalDebit.toLocaleString()}</td>
                      <td className="p-3 text-green-600">{totalCredit.toLocaleString()}</td>
                      <td className="p-3">{(totalDebit - totalCredit).toLocaleString()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-4 text-center">
                <div className="bg-red-50 p-4 rounded-lg">
                  <p className="text-gray-600 text-sm">إجمالي المدين</p>
                  <p className="text-2xl font-bold text-red-600">{totalDebit.toLocaleString()} ر.س</p>
                </div>
                <div className="bg-green-50 p-4 rounded-lg">
                  <p className="text-gray-600 text-sm">إجمالي الدائن</p>
                  <p className="text-2xl font-bold text-green-600">{totalCredit.toLocaleString()} ر.س</p>
                </div>
                <div className="bg-blue-50 p-4 rounded-lg">
                  <p className="text-gray-600 text-sm">الرصيد الحالي</p>
                  <p className={`text-2xl font-bold ${(totalDebit - totalCredit) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {(totalDebit - totalCredit).toLocaleString()} ر.س
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex items-center gap-3">
            <ClipboardList className="h-6 w-6 text-gray-600" />
            <CardTitle>كشف حساب الموردين</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="mb-4">
            <div className="relative w-72">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="بحث عن مورد..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ClipboardList className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا يوجد موردين</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSuppliers.map(supplier => (
                <Card key={supplier.id} className="border hover:shadow-md transition-shadow">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{supplier.name}</CardTitle>
                    <p className="text-sm text-gray-500">{getSupplierTypeName(supplier.supplierType)}</p>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-600">الرصيد المالي:</span>
                        <span className={Number(supplier.balance) > 0 ? 'text-red-600 font-medium' : 'text-green-600 font-medium'}>
                          {Number(supplier.balance || 0).toLocaleString()} ر.س
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">عهدة المواد:</span>
                        <span className="font-medium">
                          {Number(supplier.materialsBalance || 0).toLocaleString()} ياردة
                        </span>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="w-full mt-3"
                        onClick={() => setSelectedSupplier(supplier)}
                      >
                        <Eye className="h-4 w-4 ml-2" />
                        عرض التفاصيل
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
