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
import { Truck, Plus, Search, Edit, Trash2 } from 'lucide-react';

interface Supplier {
  id: number;
  name: string;
  supplierType: string;
  phone?: string;
  email?: string;
  city?: string;
  balance: number;
  materialsBalance: number;
  openingBalance?: number;
}

export default function RawMaterialSuppliers() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [newSupplier, setNewSupplier] = useState({
    name: '',
    supplierType: 'embroidery',
    phone: '',
    city: '',
    notes: '',
    openingBalance: ''
  });

  const { data: suppliers = [], isLoading } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-suppliers', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddOpen(false);
      setNewSupplier({ name: '', supplierType: 'embroidery', phone: '', city: '', notes: '', openingBalance: '' });
      toast({ title: 'تم إضافة المورد بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المورد', variant: 'destructive' });
    }
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => apiRequest('PUT', `/api/raw-material-suppliers/${data.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsEditOpen(false);
      setEditSupplier(null);
      toast({ title: 'تم تحديث المورد بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في تحديث المورد', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/raw-material-suppliers/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      toast({ title: 'تم حذف المورد بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المورد', variant: 'destructive' });
    }
  });

  const handleEdit = (supplier: Supplier) => {
    setEditSupplier(supplier);
    setIsEditOpen(true);
  };

  const handleDelete = (supplier: Supplier) => {
    if (confirm(`هل أنت متأكد من حذف "${supplier.name}"؟`)) {
      deleteMutation.mutate(supplier.id);
    }
  };

  const handleUpdateSubmit = () => {
    if (!editSupplier?.name) {
      toast({ title: 'يرجى إدخال اسم المورد', variant: 'destructive' });
      return;
    }
    const { balance, ...updateData } = editSupplier;
    updateMutation.mutate({
      ...updateData,
      openingBalance: editSupplier.openingBalance ?? 0,
    });
  };

  const handleSubmit = () => {
    if (!newSupplier.name) {
      toast({ title: 'يرجى إدخال اسم المورد', variant: 'destructive' });
      return;
    }
    addMutation.mutate({
      ...newSupplier,
      openingBalance: Number(newSupplier.openingBalance) || 0
    });
  };

  const filteredSuppliers = suppliers.filter(s => 
    s.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getSupplierTypeName = (type: string) => {
    const types: Record<string, string> = {
      'embroidery': 'تطريز',
      'sewing': 'خياطة',
      'raw_materials': 'مورد خامات'
    };
    return types[type] || type;
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Truck className="h-6 w-6 text-gray-600" />
              <CardTitle>موردي المواد الخام</CardTitle>
            </div>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  إضافة مورد
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>إضافة مورد جديد</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>اسم المورد *</Label>
                    <Input
                      value={newSupplier.name}
                      onChange={(e) => setNewSupplier({...newSupplier, name: e.target.value})}
                      placeholder="اسم المورد"
                    />
                  </div>
                  <div>
                    <Label>نوع المورد</Label>
                    <Select value={newSupplier.supplierType} onValueChange={(v) => setNewSupplier({...newSupplier, supplierType: v})}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="embroidery">تطريز</SelectItem>
                        <SelectItem value="sewing">خياطة</SelectItem>
                        <SelectItem value="raw_materials">مورد خامات</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>الجوال</Label>
                    <Input
                      value={newSupplier.phone}
                      onChange={(e) => setNewSupplier({...newSupplier, phone: e.target.value})}
                      placeholder="رقم الجوال"
                    />
                  </div>
                  <div>
                    <Label>المدينة</Label>
                    <Input
                      value={newSupplier.city}
                      onChange={(e) => setNewSupplier({...newSupplier, city: e.target.value})}
                      placeholder="المدينة"
                    />
                  </div>
                  <div>
                    <Label>الرصيد الافتتاحي</Label>
                    <Input
                      type="number"
                      value={newSupplier.openingBalance}
                      onChange={(e) => setNewSupplier({...newSupplier, openingBalance: e.target.value})}
                      placeholder="0"
                    />
                    <p className="text-xs text-gray-500 mt-1">المبلغ المستحق للمورد عند البداية</p>
                  </div>
                  <Button onClick={handleSubmit} className="w-full" disabled={addMutation.isPending}>
                    {addMutation.isPending ? 'جاري الحفظ...' : 'حفظ'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>

            {/* نافذة التعديل */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>تعديل المورد</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>اسم المورد *</Label>
                    <Input
                      value={editSupplier?.name || ''}
                      onChange={(e) => setEditSupplier(prev => prev ? {...prev, name: e.target.value} : null)}
                      placeholder="اسم المورد"
                    />
                  </div>
                  <div>
                    <Label>نوع المورد</Label>
                    <Select value={editSupplier?.supplierType || 'embroidery'} onValueChange={(v) => setEditSupplier(prev => prev ? {...prev, supplierType: v} : null)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="embroidery">تطريز</SelectItem>
                        <SelectItem value="sewing">خياطة</SelectItem>
                        <SelectItem value="raw_materials">مورد خامات</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>الجوال</Label>
                    <Input
                      value={editSupplier?.phone || ''}
                      onChange={(e) => setEditSupplier(prev => prev ? {...prev, phone: e.target.value} : null)}
                      placeholder="رقم الجوال"
                    />
                  </div>
                  <div>
                    <Label>المدينة</Label>
                    <Input
                      value={editSupplier?.city || ''}
                      onChange={(e) => setEditSupplier(prev => prev ? {...prev, city: e.target.value} : null)}
                      placeholder="المدينة"
                    />
                  </div>
                  <div>
                    <Label>الرصيد الافتتاحي</Label>
                    <Input
                      type="number"
                      value={editSupplier?.openingBalance || 0}
                      onChange={(e) => setEditSupplier(prev => prev ? {...prev, openingBalance: Number(e.target.value) || 0} : null)}
                      placeholder="0"
                    />
                    <p className="text-xs text-gray-500 mt-1">المبلغ المستحق للمورد عند البداية</p>
                  </div>
                  <div>
                    <Label>الرصيد الحالي</Label>
                    <p className={`text-lg font-bold ${Number(editSupplier?.balance) > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {Number(editSupplier?.balance || 0).toLocaleString()} ر.س
                    </p>
                    <p className="text-xs text-gray-500 mt-1">يتحدث تلقائياً بناءً على المعاملات</p>
                  </div>
                  <Button onClick={handleUpdateSubmit} className="w-full" disabled={updateMutation.isPending}>
                    {updateMutation.isPending ? 'جاري الحفظ...' : 'حفظ التعديلات'}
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
          ) : filteredSuppliers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Truck className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا يوجد موردين</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">اسم المورد</th>
                    <th className="text-right p-3 font-medium">النوع</th>
                    <th className="text-right p-3 font-medium">الجوال</th>
                    <th className="text-right p-3 font-medium">المدينة</th>
                    <th className="text-right p-3 font-medium">الرصيد المالي</th>
                    <th className="text-right p-3 font-medium">عهدة المواد</th>
                    <th className="text-center p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSuppliers.map((supplier) => (
                    <tr key={supplier.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{supplier.name}</td>
                      <td className="p-3">{getSupplierTypeName(supplier.supplierType)}</td>
                      <td className="p-3">{supplier.phone || '-'}</td>
                      <td className="p-3">{supplier.city || '-'}</td>
                      <td className="p-3">
                        <span className={Number(supplier.balance) > 0 ? 'text-red-600' : 'text-green-600'}>
                          {Number(supplier.balance || 0).toLocaleString()} ر.س
                        </span>
                      </td>
                      <td className="p-3">{Number(supplier.materialsBalance || 0).toLocaleString()} ياردة</td>
                      <td className="p-3 text-center">
                        <div className="flex gap-1 justify-center">
                          <Button variant="ghost" size="sm" onClick={() => handleEdit(supplier)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-500 hover:bg-red-100" onClick={() => handleDelete(supplier)}>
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
