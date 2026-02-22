import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Package, Plus, Search, Trash2 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface RawMaterial {
  id: number;
  name: string;
  barcode?: string;
  primaryUnit: string;
  secondaryUnit?: string;
  conversionFactor?: number;
  quantity: number;
  totalValue: number;
  averageCost: number;
  notes?: string;
}

export default function RawMaterialsList() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [newMaterial, setNewMaterial] = useState({
    name: '',
    barcode: '',
    primaryUnit: 'ياردة',
    secondaryUnit: '',
    conversionFactor: '',
    notes: ''
  });

  const { data: materials = [], isLoading } = useQuery<RawMaterial[]>({
    queryKey: ['/api/raw-materials'],
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-materials', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      setIsAddOpen(false);
      setNewMaterial({ name: '', barcode: '', primaryUnit: 'ياردة', secondaryUnit: '', conversionFactor: '', notes: '' });
      toast({ title: 'تم إضافة المادة الخام بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المادة الخام', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/raw-materials/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      toast({ title: 'تم حذف المادة الخام بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المادة الخام', variant: 'destructive' });
    }
  });

  const handleDelete = (material: RawMaterial) => {
    if (confirm(`هل أنت متأكد من حذف "${material.name}"؟`)) {
      deleteMutation.mutate(material.id);
    }
  };

  const handleSubmit = () => {
    if (!newMaterial.name) {
      toast({ title: 'يرجى إدخال اسم المادة', variant: 'destructive' });
      return;
    }
    addMutation.mutate(newMaterial);
  };

  const filteredMaterials = materials.filter(m => 
    m.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalValue = materials.reduce((sum, m) => sum + Number(m.totalValue || 0), 0);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Package className="h-6 w-6 text-gray-600" />
              <div>
                <CardTitle>المواد الخام</CardTitle>
                <p className="text-sm text-gray-500 mt-1">إجمالي القيمة: {totalValue.toLocaleString()} ر.س</p>
              </div>
            </div>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  إضافة مادة خام
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>إضافة مادة خام جديدة</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div>
                    <Label>اسم المادة *</Label>
                    <Input
                      value={newMaterial.name}
                      onChange={(e) => setNewMaterial({...newMaterial, name: e.target.value})}
                      placeholder="مثال: قماش قطني"
                    />
                  </div>
                  <div>
                    <Label>الباركود</Label>
                    <Input
                      value={newMaterial.barcode}
                      onChange={(e) => setNewMaterial({...newMaterial, barcode: e.target.value})}
                      placeholder="رقم الباركود"
                    />
                  </div>
                  <div>
                    <Label>وحدة القياس</Label>
                    <Select value={newMaterial.primaryUnit} onValueChange={(value) => setNewMaterial({...newMaterial, primaryUnit: value})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر الوحدة" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ياردة">ياردة</SelectItem>
                        <SelectItem value="متر">متر</SelectItem>
                        <SelectItem value="قطعة">قطعة</SelectItem>
                        <SelectItem value="كيلو">كيلو</SelectItem>
                        <SelectItem value="جرام">جرام</SelectItem>
                        <SelectItem value="لتر">لتر</SelectItem>
                        <SelectItem value="علبة">علبة</SelectItem>
                        <SelectItem value="كرتون">كرتون</SelectItem>
                        <SelectItem value="طن">طن</SelectItem>
                        <SelectItem value="بكرة">بكرة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>ملاحظات</Label>
                    <Input
                      value={newMaterial.notes}
                      onChange={(e) => setNewMaterial({...newMaterial, notes: e.target.value})}
                      placeholder="ملاحظات إضافية"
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
          ) : filteredMaterials.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Package className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد مواد خام</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">كود المادة</th>
                    <th className="text-right p-3 font-medium">اسم المادة</th>
                    <th className="text-right p-3 font-medium">الكمية</th>
                    <th className="text-right p-3 font-medium">الوحدة</th>
                    <th className="text-right p-3 font-medium">متوسط التكلفة</th>
                    <th className="text-right p-3 font-medium">إجمالي القيمة</th>
                    <th className="text-right p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMaterials.map((material) => (
                    <tr key={material.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-mono text-gray-600">{material.barcode || `RM-${material.id}`}</td>
                      <td className="p-3">{material.name}</td>
                      <td className="p-3">{Number(material.quantity || 0).toLocaleString()}</td>
                      <td className="p-3">{material.primaryUnit}</td>
                      <td className="p-3">{Number(material.averageCost || 0).toLocaleString()} ر.س</td>
                      <td className="p-3">{Number(material.totalValue || 0).toLocaleString()} ر.س</td>
                      <td className="p-3">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="text-red-500 hover:bg-red-100"
                          onClick={() => handleDelete(material)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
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
