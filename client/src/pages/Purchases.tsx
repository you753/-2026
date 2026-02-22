import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/lib/store';
import { useCurrency } from '@/hooks/useCurrency';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, ShoppingCart, TrendingDown, DollarSign, Trash2, Search, FileText, Printer, Send, Download, Upload } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SearchBox from '@/components/SearchBox';
import PurchaseFormComponent from '@/components/forms/PurchaseForm';
import PurchaseInvoice from '@/components/PurchaseInvoice';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ProtectedSection from '@/components/ProtectedSection';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/branch/PaginationControls';
import * as XLSX from 'xlsx';

interface PurchasesProps {
  branchId?: number;
}

export default function Purchases({ branchId }: PurchasesProps = {}) {
  if (!branchId) {
    return <PurchasesContent branchId={branchId} />;
  }
  
  return (
    <ProtectedSection branchId={branchId} section="purchases">
      <PurchasesContent branchId={branchId} />
    </ProtectedSection>
  );
}

function PurchasesContent({ branchId }: { branchId?: number }) {
  const { setCurrentPage } = useAppStore();
  const { format: formatAmount } = useCurrency();
  const [showForm, setShowForm] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [showInvoice, setShowInvoice] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<{ total: number; success: number; errors: number } | null>(null);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();
  const { toast } = useToast();

  useEffect(() => {
    setCurrentPage('المشتريات');
  }, [setCurrentPage]);

  // Fetch data
  const { data: purchases = [], isLoading } = useQuery({
    queryKey: branchId ? ['/api/purchases', branchId] : ['/api/purchases'],
    queryFn: async () => {
      const url = branchId ? `/api/purchases?branchId=${branchId}` : '/api/purchases';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch purchases');
      return response.json();
    }
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: branchId ? ['/api/suppliers', branchId] : ['/api/suppliers'],
    queryFn: async () => {
      const url = branchId ? `/api/suppliers?branchId=${branchId}` : '/api/suppliers';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch suppliers');
      return response.json();
    }
  });

  const { data: products = [] } = useQuery<any[]>({
    queryKey: branchId ? ['/api/products', branchId] : ['/api/products'],
    queryFn: async () => {
      const url = branchId ? `/api/products?branchId=${branchId}` : '/api/products';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch products');
      return response.json();
    }
  });

  // Fetch purchase returns
  const { data: purchaseReturns = [] } = useQuery({
    queryKey: ['/api/purchase-returns'],
  });

  const handleExportExcel = () => {
    if (!filteredPurchases || filteredPurchases.length === 0) {
      toast({ title: "تنبيه", description: "لا توجد فواتير مشتريات للتصدير", variant: "destructive" });
      return;
    }
    const purchasesToExport = selectedExportIds.size > 0
      ? filteredPurchases.filter((p: any) => selectedExportIds.has(p.id))
      : filteredPurchases;
    if (purchasesToExport.length === 0) {
      toast({ title: "لا توجد بيانات", description: "اختر فاتورة واحدة على الأقل", variant: "destructive" });
      return;
    }
    try {
      const exportData = purchasesToExport.map((purchase: any) => {
        const supplier = Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === purchase.supplierId) : null;
        const items = typeof purchase.items === 'string' ? JSON.parse(purchase.items || '[]') : (purchase.items || []);
        const itemsText = Array.isArray(items) ? items.map((item: any) => 
          `${item.productName || item.name || 'منتج'} × ${item.quantity} × ${item.unitPrice || item.price || 0}`
        ).join(' | ') : '';
        return {
          'رقم الفاتورة': purchase.invoiceNumber || purchase.id,
          'التاريخ': purchase.date ? new Date(purchase.date).toLocaleDateString('en-GB') : '',
          'المورد': supplier?.name || 'غير محدد',
          'الأصناف': itemsText,
          'طريقة الدفع': purchase.paymentMethod || 'نقداً',
          'المبلغ الإجمالي': parseFloat(purchase.total || 0),
          'الخصم': parseFloat(purchase.discount || 0),
          'الضريبة': parseFloat(purchase.tax || 0),
          'ملاحظات': purchase.notes || '',
        };
      });
      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'فواتير المشتريات');
      const colWidths = [
        { wch: 18 }, { wch: 14 }, { wch: 20 }, { wch: 50 },
        { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 25 }
      ];
      ws['!cols'] = colWidths;
      XLSX.writeFile(wb, `فواتير_مشتريات.xlsx`);
      toast({ title: "تم التصدير بنجاح", description: `تم تصدير ${purchasesToExport.length} فاتورة بنجاح` });
      setShowExportDialog(false);
      setSelectedExportIds(new Set());
    } catch (error) {
      console.error('Error exporting:', error);
      toast({ title: "خطأ في التصدير", description: "حدث خطأ أثناء تصدير البيانات", variant: "destructive" });
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const resetImportDialog = (open: boolean) => {
    if (!open) {
      setShowImportDialog(false);
      setSelectedFile(null);
      setIsImporting(false);
      setImportProgress(0);
      setImportResults(null);
    }
  };

  const handleImportExcel = async () => {
    if (!selectedFile) {
      toast({ title: "خطأ", description: "يرجى اختيار ملف Excel أولاً", variant: "destructive" });
      return;
    }

    setIsImporting(true);
    setImportProgress(0);
    setImportResults(null);

    try {
      const data = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      setImportProgress(20);

      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < jsonData.length; i++) {
        const row: any = jsonData[i];
        setImportProgress(20 + ((i + 1) / jsonData.length) * 70);

        try {
          const itemsText = row['الأصناف'] || row['Items'] || '';
          const items = itemsText.split('|').map((itemStr: string) => {
            const parts = itemStr.trim().split('×').map((s: string) => s.trim());
            const productName = (parts[0] || '').trim();
            const quantity = parseFloat(parts[1]) || 1;
            const price = parseFloat(parts[2]) || 0;

            const matchedProduct = (products as any[]).find((p: any) => 
              p.name?.trim() === productName || 
              p.code?.trim() === productName ||
              p.name?.trim().includes(productName) ||
              productName.includes(p.name?.trim())
            );

            return {
              productId: matchedProduct?.id?.toString() || '',
              productName: matchedProduct?.name || productName,
              name: matchedProduct?.name || productName,
              quantity,
              price,
              unitPrice: price,
              total: price * quantity
            };
          }).filter((item: any) => item.productName);

          if (items.length === 0) {
            errorCount++;
            continue;
          }

          const paymentMethod = row['طريقة الدفع'] || row['Payment Method'] || 'نقداً';
          const supplierName = row['المورد'] || row['Supplier'] || '';
          const matchedSupplier = (suppliers as any[]).find((s: any) => 
            s.name?.trim() === supplierName.trim() ||
            s.name?.trim().includes(supplierName.trim()) ||
            supplierName.trim().includes(s.name?.trim())
          );

          const discount = parseFloat(row['الخصم'] || row['Discount'] || '0');
          const tax = parseFloat(row['الضريبة'] || row['Tax'] || '0');
          const itemsTotal = items.reduce((sum: number, item: any) => sum + (item.price * item.quantity), 0);
          const total = itemsTotal - discount + tax;

          const purchaseData = {
            branchId: branchId || null,
            supplierId: matchedSupplier?.id || null,
            date: row['التاريخ'] || row['Date'] || new Date().toISOString().split('T')[0],
            items,
            total,
            discount,
            tax,
            notes: row['ملاحظات'] || row['Notes'] || '',
            paymentMethod,
          };

          const response = await fetch('/api/purchases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(purchaseData),
          });

          if (response.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } catch {
          errorCount++;
        }
      }

      setImportProgress(100);
      setImportResults({ total: jsonData.length, success: successCount, errors: errorCount });
      queryClient.invalidateQueries({ queryKey: ['/api/purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      queryClient.invalidateQueries({ queryKey: ['/api/suppliers'] });

      toast({
        title: "تم الاستيراد",
        description: `تم استيراد ${successCount} فاتورة من أصل ${jsonData.length}`,
      });
    } catch (error) {
      console.error('Error importing:', error);
      toast({ title: "خطأ", description: "حدث خطأ أثناء استيراد الملف", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  // حساب الكمية المرتجعة لمنتج معين في فاتورة معينة
  const getReturnedQuantity = (purchaseId: number, productId: number): number => {
    if (!purchaseReturns || !Array.isArray(purchaseReturns) || purchaseReturns.length === 0) {
      return 0;
    }
    
    const relatedReturns = (purchaseReturns as any[]).filter((pr: any) => 
      Number(pr.purchaseId) === Number(purchaseId)
    );
    
    let totalReturned = 0;
    
    relatedReturns.forEach((pr: any) => {
      if (pr.items && Array.isArray(pr.items)) {
        pr.items.forEach((item: any) => {
          if (Number(item.productId) === Number(productId)) {
            const qty = Number(item.quantity || 0);
            totalReturned += qty;
          }
        });
      }
    });
    
    return totalReturned;
  };

  // Filter purchases based on search query
  const filteredPurchases = Array.isArray(purchases) ? purchases.filter((purchase: any) => {
    // تصفية حسب البحث
    if (!searchQuery.trim()) return true;
    
    const searchTerms = searchQuery.toLowerCase().trim().split(' ');
    const supplier = Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === purchase.supplierId) : null;
    const searchText = `${purchase.id || ''} ${purchase.total || ''} ${purchase.date || ''} ${purchase.notes || ''} ${supplier?.name || ''}`.toLowerCase();
    
    return searchTerms.every(term => searchText.includes(term));
  }) : [];

  // تطبيق pagination على الفواتير
  const {
    currentPage,
    setCurrentPage: setPage,
    pageCount,
    paginatedData: paginatedPurchases,
    startIndex,
    endIndex
  } = usePagination({
    data: filteredPurchases,
    itemsPerPage: 10,
    resetTriggers: [searchQuery]
  });

  const deletePurchaseMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/purchases/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchases'] });
      toast({
        title: "نجح",
        description: "تم حذف المشتريات بنجاح",
      });
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "فشل في حذف المشتريات",
        variant: "destructive",
      });
    },
  });

  // Send to supplier account mutation
  const sendToSupplierAccountMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest(`/api/purchases/${id}/send-to-supplier-account`, {
        method: 'POST',
      });
      return response;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/suppliers'] });
      toast({
        title: "✅ تم الترحيل بنجاح",
        description: data.message || "تم إضافة رصيد الفاتورة إلى حساب المورد",
      });
    },
    onError: (error: any) => {
      toast({
        title: "خطأ",
        description: error?.message || "فشل في ترحيل الفاتورة",
        variant: "destructive",
      });
    },
  });



  const handleDelete = (id: number) => {
    if (confirm('هل أنت متأكد من حذف فاتورة المشتريات؟')) {
      deletePurchaseMutation.mutate(id);
    }
  };

  const handleSendToSupplierAccount = (purchase: any) => {
    const supplier = Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === purchase.supplierId) : null;
    const supplierName = supplier?.name || 'مورد افتراضي';
    
    if (confirm(`هل تريد إضافة رصيد هذه الفاتورة (${formatAmount(parseFloat(purchase.total))}) إلى حساب ${supplierName}؟`)) {
      sendToSupplierAccountMutation.mutate(purchase.id);
    }
  };

  const handleFormSuccess = () => {
    setShowForm(false);
  };

  if (isLoading) return <div className="p-6">جاري تحميل البيانات...</div>;

  // Calculate stats
  const totalPurchases = Array.isArray(purchases) ? purchases.reduce((sum: number, purchase: any) => sum + parseFloat(purchase.total || 0), 0) : 0;
  const monthlyPurchases = Array.isArray(purchases) ? purchases.filter((purchase: any) => {
    const purchaseDate = new Date(purchase.createdAt);
    const currentDate = new Date();
    return purchaseDate.getMonth() === currentDate.getMonth() && 
           purchaseDate.getFullYear() === currentDate.getFullYear();
  }) : [];

  const averageOrderValue = Array.isArray(purchases) && purchases.length > 0 ? totalPurchases / purchases.length : 0;

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">المشتريات</h1>
          <p className="text-muted-foreground">إدارة فواتير المشتريات والموردين</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setShowForm(true)} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            إضافة فاتورة مشتريات
          </Button>
          <Button onClick={() => setShowExportDialog(true)} variant="outline" className="flex items-center gap-2 bg-green-50 hover:bg-green-100 text-green-700 border-green-300">
            <Download className="h-4 w-4" />
            تصدير Excel
          </Button>
          <Button onClick={() => setShowImportDialog(true)} variant="outline" className="flex items-center gap-2 bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-300">
            <Upload className="h-4 w-4" />
            استيراد Excel
          </Button>
        </div>
      </div>

      {/* Search Box */}
      <div className="mt-4">
        <SearchBox
          placeholder="ابحث في المشتريات، الموردين، المبالغ..."
          value={searchQuery}
          onChange={setSearchQuery}
          className="max-w-md"
        />
        
        {searchQuery && (
          <p className="text-sm text-gray-500 mt-2">
            عرض {filteredPurchases.length} من أصل {Array.isArray(purchases) ? purchases.length : 0} فاتورة
          </p>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="bg-gradient-to-r from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-600 text-sm font-medium">إجمالي المشتريات</p>
                <p className="text-2xl font-bold text-blue-700">{formatAmount(totalPurchases)}</p>
              </div>
              <div className="bg-blue-200 p-3 rounded-full">
                <DollarSign className="h-6 w-6 text-blue-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-green-50 to-green-100 border-green-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-green-600 text-sm font-medium">عدد الفواتير</p>
                <p className="text-2xl font-bold text-green-700">{Array.isArray(purchases) ? purchases.length : 0}</p>
              </div>
              <div className="bg-green-200 p-3 rounded-full">
                <ShoppingCart className="h-6 w-6 text-green-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-purple-600 text-sm font-medium">مشتريات هذا الشهر</p>
                <p className="text-2xl font-bold text-purple-700">{monthlyPurchases.length}</p>
              </div>
              <div className="bg-purple-200 p-3 rounded-full">
                <TrendingDown className="h-6 w-6 text-purple-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-orange-600 text-sm font-medium">متوسط قيمة الفاتورة</p>
                <p className="text-2xl font-bold text-orange-700">{formatAmount(averageOrderValue)}</p>
              </div>
              <div className="bg-orange-200 p-3 rounded-full">
                <DollarSign className="h-6 w-6 text-orange-700" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Purchases Table */}
      <Card>
        <CardHeader>
          <CardTitle>قائمة فواتير المشتريات</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>رقم الفاتورة</TableHead>
                <TableHead>المورد</TableHead>
                <TableHead>المبلغ الإجمالي</TableHead>
                <TableHead>التاريخ</TableHead>
                <TableHead>ملاحظات</TableHead>
                <TableHead>الإجراءات</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.isArray(paginatedPurchases) && paginatedPurchases.length > 0 ? (
                paginatedPurchases.map((purchase: any) => {
                  const supplier = Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === purchase.supplierId) : null;
                  
                  // حساب المبلغ بناءً على الكمية الباقية
                  const items = typeof purchase.items === 'string' ? JSON.parse(purchase.items || '[]') : (purchase.items || []);
                  
                  console.log('🔍 Purchase #' + purchase.id + ' items:', items);
                  
                  const remainingTotal = Array.isArray(items) ? items.reduce((sum: number, item: any) => {
                    const returned = getReturnedQuantity(purchase.id, item.productId);
                    const remaining = parseFloat(item.quantity) - returned;
                    const unitPrice = parseFloat(item.unitPrice || item.price) || 0;
                    
                    console.log('📊 Product #' + item.productId + ':', {
                      quantity: item.quantity,
                      returned,
                      remaining,
                      unitPrice,
                      total: remaining * unitPrice
                    });
                    
                    return sum + (remaining * unitPrice);
                  }, 0) : 0;
                  
                  console.log('💰 Purchase #' + purchase.id + ' remaining total:', remainingTotal);
                  
                  return (
                    <TableRow key={purchase.id}>
                      <TableCell className="font-medium">#{purchase.id}</TableCell>
                      <TableCell>{supplier?.name || 'غير محدد'}</TableCell>
                      <TableCell>{formatAmount(remainingTotal)}</TableCell>
                      <TableCell>
                        {purchase.date ? new Date(purchase.date).toLocaleDateString('en-GB') : '-'}
                      </TableCell>
                      <TableCell>{purchase.notes || '-'}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {purchase.supplierId && !purchase.sentToSupplierAccount && purchase.paymentMethod === 'آجل' && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleSendToSupplierAccount(purchase)}
                              disabled={sendToSupplierAccountMutation.isPending}
                              className="text-orange-600 hover:text-orange-700 hover:bg-orange-50 border-orange-300"
                              title="ترحيل الرصيد إلى حساب المورد"
                            >
                              <Send className="h-4 w-4" />
                            </Button>
                          )}
                          {purchase.sentToSupplierAccount && (
                            <div
                              className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded-md flex items-center gap-1 border border-green-300"
                              title={`تم الترحيل: ${purchase.sentToSupplierAccountAt ? new Date(purchase.sentToSupplierAccountAt).toLocaleDateString('en-GB') : ''}`}
                            >
                              <span className="text-green-600">✓</span>
                              <span>مُرحل</span>
                            </div>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedPurchase(purchase);
                              setShowInvoice(true);
                            }}
                            className="bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
                            title="معاينة الفاتورة"
                          >
                            <FileText className="h-4 w-4" />
                          </Button>

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(purchase.id)}
                            className="bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                            title="حذف الفاتورة"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    لا توجد فواتير مشتريات حتى الآن
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          
          {/* عناصر التحكم في الصفحات */}
          <PaginationControls
            currentPage={currentPage}
            pageCount={pageCount}
            totalItems={filteredPurchases.length}
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={setPage}
            itemName="فاتورة مشتريات"
          />
        </CardContent>
      </Card>

      {/* Purchase Invoice Dialog */}
      {selectedPurchase && (
        <Dialog open={showInvoice} onOpenChange={setShowInvoice}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>فاتورة مشتريات رقم #{selectedPurchase.id}</DialogTitle>
            </DialogHeader>
            <PurchaseInvoice 
              purchase={selectedPurchase}
              supplier={Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === selectedPurchase.supplierId) : null}
              onClose={() => setShowInvoice(false)}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Purchase Form */}
      <PurchaseFormComponent
        open={showForm}
        onOpenChange={setShowForm}
        onSuccess={handleFormSuccess}
        branchId={branchId}
      />

      {/* Dialog تصدير فواتير المشتريات إلى Excel */}
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) { setSelectedExportIds(new Set()); } }}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>تصدير فواتير المشتريات إلى Excel</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع الفواتير ({filteredPurchases.length})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> فاتورة من أصل {filteredPurchases.length}</span>
                }
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded"
                  checked={filteredPurchases.length > 0 && selectedExportIds.size === filteredPurchases.length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedExportIds(new Set(filteredPurchases.map((p: any) => p.id)));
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
              {filteredPurchases.length > 0 ? filteredPurchases.map((purchase: any) => {
                const supplier = Array.isArray(suppliers) ? suppliers.find((s: any) => s.id === purchase.supplierId) : null;
                return (
                  <label
                    key={purchase.id}
                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${selectedExportIds.has(purchase.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-gray-50 border border-transparent'}`}
                  >
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded flex-shrink-0"
                      checked={selectedExportIds.has(purchase.id)}
                      onChange={(e) => {
                        const newSet = new Set(selectedExportIds);
                        if (e.target.checked) {
                          newSet.add(purchase.id);
                        } else {
                          newSet.delete(purchase.id);
                        }
                        setSelectedExportIds(newSet);
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">#{purchase.invoiceNumber || purchase.id}</span>
                        <span className="text-sm font-bold text-emerald-700">{parseFloat(purchase.total || 0).toLocaleString()} ر.س</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500 mt-0.5">
                        <span>{purchase.date ? new Date(purchase.date).toLocaleDateString('en-GB') : ''}</span>
                        <span>{supplier?.name || 'غير محدد'}</span>
                      </div>
                    </div>
                  </label>
                );
              }) : (
                <p className="text-center text-gray-500 py-4">لا توجد فواتير مشتريات</p>
              )}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { setShowExportDialog(false); setSelectedExportIds(new Set()); }}>إلغاء</Button>
              <Button onClick={handleExportExcel} disabled={filteredPurchases.length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} فاتورة` : `تصدير الكل (${filteredPurchases.length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog استيراد فواتير المشتريات من Excel */}
      <Dialog open={showImportDialog} onOpenChange={resetImportDialog}>
        <DialogContent className="max-w-2xl" dir="rtl">
          <DialogHeader>
            <DialogTitle>استيراد فواتير المشتريات من Excel</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h4 className="font-semibold text-blue-800 mb-2">تنسيق الملف المطلوب:</h4>
              <p className="text-sm text-blue-700">يجب أن يحتوي ملف Excel على الأعمدة التالية:</p>
              <div className="mt-2 text-xs text-blue-600 space-y-1">
                <p>• <strong>المورد</strong> - اسم المورد (يجب أن يكون موجود في قائمة الموردين)</p>
                <p>• <strong>الأصناف</strong> - بالتنسيق: اسم المنتج × الكمية × السعر | اسم المنتج × الكمية × السعر</p>
                <p>• <strong>طريقة الدفع</strong> - نقداً / شبكة / آجل</p>
                <p>• <strong>الخصم</strong> - مبلغ الخصم (اختياري)</p>
                <p>• <strong>الضريبة</strong> - مبلغ الضريبة (اختياري)</p>
                <p>• <strong>ملاحظات</strong> - ملاحظات إضافية (اختياري)</p>
              </div>
              <p className="text-xs text-blue-500 mt-2">نصيحة: صدّر فواتيرك الحالية أولاً لتحصل على نموذج جاهز</p>
            </div>

            <div className="space-y-2">
              <Label>اختر ملف Excel</Label>
              <Input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                disabled={isImporting}
              />
            </div>

            {isImporting && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>جاري الاستيراد...</span>
                  <span>{importProgress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full transition-all" style={{ width: `${importProgress}%` }}></div>
                </div>
              </div>
            )}

            {importResults && (
              <div className={`p-4 rounded-lg ${importResults.errors > 0 ? 'bg-yellow-50 border-yellow-200' : 'bg-green-50 border-green-200'} border`}>
                <p className="font-semibold">{importResults.errors > 0 ? 'تم الاستيراد مع تحذيرات' : 'تم الاستيراد بنجاح'}</p>
                <p className="text-sm mt-1">الإجمالي: {importResults.total} | نجح: {importResults.success} | فشل: {importResults.errors}</p>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                onClick={handleImportExcel}
                disabled={!selectedFile || isImporting}
                className="bg-green-600 hover:bg-green-700 text-white flex-1"
              >
                {isImporting ? 'جاري الاستيراد...' : 'بدء الاستيراد'}
              </Button>
              <Button
                variant="outline"
                onClick={() => resetImportDialog(false)}
                disabled={isImporting}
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