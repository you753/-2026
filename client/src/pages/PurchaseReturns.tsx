import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/lib/store';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Plus, ArrowLeft, Eye, Edit, Trash2, Download, Upload } from 'lucide-react';
import SimplePurchaseReturnForm from '@/components/forms/SimplePurchaseReturnForm';
import { exportToExcel, parseExcelFile } from '@/lib/excel-utils';
import { format } from 'date-fns';

export default function PurchaseReturns() {
  const { setCurrentPage } = useAppStore();
  const [showForm, setShowForm] = useState(false);
  const [editingReturn, setEditingReturn] = useState<any>(null);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<{ total: number; success: number; errors: number } | null>(null);

  useEffect(() => {
    setCurrentPage('مرتجعات المشتريات');
  }, [setCurrentPage]);

  const { data: purchaseReturns = [], isLoading } = useQuery({
    queryKey: ['/api/purchase-returns'],
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ['/api/purchases'],
  });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['/api/suppliers'],
  });

  // Status update mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      const response = await fetch(`/api/purchase-returns/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });
      
      if (!response.ok) {
        throw new Error('Failed to update status');
      }
      
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-returns'] });
      toast({
        title: "تم تحديث الحالة",
        description: "تم تحديث حالة المرتجع بنجاح",
      });
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء تحديث الحالة",
        variant: "destructive",
      });
    },
  });

  // Calculate statistics
  const todayReturns = Array.isArray(purchaseReturns) ? purchaseReturns.filter((ret: any) => {
    if (!ret.created_at) return false;
    try {
      const today = new Date().toISOString().split('T')[0];
      const returnDate = new Date(ret.created_at).toISOString().split('T')[0];
      return returnDate === today;
    } catch (e) {
      return false;
    }
  }).length : 0;

  const totalReturnsValue = Array.isArray(purchaseReturns) ? purchaseReturns.reduce((sum: number, ret: any) => {
    return sum + parseFloat(ret.total || 0);
  }, 0) : 0;

  const pendingReturns = Array.isArray(purchaseReturns) ? purchaseReturns.filter((ret: any) => ret.status === 'pending').length : 0;

  const deleteReturnMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/purchase-returns/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-returns'] });
      toast({
        title: "نجح",
        description: "تم حذف المرتجع بنجاح",
      });
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "فشل في حذف المرتجع",
        variant: "destructive",
      });
    },
  });

  const handleEdit = (returnItem: any) => {
    setEditingReturn(returnItem);
    setShowForm(true);
  };

  const handleDelete = (id: number) => {
    if (confirm('هل أنت متأكد من حذف هذا المرتجع؟')) {
      deleteReturnMutation.mutate(id);
    }
  };

  const handleFormSuccess = () => {
    setEditingReturn(null);
    setShowForm(false);
  };

  const handleExportExcel = async () => {
    const allReturns = purchaseReturns as any[];
    if (!allReturns || allReturns.length === 0) {
      toast({ title: "لا توجد بيانات", description: "لا توجد مرتجعات للتصدير", variant: "destructive" });
      return;
    }
    const returnsToExport = selectedExportIds.size > 0
      ? allReturns.filter((r: any) => selectedExportIds.has(r.id))
      : allReturns;
    if (returnsToExport.length === 0) {
      toast({ title: "لا توجد بيانات", description: "اختر مرتجع واحد على الأقل", variant: "destructive" });
      return;
    }
    try {
      const exportData = returnsToExport.map((r: any) => {
        const purchase = (purchases as any[]).find((p: any) => p.id === r.purchaseId);
        const supplier = purchase ? (suppliers as any[]).find((s: any) => s.id === purchase.supplierId) : null;
        const items = Array.isArray(r.items) ? r.items : [];
        const itemsText = items.map((item: any) => `${item.productName || 'منتج'} × ${item.quantity} × ${item.price || item.unitPrice || 0}`).join(' | ');
        return {
          'رقم المرتجع': r.returnNumber || r.id,
          'التاريخ': r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : '',
          'المورد': supplier?.name || 'غير محدد',
          'رقم فاتورة المشتريات': purchase?.id || r.purchaseId || '',
          'الأصناف': itemsText,
          'المبلغ': parseFloat(r.total || 0),
          'السبب': r.reason || '',
          'الحالة': r.status === 'approved' ? 'معتمد' : r.status === 'pending' ? 'معلق' : r.status === 'rejected' ? 'مرفوض' : r.status || '',
          'ملاحظات': r.notes || '',
        };
      });
      await exportToExcel(exportData, `مرتجعات_مشتريات.xlsx`, 'مرتجعات المشتريات');
      toast({ title: "تم التصدير بنجاح", description: `تم تصدير ${returnsToExport.length} مرتجع بنجاح` });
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

  const resetImportDialog = () => {
    setShowImportDialog(false);
    setSelectedFile(null);
    setImportResults(null);
    setImportProgress(0);
  };

  const handleImportExcel = async () => {
    if (!selectedFile) {
      toast({ title: "خطأ", description: "يرجى اختيار ملف Excel أولاً", variant: "destructive" });
      return;
    }
    setIsImporting(true);
    setImportProgress(0);
    try {
      const rows = await parseExcelFile(selectedFile);
      let success = 0, errors = 0;
      for (let i = 0; i < rows.length; i++) {
        try {
          const row = rows[i];
          const purchaseNumber = (row['رقم فاتورة المشتريات'] || '').toString().trim();
          const purchase = (purchases as any[]).find((p: any) => p.id?.toString() === purchaseNumber);
          const itemsText = (row['الأصناف'] || '').toString();
          const items = itemsText.split('|').map((part: string) => {
            const parts = part.trim().split('×').map((s: string) => s.trim());
            return { productName: parts[0] || '', quantity: parseInt(parts[1]) || 1, price: parseFloat(parts[2]) || 0 };
          }).filter((item: any) => item.productName);
          const total = items.reduce((sum: number, item: any) => sum + (item.quantity * item.price), 0);
          await fetch('/api/purchase-returns', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              returnNumber: row['رقم المرتجع'] || `PR-${Date.now()}`,
              purchaseId: purchase?.id || null,
              items,
              total: parseFloat(row['المبلغ']) || total,
              reason: row['السبب'] || '',
              notes: row['ملاحظات'] || '',
              status: 'pending'
            })
          });
          success++;
        } catch { errors++; }
        setImportProgress(Math.round(((i + 1) / rows.length) * 100));
      }
      setImportResults({ total: rows.length, success, errors });
      queryClient.invalidateQueries({ queryKey: ['/api/purchase-returns'] });
      toast({ title: "تم الاستيراد", description: `نجح: ${success}، فشل: ${errors}` });
    } catch (err) {
      toast({ title: "خطأ", description: "فشل في قراءة الملف", variant: "destructive" });
    }
    setIsImporting(false);
  };

  if (isLoading) {
    return <div className="p-6">جاري تحميل البيانات...</div>;
  }

  return (
    <div className="p-6 space-y-6">
      {/* رأس الطباعة */}
      <style>{`
        @media print {
          @page {
            size: A4;
            margin: 15mm;
          }
          
          * {
            background: white !important;
            color: black !important;
          }
          
          body { 
            margin: 0; 
            padding: 0;
            background: white !important;
            font-family: 'Arial', 'Tahoma', sans-serif;
          }
          
          .print\\:hidden { 
            display: none !important; 
          }
          
          .print\\:block { 
            display: block !important; 
          }
          
          table { 
            page-break-inside: auto;
            border-collapse: collapse;
            width: 100%;
            margin-top: 15px;
          }
          
          tr { 
            page-break-inside: avoid; 
            page-break-after: auto;
          }
          
          thead { 
            display: table-header-group;
          }
          
          thead th {
            background: white !important;
            color: black !important;
            border: 2px solid black !important;
            padding: 12px 8px !important;
            font-weight: bold;
            font-size: 13px;
          }
          
          tbody td {
            border: 1px solid black !important;
            padding: 10px 8px !important;
            font-size: 12px;
            background: white !important;
            color: black !important;
          }
        }
      `}</style>

      {/* رأس التقرير للطباعة */}
      <div className="hidden print:block mb-6">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold mb-2">تقرير مرتجعات المشتريات</h1>
          <p className="text-sm text-gray-700">التاريخ: {new Date().toLocaleDateString('en-GB')}</p>
        </div>
        <div className="grid grid-cols-3 gap-4 mb-4 text-sm">
          <div className="border border-black p-2">
            <span className="font-bold">إجمالي المرتجعات:</span> {Array.isArray(purchaseReturns) ? purchaseReturns.length : 0}
          </div>
          <div className="border border-black p-2">
            <span className="font-bold">القيمة الإجمالية:</span> {totalReturnsValue.toFixed(2)} ر.س
          </div>
          <div className="border border-black p-2">
            <span className="font-bold">المرتجعات المعلقة:</span> {pendingReturns}
          </div>
        </div>
      </div>

      <div className="mb-6 print:hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-orange-100 p-3 rounded-lg">
              <ArrowLeft className="h-6 w-6 text-orange-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">مرتجعات المشتريات</h2>
              <p className="text-gray-600">إدارة مرتجعات المشتريات والاسترداد من الموردين</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <Button onClick={() => setShowExportDialog(true)} variant="outline" className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300">
              <Download className="h-4 w-4 ml-2" />تصدير Excel
            </Button>
            <Button onClick={() => setShowImportDialog(true)} variant="outline" className="bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-300">
              <Upload className="h-4 w-4 ml-2" />استيراد Excel
            </Button>
            <Button onClick={() => setShowForm(true)} className="btn-accounting-primary">
              <Plus className="ml-2 h-4 w-4" />
              إضافة مرتجع
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 print:hidden">
        <Card className="bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-orange-600 text-sm font-medium">مرتجعات اليوم</p>
                <p className="text-2xl font-bold text-orange-700">{todayReturns}</p>
              </div>
              <div className="bg-orange-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-orange-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-red-50 to-red-100 border-red-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-600 text-sm font-medium">قيمة المرتجعات</p>
                <p className="text-2xl font-bold text-red-700">{totalReturnsValue.toLocaleString('en-US', { style: 'currency', currency: 'SAR' })}</p>
              </div>
              <div className="bg-red-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-red-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-yellow-50 to-yellow-100 border-yellow-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-yellow-600 text-sm font-medium">مرتجعات معلقة</p>
                <p className="text-2xl font-bold text-yellow-700">{pendingReturns}</p>
              </div>
              <div className="bg-yellow-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-yellow-700" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-right">قائمة مرتجعات المشتريات</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-right">
                  <TableHead className="text-right">رقم المرتجع</TableHead>
                  <TableHead className="text-right">التاريخ</TableHead>
                  <TableHead className="text-right">المورد</TableHead>
                  <TableHead className="text-right">المبلغ</TableHead>
                  <TableHead className="text-right">السبب</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.isArray(purchaseReturns) && purchaseReturns.length > 0 ? (
                  purchaseReturns.map((returnItem: any) => (
                    <TableRow key={returnItem.id}>
                      <TableCell className="font-medium">#{returnItem.returnNumber}</TableCell>
                      <TableCell>
                        {returnItem.created_at ? (() => {
                          try {
                            return format(new Date(returnItem.created_at), 'yyyy-MM-dd');
                          } catch (e) {
                            return '-';
                          }
                        })() : '-'}
                      </TableCell>
                      <TableCell>مورد غير محدد</TableCell>
                      <TableCell>{returnItem.total} ر.س</TableCell>
                      <TableCell>{returnItem.reason}</TableCell>
                      <TableCell>
                        <Select
                          value={returnItem.status || 'pending'}
                          onValueChange={(value) => updateStatusMutation.mutate({ id: returnItem.id, status: value })}
                          disabled={updateStatusMutation.isPending}
                        >
                          <SelectTrigger className={`w-32 ${
                            returnItem.status === 'approved' ? 'bg-green-50 border-green-200 text-green-800' :
                            returnItem.status === 'rejected' ? 'bg-red-50 border-red-200 text-red-800' :
                            'bg-yellow-50 border-yellow-200 text-yellow-800'
                          }`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">معلق</SelectItem>
                            <SelectItem value="approved">موافق عليه</SelectItem>
                            <SelectItem value="rejected">مرفوض</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(returnItem)}
                            data-testid={`button-edit-${returnItem.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(returnItem.id)}
                            data-testid={`button-delete-${returnItem.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                      لا توجد مرتجعات مشتريات حالياً
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Purchase Return Form */}
      {showForm && (
        <SimplePurchaseReturnForm
          onClose={() => {
            setShowForm(false);
            setEditingReturn(null);
          }}
          editingReturn={editingReturn}
        />
      )}

      {/* Export Dialog */}
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) { setSelectedExportIds(new Set()); } }}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-green-600" />
              تصدير مرتجعات المشتريات إلى Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع المرتجعات ({(purchaseReturns as any[]).length})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> مرتجع من أصل {(purchaseReturns as any[]).length}</span>
                }
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded"
                  checked={(purchaseReturns as any[]).length > 0 && selectedExportIds.size === (purchaseReturns as any[]).length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedExportIds(new Set((purchaseReturns as any[]).map((r: any) => r.id)));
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
              {(purchaseReturns as any[]).length > 0 ? (purchaseReturns as any[]).map((r: any) => {
                const purchase = (purchases as any[]).find((p: any) => p.id === r.purchaseId);
                const supplier = purchase ? (suppliers as any[]).find((s: any) => s.id === purchase.supplierId) : null;
                return (
                  <label
                    key={r.id}
                    className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${selectedExportIds.has(r.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-gray-50 border border-transparent'}`}
                  >
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded flex-shrink-0"
                      checked={selectedExportIds.has(r.id)}
                      onChange={(e) => {
                        const newSet = new Set(selectedExportIds);
                        if (e.target.checked) {
                          newSet.add(r.id);
                        } else {
                          newSet.delete(r.id);
                        }
                        setSelectedExportIds(newSet);
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">#{r.returnNumber || r.id}</span>
                        <span className="text-sm font-bold text-emerald-700">{parseFloat(r.total || 0).toLocaleString()} ر.س</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-gray-500 mt-0.5">
                        <span>{r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB') : ''}</span>
                        <span>{supplier?.name || 'غير محدد'}</span>
                      </div>
                    </div>
                  </label>
                );
              }) : (
                <p className="text-center text-gray-500 py-4">لا توجد مرتجعات</p>
              )}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { setShowExportDialog(false); setSelectedExportIds(new Set()); }}>إلغاء</Button>
              <Button onClick={handleExportExcel} disabled={(purchaseReturns as any[]).length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} مرتجع` : `تصدير الكل (${(purchaseReturns as any[]).length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={showImportDialog} onOpenChange={(open) => { if (!open) resetImportDialog(); }}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-orange-600" />
              استيراد مرتجعات المشتريات من Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <p className="text-blue-700 text-sm font-medium mb-2">الأعمدة المطلوبة في ملف Excel:</p>
              <div className="flex flex-wrap gap-1">
                {['رقم المرتجع', 'رقم فاتورة المشتريات', 'الأصناف', 'المبلغ', 'السبب', 'ملاحظات'].map(col => (
                  <Badge key={col} variant="secondary" className="text-xs">{col}</Badge>
                ))}
              </div>
              <p className="text-blue-600 text-xs mt-2">صيغة الأصناف: اسم المنتج × الكمية × السعر | ...</p>
            </div>
            {!importResults && (
              <>
                <div className="space-y-2">
                  <Label>اختر ملف Excel</Label>
                  <Input type="file" accept=".xlsx,.xls" onChange={handleFileSelect} disabled={isImporting} />
                  {selectedFile && (
                    <p className="text-sm text-green-600">تم اختيار: {selectedFile.name}</p>
                  )}
                </div>
                {isImporting && (
                  <div className="space-y-2">
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div className="bg-orange-500 h-3 rounded-full transition-all duration-300" style={{ width: `${importProgress}%` }} />
                    </div>
                    <p className="text-sm text-center text-gray-600">{importProgress}%</p>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button onClick={handleImportExcel} disabled={!selectedFile || isImporting} className="flex-1 bg-orange-600 hover:bg-orange-700 text-white">
                    <Upload className="h-4 w-4 ml-2" />
                    {isImporting ? 'جاري الاستيراد...' : 'بدء الاستيراد'}
                  </Button>
                  <Button onClick={resetImportDialog} variant="outline" className="flex-1" disabled={isImporting}>
                    إلغاء
                  </Button>
                </div>
              </>
            )}
            {importResults && (
              <div className="space-y-3">
                <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                  <p className="text-green-700 font-medium mb-2">نتائج الاستيراد:</p>
                  <div className="space-y-1 text-sm">
                    <p>إجمالي الصفوف: <strong>{importResults.total}</strong></p>
                    <p className="text-green-600">نجح: <strong>{importResults.success}</strong></p>
                    {importResults.errors > 0 && (
                      <p className="text-red-600">فشل: <strong>{importResults.errors}</strong></p>
                    )}
                  </div>
                </div>
                <Button onClick={resetImportDialog} className="w-full">إغلاق</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}