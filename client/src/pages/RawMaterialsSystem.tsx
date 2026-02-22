import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { 
  Package, 
  Plus, 
  Truck, 
  FileText, 
  Receipt, 
  Users, 
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  Search,
  Edit,
  Trash2,
  Eye
} from 'lucide-react';

interface RawMaterial {
  id: number;
  name: string;
  primaryUnit: string;
  secondaryUnit?: string;
  conversionFactor?: number;
  quantity: number;
  totalValue: number;
  averageCost: number;
  notes?: string;
}

interface RawMaterialSupplier {
  id: number;
  name: string;
  supplierType: string;
  phone?: string;
  email?: string;
  city?: string;
  balance: number;
  materialsBalance: number;
}

interface RawMaterialPurchase {
  id: number;
  invoiceNumber: string;
  invoiceDate: string;
  supplierId: number;
  rawMaterialId: number;
  quantity: number;
  unitPrice: number;
  additionalCosts: number;
  totalAmount: number;
  supplierName?: string;
  materialName?: string;
}

interface RawMaterialDisburse {
  id: number;
  voucherNumber: string;
  voucherDate: string;
  supplierId: number;
  rawMaterialId: number;
  quantity: number;
  purpose: string;
  status: string;
  supplierName?: string;
  materialName?: string;
}

