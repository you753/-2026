import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Warehouse as WarehouseIcon, Plus, Search, Edit, Trash2, MapPin, LogIn, Send, List } from 'lucide-react';
import { useLocation } from 'wouter';

interface Warehouse {
  id: number;
  name: string;
  type: string;
  location?: string;
  description?: string;
  isActive: boolean;
  createdAt?: string;
}

const warehouseTypes = [
  { value: 'raw_materials', label: 'مواد خام' },
  { value: 'finished_goods', label: 'منتجات جاهزة' },
  { value: 'general', label: 'عام' },
];

export default function Warehouses() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [formData, setFormData] = useState({
    name: '',
    type: 'raw_materials',
    location: '',
    description: ''
  });

  const { data: warehouses = [], isLoading } = useQuery<Warehouse[]>({
    queryKey: ['/api/warehouses'],
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/warehouses', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      resetForm();
      setIsAddOpen(false);
      toast({ title: 'تم إضافة المستودع بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المستودع', variant: 'destructive' });
    }
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => 
      apiRequest('PUT', `/api/warehouses/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      resetForm();
      setEditingWarehouse(null);
      toast({ title: 'تم تحديث المستودع بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في تحديث المستودع', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/warehouses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/warehouses'] });
      toast({ title: 'تم حذف المستودع بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المستودع', variant: 'destructive' });
    }
  });

  const resetForm = () => {
    setFormData({
      name: '',
      type: 'raw_materials',
      location: '',
      description: ''
    });
  };

  const handleSubmit = () => {
    if (!formData.name) {
      toast({ title: 'يرجى إدخال اسم المستودع', variant: 'destructive' });
      return;
    }
    
    if (editingWarehouse) {
      updateMutation.mutate({ id: editingWarehouse.id, data: formData });
    } else {
      addMutation.mutate(formData);
    }
  };

  const handleEdit = (warehouse: Warehouse) => {
    setEditingWarehouse(warehouse);
    setFormData({
      name: warehouse.name,
      type: warehouse.type,
      location: warehouse.location || '',
      description: warehouse.description || ''
    });
  };

  const handleDelete = (id: number) => {
    if (confirm('هل أنت متأكد من حذف هذا المستودع؟')) {
      deleteMutation.mutate(id);
    }
  };

  const getTypeName = (type: string) => {
    const found = warehouseTypes.find(t => t.value === type);
    return found ? found.label : type;
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'raw_materials': return 'bg-blue-100 text-blue-800';
      case 'finished_goods': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const safeString = (val: any): string => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'string') return val || '-';
    if (typeof val === 'object') return '-';
    return String(val);
  };

  const filteredWarehouses = warehouses.filter(w =>
    safeString(w.name).toLowerCase().includes(searchTerm.toLowerCase()) ||
    safeString(w.location).toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <WarehouseIcon className="h-6 w-6 text-gray-600" />
              <CardTitle>إدارة المستودعات</CardTitle>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setLocation('/warehouse-transfers')}>
                <List className="h-4 w-4 ml-2" />
                سجل التحويلات
              </Button>
              <Dialog open={isAddOpen || !!editingWarehouse} onOpenChange={(open) => {
                if (!open) {
                  setIsAddOpen(false);
                  setEditingWarehouse(null);
                  resetForm();
                } else {
                  setIsAddOpen(true);
                }
              }}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 ml-2" />
                    مستودع جديد
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editingWarehouse ? 'تعديل المستودع' : 'إضافة مستودع جديد'}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>اسم المستودع *</Label>
                    <Input
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      placeholder="مثال: مستودع المواد الخام الرئيسي"
                    />
                  </div>
                  <div>
                    <Label>نوع المستودع</Label>
                    <Select value={formData.type} onValueChange={(v) => setFormData({...formData, type: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر النوع" />
                      </SelectTrigger>
                      <SelectContent>
                        {warehouseTypes.map(t => (
                          <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>الموقع</Label>
                    <Input
                      value={formData.location}
                      onChange={(e) => setFormData({...formData, location: e.target.value})}
                      placeholder="مثال: المنطقة الصناعية - المبنى A"
                    />
                  </div>
                  <div>
                    <Label>الوصف</Label>
                    <Textarea
                      value={formData.description}
                      onChange={(e) => setFormData({...formData, description: e.target.value})}
                      placeholder="وصف المستودع والغرض منه..."
                      rows={3}
                    />
                  </div>
                  <Button 
                    onClick={handleSubmit} 
                    className="w-full" 
                    disabled={addMutation.isPending || updateMutation.isPending}
                  >
                    {(addMutation.isPending || updateMutation.isPending) ? 'جاري الحفظ...' : 'حفظ'}
                  </Button>
                </div>
              </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="mb-4">
            <div className="relative w-72">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="بحث بالاسم أو الموقع..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : filteredWarehouses.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <WarehouseIcon className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد مستودعات</p>
              <p className="text-sm mt-1">أضف مستودعك الأول</p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredWarehouses.map((warehouse) => (
                <Card key={warehouse.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex items-center gap-2">
                        <WarehouseIcon className="h-5 w-5 text-gray-500" />
                        <h3 className="font-semibold">{safeString(warehouse.name)}</h3>
                      </div>
                      <Badge className={getTypeColor(warehouse.type)}>
                        {getTypeName(warehouse.type)}
                      </Badge>
                    </div>
                    {warehouse.location && (
                      <div className="flex items-center gap-1 text-sm text-gray-600 mb-2">
                        <MapPin className="h-3 w-3" />
                        <span>{safeString(warehouse.location)}</span>
                      </div>
                    )}
                    {warehouse.description && (
                      <p className="text-sm text-gray-500 mb-3 line-clamp-2">
                        {safeString(warehouse.description)}
                      </p>
                    )}
                    <div className="flex gap-2 mt-3 pt-3 border-t">
                      <Button
                        size="sm"
                        onClick={() => setLocation(`/warehouses/${warehouse.id}`)}
                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <LogIn className="h-3 w-3 ml-1" />
                        دخول
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setLocation(`/warehouse-transfer/${warehouse.id}`)}
                        className="text-green-600 hover:text-green-700 hover:bg-green-50"
                      >
                        <Send className="h-3 w-3 ml-1" />
                        إرسال للفرع
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(warehouse)}
                      >
                        <Edit className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(warehouse.id)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
