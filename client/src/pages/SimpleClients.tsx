import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Plus, Users, Trash2, Search, Eye, Edit, Download, Upload } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Client } from '@shared/schema';
import { insertClientSchema, InsertClient } from '@shared/schema';
import { Label } from '@/components/ui/label';
import { exportToExcel, parseExcelFile } from '@/lib/excel-utils';

export default function SimpleClients() {
  const [showAddForm, setShowAddForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<{ total: number; success: number; errors: number } | null>(null);

  // Fetch clients
  const { data: clients = [], isLoading } = useQuery<Client[]>({
    queryKey: ['/api/clients'],
  });

  // Filter clients based on search
  const filteredClients = clients.filter(client =>
    client.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    client.phone?.includes(searchQuery) ||
    client.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Form setup
  const form = useForm<InsertClient>({
    resolver: zodResolver(insertClientSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      address: '',
      openingBalance: '0',
      creditLimit: '0',
      accountType: 'cash' as const,
      status: 'active' as const
    }
  });

  // Create client mutation
  const createClientMutation = useMutation({
    mutationFn: async (data: InsertClient) => {
      const response = await apiRequest('POST', '/api/clients', data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      toast({
        title: "تم الحفظ",
        description: "تم إضافة العميل بنجاح",
      });
      form.reset();
      setShowAddForm(false);
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء إضافة العميل",
        variant: "destructive"
      });
    }
  });

  // Update client mutation
  const updateClientMutation = useMutation({
    mutationFn: async (data: { id: number; client: InsertClient }) => {
      const response = await apiRequest('PUT', `/api/clients/${data.id}`, data.client);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      toast({
        title: "تم التحديث",
        description: "تم تحديث بيانات العميل بنجاح",
      });
      form.reset();
      setShowEditForm(false);
      setSelectedClient(null);
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء تحديث العميل",
        variant: "destructive"
      });
    }
  });

  // Delete client mutation
  const deleteClientMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest('DELETE', `/api/clients/${id}`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      toast({
        title: "تم الحذف",
        description: "تم حذف العميل بنجاح",
      });
    },
    onError: () => {
      toast({
        title: "خطأ",
        description: "حدث خطأ أثناء حذف العميل",
        variant: "destructive"
      });
    }
  });

  const onSubmit = (data: InsertClient) => {
    if (selectedClient) {
      updateClientMutation.mutate({ id: selectedClient.id, client: data });
    } else {
      createClientMutation.mutate(data);
    }
  };

  const handleViewClient = (client: Client) => {
    setSelectedClient(client);
    setShowViewDialog(true);
  };

  const handleEditClient = (client: Client) => {
    setSelectedClient(client);
    form.reset({
      name: client.name || '',
      phone: client.phone || '',
      email: client.email || '',
      address: client.address || '',
      openingBalance: client.openingBalance?.toString() || '0',
      creditLimit: client.creditLimit?.toString() || '0',
      accountType: client.accountType || 'cash',
      status: client.status || 'active'
    });
    setShowEditForm(true);
  };

  const handleDeleteClient = (id: number) => {
    if (confirm('هل أنت متأكد من حذف هذا العميل؟')) {
      deleteClientMutation.mutate(id);
    }
  };

  const handleCloseDialogs = () => {
    setShowAddForm(false);
    setShowEditForm(false);
    setShowViewDialog(false);
    setSelectedClient(null);
    form.reset();
  };

  const handleExportClients = async () => {
    if (!filteredClients || filteredClients.length === 0) {
      toast({ title: "لا توجد بيانات", description: "لا توجد عملاء للتصدير", variant: "destructive" });
      return;
    }
    const clientsToExport = selectedExportIds.size > 0
      ? filteredClients.filter((c) => selectedExportIds.has(c.id))
      : filteredClients;
    if (clientsToExport.length === 0) {
      toast({ title: "لا توجد بيانات", description: "اختر عميل واحد على الأقل", variant: "destructive" });
      return;
    }
    try {
      const exportData = clientsToExport.map((c) => ({
        'اسم العميل': c.name || '',
        'الهاتف': c.phone || '',
        'البريد الإلكتروني': c.email || '',
        'العنوان': c.address || '',
        'نوع الحساب': c.accountType === 'credit' ? 'آجل' : 'نقدي',
        'الرصيد الافتتاحي': parseFloat((c.openingBalance || '0').toString()),
        'الحد الائتماني': parseFloat((c.creditLimit || '0').toString()),
        'الحالة': c.status === 'active' ? 'نشط' : 'غير نشط',
      }));
      await exportToExcel(exportData, `قائمة_العملاء.xlsx`, 'العملاء');
      toast({ title: "تم التصدير بنجاح", description: `تم تصدير ${clientsToExport.length} عميل بنجاح` });
      setShowExportDialog(false);
      setSelectedExportIds(new Set());
    } catch (error) {
      toast({ title: "خطأ في التصدير", description: "حدث خطأ أثناء تصدير البيانات", variant: "destructive" });
    }
  };

  const handleClientFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const resetClientImportDialog = () => {
    setShowImportDialog(false);
    setSelectedFile(null);
    setImportResults(null);
    setImportProgress(0);
  };

  const handleImportClients = async () => {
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
          const accountTypeStr = (row['نوع الحساب'] || '').toString().trim();
          const statusStr = (row['الحالة'] || '').toString().trim();
          await apiRequest('POST', '/api/clients', {
            name: row['اسم العميل'] || '',
            phone: row['الهاتف'] || '',
            email: row['البريد الإلكتروني'] || '',
            address: row['العنوان'] || '',
            accountType: accountTypeStr === 'آجل' ? 'credit' : 'cash',
            openingBalance: (row['الرصيد الافتتاحي'] || '0').toString(),
            creditLimit: (row['الحد الائتماني'] || '0').toString(),
            status: statusStr === 'غير نشط' ? 'inactive' : 'active',
          });
          success++;
        } catch { errors++; }
        setImportProgress(Math.round(((i + 1) / rows.length) * 100));
      }
      setImportResults({ total: rows.length, success, errors });
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      toast({ title: "تم الاستيراد", description: `نجح: ${success}، فشل: ${errors}` });
    } catch (err) {
      toast({ title: "خطأ", description: "فشل في قراءة الملف", variant: "destructive" });
    }
    setIsImporting(false);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">جاري تحميل العملاء...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center">
            <Users className="ml-3 h-7 w-7" />
            إدارة العملاء
          </h1>
          <p className="text-gray-600 mt-1">إدارة بيانات العملاء والحسابات</p>
        </div>
        
        <div className="flex items-center gap-2">
          <Button onClick={() => setShowExportDialog(true)} variant="outline" className="bg-green-50 hover:bg-green-100 text-green-700 border-green-300">
            <Download className="h-4 w-4 ml-2" />تصدير Excel
          </Button>
          <Button onClick={() => setShowImportDialog(true)} variant="outline" className="bg-orange-50 hover:bg-orange-100 text-orange-700 border-orange-300">
            <Upload className="h-4 w-4 ml-2" />استيراد Excel
          </Button>
          <Button 
            onClick={() => setShowAddForm(true)}
            className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-medium"
          >
            <Plus className="h-5 w-5 ml-2" />
            إضافة عميل جديد
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="text-2xl font-bold text-gray-900">{clients.length}</div>
          <div className="text-sm text-gray-600">إجمالي العملاء</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="text-2xl font-bold text-green-600">{clients.filter(c => c.status === 'active').length}</div>
          <div className="text-sm text-gray-600">عملاء نشطين</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="text-2xl font-bold text-blue-600">{clients.filter(c => c.accountType === 'credit').length}</div>
          <div className="text-sm text-gray-600">حسابات ائتمانية</div>
        </div>
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <div className="text-2xl font-bold text-orange-600">{clients.filter(c => c.accountType === 'cash').length}</div>
          <div className="text-sm text-gray-600">عملاء نقديين</div>
        </div>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="p-4">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              placeholder="البحث في العملاء..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pr-10 text-right"
            />
          </div>
        </CardContent>
      </Card>

      {/* Clients Table */}
      <Card>
        <CardHeader>
          <CardTitle>قائمة العملاء ({filteredClients.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredClients.length === 0 ? (
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-600 mb-2">
                {searchQuery ? 'لا توجد نتائج' : 'لا توجد عملاء'}
              </h3>
              <p className="text-gray-500 mb-4">
                {searchQuery ? 'جرب مصطلح بحث آخر' : 'ابدأ بإضافة عميل جديد'}
              </p>
              {!searchQuery && (
                <Button onClick={() => setShowAddForm(true)} className="bg-green-600 hover:bg-green-700">
                  <Plus className="h-4 w-4 ml-2" />
                  إضافة أول عميل
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">اسم العميل</TableHead>
                  <TableHead className="text-right">الهاتف</TableHead>
                  <TableHead className="text-right">البريد الإلكتروني</TableHead>
                  <TableHead className="text-right">الرصيد الافتتاحي</TableHead>
                  <TableHead className="text-right">نوع الحساب</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients.map((client) => (
                  <TableRow key={client.id}>
                    <TableCell className="font-medium">{client.name}</TableCell>
                    <TableCell>{client.phone || '-'}</TableCell>
                    <TableCell>{client.email || '-'}</TableCell>
                    <TableCell className="text-right font-medium">
                      {client.creditLimit ? `${client.creditLimit.toString()} ريال` : '0 ريال'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={client.accountType === 'credit' ? 'default' : 'secondary'}>
                        {client.accountType === 'credit' ? 'آجل' : 'نقدي'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={client.status === 'active' ? 'default' : 'secondary'}>
                        {client.status === 'active' ? 'نشط' : 'غير نشط'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="text-blue-600 hover:text-blue-900 hover:bg-blue-50"
                          onClick={() => handleViewClient(client)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="text-green-600 hover:text-green-900 hover:bg-green-50"
                          onClick={() => handleEditClient(client)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          className="text-red-600 hover:text-red-900 hover:bg-red-50"
                          onClick={() => handleDeleteClient(client.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* View Client Dialog */}
      <Dialog open={showViewDialog} onOpenChange={() => setShowViewDialog(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>معاينة بيانات العميل</DialogTitle>
          </DialogHeader>
          {selectedClient && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-600">اسم العميل</label>
                <p className="text-lg font-medium">{selectedClient.name}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">رقم الهاتف</label>
                <p className="text-lg">{selectedClient.phone || '-'}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">البريد الإلكتروني</label>
                <p className="text-lg">{selectedClient.email || '-'}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">نوع الحساب</label>
                <Badge variant={selectedClient.accountType === 'credit' ? 'default' : 'secondary'} className="text-sm">
                  {selectedClient.accountType === 'credit' ? 'آجل' : 'نقدي'}
                </Badge>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">الرصيد الافتتاحي</label>
                <p className="text-lg font-medium text-green-600">
                  {selectedClient.creditLimit ? `${selectedClient.creditLimit.toLocaleString('en-US')} ريال` : 'غير محدد'}
                </p>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-600">الحالة</label>
                <Badge variant={selectedClient.status === 'active' ? 'default' : 'secondary'} className="text-sm">
                  {selectedClient.status === 'active' ? 'نشط' : 'غير نشط'}
                </Badge>
              </div>
              {selectedClient.address && (
                <div>
                  <label className="text-sm font-medium text-gray-600">العنوان</label>
                  <p className="text-lg">{selectedClient.address}</p>
                </div>
              )}
              <Button onClick={() => setShowViewDialog(false)} className="w-full">
                إغلاق
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add Client Dialog */}
      <Dialog open={showAddForm} onOpenChange={handleCloseDialogs}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>إضافة عميل جديد</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>اسم العميل *</FormLabel>
                      <FormControl>
                        <Input placeholder="أدخل اسم العميل" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>رقم الهاتف</FormLabel>
                      <FormControl>
                        <Input placeholder="05xxxxxxxx" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>البريد الإلكتروني</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="example@email.com" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="accountType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>نوع الحساب</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value || 'cash'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="اختر نوع الحساب" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="cash">نقدي</SelectItem>
                          <SelectItem value="credit">آجل</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="creditLimit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>رصيد افتتاحي</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>الحالة</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value || 'active'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="اختر الحالة" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">نشط</SelectItem>
                          <SelectItem value="inactive">غير نشط</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>العنوان</FormLabel>
                    <FormControl>
                      <Textarea placeholder="أدخل عنوان العميل" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex gap-3 pt-4">
                <Button 
                  type="submit" 
                  disabled={createClientMutation.isPending}
                  className="bg-green-600 hover:bg-green-700"
                >
                  {createClientMutation.isPending ? 'جاري الحفظ...' : 'حفظ العميل'}
                </Button>
                <Button type="button" variant="outline" onClick={handleCloseDialogs}>
                  إلغاء
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit Client Dialog */}
      <Dialog open={showEditForm} onOpenChange={handleCloseDialogs}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>تعديل بيانات العميل</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>اسم العميل *</FormLabel>
                      <FormControl>
                        <Input placeholder="أدخل اسم العميل" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>رقم الهاتف</FormLabel>
                      <FormControl>
                        <Input placeholder="05xxxxxxxx" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>البريد الإلكتروني</FormLabel>
                      <FormControl>
                        <Input type="email" placeholder="example@email.com" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="accountType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>نوع الحساب</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value || 'cash'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="اختر نوع الحساب" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="cash">نقدي</SelectItem>
                          <SelectItem value="credit">آجل</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="creditLimit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>رصيد افتتاحي</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="0" {...field} value={field.value || ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>الحالة</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value || 'active'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="اختر الحالة" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">نشط</SelectItem>
                          <SelectItem value="inactive">غير نشط</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>العنوان</FormLabel>
                    <FormControl>
                      <Textarea placeholder="أدخل عنوان العميل" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex gap-3 pt-4">
                <Button 
                  type="submit" 
                  disabled={updateClientMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {updateClientMutation.isPending ? 'جاري التحديث...' : 'تحديث العميل'}
                </Button>
                <Button type="button" variant="outline" onClick={handleCloseDialogs}>
                  إلغاء
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Export Dialog */}
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) setSelectedExportIds(new Set()); }}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-green-600" />
              تصدير العملاء إلى Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع العملاء ({filteredClients.length})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> عميل من أصل {filteredClients.length}</span>}
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input type="checkbox" className="w-4 h-4 rounded" checked={filteredClients.length > 0 && selectedExportIds.size === filteredClients.length} onChange={(e) => { if (e.target.checked) { setSelectedExportIds(new Set(filteredClients.map((c) => c.id))); } else { setSelectedExportIds(new Set()); } }} />
                تحديد الكل
              </label>
              {selectedExportIds.size > 0 && (<Button variant="ghost" size="sm" className="text-red-500 text-xs mr-auto" onClick={() => setSelectedExportIds(new Set())}>إلغاء التحديد</Button>)}
            </div>
            <div className="max-h-[350px] overflow-y-auto space-y-1 border rounded-lg p-2">
              {filteredClients.length > 0 ? filteredClients.map((c) => (
                <label key={c.id} className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${selectedExportIds.has(c.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-gray-50 border border-transparent'}`}>
                  <input type="checkbox" className="w-4 h-4 rounded flex-shrink-0" checked={selectedExportIds.has(c.id)} onChange={(e) => { const newSet = new Set(selectedExportIds); if (e.target.checked) { newSet.add(c.id); } else { newSet.delete(c.id); } setSelectedExportIds(newSet); }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{c.name}</span>
                      <Badge variant={c.accountType === 'credit' ? 'default' : 'secondary'} className="text-xs">{c.accountType === 'credit' ? 'آجل' : 'نقدي'}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500 mt-0.5">
                      <span>{c.phone || ''}</span>
                      <span>{c.status === 'active' ? 'نشط' : 'غير نشط'}</span>
                    </div>
                  </div>
                </label>
              )) : (<p className="text-center text-gray-500 py-4">لا توجد عملاء</p>)}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { setShowExportDialog(false); setSelectedExportIds(new Set()); }}>إلغاء</Button>
              <Button onClick={handleExportClients} disabled={filteredClients.length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} عميل` : `تصدير الكل (${filteredClients.length})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={showImportDialog} onOpenChange={(open) => { if (!open) resetClientImportDialog(); }}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-orange-600" />
              استيراد العملاء من Excel
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
              <p className="text-blue-700 text-sm font-medium mb-2">الأعمدة المطلوبة في ملف Excel:</p>
              <div className="flex flex-wrap gap-1">
                {['اسم العميل', 'الهاتف', 'البريد الإلكتروني', 'العنوان', 'نوع الحساب', 'الرصيد الافتتاحي', 'الحد الائتماني', 'الحالة'].map(col => (
                  <Badge key={col} variant="secondary" className="text-xs">{col}</Badge>
                ))}
              </div>
            </div>
            {!importResults && (
              <>
                <div className="space-y-2">
                  <Label>اختر ملف Excel</Label>
                  <Input type="file" accept=".xlsx,.xls" onChange={handleClientFileSelect} disabled={isImporting} />
                  {selectedFile && (<p className="text-sm text-green-600">تم اختيار: {selectedFile.name}</p>)}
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
                  <Button onClick={handleImportClients} disabled={!selectedFile || isImporting} className="flex-1 bg-orange-600 hover:bg-orange-700 text-white">
                    <Upload className="h-4 w-4 ml-2" />{isImporting ? 'جاري الاستيراد...' : 'بدء الاستيراد'}
                  </Button>
                  <Button onClick={resetClientImportDialog} variant="outline" className="flex-1" disabled={isImporting}>إلغاء</Button>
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
                    {importResults.errors > 0 && (<p className="text-red-600">فشل: <strong>{importResults.errors}</strong></p>)}
                  </div>
                </div>
                <Button onClick={resetClientImportDialog} className="w-full">إغلاق</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}