import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Warehouse as WarehouseIcon, ArrowRight, Search, Package, Box, Trash2, Edit, Plus, Upload, Printer } from 'lucide-react';
import * as XLSX from 'xlsx';

interface Warehouse {
  id: number;
  name: string;
  type: string;
  location?: string;
  description?: string;
}

interface Product {
  id: number;
  name: string;
  code?: string;
  quantity: number;
  unitPrice: number;
  itemType?: string;
  itemId?: number;
}

const warehouseTypes: Record<string, string> = {
  'raw_materials': 'مواد خام',
  'finished_goods': 'منتجات جاهزة',
  'general': 'عام',
};

export default function WarehouseDetails() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute('/warehouses/:id');
  const warehouseId = params?.id;
  const [searchTerm, setSearchTerm] = useState('');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({ name: '', code: '', quantity: '', unitPrice: '' });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: warehouse } = useQuery<Warehouse>({
    queryKey: [`/api/warehouses/${warehouseId}`],
    enabled: !!warehouseId,
  });

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: [`/api/warehouse-products/${warehouseId}`],
    enabled: !!warehouseId,
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: number; quantity: number; unitPrice: number }) => 
      apiRequest('PUT', `/api/warehouse-items/${data.id}`, { quantity: data.quantity, unitPrice: data.unitPrice }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/warehouse-products/${warehouseId}`] });
      setEditDialogOpen(false);
      setEditingProduct(null);
      toast({ title: 'تم تحديث الكمية بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في تحديث الكمية', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/warehouse-items/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/warehouse-products/${warehouseId}`] });
      toast({ title: 'تم حذف المنتج بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المنتج', variant: 'destructive' });
    }
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/warehouse-items', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/warehouse-products/${warehouseId}`] });
      setAddDialogOpen(false);
      setNewProduct({ name: '', code: '', quantity: '', unitPrice: '' });
      toast({ title: 'تم إضافة المنتج بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المنتج', variant: 'destructive' });
    }
  });

  const handleAddProduct = () => {
    if (!newProduct.name) {
      toast({ title: 'يرجى إدخال اسم المنتج', variant: 'destructive' });
      return;
    }
    addMutation.mutate({
      warehouseId: Number(warehouseId),
      itemType: 'product',
      name: newProduct.name,
      code: newProduct.code || `PRD-${Date.now()}`,
      quantity: Number(newProduct.quantity) || 0,
      unitPrice: Number(newProduct.unitPrice) || 0
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const downloadTemplate = () => {
    const templateData = [
      { 'اسم المنتج': 'مثال: منتج 1', 'الكود': 'PRD-001', 'الكمية': 100, 'السعر': 50 }
    ];
    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'المنتجات');
    XLSX.writeFile(wb, 'نموذج_استيراد_المنتجات.xlsx');
  };

  const handleImport = async () => {
    if (!selectedFile) {
      toast({ title: 'يرجى اختيار ملف Excel', variant: 'destructive' });
      return;
    }

    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        let successCount = 0;
        for (const row of jsonData as any[]) {
          const name = row['اسم المنتج'] || row['name'] || row['الاسم'] || '';
          const code = row['الكود'] || row['code'] || row['رمز'] || `PRD-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
          const quantity = Number(row['الكمية'] || row['quantity'] || row['كمية'] || 0);
          const unitPrice = Number(row['سعر الوحدة'] || row['السعر'] || row['unitPrice'] || row['price'] || 0);

          if (name) {
            try {
              await apiRequest('POST', '/api/warehouse-items', {
                warehouseId: Number(warehouseId),
                itemType: 'product',
                name,
                code,
                quantity,
                unitPrice
              });
              successCount++;
            } catch (err) {
              console.error('خطأ في إضافة:', name, err);
            }
          }
        }

        queryClient.invalidateQueries({ queryKey: [`/api/warehouse-products/${warehouseId}`] });
        toast({ title: `تم استيراد ${successCount} منتج بنجاح` });
        setImportDialogOpen(false);
        setSelectedFile(null);
      } catch (error) {
        toast({ title: 'خطأ في قراءة ملف Excel', variant: 'destructive' });
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    setEditQuantity(String(product.quantity));
    setEditPrice(String(product.unitPrice || 0));
    setEditDialogOpen(true);
  };

  const handleSaveEdit = () => {
    if (!editingProduct) return;
    const qty = Number(editQuantity);
    const price = Number(editPrice);
    if (qty < 0) {
      toast({ title: 'الكمية يجب أن تكون 0 أو أكثر', variant: 'destructive' });
      return;
    }
    if (price < 0) {
      toast({ title: 'السعر يجب أن يكون 0 أو أكثر', variant: 'destructive' });
      return;
    }
    updateMutation.mutate({ id: editingProduct.id, quantity: qty, unitPrice: price });
  };

  const handleDelete = (product: Product) => {
    if (confirm(`هل أنت متأكد من حذف "${product.name}" من المستودع؟`)) {
      deleteMutation.mutate(product.id);
    }
  };

  const safeString = (val: any): string => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'string') return val || '-';
    if (typeof val === 'object') return '-';
    return String(val);
  };

  const totalQuantity = products.reduce((sum, p) => sum + Number(p.quantity), 0);
  const totalCostValue = products.reduce((sum, p) => sum + (Number(p.quantity) * Number(p.unitPrice)), 0);

  const handlePrint = () => {
    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>تقرير مخزون - ${warehouse?.name || ''}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 15px; max-width: 400px; margin: 0 auto; font-size: 11px; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
          .header h1 { font-size: 14px; margin-bottom: 3px; }
          .header p { font-size: 10px; color: #666; }
          .info { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 10px; font-size: 10px; }
          .info-item { padding: 4px; background: #f9f9f9; border: 1px solid #eee; text-align: center; }
          .info-label { font-weight: bold; display: block; font-size: 9px; color: #666; }
          .info-value { font-size: 12px; font-weight: bold; }
          table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 10px; }
          th, td { border: 1px solid #000; padding: 4px; text-align: right; }
          th { background: #f0f0f0; font-size: 9px; }
          .summary { margin-top: 10px; border: 1px solid #000; padding: 8px; font-size: 10px; }
          .summary-row { display: flex; justify-content: space-between; padding: 3px 0; border-bottom: 1px dashed #ccc; }
          .summary-row:last-child { border-bottom: none; font-weight: bold; }
          .footer { margin-top: 10px; text-align: center; font-size: 9px; color: #999; border-top: 1px dashed #ccc; padding-top: 6px; }
          @media print { body { padding: 10px; } @page { size: 80mm auto; margin: 0; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>تقرير مخزون</h1>
          <p>${warehouse?.name || ''}</p>
        </div>
        
        <div class="info">
          <div class="info-item">
            <span class="info-label">عدد الأصناف</span>
            <span class="info-value">${products.length}</span>
          </div>
          <div class="info-item">
            <span class="info-label">إجمالي القطع</span>
            <span class="info-value">${totalQuantity.toLocaleString()}</span>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:20px">#</th>
              <th>المنتج</th>
              <th style="width:35px">الكمية</th>
              <th style="width:50px">السعر</th>
              <th style="width:55px">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${products.map((p, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${safeString(p.name)}</td>
                <td>${Number(p.quantity).toLocaleString()}</td>
                <td>${Number(p.unitPrice).toLocaleString()}</td>
                <td>${(Number(p.quantity) * Number(p.unitPrice)).toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="summary">
          <div class="summary-row">
            <span>إجمالي قيمة المخزون:</span>
            <span>${totalCostValue.toLocaleString()} ر.س</span>
          </div>
        </div>

        <div class="footer">طُبع: ${new Date().toLocaleDateString('ar-SA')}</div>
      </body>
      </html>
    `;
    
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const filteredProducts = products.filter(p =>
    safeString(p.name).toLowerCase().includes(searchTerm.toLowerCase()) ||
    safeString(p.code).toLowerCase().includes(searchTerm.toLowerCase())
  );

  
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation('/warehouses')}
                className="ml-2"
              >
                <ArrowRight className="h-4 w-4" />
              </Button>
              <WarehouseIcon className="h-6 w-6 text-gray-600" />
              <div>
                <CardTitle>{warehouse?.name || 'المستودع'}</CardTitle>
                {warehouse?.type && (
                  <Badge variant="secondary" className="mt-1">
                    {warehouseTypes[warehouse.type] || warehouse.type}
                  </Badge>
                )}
              </div>
            </div>
            <div className="text-left text-sm text-gray-600">
              {warehouse?.location && (
                <p>{warehouse.location}</p>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-3 gap-4 mb-6">
            <Card className="bg-blue-50">
              <CardContent className="p-4 text-center">
                <Package className="h-6 w-6 mx-auto mb-2 text-blue-600" />
                <p className="text-2xl font-bold text-blue-700">{products.length}</p>
                <p className="text-sm text-blue-600">عدد الأصناف</p>
              </CardContent>
            </Card>
            <Card className="bg-green-50">
              <CardContent className="p-4 text-center">
                <Box className="h-6 w-6 mx-auto mb-2 text-green-600" />
                <p className="text-2xl font-bold text-green-700">{totalQuantity.toLocaleString()}</p>
                <p className="text-sm text-green-600">إجمالي الكميات</p>
              </CardContent>
            </Card>
            <Card className="bg-purple-50">
              <CardContent className="p-4 text-center">
                <WarehouseIcon className="h-6 w-6 mx-auto mb-2 text-purple-600" />
                <p className="text-2xl font-bold text-purple-700">{totalCostValue.toLocaleString()} ر.س</p>
                <p className="text-sm text-purple-600">قيمة المخزون</p>
              </CardContent>
            </Card>
          </div>

          <div className="mb-4 flex justify-between items-center">
            <div className="relative w-72">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="بحث عن منتج..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={() => setAddDialogOpen(true)} size="sm">
                <Plus className="h-4 w-4 ml-1" />
                إضافة منتج
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => setImportDialogOpen(true)}
              >
                <Upload className="h-4 w-4 ml-1" />
                استيراد من Excel
              </Button>
              <Button 
                variant="outline" 
                size="sm"
                onClick={handlePrint}
              >
                <Printer className="h-4 w-4 ml-1" />
                طباعة التقرير
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Package className="h-16 w-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg">لا توجد منتجات في هذا المستودع</p>
              <p className="text-sm mt-2">أضف منتجات لتظهر هنا</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">اسم المنتج</th>
                    <th className="text-right p-3 font-medium">الكود</th>
                    <th className="text-right p-3 font-medium">الكمية</th>
                    <th className="text-right p-3 font-medium">سعر الوحدة</th>
                    <th className="text-right p-3 font-medium">القيمة</th>
                    <th className="text-right p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{safeString(product.name)}</td>
                      <td className="p-3 text-gray-600">{safeString(product.code)}</td>
                      <td className="p-3">{Number(product.quantity).toLocaleString()}</td>
                      <td className="p-3">{Number(product.unitPrice).toLocaleString()} ر.س</td>
                      <td className="p-3 font-medium">
                        {(Number(product.quantity) * Number(product.unitPrice)).toLocaleString()} ر.س
                      </td>
                      <td className="p-3">
                        <div className="flex gap-1">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleEdit(product)}
                            className="text-blue-600 hover:text-blue-800"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDelete(product)}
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

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>تعديل المنتج</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>اسم المنتج</Label>
              <Input value={editingProduct?.name || ''} disabled className="bg-gray-100" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>الكمية</Label>
                <Input
                  type="number"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                  min="0"
                />
              </div>
              <div>
                <Label>سعر التكلفة</Label>
                <Input
                  type="number"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  min="0"
                  step="0.01"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleSaveEdit} disabled={updateMutation.isPending} className="flex-1">
                {updateMutation.isPending ? 'جاري الحفظ...' : 'حفظ'}
              </Button>
              <Button variant="outline" onClick={() => setEditDialogOpen(false)} className="flex-1">
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إضافة منتج جديد</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>اسم المنتج *</Label>
              <Input
                value={newProduct.name}
                onChange={(e) => setNewProduct({...newProduct, name: e.target.value})}
                placeholder="أدخل اسم المنتج"
              />
            </div>
            <div>
              <Label>الكود (اختياري)</Label>
              <Input
                value={newProduct.code}
                onChange={(e) => setNewProduct({...newProduct, code: e.target.value})}
                placeholder="سيتم إنشاء كود تلقائياً"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>الكمية</Label>
                <Input
                  type="number"
                  value={newProduct.quantity}
                  onChange={(e) => setNewProduct({...newProduct, quantity: e.target.value})}
                  min="0"
                  placeholder="0"
                />
              </div>
              <div>
                <Label>سعر التكلفة</Label>
                <Input
                  type="number"
                  value={newProduct.unitPrice}
                  onChange={(e) => setNewProduct({...newProduct, unitPrice: e.target.value})}
                  min="0"
                  step="0.01"
                  placeholder="0"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={handleAddProduct} disabled={addMutation.isPending} className="flex-1">
                {addMutation.isPending ? 'جاري الإضافة...' : 'إضافة'}
              </Button>
              <Button variant="outline" onClick={() => setAddDialogOpen(false)} className="flex-1">
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>استيراد الأصناف من Excel</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
              <p className="text-gray-600 text-sm mb-3">
                قم بتحميل نموذج Excel أولاً وقم بتعبئة بيانات المنتجات، ثم قم برفع الملف هنا
              </p>
              <Button variant="outline" onClick={downloadTemplate} className="w-full">
                <Upload className="h-4 w-4 ml-2" />
                تحميل نموذج Excel
              </Button>
            </div>
            
            <div>
              <Label>اختر ملف Excel</Label>
              <div className="mt-2">
                <Input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleFileSelect}
                  className="cursor-pointer"
                />
                {selectedFile && (
                  <p className="text-sm text-green-600 mt-1">تم اختيار: {selectedFile.name}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <Button 
                onClick={handleImport} 
                disabled={isImporting || !selectedFile} 
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                {isImporting ? 'جاري الاستيراد...' : 'استيراد الأصناف'}
              </Button>
              <Button 
                variant="outline" 
                onClick={() => { setImportDialogOpen(false); setSelectedFile(null); }} 
                className="flex-1"
              >
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
