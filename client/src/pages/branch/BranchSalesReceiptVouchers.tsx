import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { Printer, Plus, Search, DollarSign, FileText, Calendar, Download, Upload } from 'lucide-react';
import type { ClientReceiptVoucher } from '@shared/schema';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/branch/PaginationControls';
import { fetchBranchData } from '@/lib/branchApi';
import { exportToExcel, parseExcelFile } from '@/lib/excel-utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

interface BranchSalesReceiptVouchersProps {
  branchId: number;
}

export default function BranchSalesReceiptVouchers({ branchId }: BranchSalesReceiptVouchersProps) {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportDateFrom, setExportDateFrom] = useState('');
  const [exportDateTo, setExportDateTo] = useState('');
  const [exportBatchSize, setExportBatchSize] = useState(20);
  const [exportBatchStart, setExportBatchStart] = useState(0);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [selectedImportFile, setSelectedImportFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<{ total: number; success: number; errors: number } | null>(null);
  const [formData, setFormData] = useState({
    amount: '',
    payer: '',
    receiver: '',
    paymentMethod: 'cash',
    receiptDate: new Date().toISOString().split('T')[0],
    description: '',
    notes: ''
  });

  // Fetch receipt vouchers for this branch with branch code
  const { data: vouchers = [], isLoading } = useQuery<ClientReceiptVoucher[]>({
    queryKey: ['/api/client-receipt-vouchers', branchId],
    queryFn: () => fetchBranchData('/api/client-receipt-vouchers', branchId),
    enabled: !!branchId
  });

  // Create receipt voucher mutation
  const createVoucherMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const voucherNumber = `RCV-BR${branchId}-${Date.now()}`;
      return apiRequest('POST', '/api/client-receipt-vouchers', {
        ...data,
        branchId: branchId,
        amount: parseFloat(data.amount),
        voucherNumber,
        status: 'completed'
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/client-receipt-vouchers', branchId] });
      toast({
        title: 'تم بنجاح',
        description: 'تم إضافة سند القبض بنجاح',
      });
      // Reset form and hide it
      setFormData({
        amount: '',
        payer: '',
        receiver: '',
        paymentMethod: 'cash',
        receiptDate: new Date().toISOString().split('T')[0],
        description: '',
        notes: ''
      });
      setShowForm(false);
    },
    onError: (error: any) => {
      console.error('خطأ في إنشاء سند القبض:', error);
      toast({
        title: 'خطأ',
        description: error?.message || 'فشل في إضافة سند القبض',
        variant: 'destructive',
      });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.amount || !formData.payer || !formData.receiver) {
      toast({
        title: 'تنبيه',
        description: 'الرجاء ملء جميع الحقول المطلوبة',
        variant: 'destructive',
      });
      return;
    }
    createVoucherMutation.mutate(formData);
  };

  // Print voucher (Black & White)
  const printVoucher = (voucher: ClientReceiptVoucher) => {
    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>سند قبض - ${voucher.voucherNumber}</title>
        <style>
          @media print { 
            body { margin: 0; padding: 20px; }
            .no-print { display: none; }
          }
          body {
            font-family: Arial, sans-serif;
            direction: rtl;
            margin: 20px;
            background: white;
            color: black;
          }
          .voucher-container {
            border: 3px solid black;
            padding: 30px;
            max-width: 800px;
            margin: 0 auto;
          }
          .header {
            text-align: center;
            border-bottom: 3px solid black;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .title {
            font-size: 32px;
            font-weight: bold;
            color: black;
            margin-bottom: 10px;
          }
          .voucher-number {
            font-size: 18px;
            color: black;
            font-weight: 600;
          }
          .info-section {
            margin: 25px 0;
            padding: 20px;
            border: 2px solid black;
            background: white;
          }
          .info-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 15px;
            padding: 10px 0;
            border-bottom: 1px solid #333;
          }
          .info-row:last-child {
            border-bottom: none;
          }
          .label {
            font-weight: bold;
            color: black;
            font-size: 16px;
          }
          .value {
            color: black;
            font-size: 16px;
            font-weight: 600;
          }
          .amount-section {
            margin: 30px 0;
            padding: 25px;
            border: 3px double black;
            text-align: center;
            background: white;
          }
          .amount-label {
            font-size: 18px;
            font-weight: bold;
            color: black;
            margin-bottom: 10px;
          }
          .amount-value {
            font-size: 36px;
            font-weight: bold;
            color: black;
          }
          .signature-section {
            margin-top: 50px;
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 50px;
          }
          .signature-box {
            text-align: center;
            padding: 20px;
            border-top: 2px solid black;
          }
          .signature-label {
            font-size: 16px;
            font-weight: bold;
            color: black;
            margin-top: 10px;
          }
          .footer {
            margin-top: 40px;
            text-align: center;
            font-size: 13px;
            color: black;
            border-top: 2px solid black;
            padding-top: 15px;
          }
        </style>
      </head>
      <body>
        <div class="voucher-container">
          <div class="header">
            <div class="title">سند قبض مبيعات</div>
            <div class="voucher-number">رقم السند: ${voucher.voucherNumber}</div>
          </div>

          <div class="info-section">
            <div class="info-row">
              <span class="label">التاريخ:</span>
              <span class="value">${new Date(voucher.receiptDate).toLocaleDateString('en-GB')}</span>
            </div>
            <div class="info-row">
              <span class="label">الدافع (من):</span>
              <span class="value">${voucher.payer || 'غير محدد'}</span>
            </div>
            <div class="info-row">
              <span class="label">المستلم (إلى):</span>
              <span class="value">${voucher.receiver || 'غير محدد'}</span>
            </div>
            <div class="info-row">
              <span class="label">طريقة الدفع:</span>
              <span class="value">${
                voucher.paymentMethod === 'cash' ? 'نقدي' :
                voucher.paymentMethod === 'bank_transfer' ? 'تحويل بنكي' :
                voucher.paymentMethod === 'check' ? 'شيك' : voucher.paymentMethod
              }</span>
            </div>
            ${voucher.description ? `
              <div class="info-row">
                <span class="label">الوصف:</span>
                <span class="value">${voucher.description}</span>
              </div>
            ` : ''}
          </div>

          <div class="amount-section">
            <div class="amount-label">المبلغ المستلم</div>
            <div class="amount-value">${parseFloat(voucher.amount as string).toFixed(2)} ريال</div>
          </div>

          ${voucher.notes ? `
            <div class="info-section">
              <div class="label">ملاحظات:</div>
              <div class="value" style="margin-top: 10px;">${voucher.notes}</div>
            </div>
          ` : ''}

          <div class="signature-section">
            <div class="signature-box">
              <div style="height: 60px;"></div>
              <div class="signature-label">توقيع الدافع</div>
              <div style="margin-top: 5px; font-size: 14px;">${voucher.payer || ''}</div>
            </div>
            <div class="signature-box">
              <div style="height: 60px;"></div>
              <div class="signature-label">توقيع المستلم</div>
              <div style="margin-top: 5px; font-size: 14px;">${voucher.receiver || ''}</div>
            </div>
          </div>

          <div class="footer">
            <div style="font-weight: bold;">تاريخ الطباعة: ${new Date().toLocaleString('en-US')}</div>
          </div>
        </div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 500);
    }
  };

  const handleExportExcel = async () => {
    if (!vouchers || vouchers.length === 0) {
      toast({ title: "لا توجد بيانات", description: "لا توجد سندات قبض للتصدير", variant: "destructive" });
      return;
    }
    const vouchersToExport = selectedExportIds.size > 0
      ? filteredVouchers.filter((v) => selectedExportIds.has(v.id))
      : filteredVouchers;
    if (vouchersToExport.length === 0) {
      toast({ title: "لا توجد بيانات", description: "اختر سند واحد على الأقل", variant: "destructive" });
      return;
    }
    try {
      const exportData = vouchersToExport.map((v) => ({
        'رقم السند': v.voucherNumber || '',
        'التاريخ': v.receiptDate ? new Date(v.receiptDate).toLocaleDateString('en-GB') : '',
        'المبلغ': parseFloat(v.amount as string) || 0,
        'المسلم': v.payer || '',
        'المستلم': v.receiver || '',
        'طريقة الدفع': v.paymentMethod === 'cash' ? 'نقداً' : v.paymentMethod === 'bank' ? 'بنك' : v.paymentMethod === 'check' ? 'شيك' : v.paymentMethod || '',
        'الوصف': v.description || '',
        'ملاحظات': v.notes || '',
      }));
      await exportToExcel(exportData, `سندات_قبض_مبيعات_فرع_${branchId}.xlsx`, 'سندات القبض');
      toast({ title: "تم التصدير بنجاح", description: `تم تصدير ${vouchersToExport.length} سند بنجاح` });
      setShowExportDialog(false);
      setSelectedExportIds(new Set());
    } catch (error) {
      console.error('Error exporting:', error);
      toast({ title: "خطأ في التصدير", description: "حدث خطأ أثناء تصدير البيانات", variant: "destructive" });
    }
  };

  const handleImportFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedImportFile(file);
  };

  const resetImportDialog = () => {
    setShowImportDialog(false);
    setSelectedImportFile(null);
    setImportResults(null);
    setImportProgress(0);
  };

  const handleImportExcel = async () => {
    if (!selectedImportFile) {
      toast({ title: "خطأ", description: "يرجى اختيار ملف Excel أولاً", variant: "destructive" });
      return;
    }
    setIsImporting(true);
    setImportProgress(0);
    try {
      const rows = await parseExcelFile(selectedImportFile);
      let success = 0, errors = 0;
      for (let i = 0; i < rows.length; i++) {
        try {
          const row = rows[i];
          const paymentMethodMap: Record<string, string> = { 'نقداً': 'cash', 'نقدا': 'cash', 'نقد': 'cash', 'كاش': 'cash', 'بنك': 'bank', 'تحويل': 'bank', 'شيك': 'check', 'فيزا': 'visa', 'شبكة': 'visa' };
          const rawPayment = (row['طريقة الدفع'] || row['طريقه الدفع'] || '').toString().trim();
          const paymentMethod = paymentMethodMap[rawPayment] || 'cash';
          const voucherNumber = (row['رقم السند'] || row['رقم_السند'] || '').toString().trim() || `RCV-BR${branchId}-${Date.now()}-${i}`;

          const rawAmount = row['المبلغ'] || row['المبلغ '] || row['القيمة'] || row['القيمه'] || 0;
          const amount = parseFloat(String(rawAmount).replace(/[^\d.]/g, '')) || 0;
          if (amount <= 0) {
            console.log(`سطر ${i + 1}: المبلغ غير صالح`, rawAmount);
            errors++;
            setImportProgress(Math.round(((i + 1) / rows.length) * 100));
            continue;
          }

          let receiptDate = new Date().toISOString().split('T')[0];
          const rawDate = row['التاريخ'] || row['تاريخ'];
          if (rawDate) {
            try {
              if (typeof rawDate === 'number') {
                const excelEpoch = new Date(1899, 11, 30);
                const d = new Date(excelEpoch.getTime() + rawDate * 86400000);
                receiptDate = d.toISOString().split('T')[0];
              } else {
                const d = new Date(rawDate);
                if (!isNaN(d.getTime())) {
                  receiptDate = d.toISOString().split('T')[0];
                }
              }
            } catch { }
          }

          const res = await fetch('/api/client-receipt-vouchers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              branchId,
              amount,
              payer: (row['المسلم'] || row['الدافع'] || row['من'] || '').toString().trim(),
              receiver: (row['المستلم'] || row['إلى'] || '').toString().trim(),
              paymentMethod,
              receiptDate,
              description: (row['الوصف'] || row['البيان'] || '').toString().trim(),
              notes: (row['ملاحظات'] || row['ملاحظه'] || '').toString().trim(),
              voucherNumber,
              status: 'completed'
            })
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            console.error(`سطر ${i + 1} فشل:`, errData);
            errors++;
          } else {
            success++;
          }
        } catch (err) {
          console.error(`خطأ في سطر ${i + 1}:`, err);
          errors++;
        }
        setImportProgress(Math.round(((i + 1) / rows.length) * 100));
      }
      setImportResults({ total: rows.length, success, errors });
      queryClient.invalidateQueries({ queryKey: ['/api/client-receipt-vouchers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/client-receipt-vouchers', branchId] });
      toast({ title: "تم الاستيراد", description: `نجح: ${success}، فشل: ${errors}` });
    } catch (err) {
      console.error("فشل قراءة الملف:", err);
      toast({ title: "خطأ", description: "فشل في قراءة الملف", variant: "destructive" });
    }
    setIsImporting(false);
  };

  // Filter vouchers
  const filteredVouchers = vouchers.filter(voucher => {
    // فلتر البحث النصي
    const matchesSearch = (
      voucher.voucherNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      voucher.payer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      voucher.receiver?.toLowerCase().includes(searchTerm.toLowerCase())
    );
    
    // فلتر التاريخ (من/إلى)
    let matchesDate = true;
    if (voucher.receiptDate) {
      const voucherDate = new Date(voucher.receiptDate).toISOString().split('T')[0];
      if (startDate && voucherDate < startDate) matchesDate = false;
      if (endDate && voucherDate > endDate) matchesDate = false;
    }
    
    return matchesSearch && matchesDate;
  });

  const {
    currentPage,
    setCurrentPage,
    pageCount,
    paginatedData,
    startIndex,
    endIndex
  } = usePagination({
    data: filteredVouchers,
    itemsPerPage: 10,
    resetTriggers: [searchTerm, startDate, endDate]
  });

  // Calculate statistics
  const totalAmount = filteredVouchers.reduce((sum, v) => sum + parseFloat(v.amount as string || '0'), 0);
  const todayVouchers = filteredVouchers.filter(v => 
    new Date(v.receiptDate).toDateString() === new Date().toDateString()
  ).length;

  return (
    <div className="container mx-auto p-6 space-y-6" dir="rtl">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900">سندات قبض المبيعات</h1>
        <p className="text-gray-600 mt-2">إدارة سندات قبض المبيعات والمدفوعات</p>
      </div>

      {/* Add Button */}
      <div className="flex justify-end gap-2 flex-wrap">
        <Button onClick={() => setShowExportDialog(true)} variant="outline" className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300">
          <Download className="h-4 w-4 ml-2" />تصدير Excel
        </Button>
        <Button onClick={() => setShowImportDialog(true)} variant="outline" className="bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-300">
          <Upload className="h-4 w-4 ml-2" />استيراد Excel
        </Button>
        <Button
          onClick={() => setShowForm(!showForm)}
          className="bg-blue-600 hover:bg-blue-700 text-white"
          data-testid="button-toggle-form"
        >
          <Plus className="w-4 h-4 ml-2" />
          {showForm ? 'إخفاء النموذج' : 'إضافة سند قبض جديد'}
        </Button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-gray-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">إجمالي السندات</p>
                <p className="text-2xl font-bold text-gray-900">{filteredVouchers.length}</p>
              </div>
              <FileText className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-gray-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">سندات اليوم</p>
                <p className="text-2xl font-bold text-green-600">{todayVouchers}</p>
              </div>
              <Calendar className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border border-gray-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">إجمالي المبالغ</p>
                <p className="text-2xl font-bold text-purple-600">{totalAmount.toFixed(2)} ر.س</p>
              </div>
              <DollarSign className="w-8 h-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add New Voucher Form */}
      {showForm && (
        <Card className="border border-gray-200">
        <CardHeader>
          <CardTitle className="text-gray-900 flex items-center gap-2">
            <Plus className="w-5 h-5" />
            إضافة سند قبض جديد
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-2">المبلغ (ريال) *</label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  placeholder="0.00"
                  data-testid="input-amount"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">الدافع (من) *</label>
                <Input
                  value={formData.payer}
                  onChange={(e) => setFormData({ ...formData, payer: e.target.value })}
                  placeholder="اسم الشخص الذي يعطي المال"
                  data-testid="input-payer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">المستلم (إلى) *</label>
                <Input
                  value={formData.receiver}
                  onChange={(e) => setFormData({ ...formData, receiver: e.target.value })}
                  placeholder="اسم الشخص الذي يستلم المال"
                  data-testid="input-receiver"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">طريقة الدفع</label>
                <Select
                  value={formData.paymentMethod}
                  onValueChange={(value) => setFormData({ ...formData, paymentMethod: value })}
                >
                  <SelectTrigger data-testid="select-payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">نقدي</SelectItem>
                    <SelectItem value="bank_transfer">تحويل بنكي</SelectItem>
                    <SelectItem value="check">شيك</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">التاريخ</label>
                <Input
                  type="date"
                  value={formData.receiptDate}
                  onChange={(e) => setFormData({ ...formData, receiptDate: e.target.value })}
                  data-testid="input-date"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-2">الوصف</label>
                <Input
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="وصف السند"
                  data-testid="input-description"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-2">ملاحظات</label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="ملاحظات إضافية"
                  rows={3}
                  data-testid="input-notes"
                />
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                type="submit"
                className="flex-1 bg-blue-600 hover:bg-blue-700"
                disabled={createVoucherMutation.isPending}
                data-testid="button-submit"
              >
                {createVoucherMutation.isPending ? 'جاري الحفظ...' : 'حفظ سند القبض'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowForm(false)}
                className="px-8"
                data-testid="button-cancel"
              >
                إلغاء
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      )}

      {/* Search and Date Filters */}
      <Card className="border border-gray-200">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute right-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="البحث برقم السند، العميل، الدافع، أو المستلم..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
                data-testid="input-search"
              />
            </div>
            <div>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                placeholder="من تاريخ"
              />
            </div>
            <div className="flex gap-2">
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                placeholder="إلى تاريخ"
              />
              {(startDate || endDate) && (
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => { setStartDate(''); setEndDate(''); }}
                  className="whitespace-nowrap"
                >
                  مسح
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Vouchers Table */}
      <Card className="border border-gray-200">
        <CardHeader>
          <CardTitle className="text-gray-900">سندات القبض</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow className="border-b border-gray-200">
                <TableHead className="text-right font-semibold text-gray-700">رقم السند</TableHead>
                <TableHead className="text-right font-semibold text-gray-700">التاريخ</TableHead>
                <TableHead className="text-right font-semibold text-gray-700">الدافع</TableHead>
                <TableHead className="text-right font-semibold text-gray-700">المستلم</TableHead>
                <TableHead className="text-right font-semibold text-gray-700">المبلغ</TableHead>
                <TableHead className="text-right font-semibold text-gray-700">الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    جاري التحميل...
                  </TableCell>
                </TableRow>
              ) : filteredVouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    لا توجد سندات قبض
                  </TableCell>
                </TableRow>
              ) : (
                paginatedData.map((voucher) => {
                  return (
                    <TableRow key={voucher.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <TableCell className="font-medium text-gray-900">
                        {voucher.voucherNumber}
                      </TableCell>
                      <TableCell className="text-gray-700">
                        {new Date(voucher.receiptDate).toLocaleDateString('en-GB')}
                      </TableCell>
                      <TableCell className="text-gray-700">{voucher.payer || 'غير محدد'}</TableCell>
                      <TableCell className="text-gray-700">{voucher.receiver || 'غير محدد'}</TableCell>
                      <TableCell className="font-semibold text-gray-900">
                        {parseFloat(voucher.amount as string).toFixed(2)} ر.س
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => printVoucher(voucher)}
                          className="text-gray-900 hover:text-black hover:bg-gray-100 border-gray-900"
                          data-testid={`button-print-${voucher.id}`}
                        >
                          <Printer className="w-4 h-4 ml-1" />
                          طباعة
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <PaginationControls
            currentPage={currentPage}
            pageCount={pageCount}
            totalItems={filteredVouchers.length}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={setCurrentPage}
            itemName="سند قبض"
          />
        </CardContent>
      </Card>
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) { setSelectedExportIds(new Set()); } }}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>تصدير سندات القبض إلى Excel</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع السندات ({filteredVouchers.length})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> سند من أصل {filteredVouchers.length}</span>
                }
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded"
                  checked={filteredVouchers.length > 0 && selectedExportIds.size === filteredVouchers.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedExportIds(new Set(filteredVouchers.map((v) => v.id)));
                    } else {
                      setSelectedExportIds(new Set());
                    }
                  }}
                />
                تحديد الكل
              </label>
              {selectedExportIds.size > 0 && (
                <Button variant="ghost" size="sm" className="text-red-500 text-xs mr-auto" onClick={() => setSelectedExportIds(new Set())}>
                  إلغاء التحديد
                </Button>
              )}
            </div>
            <div className="max-h-[350px] overflow-y-auto space-y-1 border rounded-lg p-2">
              {filteredVouchers.length > 0 ? filteredVouchers.map((v) => (
                <label
                  key={v.id}
                  className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${selectedExportIds.has(v.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-gray-50 border border-transparent'}`}
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded flex-shrink-0"
                    checked={selectedExportIds.has(v.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedExportIds);
                      if (e.target.checked) {
                        newSet.add(v.id);
                      } else {
                        newSet.delete(v.id);
                      }
                      setSelectedExportIds(newSet);
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{v.voucherNumber || `#${v.id}`}</span>
                      <span className="text-sm font-bold text-emerald-700">{parseFloat(v.amount as string || '0').toLocaleString()} ريال</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500 mt-0.5">
                      <span>{v.receiptDate ? new Date(v.receiptDate).toLocaleDateString('en-GB') : ''}</span>
                      <span>{v.payer || ''}</span>
                    </div>
                  </div>
                </label>
              )) : (
                <p className="text-center text-gray-500 py-4">لا توجد سندات قبض</p>
              )}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { setShowExportDialog(false); setSelectedExportIds(new Set()); }}>إلغاء</Button>
              <Button onClick={handleExportExcel} disabled={filteredVouchers.length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} سند` : `تصدير الكل (${filteredVouchers.length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showImportDialog} onOpenChange={(open) => { if (!open) resetImportDialog(); else setShowImportDialog(true); }}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>استيراد سندات قبض من Excel</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded border">
              <p className="font-semibold mb-2">الأعمدة المطلوبة في ملف Excel:</p>
              <div className="flex flex-wrap gap-1">
                {['رقم السند', 'التاريخ', 'المبلغ', 'المسلم', 'المستلم', 'طريقة الدفع', 'الوصف', 'ملاحظات'].map((col) => (
                  <span key={col} className="bg-white px-2 py-0.5 rounded border text-xs">{col}</span>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>اختر ملف Excel</Label>
              <Input type="file" accept=".xlsx,.xls" onChange={handleImportFileSelect} />
            </div>
            {selectedImportFile && (
              <div className="text-sm text-gray-600">
                الملف المحدد: <strong>{selectedImportFile.name}</strong>
              </div>
            )}
            {isImporting && (
              <div className="space-y-2">
                <div className="w-full bg-gray-200 rounded-full h-2.5">
                  <div className="bg-orange-500 h-2.5 rounded-full transition-all" style={{ width: `${importProgress}%` }}></div>
                </div>
                <p className="text-sm text-center text-gray-600">{importProgress}%</p>
              </div>
            )}
            {importResults && (
              <div className="bg-gray-50 p-3 rounded border space-y-1 text-sm">
                <p>إجمالي السجلات: <strong>{importResults.total}</strong></p>
                <p className="text-green-600">نجح: <strong>{importResults.success}</strong></p>
                {importResults.errors > 0 && <p className="text-red-600">فشل: <strong>{importResults.errors}</strong></p>}
              </div>
            )}
            <div className="flex gap-2">
              {!importResults ? (
                <Button onClick={handleImportExcel} disabled={!selectedImportFile || isImporting} className="flex-1 bg-orange-600 hover:bg-orange-700">
                  <Upload className="h-4 w-4 ml-2" />{isImporting ? 'جاري الاستيراد...' : 'استيراد'}
                </Button>
              ) : (
                <Button onClick={resetImportDialog} className="flex-1">إغلاق</Button>
              )}
              {!importResults && <Button variant="outline" onClick={resetImportDialog}>إلغاء</Button>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
