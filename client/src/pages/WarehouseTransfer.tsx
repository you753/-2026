import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useRoute } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { ArrowRight, Send, Package, Trash2, Plus, Search } from 'lucide-react';

interface Warehouse {
  id: number;
  name: string;
  type: string;
}

interface Product {
  id: number;
  name: string;
  code?: string;
  quantity: number;
  unitPrice: number;
}

interface Branch {
  id: number;
  name: string;
  location?: string;
}

interface TransferItem {
  productId: number;
  productName: string;
  availableQty: number;
  transferQty: number;
}

export default function WarehouseTransfer() {
  const [, setLocation] = useLocation();
  const [, params] = useRoute('/warehouse-transfer/:id');
  const warehouseId = params?.id;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedBranch, setSelectedBranch] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchTerm, setSearchTerm] = useState('');
  const [transferItems, setTransferItems] = useState<TransferItem[]>([]);
  const [notes, setNotes] = useState('');

  const { data: warehouse } = useQuery<Warehouse>({
    queryKey: [`/api/warehouses/${warehouseId}`],
    enabled: !!warehouseId,
  });

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: [`/api/warehouse-products/${warehouseId}`],
    enabled: !!warehouseId,
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['/api/branches'],
  });

  const transferMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/warehouse-to-branch-transfer', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/warehouse-products/${warehouseId}`] });
      toast({ title: 'تم تحويل المخزون بنجاح' });
      setTransferItems([]);
      setSelectedBranch('');
      setNotes('');
    },
    onError: () => {
      toast({ title: 'خطأ في تحويل المخزون', variant: 'destructive' });
    }
  });

  const filteredProducts = products.filter(p =>
    (p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.code?.toLowerCase().includes(searchTerm.toLowerCase())) &&
    !transferItems.some(item => item.productId === p.id)
  );

  const addProduct = (product: Product) => {
    setTransferItems([...transferItems, {
      productId: product.id,
      productName: product.name,
      availableQty: product.quantity,
      transferQty: 1
    }]);
    setSearchTerm('');
  };

  const updateQty = (productId: number, qty: number) => {
    setTransferItems(transferItems.map(item =>
      item.productId === productId
        ? { ...item, transferQty: Math.min(qty, item.availableQty) }
        : item
    ));
  };

  const removeItem = (productId: number) => {
    setTransferItems(transferItems.filter(item => item.productId !== productId));
  };

  const handleTransfer = () => {
    if (!selectedBranch) {
      toast({ title: 'يرجى اختيار الفرع', variant: 'destructive' });
      return;
    }
    if (transferItems.length === 0) {
      toast({ title: 'يرجى إضافة منتجات للتحويل', variant: 'destructive' });
      return;
    }
    if (transferItems.some(item => item.transferQty <= 0)) {
      toast({ title: 'يرجى إدخال كمية صحيحة لجميع المنتجات', variant: 'destructive' });
      return;
    }

    transferMutation.mutate({
      warehouseId: Number(warehouseId),
      branchId: Number(selectedBranch),
      transferDate,
      items: transferItems.map(item => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.transferQty
      })),
      notes
    });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation('/warehouses')}
              >
                <ArrowRight className="h-4 w-4" />
              </Button>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-green-600" />
                  إرسال مخزون إلى الفروع
                </CardTitle>
                <p className="text-sm text-gray-500 mt-1">
                  من: {warehouse?.name || 'المستودع'}
                </p>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>اختر الفرع المستلم *</Label>
              <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="اختر الفرع" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map(branch => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name} {branch.location ? `- ${branch.location}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>تاريخ التحويل *</Label>
              <Input
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label>البحث وإضافة المنتجات</Label>
            <div className="relative mt-1">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="ابحث عن منتج..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
            {searchTerm && filteredProducts.length > 0 && (
              <div className="border rounded-lg mt-2 max-h-48 overflow-y-auto">
                {filteredProducts.slice(0, 10).map(product => (
                  <div
                    key={product.id}
                    className="p-3 hover:bg-gray-50 cursor-pointer flex justify-between items-center border-b last:border-b-0"
                    onClick={() => addProduct(product)}
                  >
                    <div>
                      <p className="font-medium">{product.name}</p>
                      <p className="text-sm text-gray-500">الكود: {product.code || '-'}</p>
                    </div>
                    <div className="text-left">
                      <p className="text-sm text-gray-600">المتاح: {product.quantity}</p>
                      <Button size="sm" variant="ghost" className="text-green-600">
                        <Plus className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {transferItems.length > 0 && (
            <div>
              <Label className="mb-2 block">المنتجات المحددة للتحويل</Label>
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="text-right p-3 font-medium">المنتج</th>
                      <th className="text-right p-3 font-medium">المتاح</th>
                      <th className="text-right p-3 font-medium">الكمية المحولة</th>
                      <th className="text-right p-3 font-medium">إجراء</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transferItems.map(item => (
                      <tr key={item.productId} className="border-t">
                        <td className="p-3 font-medium">{item.productName}</td>
                        <td className="p-3 text-gray-600">{item.availableQty}</td>
                        <td className="p-3">
                          <Input
                            type="number"
                            value={item.transferQty}
                            onChange={(e) => updateQty(item.productId, Number(e.target.value))}
                            min="1"
                            max={item.availableQty}
                            className="w-24"
                          />
                        </td>
                        <td className="p-3">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => removeItem(item.productId)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <Label>ملاحظات (اختياري)</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="أي ملاحظات على التحويل..."
              className="mt-1"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              onClick={handleTransfer}
              disabled={transferMutation.isPending || transferItems.length === 0}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              <Send className="h-4 w-4 ml-2" />
              {transferMutation.isPending ? 'جاري التحويل...' : 'تأكيد التحويل'}
            </Button>
            <Button
              variant="outline"
              onClick={() => setLocation('/warehouses')}
              className="flex-1"
            >
              إلغاء
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
