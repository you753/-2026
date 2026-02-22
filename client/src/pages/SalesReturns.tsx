import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '@/lib/store';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, ArrowLeft, Eye, CheckCircle, Package, Edit, Trash2, AlertTriangle, Download, Upload, Search } from 'lucide-react';
import SalesReturnFormComponent from '@/components/forms/SalesReturnForm';
import { exportToExcel, parseExcelFile } from '@/lib/excel-utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';



export default function SalesReturns() {
  const { setCurrentPage } = useAppStore();
  const [showForm, setShowForm] = useState(false);
  const [editingReturn, setEditingReturn] = useState<any>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [returnToDelete, setReturnToDelete] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<{ total: number; success: number; errors: number } | null>(null);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Mutation for approving/rejecting sales returns
  const updateReturnStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) => {
      const response = await fetch(`/api/sales-returns/${id}/status`, {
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
      queryClient.invalidateQueries({ queryKey: ['/api/sales-returns'] });
      toast({
        title: "تم تحديث الحالة",
        description: "تم تحديث حالة المرتجع بنجاح",
      });
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء تحديث حالة المرتجع",
        variant: "destructive",
      });
    }
  });

  const handleStatusChange = (id: number, status: string) => {
    updateReturnStatusMutation.mutate({ id, status });
  };

  // Delete mutation
  const deleteReturnMutation = useMutation({
    mutationFn: (id: number) => apiRequest({
      url: `/api/sales-returns/${id}`,
      method: 'DELETE',
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/sales-returns'] });
      setShowDeleteDialog(false);
      setReturnToDelete(null);
      setIsDeleting(false);
      toast({
        title: "✓ تم الحذف بنجاح",
        description: returnToDelete ? `تم حذف المرتجع "${returnToDelete.returnNumber}" من القائمة` : "تم حذف المرتجع بنجاح",
      });
    },
    onError: () => {
      setIsDeleting(false);
      toast({
        title: "خطأ",
        description: "فشل في حذف المرتجع",
        variant: "destructive",
      });
    },
  });

  // Handle edit - open form with selected return
  const handleEdit = (returnItem: any) => {
    setEditingReturn(returnItem);
    setShowForm(true);
  };

  // Confirm delete - show alert dialog
  const confirmDelete = (returnItem: any) => {
    setReturnToDelete(returnItem);
    setShowDeleteDialog(true);
  };

  // Handle delete - execute deletion
  const handleDelete = () => {
    if (returnToDelete) {
      setIsDeleting(true);
      deleteReturnMutation.mutate(returnToDelete.id);
    }
  };

  useEffect(() => {
    setCurrentPage('مرتجعات المبيعات');
  }, [setCurrentPage]);

  // Fetch sales returns data
  const { data: salesReturns = [], isLoading } = useQuery({
    queryKey: ['/api/sales-returns'],
  });

  // Fetch clients data for name lookup
  const { data: clients = [] } = useQuery({
    queryKey: ['/api/clients'],
  });

  // Fetch sales data for client lookup
  const { data: sales = [] } = useQuery({
    queryKey: ['/api/sales'],
  });


  const getStatusBadge = (status: string) => {
    const statusMap = {
      pending: { label: 'في الانتظار', variant: 'secondary' as const },
      approved: { label: 'موافق عليه', variant: 'default' as const },
      completed: { label: 'مكتمل', variant: 'default' as const },
    };
    
    return statusMap[status as keyof typeof statusMap] || { label: status, variant: 'secondary' as const };
  };

  const handleFormSuccess = () => {
    setEditingReturn(null);
    setShowForm(false);
  };

  // Handle form close - clear editing return
  const handleFormClose = (open: boolean) => {
    setShowForm(open);
    if (!open) {
      setEditingReturn(null);
    }
  };

  const handleExportExcel = async () => {
    const allReturns = salesReturns as any[];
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
        const sale = (sales as any[]).find((s: any) => s.id === r.saleId);
        const client = sale ? (clients as any[]).find((c: any) => c.id === sale.clientId) : null;
        const items = Array.isArray(r.items) ? r.items : [];
        const itemsText = items.map((item: any) => `${item.productName || 'منتج'} × ${item.quantity} × ${item.price || item.unitPrice || 0}`).join(' | ');
        return {
          'رقم المرتجع': r.returnNumber || r.id,
          'التاريخ': r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB') : '',
          'العميل': client?.name || 'غير محدد',
          'رقم فاتورة المبيعات': sale?.invoiceNumber || r.saleId || '',
          'الأصناف': itemsText,
          'المبلغ': parseFloat(r.total || 0),
          'السبب': r.reason || '',
          'الحالة': r.status === 'approved' ? 'معتمد' : r.status === 'pending' ? 'معلق' : r.status === 'rejected' ? 'مرفوض' : r.status || '',
          'ملاحظات': r.notes || '',
        };
      });
      await exportToExcel(exportData, `مرتجعات_مبيعات.xlsx`, 'مرتجعات المبيعات');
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
          const saleNumber = (row['رقم فاتورة المبيعات'] || '').toString().trim();
          const sale = (sales as any[]).find((s: any) => s.invoiceNumber?.includes(saleNumber) || s.id?.toString() === saleNumber);
          const itemsText = (row['الأصناف'] || '').toString();
          const items = itemsText.split('|').map((part: string) => {
            const parts = part.trim().split('×').map((s: string) => s.trim());
            return { productName: parts[0] || '', quantity: parseInt(parts[1]) || 1, price: parseFloat(parts[2]) || 0 };
          }).filter((item: any) => item.productName);
          const total = items.reduce((sum: number, item: any) => sum + (item.quantity * item.price), 0);
          await fetch('/api/sales-returns', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({
              returnNumber: row['رقم المرتجع'] || `SR-${Date.now()}`,
              saleId: sale?.id || null,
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
      queryClient.invalidateQueries({ queryKey: ['/api/sales-returns'] });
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
      {/* Page Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-red-100 p-3 rounded-lg">
              <ArrowLeft className="h-6 w-6 text-red-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">مرتجعات المبيعات</h2>
              <p className="text-gray-600">إدارة مرتجعات المبيعات والاسترداد</p>
            </div>
          </div>
          
          <div className="flex gap-2">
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

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-gradient-to-r from-red-50 to-red-100 border-red-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-600 text-sm font-medium">إجمالي المرتجعات</p>
                <p className="text-2xl font-bold text-red-700">{Array.isArray(salesReturns) ? salesReturns.length : 0}</p>
              </div>
              <div className="bg-red-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-red-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-orange-600 text-sm font-medium">قيمة المرتجعات</p>
                <p className="text-2xl font-bold text-orange-700">
                  {Array.isArray(salesReturns) 
                    ? salesReturns.reduce((sum: number, ret: any) => sum + parseFloat(ret.total || 0), 0).toFixed(2)
                    : '0.00'} ر.س
                </p>
              </div>
              <div className="bg-orange-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-orange-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-r from-yellow-50 to-yellow-100 border-yellow-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-yellow-600 text-sm font-medium">مرتجعات معلقة</p>
                <p className="text-2xl font-bold text-yellow-700">
                  {Array.isArray(salesReturns) 
                    ? salesReturns.filter((ret: any) => ret.status === 'pending').length 
                    : 0}
                </p>
              </div>
              <div className="bg-yellow-200 p-3 rounded-full">
                <ArrowLeft className="h-6 w-6 text-yellow-700" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sales Returns Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-right">قائمة مرتجعات المبيعات</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-right">
                  <TableHead className="text-right">رقم المرتجع</TableHead>
                  <TableHead className="text-right">التاريخ</TableHead>
                  <TableHead className="text-right">العميل</TableHead>
                  <TableHead className="text-right">المبلغ</TableHead>
                  <TableHead className="text-right">السبب</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {salesReturns.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                      لا توجد مرتجعات مبيعات حالياً
                    </TableCell>
                  </TableRow>
                ) : (
                  salesReturns.map((returnItem: any) => {
                    // البحث عن الفاتورة الأصلية للحصول على العميل
                    const originalSale = sales.find((sale: any) => sale.id === returnItem.saleId);
                    const client = clients.find((c: any) => c.id === originalSale?.clientId);
                    const clientName = client?.name || 'عميل غير محدد';
                    
                    return (
                      <TableRow key={returnItem.id}>
                        <TableCell className="font-medium">#{returnItem.returnNumber || returnItem.id}</TableCell>
                        <TableCell>{new Date(returnItem.createdAt || new Date()).toLocaleDateString('en-GB')}</TableCell>
                        <TableCell>{clientName}</TableCell>
                        <TableCell>{parseFloat(returnItem.total || 0).toFixed(2)} ر.س</TableCell>
                        <TableCell>
                          {returnItem.reason === 'wrong_item' ? 'صنف خطأ' : 
                           returnItem.reason === 'damaged' ? 'تالف' : 
                           returnItem.reason === 'defective' ? 'معيوب' : 
                           returnItem.reason || 'غير محدد'}
                        </TableCell>
                        <TableCell>
                          <span className={`px-2 py-1 rounded-full text-xs ${
                            returnItem.status === 'approved' 
                              ? 'bg-green-100 text-green-800' 
                              : returnItem.status === 'rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {returnItem.status === 'approved' 
                              ? 'مُعتمد' 
                              : returnItem.status === 'rejected' 
                                ? 'مرفوض'
                                : 'معلق'
                            }
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <Select 
                              value={returnItem.status || 'pending'}
                              onValueChange={(value) => handleStatusChange(returnItem.id, value)}
                            >
                              <SelectTrigger className="w-[120px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">معلق</SelectItem>
                                <SelectItem value="approved">موافق عليه</SelectItem>
                                <SelectItem value="rejected">مرفوض</SelectItem>
                            </SelectContent>
                          </Select>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-8 bg-blue-50 hover:bg-blue-100 text-blue-600 border-blue-200"
                            onClick={() => handleEdit(returnItem)}
                            title="تعديل المرتجع"
                          >
                            <Edit className="h-4 w-4 mr-1" />
                            تعديل
                          </Button>
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-8 bg-red-50 hover:bg-red-100 text-red-600 border-red-200"
                            onClick={() => confirmDelete(returnItem)}
                            title="حذف المرتجع"
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            حذف
                          </Button>
                        </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Sales Return Form */}
      <SalesReturnFormComponent
        open={showForm}
        onOpenChange={handleFormClose}
        editingReturn={editingReturn}
        onSuccess={handleFormSuccess}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent dir="rtl" className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-red-100 p-3 rounded-full">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <AlertDialogTitle className="text-xl">تأكيد حذف المرتجع</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-base text-gray-700 pr-2">
              {returnToDelete && (
                <div className="space-y-3">
                  <p>هل أنت متأكد من حذف المرتجع التالي؟</p>
                  <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <p className="font-semibold text-gray-900 text-lg mb-2">
                      {returnToDelete.returnNumber || `مرتجع #${returnToDelete.id}`}
                    </p>
                    <div className="space-y-1 text-sm">
                      <p className="text-gray-600">
                        <strong>التاريخ:</strong> {new Date(returnToDelete.createdAt || new Date()).toLocaleDateString('en-GB')}
                      </p>
                      <p className="text-green-600 font-semibold">
                        <strong>المبلغ:</strong> {parseFloat(returnToDelete.total || 0).toFixed(2)} ر.س
                      </p>
                      <p className="text-blue-600 font-semibold">
                        <strong>السبب:</strong> {
                          returnToDelete.reason === 'wrong_item' ? 'صنف خطأ' : 
                          returnToDelete.reason === 'damaged' ? 'تالف' : 
                          returnToDelete.reason === 'defective' ? 'معيوب' : 
                          returnToDelete.reason || 'غير محدد'
                        }
                      </p>
                      <p className={`font-semibold ${
                        returnToDelete.status === 'approved' ? 'text-green-600' : 
                        returnToDelete.status === 'rejected' ? 'text-red-600' : 
                        'text-yellow-600'
                      }`}>
                        <strong>الحالة:</strong> {
                          returnToDelete.status === 'approved' ? 'مُعتمد' : 
                          returnToDelete.status === 'rejected' ? 'مرفوض' : 
                          'معلق'
                        }
                      </p>
                    </div>
                  </div>
                  <p className="text-red-600 font-medium">
                    ⚠️ سيتم حذف المرتجع نهائياً من السجلات!
                  </p>
                  <p className="text-red-600 font-medium">
                    هذا الإجراء لا يمكن التراجع عنه!
                  </p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex gap-3">
            <AlertDialogCancel 
              className="flex-1"
              disabled={isDeleting}
            >
              إلغاء
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeleting ? (
                <>
                  <span className="ml-2">جاري الحذف...</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 ml-2" />
                  حذف نهائي
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Export Dialog */}
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) { setSelectedExportIds(new Set()); } }}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-green-600" />
              تصدير مرتجعات المبيعات إلى Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع المرتجعات ({(salesReturns as any[]).length})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> مرتجع من أصل {(salesReturns as any[]).length}</span>
                }
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded"
                  checked={(salesReturns as any[]).length > 0 && selectedExportIds.size === (salesReturns as any[]).length}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedExportIds(new Set((salesReturns as any[]).map((r: any) => r.id)));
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
              {(salesReturns as any[]).length > 0 ? (salesReturns as any[]).map((r: any) => {
                const sale = (sales as any[]).find((s: any) => s.id === r.saleId);
                const client = sale ? (clients as any[]).find((c: any) => c.id === sale.clientId) : null;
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
                        <span>{r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB') : ''}</span>
                        <span>{client?.name || 'غير محدد'}</span>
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
              <Button onClick={handleExportExcel} disabled={(salesReturns as any[]).length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} مرتجع` : `تصدير الكل (${(salesReturns as any[]).length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={showImportDialog} onOpenChange={resetImportDialog}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-orange-600" />
              استيراد مرتجعات المبيعات من Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <p className="text-blue-700 text-sm font-medium mb-2">الأعمدة المطلوبة في ملف Excel:</p>
              <div className="flex flex-wrap gap-1">
                {['رقم المرتجع', 'رقم فاتورة المبيعات', 'الأصناف', 'المبلغ', 'السبب', 'ملاحظات'].map(col => (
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