import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { FileText, Plus, Search, Calculator, Printer, Trash2, ArrowUpRight } from 'lucide-react';

interface Purchase {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  supplierId: number;
  rawMaterialId: number;
  quantity: number;
  unitPrice: number;
  shippingCost: number;
  customsCost: number;
  transportCost: number;
  otherCosts: number;
  totalAdditionalCosts: number;
  subtotal: number;
  totalAmount: number;
  actualUnitCost: number;
  containerNumber?: string;
  supplierName?: string;
  materialName?: string;
  primaryUnit?: string;
  isTransferred?: boolean;
  warehouseId?: number;
}

interface Material {
  id: number;
  name: string;
  primaryUnit: string;
}

interface Supplier {
  id: number;
  name: string;
  supplierType: string;
}

interface Warehouse {
  id: number;
  name: string;
  warehouseType: string;
}

interface PurchaseItem {
  rawMaterialId: string;
  quantity: string;
  unitPrice: string;
}

export default function RawMaterialPurchases() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<Purchase | null>(null);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // قائمة عناصر الفاتورة (مواد متعددة)
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([
    { rawMaterialId: '', quantity: '', unitPrice: '' }
  ]);

  const [newPurchase, setNewPurchase] = useState({
    invoiceNumber: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    warehouseId: '',
    shippingCost: '0',
    customsCost: '0',
    transportCost: '0',
    otherCosts: '0',
    paymentMethod: 'credit',
    containerNumber: '',
    notes: ''
  });

  const { data: purchases = [], isLoading } = useQuery<Purchase[]>({
    queryKey: ['/api/raw-material-purchases'],
  });

  const { data: materials = [] } = useQuery<Material[]>({
    queryKey: ['/api/raw-materials'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const { data: warehouses = [] } = useQuery<Warehouse[]>({
    queryKey: ['/api/warehouses'],
  });

  
  // فلترة الموردين لإظهار موردي الخامات فقط (وليس التطريز والخياطة)
  const rawMaterialSuppliers = useMemo(() => 
    suppliers.filter(s => s.supplierType === 'raw_materials'),
    [suppliers]
  );

  // الحسابات التلقائية لجميع العناصر
  const calculations = useMemo(() => {
    const shipping = Number(newPurchase.shippingCost) || 0;
    const customs = Number(newPurchase.customsCost) || 0;
    const transport = Number(newPurchase.transportCost) || 0;
    const other = Number(newPurchase.otherCosts) || 0;

    // حساب إجمالي العناصر
    const itemsSubtotal = purchaseItems.reduce((sum, item) => {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      return sum + (qty * price);
    }, 0);

    const totalAdditionalCosts = shipping + customs + transport + other;
    const totalAmount = itemsSubtotal + totalAdditionalCosts;

    return { subtotal: itemsSubtotal, totalAdditionalCosts, totalAmount };
  }, [newPurchase, purchaseItems]);

  // إضافة عنصر جديد للقائمة
  const addPurchaseItem = () => {
    setPurchaseItems([...purchaseItems, { rawMaterialId: '', quantity: '', unitPrice: '' }]);
  };

  // حذف عنصر من القائمة
  const removePurchaseItem = (index: number) => {
    if (purchaseItems.length > 1) {
      setPurchaseItems(purchaseItems.filter((_, i) => i !== index));
    }
  };

  // تحديث عنصر في القائمة
  const updatePurchaseItem = (index: number, field: keyof PurchaseItem, value: string) => {
    const updated = [...purchaseItems];
    updated[index] = { ...updated[index], [field]: value };
    setPurchaseItems(updated);
  };

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-purchases', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      setIsAddOpen(false);
      resetForm();
      toast({ title: 'تم إضافة فاتورة الشراء بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة الفاتورة', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/raw-material-purchases/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      toast({ title: 'تم حذف الفاتورة بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف الفاتورة', variant: 'destructive' });
    }
  });

  const transferMutation = useMutation({
    mutationFn: (data: { purchaseId: number; warehouseId: number }) => 
      apiRequest('POST', '/api/raw-material-purchases/transfer', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      setTransferDialogOpen(false);
      setSelectedPurchase(null);
      setSelectedWarehouseId('');
      toast({ title: 'تم ترحيل المواد للمستودع بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في ترحيل المواد', variant: 'destructive' });
    }
  });

  const handleTransfer = (purchase: Purchase) => {
    setSelectedPurchase(purchase);
    setSelectedWarehouseId(purchase.warehouseId ? String(purchase.warehouseId) : '');
    setTransferDialogOpen(true);
  };

  const handleConfirmTransfer = () => {
    if (!selectedPurchase || !selectedWarehouseId) {
      toast({ title: 'يرجى اختيار المستودع', variant: 'destructive' });
      return;
    }
    transferMutation.mutate({
      purchaseId: selectedPurchase.id,
      warehouseId: Number(selectedWarehouseId)
    });
  };

  const handleDelete = (purchase: Purchase) => {
    if (confirm(`هل أنت متأكد من حذف الفاتورة رقم ${purchase.invoiceNumber}؟`)) {
      deleteMutation.mutate(purchase.id);
    }
  };

  const resetForm = () => {
    setNewPurchase({
      invoiceNumber: '',
      invoiceDate: new Date().toISOString().split('T')[0],
      supplierId: '',
      warehouseId: '',
      shippingCost: '0',
      customsCost: '0',
      transportCost: '0',
      otherCosts: '0',
      paymentMethod: 'credit',
      containerNumber: '',
      notes: ''
    });
    setPurchaseItems([{ rawMaterialId: '', quantity: '', unitPrice: '' }]);
  };

  const handleSubmit = async () => {
    if (!newPurchase.invoiceNumber || !newPurchase.supplierId || !newPurchase.warehouseId) {
      toast({ title: 'يرجى تعبئة جميع الحقول المطلوبة (رقم الفاتورة، المورد، المستودع)', variant: 'destructive' });
      return;
    }

    // التحقق من صحة جميع العناصر
    for (let i = 0; i < purchaseItems.length; i++) {
      const item = purchaseItems[i];
      if (!item.rawMaterialId) {
        toast({ title: `يرجى اختيار المادة الخام للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
      if (!item.quantity || Number(item.quantity) <= 0) {
        toast({ title: `يرجى إدخال كمية صحيحة للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
      if (!item.unitPrice || Number(item.unitPrice) <= 0) {
        toast({ title: `يرجى إدخال سعر الوحدة للعنصر ${i + 1}`, variant: 'destructive' });
        return;
      }
    }

    // توزيع المصاريف الإضافية على العناصر بناءً على قيمتها
    const totalItemsValue = purchaseItems.reduce((sum, item) => {
      return sum + (Number(item.quantity) * Number(item.unitPrice));
    }, 0);

    // إرسال كل عنصر كفاتورة منفصلة بنفس رقم الفاتورة
    try {
      for (let i = 0; i < purchaseItems.length; i++) {
        const item = purchaseItems[i];
        const itemValue = Number(item.quantity) * Number(item.unitPrice);
        const itemRatio = totalItemsValue > 0 ? itemValue / totalItemsValue : 1 / purchaseItems.length;
        
        // توزيع المصاريف الإضافية
        const itemShipping = (Number(newPurchase.shippingCost) || 0) * itemRatio;
        const itemCustoms = (Number(newPurchase.customsCost) || 0) * itemRatio;
        const itemTransport = (Number(newPurchase.transportCost) || 0) * itemRatio;
        const itemOther = (Number(newPurchase.otherCosts) || 0) * itemRatio;
        const itemTotalAdditional = itemShipping + itemCustoms + itemTransport + itemOther;
        const itemTotal = itemValue + itemTotalAdditional;
        const itemActualUnitCost = Number(item.quantity) > 0 ? itemTotal / Number(item.quantity) : 0;

        await apiRequest('POST', '/api/raw-material-purchases', {
          invoiceNumber: newPurchase.invoiceNumber,
          invoiceDate: newPurchase.invoiceDate,
          supplierId: Number(newPurchase.supplierId),
          rawMaterialId: Number(item.rawMaterialId),
          warehouseId: Number(newPurchase.warehouseId),
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          shippingCost: itemShipping,
          customsCost: itemCustoms,
          transportCost: itemTransport,
          otherCosts: itemOther,
          totalAdditionalCosts: itemTotalAdditional,
          subtotal: itemValue,
          totalAmount: itemTotal,
          actualUnitCost: itemActualUnitCost,
          paymentMethod: newPurchase.paymentMethod,
          containerNumber: newPurchase.containerNumber,
          notes: newPurchase.notes
        });
      }

      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      setIsAddOpen(false);
      resetForm();
      toast({ title: 'تم إضافة فاتورة الشراء بنجاح' });
    } catch (error) {
      toast({ title: 'خطأ في إضافة الفاتورة', variant: 'destructive' });
    }
  };

  const filteredPurchases = purchases.filter(p => 
    String(p.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(p.supplierName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(p.containerNumber || '').toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  // دالة تحويل التاريخ
  const formatDate = (date: any): string => {
    if (!date) return '-';
    if (typeof date === 'string') return date.split('T')[0];
    if (date instanceof Date) return date.toISOString().split('T')[0];
    if (typeof date === 'object' && date !== null) {
      // إذا كان كائن Date من JSON
      try {
        return new Date(date).toISOString().split('T')[0];
      } catch {
        return '-';
      }
    }
    return '-';
  };

  // تحويل البيانات للتأكد من عدم وجود كائنات
  const safePurchases = filteredPurchases.map(p => ({
    ...p,
    invoiceNumber: String(p.invoiceNumber || '-'),
    invoiceDate: formatDate(p.invoiceDate),
    supplierName: String(p.supplierName || '-'),
    materialName: String(p.materialName || '-'),
    primaryUnit: String(p.primaryUnit || 'وحدة'),
    containerNumber: String(p.containerNumber || '-'),
    quantity: Number(p.quantity) || 0,
    unitPrice: Number(p.unitPrice) || 0,
    shippingCost: Number(p.shippingCost) || 0,
    customsCost: Number(p.customsCost) || 0,
    transportCost: Number(p.transportCost) || 0,
    otherCosts: Number(p.otherCosts) || 0,
    totalAdditionalCosts: Number(p.totalAdditionalCosts) || 0,
    subtotal: Number(p.subtotal) || 0,
    totalAmount: Number(p.totalAmount) || 0,
    actualUnitCost: Number(p.actualUnitCost) || 0,
  }));

  // دالة طباعة الفاتورة
  const handlePrint = (purchase: typeof safePurchases[0]) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>فاتورة شراء - ${purchase.invoiceNumber}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 20px; background: white; }
          .invoice { max-width: 800px; margin: 0 auto; border: 2px solid #333; padding: 20px; }
          .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { font-size: 24px; margin-bottom: 5px; }
          .header p { color: #666; }
          .info-row { display: flex; justify-content: space-between; margin-bottom: 15px; padding: 10px; background: #f5f5f5; }
          .info-item { text-align: center; }
          .info-item label { display: block; font-size: 12px; color: #666; margin-bottom: 3px; }
          .info-item span { font-weight: bold; font-size: 14px; }
          .details { margin: 20px 0; }
          .details table { width: 100%; border-collapse: collapse; }
          .details th, .details td { border: 1px solid #333; padding: 10px; text-align: right; }
          .details th { background: #333; color: white; }
          .costs { margin: 20px 0; }
          .costs table { width: 100%; border-collapse: collapse; }
          .costs td { padding: 8px; border-bottom: 1px solid #ddd; }
          .costs .label { color: #666; }
          .costs .value { font-weight: bold; text-align: left; }
          .total-section { background: #333; color: white; padding: 15px; margin-top: 20px; }
          .total-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
          .total-row.main { font-size: 18px; border-top: 1px solid white; padding-top: 10px; margin-top: 10px; }
          .footer { text-align: center; margin-top: 30px; padding-top: 15px; border-top: 1px dashed #333; color: #666; font-size: 12px; }
          @media print { body { padding: 0; } .invoice { border: none; } }
        </style>
      </head>
      <body>
        <div class="invoice">
          <div class="header">
            <h1>فاتورة شراء مواد خام</h1>
            <p>رقم الفاتورة: ${purchase.invoiceNumber}</p>
          </div>
          
          <div class="info-row">
            <div class="info-item">
              <label>التاريخ</label>
              <span>${purchase.invoiceDate}</span>
            </div>
            <div class="info-item">
              <label>المورد</label>
              <span>${purchase.supplierName}</span>
            </div>
            <div class="info-item">
              <label>رقم الكنتينر</label>
              <span>${purchase.containerNumber}</span>
            </div>
          </div>
          
          <div class="details">
            <table>
              <thead>
                <tr>
                  <th>المادة</th>
                  <th>الكمية</th>
                  <th>سعر الوحدة</th>
                  <th>المجموع</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>${purchase.materialName}</td>
                  <td>${purchase.quantity.toLocaleString()} ${purchase.primaryUnit}</td>
                  <td>${purchase.unitPrice.toLocaleString()} ر.س</td>
                  <td>${purchase.subtotal.toLocaleString()} ر.س</td>
                </tr>
              </tbody>
            </table>
          </div>
          
          <div class="costs">
            <table>
              <tr><td class="label">تكلفة الشحن:</td><td class="value">${purchase.shippingCost.toLocaleString()} ر.س</td></tr>
              <tr><td class="label">الجمارك:</td><td class="value">${purchase.customsCost.toLocaleString()} ر.س</td></tr>
              <tr><td class="label">النقل:</td><td class="value">${purchase.transportCost.toLocaleString()} ر.س</td></tr>
              <tr><td class="label">مصاريف أخرى:</td><td class="value">${purchase.otherCosts.toLocaleString()} ر.س</td></tr>
              <tr style="background:#f0f0f0;"><td class="label"><strong>إجمالي المصاريف:</strong></td><td class="value"><strong>${purchase.totalAdditionalCosts.toLocaleString()} ر.س</strong></td></tr>
            </table>
          </div>
          
          <div class="total-section">
            <div class="total-row">
              <span>المجموع الفرعي:</span>
              <span>${purchase.subtotal.toLocaleString()} ر.س</span>
            </div>
            <div class="total-row">
              <span>إجمالي المصاريف:</span>
              <span>${purchase.totalAdditionalCosts.toLocaleString()} ر.س</span>
            </div>
            <div class="total-row main">
              <span>الإجمالي الكلي:</span>
              <span>${purchase.totalAmount.toLocaleString()} ر.س</span>
            </div>
            <div class="total-row" style="color: #4ade80;">
              <span>تكلفة الوحدة الفعلية:</span>
              <span>${purchase.actualUnitCost.toFixed(2)} ر.س</span>
            </div>
          </div>
          
          <div class="footer">
            <p>تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</p>
          </div>
        </div>
        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <FileText className="h-6 w-6 text-gray-600" />
              <CardTitle>فواتير شراء المواد الخام</CardTitle>
            </div>
            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if (!open) resetForm(); }}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  فاتورة شراء جديدة
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>فاتورة شراء مواد خام جديدة</DialogTitle>
                </DialogHeader>
                <div className="space-y-6 mt-4">
                  {/* البيانات الأساسية */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>رقم الفاتورة *</Label>
                      <Input
                        value={newPurchase.invoiceNumber}
                        onChange={(e) => setNewPurchase({...newPurchase, invoiceNumber: e.target.value})}
                        placeholder="مثال: INV-001"
                      />
                    </div>
                    <div>
                      <Label>التاريخ</Label>
                      <Input
                        type="date"
                        value={newPurchase.invoiceDate}
                        onChange={(e) => setNewPurchase({...newPurchase, invoiceDate: e.target.value})}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>مورد الخامات *</Label>
                    <Select value={newPurchase.supplierId} onValueChange={(v) => setNewPurchase({...newPurchase, supplierId: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر مورد الخامات" />
                      </SelectTrigger>
                      <SelectContent>
                        {rawMaterialSuppliers.length === 0 ? (
                          <div className="p-2 text-sm text-gray-500 text-center">
                            لا يوجد موردي خامات. أضف مورد من نوع "مورد خامات" أولاً
                          </div>
                        ) : (
                          rawMaterialSuppliers.map(s => (
                            <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-gray-500 mt-1">
                      ملاحظة: لا يمكن إدخال أجور التطريز أو الخياطة هنا - تُسجّل في فاتورة خدمات
                    </p>
                  </div>

                  <div>
                    <Label>المستودع *</Label>
                    <Select value={newPurchase.warehouseId} onValueChange={(v) => setNewPurchase({...newPurchase, warehouseId: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر المستودع" />
                      </SelectTrigger>
                      <SelectContent>
                        {warehouses.length === 0 ? (
                          <div className="p-2 text-sm text-gray-500 text-center">
                            لا توجد مستودعات - أضف مستودع من قسم المستودعات أولاً
                          </div>
                        ) : (
                          warehouses.map(w => (
                            <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-gray-500 mt-1">
                      عند حفظ الفاتورة ستضاف الكمية للمستودع المختار
                    </p>
                  </div>

                  {/* قائمة المواد الخام */}
                  <div className="border rounded-lg p-4 bg-white">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="font-medium">المواد الخام *</h4>
                      <Button type="button" variant="outline" size="sm" onClick={addPurchaseItem}>
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة مادة
                      </Button>
                    </div>
                    <div className="space-y-3">
                      {purchaseItems.map((item, index) => {
                        const selectedMat = materials.find(m => m.id === Number(item.rawMaterialId));
                        return (
                          <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-gray-50 rounded-lg">
                            <div className="col-span-5">
                              <Label className="text-xs">المادة</Label>
                              <Select value={item.rawMaterialId} onValueChange={(v) => updatePurchaseItem(index, 'rawMaterialId', v)}>
                                <SelectTrigger>
                                  <SelectValue placeholder="اختر المادة" />
                                </SelectTrigger>
                                <SelectContent>
                                  {materials.map(m => (
                                    <SelectItem key={m.id} value={String(m.id)}>
                                      {String(m.name || '')} ({String(m.primaryUnit || 'وحدة')})
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="col-span-3">
                              <Label className="text-xs">الكمية {selectedMat ? `(${selectedMat.primaryUnit})` : ''}</Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.quantity}
                                onChange={(e) => updatePurchaseItem(index, 'quantity', e.target.value)}
                                placeholder="الكمية"
                              />
                            </div>
                            <div className="col-span-3">
                              <Label className="text-xs">سعر الوحدة (ر.س)</Label>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={(e) => updatePurchaseItem(index, 'unitPrice', e.target.value)}
                                placeholder="السعر"
                              />
                            </div>
                            <div className="col-span-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removePurchaseItem(index)}
                                disabled={purchaseItems.length === 1}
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

                  {/* المصاريف الإضافية */}
                  <div className="border rounded-lg p-4 bg-gray-50">
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Calculator className="h-4 w-4" />
                      المصاريف الإضافية
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>مصاريف الشحن</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newPurchase.shippingCost}
                          onChange={(e) => setNewPurchase({...newPurchase, shippingCost: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label>مصاريف التخليص</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newPurchase.customsCost}
                          onChange={(e) => setNewPurchase({...newPurchase, customsCost: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label>مصاريف النقل</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newPurchase.transportCost}
                          onChange={(e) => setNewPurchase({...newPurchase, transportCost: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label>مصاريف أخرى</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={newPurchase.otherCosts}
                          onChange={(e) => setNewPurchase({...newPurchase, otherCosts: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>

                  {/* ملخص الحسابات */}
                  <div className="border rounded-lg p-4 bg-white">
                    <h4 className="font-medium mb-3">ملخص الفاتورة</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span>المجموع الفرعي (الكمية × السعر):</span>
                        <span>{calculations.subtotal.toLocaleString()} ر.س</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>إجمالي المصاريف الإضافية:</span>
                        <span>{calculations.totalAdditionalCosts.toLocaleString()} ر.س</span>
                      </div>
                      <div className="flex justify-between font-bold text-lg border-t pt-2">
                        <span>الإجمالي الكلي:</span>
                        <span>{calculations.totalAmount.toLocaleString()} ر.س</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-2">
                        * سيتم توزيع المصاريف الإضافية على العناصر بناءً على نسبة قيمة كل عنصر
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>طريقة الدفع</Label>
                      <Select value={newPurchase.paymentMethod} onValueChange={(v) => setNewPurchase({...newPurchase, paymentMethod: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">نقدي</SelectItem>
                          <SelectItem value="credit">آجل</SelectItem>
                          <SelectItem value="bank">تحويل بنكي</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>رقم الكنتينر</Label>
                      <Input
                        value={newPurchase.containerNumber}
                        onChange={(e) => setNewPurchase({...newPurchase, containerNumber: e.target.value})}
                        placeholder="رقم الكنتينر أو الشحنة"
                      />
                    </div>
                  </div>

                  <div>
                    <Label>ملاحظات</Label>
                    <Textarea
                      value={newPurchase.notes}
                      onChange={(e) => setNewPurchase({...newPurchase, notes: e.target.value})}
                      placeholder="تفاصيل لوجستية أو ملاحظات إضافية..."
                      rows={3}
                    />
                  </div>

                  <Button onClick={handleSubmit} className="w-full" disabled={addMutation.isPending}>
                    {addMutation.isPending ? 'جاري الحفظ...' : 'حفظ الفاتورة'}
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
                placeholder="بحث برقم الفاتورة أو الكنتينر..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : safePurchases.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <FileText className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد فواتير</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">رقم الفاتورة</th>
                    <th className="text-right p-3 font-medium">التاريخ</th>
                    <th className="text-right p-3 font-medium">المورد</th>
                    <th className="text-right p-3 font-medium">المادة</th>
                    <th className="text-right p-3 font-medium">الكمية</th>
                    <th className="text-right p-3 font-medium">سعر الوحدة</th>
                    <th className="text-right p-3 font-medium">المصاريف</th>
                    <th className="text-right p-3 font-medium">الإجمالي</th>
                    <th className="text-right p-3 font-medium">تكلفة الوحدة الفعلية</th>
                    <th className="text-right p-3 font-medium">الكنتينر</th>
                    <th className="text-center p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {safePurchases.map((purchase) => (
                    <tr key={purchase.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{purchase.invoiceNumber}</td>
                      <td className="p-3">{purchase.invoiceDate}</td>
                      <td className="p-3">{purchase.supplierName}</td>
                      <td className="p-3">{purchase.materialName}</td>
                      <td className="p-3">{purchase.quantity.toLocaleString()} {purchase.primaryUnit}</td>
                      <td className="p-3">{purchase.unitPrice.toLocaleString()} ر.س</td>
                      <td className="p-3 text-gray-600">{purchase.totalAdditionalCosts.toLocaleString()} ر.س</td>
                      <td className="p-3 font-medium">{purchase.totalAmount.toLocaleString()} ر.س</td>
                      <td className="p-3 text-green-700">{purchase.actualUnitCost.toFixed(2)} ر.س</td>
                      <td className="p-3 text-gray-500">{purchase.containerNumber}</td>
                      <td className="p-3 text-center">
                        <div className="flex gap-1 justify-center">
                          {!purchase.isTransferred && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleTransfer(purchase)}
                              className="hover:bg-green-100 text-green-600"
                              title="ترحيل للمستودع"
                            >
                              <ArrowUpRight className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handlePrint(purchase)}
                            className="hover:bg-gray-100"
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(purchase)}
                            className="hover:bg-red-100 text-red-600"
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

      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ترحيل للمستودع</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>الفاتورة</Label>
              <Input value={selectedPurchase?.invoiceNumber || ''} disabled className="bg-gray-100" />
            </div>
            <div>
              <Label>المادة</Label>
              <Input value={selectedPurchase?.materialName || ''} disabled className="bg-gray-100" />
            </div>
            <div>
              <Label>الكمية</Label>
              <Input value={`${selectedPurchase?.quantity?.toLocaleString() || 0} ${selectedPurchase?.primaryUnit || ''}`} disabled className="bg-gray-100" />
            </div>
            <div>
              <Label>المستودع المستهدف *</Label>
              <Select value={selectedWarehouseId} onValueChange={setSelectedWarehouseId}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر المستودع" />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map(w => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleConfirmTransfer} disabled={transferMutation.isPending} className="flex-1">
                {transferMutation.isPending ? 'جاري الترحيل...' : 'تأكيد الترحيل'}
              </Button>
              <Button variant="outline" onClick={() => setTransferDialogOpen(false)} className="flex-1">
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
