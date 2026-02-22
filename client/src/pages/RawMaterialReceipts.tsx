import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { ArrowDownToLine, Plus, Search, Printer, Link2, Trash2, PackageCheck } from 'lucide-react';

interface Receipt {
  id: number;
  receiptNumber: string;
  receiptDate: string;
  supplierId: number;
  productName: string;
  quantity: number;
  supplierName?: string;
  disburseId?: number;
  notes?: string;
  receivedBy?: string;
  warehouseId?: number;
  warehouseName?: string;
  isTransferred?: boolean;
}

interface Warehouse {
  id: number;
  name: string;
}

interface Supplier {
  id: number;
  name: string;
}

interface Disburse {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  supplierId: number;
  supplierName?: string;
  rawMaterialId: number;
  materialName?: string;
  quantity: number;
  purpose: string;
  status: string;
}

interface ReceiptItem {
  productName: string;
  quantity: string;
}

export default function RawMaterialReceipts() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // قائمة عناصر سند الاستلام (منتجات متعددة)
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([
    { productName: '', quantity: '' }
  ]);

  const [newReceipt, setNewReceipt] = useState({
    receiptNumber: '',
    receiptDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    notes: '',
    disburseId: '',
    quantityPerBatch: '',
    piecesPerBatch: '',
    pieceRate: '',
    receivedBy: '',
    warehouseId: ''
  });

  // إضافة عنصر جديد للقائمة
  const addReceiptItem = () => {
    setReceiptItems([...receiptItems, { productName: '', quantity: '' }]);
  };

  // حذف عنصر من القائمة
  const removeReceiptItem = (index: number) => {
    if (receiptItems.length > 1) {
      setReceiptItems(receiptItems.filter((_, i) => i !== index));
    }
  };

  // تحديث عنصر في القائمة
  const updateReceiptItem = (index: number, field: keyof ReceiptItem, value: string) => {
    const updated = [...receiptItems];
    updated[index] = { ...updated[index], [field]: value };
    setReceiptItems(updated);
  };

  const { data: receipts = [], isLoading } = useQuery<Receipt[]>({
    queryKey: ['/api/supplier-receipts'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const { data: disburses = [] } = useQuery<Disburse[]>({
    queryKey: ['/api/raw-material-disburse'],
  });

  const { data: warehouses = [] } = useQuery<Warehouse[]>({
    queryKey: ['/api/warehouses'],
  });

  // سندات الصرف المعلقة فقط
  const pendingDisburses = disburses.filter(d => d.status === 'pending');

  // حسابات معدل التحويل
  const totalQuantity = receiptItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const quantityPerBatch = Number(newReceipt.quantityPerBatch) || 0;
  const piecesPerBatch = Number(newReceipt.piecesPerBatch) || 0;
  const pieceRate = Number(newReceipt.pieceRate) || 0;

  const numberOfBatches = quantityPerBatch > 0 ? Math.floor(totalQuantity / quantityPerBatch) : 0;
  const expectedPieces = numberOfBatches * piecesPerBatch;
  const expectedTotalRate = expectedPieces * pieceRate;
  const remainingFabric = totalQuantity - (numberOfBatches * quantityPerBatch);

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/supplier-receipts', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/supplier-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      setIsAddOpen(false);
      resetForm();
      toast({ title: 'تم إضافة سند الاستلام بنجاح' });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || 'خطأ في إضافة السند';
      toast({ title: errorMessage, variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/supplier-receipts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/supplier-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      toast({ title: 'تم حذف سند الاستلام بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف السند', variant: 'destructive' });
    }
  });

  const handleDelete = (id: number) => {
    if (confirm('هل أنت متأكد من حذف هذا السند؟')) {
      deleteMutation.mutate(id);
    }
  };

  const transferMutation = useMutation({
    mutationFn: (id: number) => apiRequest('POST', `/api/supplier-receipts/${id}/transfer`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/supplier-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/warehouse-items'] });
      toast({ title: 'تم ترحيل البضاعة للمستودع بنجاح' });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || 'خطأ في ترحيل البضاعة';
      toast({ title: errorMessage, variant: 'destructive' });
    }
  });

  const handleTransfer = (receipt: Receipt) => {
    if (!receipt.warehouseId) {
      toast({ title: 'لم يتم تحديد مستودع لهذا السند', variant: 'destructive' });
      return;
    }
    if (receipt.isTransferred) {
      toast({ title: 'تم ترحيل هذا السند مسبقاً', variant: 'destructive' });
      return;
    }
    if (confirm(`هل تريد ترحيل ${Number(receipt.quantity).toLocaleString()} من "${receipt.productName}" إلى المستودع؟`)) {
      transferMutation.mutate(receipt.id);
    }
  };

  const resetForm = () => {
    setNewReceipt({
      receiptNumber: '',
      receiptDate: new Date().toISOString().split('T')[0],
      supplierId: '',
      notes: '',
      disburseId: '',
      quantityPerBatch: '',
      piecesPerBatch: '',
      pieceRate: '',
      receivedBy: '',
      warehouseId: ''
    });
    setReceiptItems([{ productName: '', quantity: '' }]);
  };

  const handleDisburseSelect = (disburseId: string) => {
    if (!disburseId) {
      resetForm();
      return;
    }
    const selectedDisburse = disburses.find(d => d.id === Number(disburseId));
    if (selectedDisburse) {
      setNewReceipt({
        ...newReceipt,
        disburseId: disburseId,
        supplierId: String(selectedDisburse.supplierId),
        notes: `مرتبط بسند صرف رقم ${selectedDisburse.voucherNumber}`,
        quantityPerBatch: '70',
        piecesPerBatch: '5',
        pieceRate: '3.5'
      });
      setReceiptItems([{
        productName: `منتج من ${selectedDisburse.materialName || 'مادة خام'}`,
        quantity: String(selectedDisburse.quantity)
      }]);
    }
  };

  const handleSubmit = async () => {
    if (!newReceipt.receiptNumber || !newReceipt.supplierId) {
      toast({ title: 'يرجى تعبئة جميع الحقول المطلوبة', variant: 'destructive' });
      return;
    }

    // التحقق من صحة جميع العناصر
    for (let i = 0; i < receiptItems.length; i++) {
      const item = receiptItems[i];
      if (!item.productName) {
        toast({ title: `يرجى إدخال اسم المنتج للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
      const qty = Number(item.quantity);
      if (!qty || qty <= 0) {
        toast({ title: `يرجى إدخال كمية صحيحة للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
    }

    // إرسال كل عنصر كسند منفصل بنفس رقم السند
    try {
      for (let i = 0; i < receiptItems.length; i++) {
        const item = receiptItems[i];
        await apiRequest('POST', '/api/supplier-receipts', {
          ...newReceipt,
          supplierId: Number(newReceipt.supplierId),
          productName: item.productName,
          quantity: Number(item.quantity),
          disburseId: newReceipt.disburseId ? Number(newReceipt.disburseId) : null,
          warehouseId: newReceipt.warehouseId ? Number(newReceipt.warehouseId) : null
        });
      }

      queryClient.invalidateQueries({ queryKey: ['/api/supplier-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      setIsAddOpen(false);
      resetForm();
      toast({ title: 'تم إضافة سند الاستلام بنجاح' });
    } catch (error: any) {
      toast({ title: error?.message || 'خطأ في إضافة السند', variant: 'destructive' });
    }
  };

  const getPurposeName = (purpose: string) => {
    const purposes: Record<string, string> = {
      'embroidery': 'تطريز',
      'sewing': 'خياطة'
    };
    return purposes[purpose] || purpose;
  };

  const formatDate = (date: any): string => {
    if (!date) return '-';
    if (typeof date === 'string') return date.split('T')[0];
    if (date instanceof Date) return date.toISOString().split('T')[0];
    return '-';
  };

  const handlePrint = (receipt: Receipt) => {
    const supplier = suppliers.find(s => s.id === receipt.supplierId);
    const warehouse = warehouses.find(w => w.id === receipt.warehouseId);
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <title>سند استلام منتجات</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 20px; direction: rtl; background: white; }
          .container { max-width: 600px; margin: 0 auto; }
          
          .header { text-align: center; padding: 20px; border-bottom: 2px solid #000; }
          .header h1 { font-size: 24px; font-weight: bold; margin-bottom: 5px; }
          .header p { font-size: 14px; }
          
          .info-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
          .info-table td { padding: 8px 12px; border: 1px solid #000; }
          .info-table .label { background: #f0f0f0; font-weight: bold; width: 30%; }
          
          .section-title { background: #000; color: white; padding: 8px 12px; font-weight: bold; font-size: 14px; margin-top: 20px; }
          
          .data-table { width: 100%; border-collapse: collapse; }
          .data-table td { padding: 10px 12px; border: 1px solid #000; }
          .data-table .label { width: 40%; font-weight: 500; }
          .data-table .value { font-weight: bold; }
          
          .signature-section { display: flex; margin-top: 40px; padding-top: 20px; }
          .signature-box { flex: 1; text-align: center; }
          .signature-line { border-top: 1px solid #000; width: 150px; margin: 50px auto 8px; padding-top: 8px; font-size: 12px; }
          
          .footer { text-align: center; margin-top: 30px; font-size: 12px; color: #333; }
          
          @media print { body { padding: 10px; } }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>سند استلام منتجات</h1>
            <p>رقم السند: ${receipt.receiptNumber}</p>
          </div>

          <table class="info-table">
            <tr>
              <td class="label">التاريخ</td>
              <td>${formatDate(receipt.receiptDate)}</td>
              <td class="label">المورد</td>
              <td>${supplier?.name || receipt.supplierName || '-'}</td>
            </tr>
          </table>

          <div class="section-title">تفاصيل المنتجات المستلمة</div>
          <table class="data-table">
            <tr>
              <td class="label">اسم المنتج</td>
              <td class="value">${receipt.productName}</td>
            </tr>
            <tr>
              <td class="label">الكمية المستلمة</td>
              <td class="value">${Number(receipt.quantity).toLocaleString()}</td>
            </tr>
            ${receipt.receivedBy ? `
            <tr>
              <td class="label">الشخص المستلم</td>
              <td class="value">${receipt.receivedBy}</td>
            </tr>
            ` : ''}
            ${warehouse || receipt.warehouseName ? `
            <tr>
              <td class="label">المستودع</td>
              <td class="value">${warehouse?.name || receipt.warehouseName}</td>
            </tr>
            ` : ''}
            ${receipt.notes ? `
            <tr>
              <td class="label">ملاحظات</td>
              <td class="value">${receipt.notes}</td>
            </tr>
            ` : ''}
          </table>

          <div class="signature-section">
            <div class="signature-box">
              <div class="signature-line">توقيع المستلم</div>
            </div>
            <div class="signature-box">
              <div class="signature-line">توقيع المسلّم</div>
            </div>
          </div>

          <div class="footer">
            تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}
          </div>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  const filteredReceipts = receipts.filter(r => 
    String(r.receiptNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(r.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(r.productName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <ArrowDownToLine className="h-6 w-6 text-gray-600" />
              <CardTitle>استلام من المورد</CardTitle>
            </div>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  سند استلام جديد
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>سند استلام منتجات جديد</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>رقم السند *</Label>
                      <Input
                        value={newReceipt.receiptNumber}
                        onChange={(e) => setNewReceipt({...newReceipt, receiptNumber: e.target.value})}
                      />
                    </div>
                    <div>
                      <Label>التاريخ</Label>
                      <Input
                        type="date"
                        value={newReceipt.receiptDate}
                        onChange={(e) => setNewReceipt({...newReceipt, receiptDate: e.target.value})}
                      />
                    </div>
                  </div>

                  {/* ربط بسند صرف */}
                  {pendingDisburses.length > 0 && (
                    <div className="border rounded-lg p-3 bg-blue-50">
                      <div className="flex items-center gap-2 mb-2">
                        <Link2 className="h-4 w-4 text-blue-600" />
                        <Label className="text-blue-600 font-medium">ربط بسند صرف (اختياري)</Label>
                      </div>
                      <Select value={newReceipt.disburseId} onValueChange={handleDisburseSelect}>
                        <SelectTrigger>
                          <SelectValue placeholder="اختر سند صرف لربطه..." />
                        </SelectTrigger>
                        <SelectContent>
                          {pendingDisburses.map(d => (
                            <SelectItem key={d.id} value={String(d.id)}>
                              سند #{d.voucherNumber} - {d.supplierName} ({Number(d.quantity).toLocaleString()} {getPurposeName(d.purpose)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  <div>
                    <Label>المورد *</Label>
                    <Select value={newReceipt.supplierId} onValueChange={(v) => setNewReceipt({...newReceipt, supplierId: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر المورد" />
                      </SelectTrigger>
                      <SelectContent>
                        {suppliers.map(s => (
                          <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {/* قائمة المنتجات المستلمة */}
                  <div className="border rounded-lg p-4 bg-gray-50">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="font-medium">المنتجات المستلمة *</h4>
                      <Button type="button" variant="outline" size="sm" onClick={addReceiptItem}>
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة منتج
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {receiptItems.map((item, index) => (
                        <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-white rounded-lg border">
                          <div className="col-span-6">
                            <Label className="text-xs">اسم المنتج</Label>
                            <Input
                              value={item.productName}
                              onChange={(e) => updateReceiptItem(index, 'productName', e.target.value)}
                              placeholder="مثال: ثوب مطرز"
                            />
                          </div>
                          <div className="col-span-4">
                            <Label className="text-xs">الكمية المستلمة</Label>
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={item.quantity}
                              onChange={(e) => updateReceiptItem(index, 'quantity', e.target.value)}
                              placeholder="الكمية"
                            />
                          </div>
                          <div className="col-span-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeReceiptItem(index)}
                              disabled={receiptItems.length === 1}
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label>الشخص المستلم</Label>
                    <Input
                      value={newReceipt.receivedBy}
                      onChange={(e) => setNewReceipt({...newReceipt, receivedBy: e.target.value})}
                      placeholder="اسم الشخص المستلم"
                    />
                  </div>
                  <div>
                    <Label>المستودع (اختياري)</Label>
                    <Select value={newReceipt.warehouseId} onValueChange={(v) => setNewReceipt({...newReceipt, warehouseId: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر المستودع للإضافة التلقائية" />
                      </SelectTrigger>
                      <SelectContent>
                        {warehouses.map(w => (
                          <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {newReceipt.warehouseId && (
                      <p className="text-xs text-green-600 mt-1">سيتم إضافة الكمية تلقائياً للمستودع</p>
                    )}
                  </div>

                  {/* قسم معدل التحويل */}
                  <div className="border-t pt-4 mt-2">
                    <h4 className="font-medium text-gray-700 mb-3">معدل التحويل (اختياري)</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label className="text-sm">كمية لكل دفعة</Label>
                        <Input
                          type="number"
                          placeholder="مثال: 70 ياردة"
                          value={newReceipt.quantityPerBatch}
                          onChange={(e) => setNewReceipt({...newReceipt, quantityPerBatch: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label className="text-sm">عدد قطع لكل دفعة</Label>
                        <Input
                          type="number"
                          placeholder="مثال: 5 قطع"
                          value={newReceipt.piecesPerBatch}
                          onChange={(e) => setNewReceipt({...newReceipt, piecesPerBatch: e.target.value})}
                        />
                      </div>
                    </div>
                    
                    <div className="mt-3">
                      <Label className="text-sm">أجرة القطعة (ريال)</Label>
                      <Input
                        type="number"
                        step="0.5"
                        placeholder="مثال: 3.5 ريال"
                        value={newReceipt.pieceRate}
                        onChange={(e) => setNewReceipt({...newReceipt, pieceRate: e.target.value})}
                      />
                    </div>

                    {/* النتائج المحسوبة */}
                    {totalQuantity > 0 && quantityPerBatch > 0 && piecesPerBatch > 0 && (
                      <div className="bg-gray-50 rounded-lg p-3 mt-3 space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">عدد الدفعات:</span>
                          <span className="font-medium">{numberOfBatches} دفعة</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">عدد القطع المتوقعة:</span>
                          <span className="font-bold text-blue-600">{expectedPieces} قطعة</span>
                        </div>
                        {pieceRate > 0 && (
                          <div className="flex justify-between border-t pt-2">
                            <span className="text-gray-600">إجمالي الأجرة المتوقعة:</span>
                            <span className="font-bold text-green-600">{expectedTotalRate.toLocaleString()} ر.س</span>
                          </div>
                        )}
                        {remainingFabric > 0 && (
                          <div className="flex justify-between text-orange-600">
                            <span>المتبقي من القماش:</span>
                            <span className="font-medium">{remainingFabric} ياردة</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label>ملاحظات</Label>
                    <Input
                      value={newReceipt.notes}
                      onChange={(e) => setNewReceipt({...newReceipt, notes: e.target.value})}
                    />
                  </div>
                  <Button onClick={handleSubmit} className="w-full" disabled={addMutation.isPending}>
                    {addMutation.isPending ? 'جاري الحفظ...' : 'حفظ'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="mb-4">
            <div className="relative w-72">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="بحث..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : filteredReceipts.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ArrowDownToLine className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد سندات استلام</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">رقم السند</th>
                    <th className="text-right p-3 font-medium">التاريخ</th>
                    <th className="text-right p-3 font-medium">المورد</th>
                    <th className="text-right p-3 font-medium">المنتج</th>
                    <th className="text-right p-3 font-medium">الكمية</th>
                    <th className="text-right p-3 font-medium">المستلم</th>
                    <th className="text-right p-3 font-medium">المستودع</th>
                    <th className="text-right p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReceipts.map((receipt) => (
                    <tr key={receipt.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{receipt.receiptNumber}</td>
                      <td className="p-3">{formatDate(receipt.receiptDate)}</td>
                      <td className="p-3">{receipt.supplierName || '-'}</td>
                      <td className="p-3">{receipt.productName}</td>
                      <td className="p-3">{Number(receipt.quantity).toLocaleString()}</td>
                      <td className="p-3">{receipt.receivedBy || '-'}</td>
                      <td className="p-3">
                        {receipt.warehouseName ? (
                          <span className="text-green-600">{receipt.warehouseName}</span>
                        ) : '-'}
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1">
                          {receipt.warehouseId && !receipt.isTransferred && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => handleTransfer(receipt)}
                              className="text-blue-600 hover:text-blue-800"
                              disabled={transferMutation.isPending}
                              title="ترحيل للمستودع"
                            >
                              <PackageCheck className="h-4 w-4" />
                            </Button>
                          )}
                          {receipt.isTransferred && (
                            <span className="text-green-600 text-xs px-2 py-1">تم الترحيل</span>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => handlePrint(receipt)}>
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDelete(receipt.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