export default function RawMaterialsSystem() {
  const [activeTab, setActiveTab] = useState('materials');
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddMaterialOpen, setIsAddMaterialOpen] = useState(false);
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);
  const [isAddPurchaseOpen, setIsAddPurchaseOpen] = useState(false);
  const [isAddDisburseOpen, setIsAddDisburseOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [location] = useLocation();

  // Handle URL tab parameter
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    if (tab && ['materials', 'suppliers', 'purchases', 'disburse', 'receipts', 'statements'].includes(tab)) {
      setActiveTab(tab);
    }
  }, [location]);

  // Form states
  const [newMaterial, setNewMaterial] = useState({
    name: '',
    primaryUnit: 'ياردة',
    secondaryUnit: '',
    conversionFactor: '',
    notes: ''
  });

  const [newSupplier, setNewSupplier] = useState({
    name: '',
    supplierType: 'raw_materials',
    phone: '',
    email: '',
    city: '',
    notes: ''
  });

  const [newPurchase, setNewPurchase] = useState({
    invoiceNumber: '',
    invoiceDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    rawMaterialId: '',
    quantity: '',
    unitPrice: '',
    additionalCosts: '0',
    paymentMethod: 'credit',
    notes: ''
  });

  const [newDisburse, setNewDisburse] = useState({
    voucherNumber: '',
    voucherDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    rawMaterialId: '',
    quantity: '',
    purpose: 'embroidery',
    notes: ''
  });

  // Queries
  const { data: materials = [], isLoading: materialsLoading } = useQuery<RawMaterial[]>({
    queryKey: ['/api/raw-materials'],
  });

  const { data: suppliers = [], isLoading: suppliersLoading } = useQuery<RawMaterialSupplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const { data: purchases = [], isLoading: purchasesLoading } = useQuery<RawMaterialPurchase[]>({
    queryKey: ['/api/raw-material-purchases'],
  });

  const { data: disburses = [], isLoading: disbursesLoading } = useQuery<RawMaterialDisburse[]>({
    queryKey: ['/api/raw-material-disburse'],
  });

  // Mutations
  const addMaterialMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-materials', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      setIsAddMaterialOpen(false);
      setNewMaterial({ name: '', primaryUnit: 'ياردة', secondaryUnit: '', conversionFactor: '', notes: '' });
      toast({ title: 'تم إضافة المادة الخام بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المادة الخام', variant: 'destructive' });
    }
  });

  const addSupplierMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-suppliers', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddSupplierOpen(false);
      setNewSupplier({ name: '', supplierType: 'raw_materials', phone: '', email: '', city: '', notes: '' });
      toast({ title: 'تم إضافة المورد بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة المورد', variant: 'destructive' });
    }
  });

  const addPurchaseMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-purchases', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-purchases'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddPurchaseOpen(false);
      setNewPurchase({ invoiceNumber: '', invoiceDate: new Date().toISOString().split('T')[0], supplierId: '', rawMaterialId: '', quantity: '', unitPrice: '', additionalCosts: '0', paymentMethod: 'credit', notes: '' });
      toast({ title: 'تم إضافة فاتورة الشراء بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة فاتورة الشراء', variant: 'destructive' });
    }
  });

  const addDisburseMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-disburse', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-disburse'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-materials'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      setIsAddDisburseOpen(false);
      setNewDisburse({ voucherNumber: '', voucherDate: new Date().toISOString().split('T')[0], supplierId: '', rawMaterialId: '', quantity: '', purpose: 'embroidery', notes: '' });
      toast({ title: 'تم إضافة سند الصرف بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة سند الصرف', variant: 'destructive' });
    }
  });

  // Statistics
  const totalMaterialsValue = materials.reduce((sum, m) => sum + Number(m.totalValue || 0), 0);
  const totalMaterialsCount = materials.length;
  const totalSuppliersBalance = suppliers.reduce((sum, s) => sum + Number(s.balance || 0), 0);
  const totalMaterialsWithSuppliers = suppliers.reduce((sum, s) => sum + Number(s.materialsBalance || 0), 0);

  const handleAddMaterial = () => {
    addMaterialMutation.mutate({
      name: newMaterial.name,
      primaryUnit: newMaterial.primaryUnit,
      secondaryUnit: newMaterial.secondaryUnit || null,
      conversionFactor: newMaterial.conversionFactor ? parseFloat(newMaterial.conversionFactor) : null,
      notes: newMaterial.notes || null
    });
  };

  const handleAddSupplier = () => {
    addSupplierMutation.mutate({
      name: newSupplier.name,
      supplierType: newSupplier.supplierType,
      phone: newSupplier.phone || null,
      email: newSupplier.email || null,
      city: newSupplier.city || null,
      notes: newSupplier.notes || null
    });
  };

  const handleAddPurchase = () => {
    const quantity = parseFloat(newPurchase.quantity);
    const unitPrice = parseFloat(newPurchase.unitPrice);
    const additionalCosts = parseFloat(newPurchase.additionalCosts) || 0;
    const totalAmount = (quantity * unitPrice) + additionalCosts;

    addPurchaseMutation.mutate({
      invoiceNumber: newPurchase.invoiceNumber,
      invoiceDate: newPurchase.invoiceDate,
      supplierId: parseInt(newPurchase.supplierId),
      rawMaterialId: parseInt(newPurchase.rawMaterialId),
      quantity: quantity,
      unitPrice: unitPrice,
      additionalCosts: additionalCosts,
      totalAmount: totalAmount,
      paymentMethod: newPurchase.paymentMethod,
      notes: newPurchase.notes || null
    });
  };

  const handleAddDisburse = () => {
    addDisburseMutation.mutate({
      voucherNumber: newDisburse.voucherNumber,
      voucherDate: newDisburse.voucherDate,
      supplierId: parseInt(newDisburse.supplierId),
      rawMaterialId: parseInt(newDisburse.rawMaterialId),
      quantity: parseFloat(newDisburse.quantity),
      purpose: newDisburse.purpose,
      notes: newDisburse.notes || null
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-amber-50 to-orange-50 p-6" dir="rtl">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg border border-amber-100 p-6">
          <div className="flex items-center gap-4">
            <div className="bg-gradient-to-br from-amber-500 to-orange-600 p-4 rounded-xl shadow-lg">
              <Package className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-amber-600 to-orange-600 bg-clip-text text-transparent">
                نظام المواد الخام والتصنيع
              </h1>
              <p className="text-gray-600 mt-1">إدارة الأقمشة والموردين وعمليات التصنيع</p>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="border-0 shadow-xl bg-gradient-to-br from-amber-500 to-amber-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-amber-100 font-medium">المواد الخام</p>
                  <p className="text-3xl font-bold">{totalMaterialsCount}</p>
                  <p className="text-sm text-amber-100">صنف مسجل</p>
                </div>
                <Package className="h-12 w-12 text-amber-200" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-xl bg-gradient-to-br from-green-500 to-green-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 font-medium">قيمة المخزون</p>
                  <p className="text-3xl font-bold">{totalMaterialsValue.toLocaleString('en-US')}</p>
                  <p className="text-sm text-green-100">ريال</p>
                </div>
                <TrendingUp className="h-12 w-12 text-green-200" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-xl bg-gradient-to-br from-blue-500 to-blue-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 font-medium">مديونية الموردين</p>
                  <p className="text-3xl font-bold">{totalSuppliersBalance.toLocaleString('en-US')}</p>
                  <p className="text-sm text-blue-100">ريال</p>
                </div>
                <Users className="h-12 w-12 text-blue-200" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-xl bg-gradient-to-br from-purple-500 to-purple-600 text-white">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-purple-100 font-medium">عهدة الموردين</p>
                  <p className="text-3xl font-bold">{totalMaterialsWithSuppliers.toLocaleString('en-US')}</p>
                  <p className="text-sm text-purple-100">ياردة</p>
                </div>
                <ArrowRightLeft className="h-12 w-12 text-purple-200" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tabs */}
        <Card className="border-0 shadow-xl">
          <CardContent className="p-6">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid grid-cols-5 gap-2 mb-6">
                <TabsTrigger value="materials" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  المواد الخام
                </TabsTrigger>
                <TabsTrigger value="suppliers" className="flex items-center gap-2">
                  <Truck className="h-4 w-4" />
                  الموردين
                </TabsTrigger>
                <TabsTrigger value="purchases" className="flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  فواتير الشراء
                </TabsTrigger>
                <TabsTrigger value="disburse" className="flex items-center gap-2">
                  <ArrowRightLeft className="h-4 w-4" />
                  تسليم للمورد
                </TabsTrigger>
                <TabsTrigger value="receipts" className="flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  استلام من المورد
                </TabsTrigger>
                <TabsTrigger value="statements" className="flex items-center gap-2">
                  <Receipt className="h-4 w-4" />
                  كشف الحساب
                </TabsTrigger>
              </TabsList>

              {/* Materials Tab */}
              <TabsContent value="materials">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="relative w-64">
                      <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input
                        placeholder="بحث عن مادة خام..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pr-10"
                      />
                    </div>
                    <Dialog open={isAddMaterialOpen} onOpenChange={setIsAddMaterialOpen}>
                      <DialogTrigger asChild>
                        <Button className="bg-amber-600 hover:bg-amber-700">
                          <Plus className="h-4 w-4 ml-2" />
                          إضافة مادة خام
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md" dir="rtl">
                        <DialogHeader>
                          <DialogTitle>إضافة مادة خام جديدة</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label>اسم المادة الخام *</Label>
                            <Input
                              value={newMaterial.name}
                              onChange={(e) => setNewMaterial({ ...newMaterial, name: e.target.value })}
                              placeholder="مثال: قماش شرشف أبيض"
                            />
                          </div>
                          <div>
                            <Label>الوحدة الأساسية *</Label>
                            <Select value={newMaterial.primaryUnit} onValueChange={(v) => setNewMaterial({ ...newMaterial, primaryUnit: v })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="ياردة">ياردة</SelectItem>
                                <SelectItem value="متر">متر</SelectItem>
                                <SelectItem value="قطعة">قطعة</SelectItem>
                                <SelectItem value="كيلو">كيلو</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>وحدة ثانوية (اختياري)</Label>
                            <Input
                              value={newMaterial.secondaryUnit}
                              onChange={(e) => setNewMaterial({ ...newMaterial, secondaryUnit: e.target.value })}
                              placeholder="مثال: طاقة"
                            />
                          </div>
                          <div>
                            <Label>معامل التحويل (اختياري)</Label>
                            <Input
                              type="number"
                              value={newMaterial.conversionFactor}
                              onChange={(e) => setNewMaterial({ ...newMaterial, conversionFactor: e.target.value })}
                              placeholder="مثال: 50 (1 طاقة = 50 ياردة)"
                            />
                          </div>
                          <div>
                            <Label>ملاحظات</Label>
                            <Input
                              value={newMaterial.notes}
                              onChange={(e) => setNewMaterial({ ...newMaterial, notes: e.target.value })}
                            />
                          </div>
                          <Button onClick={handleAddMaterial} className="w-full bg-amber-600 hover:bg-amber-700" disabled={!newMaterial.name || addMaterialMutation.isPending}>
                            {addMaterialMutation.isPending ? 'جاري الإضافة...' : 'إضافة'}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {materialsLoading ? (
                    <div className="text-center py-10">جاري التحميل...</div>
                  ) : materials.length === 0 ? (
                    <div className="text-center py-10 text-gray-500">لا توجد مواد خام مسجلة</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-amber-50 border-b-2 border-amber-200">
                            <th className="text-right p-4 font-bold">#</th>
                            <th className="text-right p-4 font-bold">اسم المادة</th>
                            <th className="text-right p-4 font-bold">الوحدة</th>
                            <th className="text-right p-4 font-bold">الكمية المتاحة</th>
                            <th className="text-right p-4 font-bold">متوسط التكلفة</th>
                            <th className="text-right p-4 font-bold">القيمة الإجمالية</th>
                            <th className="text-right p-4 font-bold">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {materials.filter(m => m.name.includes(searchTerm)).map((material, index) => (
                            <tr key={material.id} className="border-b hover:bg-amber-50/50">
                              <td className="p-4">{index + 1}</td>
                              <td className="p-4 font-medium">{material.name}</td>
                              <td className="p-4">{material.primaryUnit}</td>
                              <td className="p-4">
                                <Badge className={Number(material.quantity) > 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                                  {Number(material.quantity).toLocaleString('en-US')}
                                </Badge>
                              </td>
                              <td className="p-4">{Number(material.averageCost).toLocaleString('en-US')} ر.س</td>
                              <td className="p-4 font-bold text-amber-600">{Number(material.totalValue).toLocaleString('en-US')} ر.س</td>
                              <td className="p-4">
                                <div className="flex gap-2">
                                  <Button size="sm" variant="outline">
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <Button size="sm" variant="outline">
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Suppliers Tab */}
              <TabsContent value="suppliers">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div className="relative w-64">
                      <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                      <Input
                        placeholder="بحث عن مورد..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pr-10"
                      />
                    </div>
                    <Dialog open={isAddSupplierOpen} onOpenChange={setIsAddSupplierOpen}>
                      <DialogTrigger asChild>
                        <Button className="bg-blue-600 hover:bg-blue-700">
                          <Plus className="h-4 w-4 ml-2" />
                          إضافة مورد
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md" dir="rtl">
                        <DialogHeader>
                          <DialogTitle>إضافة مورد جديد</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label>اسم المورد *</Label>
                            <Input
                              value={newSupplier.name}
                              onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                            />
                          </div>
                          <div>
                            <Label>نوع المورد *</Label>
                            <Select value={newSupplier.supplierType} onValueChange={(v) => setNewSupplier({ ...newSupplier, supplierType: v })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="raw_materials">مورد مواد خام</SelectItem>
                                <SelectItem value="services">مورد خدمات (تطريز/خياطة)</SelectItem>
                                <SelectItem value="both">الاثنين معاً</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>رقم الجوال</Label>
                            <Input
                              value={newSupplier.phone}
                              onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })}
                            />
                          </div>
                          <div>
                            <Label>المدينة</Label>
                            <Input
                              value={newSupplier.city}
                              onChange={(e) => setNewSupplier({ ...newSupplier, city: e.target.value })}
                            />
                          </div>
                          <Button onClick={handleAddSupplier} className="w-full bg-blue-600 hover:bg-blue-700" disabled={!newSupplier.name || addSupplierMutation.isPending}>
                            {addSupplierMutation.isPending ? 'جاري الإضافة...' : 'إضافة'}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {suppliersLoading ? (
                    <div className="text-center py-10">جاري التحميل...</div>
                  ) : suppliers.length === 0 ? (
                    <div className="text-center py-10 text-gray-500">لا يوجد موردين مسجلين</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-blue-50 border-b-2 border-blue-200">
                            <th className="text-right p-4 font-bold">#</th>
                            <th className="text-right p-4 font-bold">اسم المورد</th>
                            <th className="text-right p-4 font-bold">النوع</th>
                            <th className="text-right p-4 font-bold">الجوال</th>
                            <th className="text-right p-4 font-bold">المدينة</th>
                            <th className="text-right p-4 font-bold">الرصيد المالي</th>
                            <th className="text-right p-4 font-bold">عهدة المواد</th>
                            <th className="text-right p-4 font-bold">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {suppliers.filter(s => s.name.includes(searchTerm)).map((supplier, index) => (
                            <tr key={supplier.id} className="border-b hover:bg-blue-50/50">
                              <td className="p-4">{index + 1}</td>
                              <td className="p-4 font-medium">{supplier.name}</td>
                              <td className="p-4">
                                <Badge className={
                                  supplier.supplierType === 'raw_materials' ? 'bg-amber-100 text-amber-700' :
                                  supplier.supplierType === 'services' ? 'bg-purple-100 text-purple-700' :
                                  'bg-green-100 text-green-700'
                                }>
                                  {supplier.supplierType === 'raw_materials' ? 'مواد خام' :
                                   supplier.supplierType === 'services' ? 'خدمات' : 'الاثنين'}
                                </Badge>
                              </td>
                              <td className="p-4">{supplier.phone || '-'}</td>
                              <td className="p-4">{supplier.city || '-'}</td>
                              <td className="p-4">
                                <span className={Number(supplier.balance) > 0 ? 'text-red-600 font-bold' : 'text-green-600'}>
                                  {Number(supplier.balance).toLocaleString('en-US')} ر.س
                                </span>
                              </td>
                              <td className="p-4">
                                <Badge className="bg-purple-100 text-purple-700">
                                  {Number(supplier.materialsBalance).toLocaleString('en-US')} ياردة
                                </Badge>
                              </td>
                              <td className="p-4">
                                <div className="flex gap-2">
                                  <Button size="sm" variant="outline" title="كشف الحساب">
                                    <Receipt className="h-4 w-4" />
                                  </Button>
                                  <Button size="sm" variant="outline">
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Purchases Tab */}
              <TabsContent value="purchases">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold">فواتير شراء المواد الخام</h3>
                    <Dialog open={isAddPurchaseOpen} onOpenChange={setIsAddPurchaseOpen}>
                      <DialogTrigger asChild>
                        <Button className="bg-green-600 hover:bg-green-700">
                          <Plus className="h-4 w-4 ml-2" />
                          فاتورة شراء جديدة
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-lg" dir="rtl">
                        <DialogHeader>
                          <DialogTitle>فاتورة شراء مواد خام</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 max-h-[70vh] overflow-y-auto">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>رقم الفاتورة *</Label>
                              <Input
                                value={newPurchase.invoiceNumber}
                                onChange={(e) => setNewPurchase({ ...newPurchase, invoiceNumber: e.target.value })}
                              />
                            </div>
                            <div>
                              <Label>تاريخ الفاتورة *</Label>
                              <Input
                                type="date"
                                value={newPurchase.invoiceDate}
                                onChange={(e) => setNewPurchase({ ...newPurchase, invoiceDate: e.target.value })}
                              />
                            </div>
                          </div>
                          <div>
                            <Label>المورد *</Label>
                            <Select value={newPurchase.supplierId} onValueChange={(v) => setNewPurchase({ ...newPurchase, supplierId: v })}>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر المورد" />
                              </SelectTrigger>
                              <SelectContent>
                                {suppliers.map(s => (
                                  <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>المادة الخام *</Label>
                            <Select value={newPurchase.rawMaterialId} onValueChange={(v) => setNewPurchase({ ...newPurchase, rawMaterialId: v })}>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر المادة الخام" />
                              </SelectTrigger>
                              <SelectContent>
                                {materials.map(m => (
                                  <SelectItem key={m.id} value={m.id.toString()}>{m.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>الكمية (ياردة) *</Label>
                              <Input
                                type="number"
                                value={newPurchase.quantity}
                                onChange={(e) => setNewPurchase({ ...newPurchase, quantity: e.target.value })}
                              />
                            </div>
                            <div>
                              <Label>سعر الياردة *</Label>
                              <Input
                                type="number"
                                value={newPurchase.unitPrice}
                                onChange={(e) => setNewPurchase({ ...newPurchase, unitPrice: e.target.value })}
                              />
                            </div>
                          </div>
                          <div>
                            <Label>مصاريف إضافية (شحن/نقل)</Label>
                            <Input
                              type="number"
                              value={newPurchase.additionalCosts}
                              onChange={(e) => setNewPurchase({ ...newPurchase, additionalCosts: e.target.value })}
                            />
                          </div>
                          <div>
                            <Label>طريقة الدفع</Label>
                            <Select value={newPurchase.paymentMethod} onValueChange={(v) => setNewPurchase({ ...newPurchase, paymentMethod: v })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="credit">آجل</SelectItem>
                                <SelectItem value="cash">نقدي</SelectItem>
                                <SelectItem value="bank">تحويل بنكي</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="bg-amber-50 p-4 rounded-lg">
                            <p className="text-sm text-gray-600">الإجمالي:</p>
                            <p className="text-2xl font-bold text-amber-600">
                              {(
                                (parseFloat(newPurchase.quantity) || 0) * (parseFloat(newPurchase.unitPrice) || 0) +
                                (parseFloat(newPurchase.additionalCosts) || 0)
                              ).toLocaleString('en-US')} ر.س
                            </p>
                          </div>
                          <Button 
                            onClick={handleAddPurchase} 
                            className="w-full bg-green-600 hover:bg-green-700" 
                            disabled={!newPurchase.invoiceNumber || !newPurchase.supplierId || !newPurchase.rawMaterialId || !newPurchase.quantity || !newPurchase.unitPrice || addPurchaseMutation.isPending}
                          >
                            {addPurchaseMutation.isPending ? 'جاري الحفظ...' : 'حفظ الفاتورة'}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {purchasesLoading ? (
                    <div className="text-center py-10">جاري التحميل...</div>
                  ) : purchases.length === 0 ? (
                    <div className="text-center py-10 text-gray-500">لا توجد فواتير شراء</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-green-50 border-b-2 border-green-200">
                            <th className="text-right p-4 font-bold">رقم الفاتورة</th>
                            <th className="text-right p-4 font-bold">التاريخ</th>
                            <th className="text-right p-4 font-bold">المورد</th>
                            <th className="text-right p-4 font-bold">المادة</th>
                            <th className="text-right p-4 font-bold">الكمية</th>
                            <th className="text-right p-4 font-bold">السعر</th>
                            <th className="text-right p-4 font-bold">الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody>
                          {purchases.map((purchase) => (
                            <tr key={purchase.id} className="border-b hover:bg-green-50/50">
                              <td className="p-4 font-medium">{purchase.invoiceNumber}</td>
                              <td className="p-4">{purchase.invoiceDate}</td>
                              <td className="p-4">{purchase.supplierName || '-'}</td>
                              <td className="p-4">{purchase.materialName || '-'}</td>
                              <td className="p-4">{Number(purchase.quantity).toLocaleString('en-US')}</td>
                              <td className="p-4">{Number(purchase.unitPrice).toLocaleString('en-US')} ر.س</td>
                              <td className="p-4 font-bold text-green-600">{Number(purchase.totalAmount).toLocaleString('en-US')} ر.س</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Disburse Tab */}
              <TabsContent value="disburse">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold">سندات صرف المواد الخام</h3>
                    <Dialog open={isAddDisburseOpen} onOpenChange={setIsAddDisburseOpen}>
                      <DialogTrigger asChild>
                        <Button className="bg-purple-600 hover:bg-purple-700">
                          <Plus className="h-4 w-4 ml-2" />
                          سند صرف جديد
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-lg" dir="rtl">
                        <DialogHeader>
                          <DialogTitle>سند صرف مواد خام</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <Label>رقم السند *</Label>
                              <Input
                                value={newDisburse.voucherNumber}
                                onChange={(e) => setNewDisburse({ ...newDisburse, voucherNumber: e.target.value })}
                              />
                            </div>
                            <div>
                              <Label>تاريخ السند *</Label>
                              <Input
                                type="date"
                                value={newDisburse.voucherDate}
                                onChange={(e) => setNewDisburse({ ...newDisburse, voucherDate: e.target.value })}
                              />
                            </div>
                          </div>
                          <div>
                            <Label>المورد *</Label>
                            <Select value={newDisburse.supplierId} onValueChange={(v) => setNewDisburse({ ...newDisburse, supplierId: v })}>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر المورد" />
                              </SelectTrigger>
                              <SelectContent>
                                {suppliers.filter(s => s.supplierType !== 'raw_materials').map(s => (
                                  <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>المادة الخام *</Label>
                            <Select value={newDisburse.rawMaterialId} onValueChange={(v) => setNewDisburse({ ...newDisburse, rawMaterialId: v })}>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر المادة الخام" />
                              </SelectTrigger>
                              <SelectContent>
                                {materials.map(m => (
                                  <SelectItem key={m.id} value={m.id.toString()}>{m.name} ({Number(m.quantity)} ياردة)</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>الكمية المصروفة (ياردة) *</Label>
                            <Input
                              type="number"
                              value={newDisburse.quantity}
                              onChange={(e) => setNewDisburse({ ...newDisburse, quantity: e.target.value })}
                            />
                          </div>
                          <div>
                            <Label>الغرض *</Label>
                            <Select value={newDisburse.purpose} onValueChange={(v) => setNewDisburse({ ...newDisburse, purpose: v })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="embroidery">تطريز</SelectItem>
                                <SelectItem value="sewing">خياطة</SelectItem>
                                <SelectItem value="other">أخرى</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>ملاحظات</Label>
                            <Input
                              value={newDisburse.notes}
                              onChange={(e) => setNewDisburse({ ...newDisburse, notes: e.target.value })}
                            />
                          </div>
                          <Button 
                            onClick={handleAddDisburse} 
                            className="w-full bg-purple-600 hover:bg-purple-700" 
                            disabled={!newDisburse.voucherNumber || !newDisburse.supplierId || !newDisburse.rawMaterialId || !newDisburse.quantity || addDisburseMutation.isPending}
                          >
                            {addDisburseMutation.isPending ? 'جاري الحفظ...' : 'حفظ السند'}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>

                  {disbursesLoading ? (
                    <div className="text-center py-10">جاري التحميل...</div>
                  ) : disburses.length === 0 ? (
                    <div className="text-center py-10 text-gray-500">لا توجد سندات صرف</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead>
                          <tr className="bg-purple-50 border-b-2 border-purple-200">
                            <th className="text-right p-4 font-bold">رقم السند</th>
                            <th className="text-right p-4 font-bold">التاريخ</th>
                            <th className="text-right p-4 font-bold">المورد</th>
                            <th className="text-right p-4 font-bold">المادة</th>
                            <th className="text-right p-4 font-bold">الكمية</th>
                            <th className="text-right p-4 font-bold">الغرض</th>
                            <th className="text-right p-4 font-bold">الحالة</th>
                          </tr>
                        </thead>
                        <tbody>
                          {disburses.map((disburse) => (
                            <tr key={disburse.id} className="border-b hover:bg-purple-50/50">
                              <td className="p-4 font-medium">{disburse.voucherNumber}</td>
                              <td className="p-4">{disburse.voucherDate}</td>
                              <td className="p-4">{disburse.supplierName || '-'}</td>
                              <td className="p-4">{disburse.materialName || '-'}</td>
                              <td className="p-4">{Number(disburse.quantity).toLocaleString('en-US')} ياردة</td>
                              <td className="p-4">
                                <Badge className={disburse.purpose === 'embroidery' ? 'bg-pink-100 text-pink-700' : 'bg-blue-100 text-blue-700'}>
                                  {disburse.purpose === 'embroidery' ? 'تطريز' : disburse.purpose === 'sewing' ? 'خياطة' : 'أخرى'}
                                </Badge>
                              </td>
                              <td className="p-4">
                                <Badge className={
                                  disburse.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                                  disburse.status === 'received' ? 'bg-green-100 text-green-700' :
                                  'bg-blue-100 text-blue-700'
                                }>
                                  {disburse.status === 'pending' ? 'قيد التنفيذ' : disburse.status === 'received' ? 'مستلم' : 'جزئي'}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* Receipts Tab - استلام من المورد */}
              <TabsContent value="receipts">
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-lg font-bold">سندات استلام من الموردين</h3>
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button className="bg-green-600 hover:bg-green-700">
                          <Plus className="h-4 w-4 ml-2" />
                          سند استلام جديد
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-md">
                        <DialogHeader>
                          <DialogTitle>إضافة سند استلام</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4 mt-4">
                          <div>
                            <Label>رقم السند</Label>
                            <Input placeholder="رقم السند" />
                          </div>
                          <div>
                            <Label>التاريخ</Label>
                            <Input type="date" />
                          </div>
                          <div>
                            <Label>المورد</Label>
                            <Select>
                              <SelectTrigger>
                                <SelectValue placeholder="اختر المورد" />
                              </SelectTrigger>
                              <SelectContent>
                                {suppliers.map(s => (
                                  <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label>اسم المنتج المستلم</Label>
                            <Input placeholder="اسم المنتج" />
                          </div>
                          <div>
                            <Label>الكمية</Label>
                            <Input type="number" placeholder="0" />
                          </div>
                          <div>
                            <Label>ملاحظات</Label>
                            <Input placeholder="ملاحظات" />
                          </div>
                          <Button className="w-full">حفظ سند الاستلام</Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                  <div className="text-center py-8 text-gray-500">
                    <Package className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                    <p>لا توجد سندات استلام بعد</p>
                    <p className="text-sm">سندات استلام المنتجات الجاهزة من الموردين ستظهر هنا</p>
                  </div>
                </div>
              </TabsContent>

              {/* Statements Tab */}
              <TabsContent value="statements">
                <div className="space-y-4">
                  <h3 className="text-lg font-bold">كشف حساب الموردين</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {suppliers.map(supplier => (
                      <Card key={supplier.id} className="border shadow-md hover:shadow-lg transition-shadow">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-lg flex items-center gap-2">
                            <Users className="h-5 w-5 text-blue-600" />
                            {supplier.name}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-gray-600">الرصيد المالي:</span>
                              <span className={Number(supplier.balance) > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold'}>
                                {Number(supplier.balance).toLocaleString('en-US')} ر.س
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-gray-600">عهدة المواد:</span>
                              <span className="text-purple-600 font-bold">
                                {Number(supplier.materialsBalance).toLocaleString('en-US')} ياردة
                              </span>
                            </div>
                            <Button variant="outline" className="w-full mt-2">
                              <Receipt className="h-4 w-4 ml-2" />
                              عرض كشف الحساب
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
