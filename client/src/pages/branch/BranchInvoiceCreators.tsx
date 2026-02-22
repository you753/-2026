import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Users, Plus, Edit, Trash2, Key, User, Loader2, LogIn, FileText, ArrowRight, Calendar } from 'lucide-react';

interface BranchInvoiceCreatorsProps {
  branchId: number;
}

export default function BranchInvoiceCreators({ branchId }: BranchInvoiceCreatorsProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const branchCode = localStorage.getItem('branchCode');

  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingCreator, setEditingCreator] = useState<any>(null);
  const [formData, setFormData] = useState({ name: '', pin: '' });
  const [selectedCreator, setSelectedCreator] = useState<any>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data: creators = [], isLoading } = useQuery({
    queryKey: ['/api/branch-invoice-creators', branchId],
    queryFn: async () => {
      const res = await fetch(`/api/branch-invoice-creators?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) throw new Error('فشل في جلب البيانات');
      return res.json();
    },
    enabled: !!branchId
  });

  const { data: employees = [] } = useQuery({
    queryKey: ['/api/branches', branchId, 'employees'],
    queryFn: async () => {
      const res = await fetch(`/api/branches/${branchId}/employees`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!branchId
  });

  const { data: branch } = useQuery({
    queryKey: ['/api/branches', branchId],
    queryFn: async () => {
      const res = await fetch(`/api/branches/${branchId}`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!branchId
  });

  // جلب مبيعات المستخدم المختار
  const { data: creatorSales = [], isLoading: salesLoading } = useQuery({
    queryKey: ['/api/sales', branchId, 'creator', selectedCreator?.name],
    queryFn: async () => {
      const res = await fetch(`/api/sales?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) return [];
      const allSales = await res.json();
      // فلترة الفواتير حسب اسم المنشئ
      return allSales.filter((sale: any) => sale.creator_name === selectedCreator?.name);
    },
    enabled: !!selectedCreator
  });

  const addMutation = useMutation({
    mutationFn: async (data: { name: string; pin: string }) => {
      const res = await fetch('/api/branch-invoice-creators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId, branchCode, name: data.name, pin: data.pin })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'فشل في إضافة المستخدم');
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: '✅ تم إضافة المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
      setShowAddDialog(false);
      setFormData({ name: '', pin: '' });
    },
    onError: (error: any) => {
      toast({ title: error.message || 'خطأ في إضافة المستخدم', variant: 'destructive' });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { id: number; name: string; pin: string }) => {
      const res = await fetch(`/api/branch-invoice-creators/${data.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId, branchCode, name: data.name, pin: data.pin })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'فشل في تعديل المستخدم');
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: '✅ تم تعديل المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
      setShowEditDialog(false);
      setEditingCreator(null);
    },
    onError: (error: any) => {
      toast({ title: error.message || 'خطأ في تعديل المستخدم', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/branch-invoice-creators/${id}?branchId=${branchId}&branchCode=${branchCode}`, {
        method: 'DELETE'
      });
      if (!res.ok) throw new Error('فشل في حذف المستخدم');
      return res.json();
    },
    onSuccess: () => {
      toast({ title: '✅ تم حذف المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المستخدم', variant: 'destructive' });
    }
  });

  const handleAdd = () => {
    if (!formData.name.trim() || !formData.pin.trim()) {
      toast({ title: 'الرجاء إدخال الاسم والرمز', variant: 'destructive' });
      return;
    }
    addMutation.mutate(formData);
  };

  const handleEdit = () => {
    if (!editingCreator?.name?.trim() || !editingCreator?.pin?.trim()) {
      toast({ title: 'الرجاء إدخال الاسم والرمز', variant: 'destructive' });
      return;
    }
    updateMutation.mutate({
      id: editingCreator.id,
      name: editingCreator.name,
      pin: editingCreator.pin
    });
  };

  const handleDelete = (creator: any) => {
    if (confirm(`هل أنت متأكد من حذف "${creator.name}"؟`)) {
      deleteMutation.mutate(creator.id);
    }
  };

  // حساب المبيعات المفلترة بالتاريخ
  const filteredSales = creatorSales.filter((sale: any) => {
    if (!dateFrom && !dateTo) return true;
    const saleDate = new Date(sale.created_at || sale.date);
    if (dateFrom && new Date(dateFrom) > saleDate) return false;
    if (dateTo && new Date(dateTo) < saleDate) return false;
    return true;
  });

  // حساب الإجماليات
  const totalSales = filteredSales.reduce((sum: number, sale: any) => sum + Number(sale.total || 0), 0);
  const totalCount = filteredSales.length;

  // طباعة التقرير
  const handlePrintReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    const branchName = branch?.name || 'الفرع';
    const html = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <title>تقرير مبيعات - ${selectedCreator?.name}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 30px; }
          .branch-header { 
            text-align: center; 
            margin-bottom: 25px; 
            padding: 20px;
            background: linear-gradient(to bottom, #f8f9fa, #e9ecef);
            border: 2px solid #000;
            border-radius: 10px;
          }
          .branch-name { 
            font-size: 28px; 
            font-weight: bold; 
            color: #000;
            margin-bottom: 10px;
          }
          .report-title { 
            font-size: 22px; 
            margin: 15px 0;
            color: #333;
          }
          .report-info {
            font-size: 16px;
            color: #555;
            margin: 5px 0;
          }
          .divider {
            border-bottom: 2px solid #000;
            margin: 20px 0;
          }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #000; padding: 10px; text-align: center; }
          th { background: #e9ecef; font-weight: bold; }
          .total { font-weight: bold; background: #d1d5db; font-size: 16px; }
          .footer { text-align: center; margin-top: 30px; font-size: 12px; color: #666; }
          @media print { body { print-color-adjust: exact; } }
        </style>
      </head>
      <body>
        <div class="branch-header">
          <div class="branch-name">${branchName}</div>
          <div class="report-title">تقرير المبيعات</div>
          <div class="report-info">المستخدم: <strong>${selectedCreator?.name}</strong></div>
          ${dateFrom || dateTo ? `<div class="report-info">الفترة: ${dateFrom || 'البداية'} - ${dateTo || 'النهاية'}</div>` : '<div class="report-info">جميع المبيعات</div>'}
        </div>
        <table>
          <thead>
            <tr>
              <th>رقم الفاتورة</th>
              <th>التاريخ</th>
              <th>العميل</th>
              <th>المبلغ (ريال)</th>
            </tr>
          </thead>
          <tbody>
            ${filteredSales.map((sale: any) => `
              <tr>
                <td>${sale.invoice_number || '-'}</td>
                <td>${new Date(sale.created_at || sale.date).toLocaleDateString('ar-EG')}</td>
                <td>${sale.client_name || '-'}</td>
                <td>${Number(sale.total || 0).toLocaleString('ar-EG')}</td>
              </tr>
            `).join('')}
            <tr class="total">
              <td colspan="3">الإجمالي (${totalCount} فاتورة)</td>
              <td>${totalSales.toLocaleString('ar-EG')} ريال</td>
            </tr>
          </tbody>
        </table>
        <div class="footer">
          <p>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')} - ${new Date().toLocaleTimeString('ar-EG')}</p>
        </div>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.print();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <span className="mr-2">جاري التحميل...</span>
      </div>
    );
  }

  // صفحة تقرير المستخدم
  if (selectedCreator) {
    return (
      <div className="p-6 space-y-6" dir="rtl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button 
              variant="outline" 
              onClick={() => {
                setSelectedCreator(null);
                setDateFrom('');
                setDateTo('');
              }}
            >
              <ArrowRight className="h-4 w-4 ml-1" />
              رجوع
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <FileText className="h-6 w-6 text-green-600" />
                تقرير مبيعات: {selectedCreator.name}
              </h1>
              <p className="text-gray-600">عرض جميع المبيعات والإجماليات</p>
            </div>
          </div>
          <Button onClick={handlePrintReport} className="bg-blue-600 hover:bg-blue-700">
            <FileText className="h-4 w-4 ml-2" />
            طباعة التقرير
          </Button>
        </div>

        {/* فلتر التاريخ */}
        <Card>
          <CardContent className="pt-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-500" />
                <Label>من تاريخ:</Label>
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-40"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label>إلى تاريخ:</Label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-40"
                />
              </div>
              <Button
                variant="outline"
                onClick={() => { setDateFrom(''); setDateTo(''); }}
                size="sm"
              >
                إعادة تعيين
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* ملخص الإجماليات */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="bg-green-50 border-green-200">
            <CardContent className="pt-4">
              <div className="text-center">
                <p className="text-sm text-green-600 font-medium">إجمالي المبيعات</p>
                <p className="text-3xl font-bold text-green-700">{totalSales.toLocaleString('ar-EG')}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-blue-50 border-blue-200">
            <CardContent className="pt-4">
              <div className="text-center">
                <p className="text-sm text-blue-600 font-medium">عدد الفواتير</p>
                <p className="text-3xl font-bold text-blue-700">{totalCount}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* قائمة المبيعات */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">قائمة الفواتير</CardTitle>
          </CardHeader>
          <CardContent>
            {salesLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                <span className="mr-2">جاري تحميل المبيعات...</span>
              </div>
            ) : filteredSales.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <FileText className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                <p>لا توجد مبيعات لهذا المستخدم</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border p-2 text-right">رقم الفاتورة</th>
                      <th className="border p-2 text-right">التاريخ</th>
                      <th className="border p-2 text-right">العميل</th>
                      <th className="border p-2 text-right">المبلغ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSales.map((sale: any, index: number) => (
                      <tr key={sale.id || index} className="hover:bg-gray-50">
                        <td className="border p-2">{sale.invoice_number || '-'}</td>
                        <td className="border p-2">{new Date(sale.created_at || sale.date).toLocaleDateString('ar-EG')}</td>
                        <td className="border p-2">{sale.client_name || '-'}</td>
                        <td className="border p-2 font-medium">{Number(sale.total || 0).toLocaleString('ar-EG')}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-gray-200 font-bold">
                      <td className="border p-2" colSpan={3}>الإجمالي ({totalCount} فاتورة)</td>
                      <td className="border p-2">{totalSales.toLocaleString('ar-EG')}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users className="h-6 w-6 text-blue-600" />
            المستخدمين
          </h1>
          <p className="text-gray-600 mt-1">إدارة منشئي الفواتير</p>
        </div>
        <Button onClick={() => setShowAddDialog(true)} className="bg-green-600 hover:bg-green-700">
          <Plus className="h-4 w-4 ml-2" />
          إضافة مستخدم
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="h-5 w-5" />
            قائمة المستخدمين ({creators.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {creators.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Users className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا يوجد مستخدمين مسجلين</p>
              <p className="text-sm mt-1">أضف مستخدمين ليتمكنوا من إنشاء الفواتير</p>
            </div>
          ) : (
            <div className="space-y-3">
              {creators.map((creator: any) => (
                <div
                  key={creator.id}
                  className="flex items-center justify-between p-4 bg-white border rounded-lg hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-100 p-2 rounded-full">
                      <User className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold">{creator.name}</p>
                      <div className="flex items-center gap-1 text-sm text-gray-500">
                        <Key className="h-3 w-3" />
                        <span>الرمز: {creator.pin}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => setSelectedCreator(creator)}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      <LogIn className="h-4 w-4 ml-1" />
                      دخول
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingCreator({ ...creator });
                        setShowEditDialog(true);
                      }}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDelete(creator)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-green-600" />
              إضافة مستخدم جديد
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>اختر الموظف</Label>
              {(() => {
                const existingNames = creators.map((c: any) => c.name);
                const availableEmployees = employees.filter((emp: any) => !existingNames.includes(emp.name));
                return availableEmployees.length > 0 ? (
                  <Select
                    value={formData.name}
                    onValueChange={(val) => setFormData({ ...formData, name: val })}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="اختر موظف من القائمة..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableEmployees.map((emp: any) => (
                        <SelectItem key={emp.id} value={emp.name}>
                          {emp.name} {emp.position ? `- ${emp.position}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="mt-1 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-700 text-sm text-center">
                    {employees.length === 0 
                      ? 'لا يوجد موظفين في هذا الفرع. أضف موظفين أولاً من قسم الموظفين'
                      : 'جميع الموظفين مضافين بالفعل كمستخدمين'}
                  </div>
                );
              })()}
            </div>
            <div>
              <Label>الرمز السري (PIN)</Label>
              <Input
                type="text"
                value={formData.pin}
                onChange={(e) => setFormData({ ...formData, pin: e.target.value })}
                placeholder="أدخل الرمز السري..."
                className="mt-1 text-center tracking-widest text-lg"
                maxLength={6}
              />
              <p className="text-xs text-gray-500 mt-1">الرمز المستخدم لقفل وفتح الفواتير</p>
            </div>
            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowAddDialog(false);
                  setFormData({ name: '', pin: '' });
                }}
                className="flex-1"
              >
                إلغاء
              </Button>
              <Button
                onClick={handleAdd}
                disabled={addMutation.isPending || !formData.name}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                {addMutation.isPending ? 'جاري الإضافة...' : 'إضافة'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Edit className="h-5 w-5 text-blue-600" />
              تعديل المستخدم
            </DialogTitle>
          </DialogHeader>
          {editingCreator && (
            <div className="space-y-4 py-4">
              <div>
                <Label>اسم المستخدم</Label>
                <Input
                  value={editingCreator.name}
                  onChange={(e) => setEditingCreator({ ...editingCreator, name: e.target.value })}
                  placeholder="أدخل اسم المستخدم..."
                  className="mt-1"
                />
              </div>
              <div>
                <Label>الرمز السري (PIN)</Label>
                <Input
                  type="text"
                  value={editingCreator.pin}
                  onChange={(e) => setEditingCreator({ ...editingCreator, pin: e.target.value })}
                  placeholder="أدخل الرمز السري..."
                  className="mt-1 text-center tracking-widest text-lg"
                  maxLength={6}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowEditDialog(false);
                    setEditingCreator(null);
                  }}
                  className="flex-1"
                >
                  إلغاء
                </Button>
                <Button
                  onClick={handleEdit}
                  disabled={updateMutation.isPending}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                >
                  {updateMutation.isPending ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
