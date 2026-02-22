import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { ArrowUpFromLine, Plus, Search, Printer, Trash2 } from 'lucide-react';

interface Disburse {
  id: number;
  voucherNumber: string;
  voucherDate: string | Date | any;
  supplierId: number;
  rawMaterialId: number;
  quantity: number;
  purpose: string;
  status: string;
  supplierName?: string | any;
  materialName?: string | any;
  notes?: string | any;
  createdAt?: string | Date | any;
  expectedPieces?: number;
  pieceRate?: number;
  expectedAmount?: number;
  receivedPieces?: number;
  remainingPieces?: number;
}

interface Material {
  id: number;
  name: string;
  quantity: number;
}

interface Supplier {
  id: number;
  name: string;
}

interface DisburseItem {
  rawMaterialId: string;
  quantity: string;
}

export default function RawMaterialDisburse() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // قائمة عناصر سند الصرف (مواد متعددة)
  const [disburseItems, setDisburseItems] = useState<DisburseItem[]>([
    { rawMaterialId: '', quantity: '' }
  ]);

  const [newDisburse, setNewDisburse] = useState({
    voucherNumber: '',
    voucherDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    purpose: 'embroidery',
    notes: '',
    quantityPerBatch: '',
    piecesPerBatch: '',
    pieceRate: ''
  });

  // إضافة عنصر جديد للقائمة
  const addDisburseItem = () => {
    setDisburseItems([...disburseItems, { rawMaterialId: '', quantity: '' }]);
  };

  // حذف عنصر من القائمة
  const removeDisburseItem = (index: number) => {
    if (disburseItems.length > 1) {
      setDisburseItems(disburseItems.filter((_, i) => i !== index));
    }
  };

  // تحديث عنصر في القائمة
  const updateDisburseItem = (index: number, field: keyof DisburseItem, value: string) => {
    const updated = [...disburseItems];
    updated[index] = { ...updated[index], [field]: value };
    setDisburseItems(updated);
  };

  // حسابات معدل التحويل (للعنصر الأول كمؤشر)
  const totalQuantity = disburseItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const quantityPerBatch = Number(newDisburse.quantityPerBatch) || 0;
  const piecesPerBatch = Number(newDisburse.piecesPerBatch) || 0;
  const pieceRate = Number(newDisburse.pieceRate) || 0;

  const numberOfBatches = quantityPerBatch > 0 ? Math.floor(totalQuantity / quantityPerBatch) : 0;
  const expectedPieces = numberOfBatches * piecesPerBatch;
  const expectedTotalRate = expectedPieces * pieceRate;
  const remainingFabric = totalQuantity - (numberOfBatches * quantityPerBatch);

  const { data: disburses = [], isLoading } = useQuery<Disburse[]>({
    queryKey: ['/api/raw-material-disburse'],
  });

  const { data: materials = [] } = useQuery<Material[]>({
    queryKey: ['/api/raw-materials'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-disburse', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddOpen(false);
      resetDisburseForm();
      toast({ title: 'تم إضافة سند الصرف بنجاح' });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || 'خطأ في إضافة السند';
      toast({ title: errorMessage, variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/raw-material-disburse/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      toast({ title: 'تم حذف سند الصرف بنجاح' });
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

  const resetDisburseForm = () => {
    setNewDisburse({
      voucherNumber: '',
      voucherDate: new Date().toISOString().split('T')[0],
      supplierId: '',
      purpose: 'embroidery',
      notes: '',
      quantityPerBatch: '',
      piecesPerBatch: '',
      pieceRate: ''
    });
    setDisburseItems([{ rawMaterialId: '', quantity: '' }]);
  };

  const handleSubmit = async () => {
    if (!newDisburse.voucherNumber || !newDisburse.supplierId) {
      toast({ title: 'يرجى تعبئة جميع الحقول المطلوبة', variant: 'destructive' });
      return;
    }

    // التحقق من صحة جميع العناصر
    for (let i = 0; i < disburseItems.length; i++) {
      const item = disburseItems[i];
      if (!item.rawMaterialId) {
        toast({ title: `يرجى اختيار المادة الخام للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
      const qty = Number(item.quantity);
      if (!qty || qty <= 0) {
        toast({ title: `يرجى إدخال كمية صحيحة للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
      
      const selectedMaterial = materials.find(m => m.id === Number(item.rawMaterialId));
      if (selectedMaterial && qty > Number(selectedMaterial.quantity || 0)) {
        toast({ 
          title: `الكمية المطلوبة للعنصر ${i + 1} (${qty}) أكبر من المتوفر (${Number(selectedMaterial.quantity || 0)})`, 
          variant: 'destructive' 
        });
        return;
      }
    }

    // إرسال كل عنصر كسند منفصل بنفس رقم السند
    try {
      for (let i = 0; i < disburseItems.length; i++) {
        const item = disburseItems[i];
        await apiRequest('POST', '/api/raw-material-disburse', {
          ...newDisburse,
          supplierId: Number(newDisburse.supplierId),
          rawMaterialId: Number(item.rawMaterialId),
          quantity: Number(item.quantity)
        });
      }

      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddOpen(false);
      resetDisburseForm();
      toast({ title: 'تم إضافة سند الصرف بنجاح' });
    } catch (error: any) {
      toast({ title: error?.message || 'خطأ في إضافة السند', variant: 'destructive' });
    }
  };

  const filteredDisburses = disburses.filter(d => 
    String(d.voucherNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(d.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  // دالة تحويل التاريخ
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

  // دالة آمنة لتحويل أي قيمة لنص
  const safeString = (val: any): string => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'string') return val || '-';
    if (typeof val === 'object') return '-';
    return String(val);
  };

  // تحويل البيانات للتأكد من عدم وجود كائنات
  const safeDisburses = filteredDisburses.map(d => ({
    id: d.id,
    voucherNumber: safeString(d.voucherNumber),
    voucherDate: formatDate(d.voucherDate),
    supplierName: safeString(d.supplierName),
    materialName: safeString(d.materialName),
    quantity: Number(d.quantity) || 0,
    purpose: safeString(d.purpose),
    status: safeString(d.status) || 'pending',
    supplierId: (d as any).supplierId,
    rawMaterialId: (d as any).rawMaterialId,
    expectedPieces: Number((d as any).expectedPieces) || 0,
    pieceRate: Number((d as any).pieceRate) || 0,
    expectedAmount: Number((d as any).expectedAmount) || 0,
    receivedPieces: Number((d as any).receivedPieces) || 0,
    remainingPieces: Number((d as any).remainingPieces) || 0,
  }));

  const getPurposeName = (purpose: string) => {
    const purposes: Record<string, string> = {
      'embroidery': 'تطريز',
      'sewing': 'خياطة'
    };
    return purposes[purpose] || purpose;
  };

  const handlePrint = (disburse: any) => {
    const supplier = suppliers.find(s => s.id === Number(disburse.supplierId)) || { name: disburse.supplierName };
    const material = materials.find(m => m.id === Number(disburse.rawMaterialId)) || { name: disburse.materialName };
    
    // استخدام البيانات المحفوظة فعلياً من السند
    const quantity = Number(disburse.quantity) || 0;
    const quantityPerBatch = Number(disburse.quantityPerBatch) || 0;
    const piecesPerBatch = Number(disburse.piecesPerBatch) || 0;
    const pieceRate = Number(disburse.pieceRate) || 0;
    const expectedPieces = Number(disburse.expectedPieces) || 0;
    const expectedAmount = Number(disburse.expectedAmount) || 0;
    
    // للسندات القديمة بدون بيانات الدفعات، نحسب عدد الدفعات من القطع المتوقعة
    const hasConversionData = quantityPerBatch > 0 && piecesPerBatch > 0;
    const numberOfBatches = hasConversionData 
      ? Math.floor(quantity / quantityPerBatch) 
      : (expectedPieces > 0 ? expectedPieces : 0);
    const remainingMaterial = hasConversionData 
      ? quantity - (numberOfBatches * quantityPerBatch) 
      : 0;
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <title>سند صرف مواد</title>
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
          
          .summary-table { width: 100%; border-collapse: collapse; margin-top: 0; }
          .summary-table td { padding: 12px; border: 1px solid #000; text-align: center; width: 25%; }
          .summary-table .label { font-size: 11px; color: #555; display: block; margin-bottom: 5px; }
          .summary-table .value { font-size: 18px; font-weight: bold; display: block; }
          
          .signature-section { display: flex; margin-top: 40px; padding-top: 20px; }
          .signature-box { flex: 1; text-align: center; }
          .signature-line { border-top: 1px solid #000; width: 150px; margin: 50px auto 8px; padding-top: 8px; font-size: 12px; }
          
          @media print { body { padding: 10px; } }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>سند صرف مواد خام</h1>
            <p>رقم السند: ${disburse.voucherNumber}</p>
          </div>

          <table class="info-table">
            <tr>
              <td class="label">التاريخ</td>
              <td>${disburse.voucherDate}</td>
              <td class="label">المورد</td>
              <td>${supplier.name || disburse.supplierName}</td>
            </tr>
            <tr>
              <td class="label">الغرض</td>
              <td colspan="3">${getPurposeName(disburse.purpose)}</td>
            </tr>
          </table>

          <div class="section-title">تفاصيل المواد المصروفة</div>
          <table class="data-table">
            <tr>
              <td class="label">نوع المادة الخام</td>
              <td class="value">${material.name || disburse.materialName}</td>
            </tr>
            <tr>
              <td class="label">الكمية المصروفة</td>
              <td class="value">${quantity.toLocaleString()}</td>
            </tr>
            <tr>
              <td class="label">كمية لكل دفعة</td>
              <td class="value">${hasConversionData ? quantityPerBatch.toLocaleString() : '-'}</td>
            </tr>
            <tr>
              <td class="label">عدد القطع لكل دفعة</td>
              <td class="value">${hasConversionData ? piecesPerBatch.toLocaleString() : '-'}</td>
            </tr>
            <tr>
              <td class="label">أجرة القطعة</td>
              <td class="value">${pieceRate.toLocaleString()} ر.س</td>
            </tr>
          </table>

          <div class="section-title">ملخص الحسابات</div>
          <table class="summary-table">
            <tr>
              <td>
                <span class="label">عدد الدفعات</span>
                <span class="value">${numberOfBatches.toLocaleString()}</span>
              </td>
              <td>
                <span class="label">عدد القطع</span>
                <span class="value">${expectedPieces.toLocaleString()}</span>
              </td>
              <td>
                <span class="label">حق المورد</span>
                <span class="value">${expectedAmount.toLocaleString()} ر.س</span>
              </td>
              <td>
                <span class="label">المتبقي</span>
                <span class="value">${remainingMaterial.toLocaleString()}</span>
              </td>
            </tr>
          </table>

          <div class="signature-section">
            <div class="signature-box">
              <div class="signature-line">توقيع المستلم</div>
            </div>
            <div class="signature-box">
              <div class="signature-line">توقيع المسلّم</div>
            </div>
          </div>
        </div>

        <div class="footer">
          <p>تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</p>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <ArrowUpFromLine className="h-6 w-6 text-gray-600" />
              <CardTitle>تسليم للمورد (سندات الصرف)</CardTitle>
            </div>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  سند صرف جديد
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>سند صرف مواد جديد</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>رقم السند *</Label>
                      <Input
                        value={newDisburse.voucherNumber}
                        onChange={(e) => setNewDisburse({...newDisburse, voucherNumber: e.target.value})}
                      />
                    </div>
                    <div>
                      <Label>التاريخ</Label>
                      <Input
                        type="date"
                        value={newDisburse.voucherDate}
                        onChange={(e) => setNewDisburse({...newDisburse, voucherDate: e.target.value})}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>المورد *</Label>
                    <Select value={newDisburse.supplierId} onValueChange={(v) => setNewDisburse({...newDisburse, supplierId: v})}>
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
                  {/* قائمة المواد الخام */}
                  <div className="border rounded-lg p-4 bg-gray-50">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="font-medium">المواد الخام *</h4>
                      <Button type="button" variant="outline" size="sm" onClick={addDisburseItem}>
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة مادة
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {disburseItems.map((item, index) => {
                        const selectedMat = materials.find(m => m.id === Number(item.rawMaterialId));
                        return (
                          <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-white rounded-lg border">
                            <div className="col-span-6">
                              <Label className="text-xs">المادة</Label>
                              <Select value={item.rawMaterialId} onValueChange={(v) => updateDisburseItem(index, 'rawMaterialId', v)}>
                                <SelectTrigger>
                                  <SelectValue placeholder="اختر المادة" />
                                </SelectTrigger>
                                <SelectContent>
                                  {materials.map(m => (
                                    <SelectItem key={m.id} value={String(m.id)}>
                                      {m.name} (المتوفر: {Number(m.quantity || 0).toLocaleString()})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="col-span-4">
                              <Label className="text-xs">الكمية المصروفة</Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.quantity}
                                onChange={(e) => updateDisburseItem(index, 'quantity', e.target.value)}
                                placeholder="الكمية"
                              />
                              {selectedMat && (
                                <p className="text-xs text-gray-500 mt-1">
                                  المتوفر: {Number(selectedMat.quantity || 0).toLocaleString()}
                                </p>
                              )}
                            </div>
                            <div className="col-span-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeDisburseItem(index)}
                                disabled={disburseItems.length === 1}
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <Label>الغرض</Label>
                    <Select value={newDisburse.purpose} onValueChange={(v) => setNewDisburse({...newDisburse, purpose: v})}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="embroidery">تطريز</SelectItem>
                        <SelectItem value="sewing">خياطة</SelectItem>
                      </SelectContent>
                    </Select>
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
                          value={newDisburse.quantityPerBatch}
                          onChange={(e) => setNewDisburse({...newDisburse, quantityPerBatch: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label className="text-sm">عدد قطع لكل دفعة</Label>
                        <Input
                          type="number"
                          placeholder="مثال: 5 قطع"
                          value={newDisburse.piecesPerBatch}
                          onChange={(e) => setNewDisburse({...newDisburse, piecesPerBatch: e.target.value})}
                        />
                      </div>
                    </div>
                    
                    <div className="mt-3">
                      <Label className="text-sm">أجرة القطعة (ريال)</Label>
                      <Input
                        type="number"
                        step="0.5"
                        placeholder="مثال: 3.5 ريال"
                        value={newDisburse.pieceRate}
                        onChange={(e) => setNewDisburse({...newDisburse, pieceRate: e.target.value})}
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
          ) : safeDisburses.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ArrowUpFromLine className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد سندات صرف</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">رقم السند</th>
                    <th className="text-right p-3 font-medium">التاريخ</th>
                    <th className="text-right p-3 font-medium">المورد</th>
                    <th className="text-right p-3 font-medium">عدد القطع</th>
                    <th className="text-right p-3 font-medium">حق المورد</th>
                    <th className="text-right p-3 font-medium">الباقي</th>
                    <th className="text-center p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {safeDisburses.map((disburse) => (
                    <tr key={disburse.id} className="border-t hover:bg-gray-50">
                      <td className="p-3">{disburse.voucherNumber}</td>
                      <td className="p-3">{disburse.voucherDate}</td>
                      <td className="p-3">{disburse.supplierName}</td>
                      <td className="p-3 font-medium">{disburse.expectedPieces > 0 ? disburse.expectedPieces.toLocaleString() : '-'}</td>
                      <td className="p-3 font-medium text-green-700">{disburse.expectedAmount > 0 ? `${disburse.expectedAmount.toLocaleString()} ر.س` : '-'}</td>
                      <td className="p-3 font-medium text-blue-600">{disburse.expectedPieces > 0 ? disburse.remainingPieces.toLocaleString() : '-'}</td>
                      <td className="p-3 text-center">
                        <div className="flex justify-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handlePrint(disburse)}>
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDelete(disburse.id)}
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
