import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowRight, Search, Send, Printer, Eye, Calendar, CheckCircle2, Clock, XCircle, Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';

interface Transfer {
  id: number;
  fromWarehouseId: number;
  toBranchId: number;
  warehouseName: string;
  branchName: string;
  items: any[];
  notes?: string;
  createdAt: string;
  transferDate?: string;
  status?: string;
}

interface Branch {
  id: number;
  name: string;
}

export default function WarehouseTransfersList() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState('');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editBranchId, setEditBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const queryParams = new URLSearchParams();
  if (fromDate) queryParams.set('fromDate', fromDate);
  if (toDate) queryParams.set('toDate', toDate);
  const queryString = queryParams.toString();

  const { data: transfers = [], isLoading } = useQuery<Transfer[]>({
    queryKey: ['/api/warehouse-transfers', fromDate, toDate],
    queryFn: () => fetch(`/api/warehouse-transfers${queryString ? '?' + queryString : ''}`, { credentials: 'include' }).then(r => r.json()),
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['/api/branches'],
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { id: number; notes?: string; transferDate?: string; toBranchId?: number }) => {
      return apiRequest('PUT', `/api/warehouse-transfers/${data.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/warehouse-transfers'] });
      setEditDialogOpen(false);
      toast({ title: 'تم تعديل التحويل بنجاح' });
    },
    onError: (error: any) => {
      toast({ title: 'خطأ في التعديل', description: error.message, variant: 'destructive' });
    }
  });

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return '-';
      return date.toLocaleDateString('ar-SA');
    } catch {
      return '-';
    }
  };

  const getDateForInput = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return '';
      return date.toISOString().split('T')[0];
    } catch {
      return '';
    }
  };

  const openEditDialog = (transfer: Transfer) => {
    setSelectedTransfer(transfer);
    setEditNotes(transfer.notes || '');
    setEditDate(getDateForInput(transfer.transferDate));
    setEditBranchId(String(transfer.toBranchId));
    setEditDialogOpen(true);
  };

  const handleUpdate = () => {
    if (!selectedTransfer) return;
    updateMutation.mutate({
      id: selectedTransfer.id,
      notes: editNotes,
      transferDate: editDate,
      toBranchId: Number(editBranchId)
    });
  };

  const filteredTransfers = transfers.filter(t =>
    t.warehouseName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.branchName?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const parseItems = (items: any) => {
    if (typeof items === 'string') {
      try { return JSON.parse(items); } catch { return []; }
    }
    return items || [];
  };

  const handlePrintReport = () => {
    const dateRange = fromDate || toDate 
      ? `الفترة: ${fromDate ? formatDate(fromDate) : 'البداية'} - ${toDate ? formatDate(toDate) : 'اليوم'}`
      : 'جميع التحويلات';
    
    let tableRows = filteredTransfers.map((t, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${formatDate(t.transferDate || t.createdAt)}</td>
        <td>${t.warehouseName || '-'}</td>
        <td>${t.branchName || '-'}</td>
        <td>${t.status === 'received' ? 'تم الاستلام' : 'معلق'}</td>
        <td>${parseItems(t.items).length}</td>
      </tr>
    `).join('');

    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>تقرير التحويلات</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 30px; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { font-size: 22px; margin-bottom: 5px; }
          .header p { font-size: 14px; color: #555; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #333; padding: 8px; text-align: right; font-size: 12px; }
          th { background: #f0f0f0; font-weight: bold; }
          tr:nth-child(even) { background: #fafafa; }
          .summary { margin-top: 20px; padding: 10px; background: #f5f5f5; border: 1px solid #ddd; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>تقرير تحويلات المخزون</h1>
          <p>${dateRange}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>التاريخ</th>
              <th>من المستودع</th>
              <th>إلى الفرع</th>
              <th>الحالة</th>
              <th>عدد الأصناف</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
        <div class="summary">
          <p>إجمالي التحويلات: ${filteredTransfers.length}</p>
          <p>تم الاستلام: ${filteredTransfers.filter(t => t.status === 'received').length}</p>
          <p>معلق: ${filteredTransfers.filter(t => t.status !== 'received').length}</p>
        </div>
      </body>
      </html>
    `;
    
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const handlePrint = (transfer: Transfer) => {
    const items = parseItems(transfer.items);
    const dateStr = formatDate(transfer.transferDate || transfer.createdAt);
    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>إذن تحويل #${transfer.id}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: Arial, sans-serif; padding: 30px; max-width: 600px; margin: 0 auto; }
          .header { text-align: center; border-bottom: 3px solid #000; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { font-size: 24px; margin-bottom: 8px; }
          .header p { font-size: 14px; color: #333; }
          .info { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px; }
          .info-item { padding: 10px; background: #f5f5f5; border: 1px solid #ddd; }
          .info-label { font-weight: bold; display: block; font-size: 12px; color: #666; margin-bottom: 4px; }
          .info-value { font-size: 16px; }
          table { width: 100%; border-collapse: collapse; margin: 15px 0; }
          th, td { border: 1px solid #000; padding: 10px; text-align: right; font-size: 14px; }
          th { background: #e5e5e5; font-weight: bold; }
          .notes { margin-top: 15px; padding: 10px; border: 1px solid #ccc; background: #fafafa; }
          .footer { margin-top: 25px; text-align: center; font-size: 12px; color: #666; border-top: 1px dashed #ccc; padding-top: 15px; }
          @media print { body { padding: 20px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>إذن تحويل مخزون</h1>
          <p>رقم التحويل: #${transfer.id}</p>
        </div>
        
        <div class="info">
          <div class="info-item">
            <span class="info-label">التاريخ</span>
            <span class="info-value">${dateStr}</span>
          </div>
          <div class="info-item">
            <span class="info-label">عدد الأصناف</span>
            <span class="info-value">${items.length}</span>
          </div>
          <div class="info-item">
            <span class="info-label">من المستودع</span>
            <span class="info-value">${transfer.warehouseName || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">إلى الفرع</span>
            <span class="info-value">${transfer.branchName || '-'}</span>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:40px">#</th>
              <th>اسم المنتج</th>
              <th style="width:80px">الكمية</th>
            </tr>
          </thead>
          <tbody>
            ${items.map((item: any, i: number) => `
              <tr>
                <td>${i + 1}</td>
                <td>${item.productName || item.name || '-'}</td>
                <td>${item.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        ${transfer.notes ? `<div class="notes"><strong>ملاحظات:</strong> ${transfer.notes}</div>` : ''}

        <div class="footer">تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</div>
      </body>
      </html>
    `;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(printContent);
      printWindow.document.close();
      printWindow.print();
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => setLocation('/warehouses')}>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <CardTitle className="flex items-center gap-2">
                <Send className="h-5 w-5 text-green-600" />
                سجل تحويلات المخزون
              </CardTitle>
            </div>
            <Button onClick={() => setLocation('/warehouses')} variant="outline">
              تحويل جديد
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-4">
          <div className="mb-4 flex flex-wrap gap-4 items-end">
            <div className="relative w-60">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="بحث بالمستودع أو الفرع..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-500">من تاريخ</Label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-40"
              />
            </div>
            <div>
              <Label className="text-xs text-gray-500">إلى تاريخ</Label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-40"
              />
            </div>
            <Button variant="outline" onClick={() => handlePrintReport()}>
              <Printer className="h-4 w-4 ml-2" />
              طباعة التقرير
            </Button>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : filteredTransfers.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Send className="h-16 w-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg">لا توجد تحويلات</p>
              <p className="text-sm mt-2">قم بتحويل مخزون من أي مستودع</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">#</th>
                    <th className="text-right p-3 font-medium">التاريخ</th>
                    <th className="text-right p-3 font-medium">من المستودع</th>
                    <th className="text-right p-3 font-medium">إلى الفرع</th>
                    <th className="text-right p-3 font-medium">الحالة</th>
                    <th className="text-right p-3 font-medium">عدد الأصناف</th>
                    <th className="text-right p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransfers.map((transfer) => (
                    <tr key={transfer.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">#{transfer.id}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-1 text-sm">
                          <Calendar className="h-3 w-3 text-gray-400" />
                          {formatDate(transfer.transferDate || transfer.createdAt)}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-blue-50 text-blue-700">
                          {transfer.warehouseName || '-'}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className="bg-green-50 text-green-700">
                          {transfer.branchName || '-'}
                        </Badge>
                      </td>
                      <td className="p-3">
                        {transfer.status === 'received' ? (
                          <Badge className="bg-green-500 text-white">
                            <CheckCircle2 className="w-3 h-3 ml-1" />
                            تم الاستلام
                          </Badge>
                        ) : transfer.status === 'cancelled' ? (
                          <Badge variant="destructive">
                            <XCircle className="w-3 h-3 ml-1" />
                            ملغي
                          </Badge>
                        ) : (
                          <Badge className="bg-yellow-500 text-white">
                            <Clock className="w-3 h-3 ml-1" />
                            معلق
                          </Badge>
                        )}
                      </td>
                      <td className="p-3">{parseItems(transfer.items).length} صنف</td>
                      <td className="p-3">
                        <div className="flex gap-1">
                          {transfer.status !== 'received' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditDialog(transfer)}
                              className="text-blue-600 hover:text-blue-800"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handlePrint(transfer)}
                            className="text-gray-600 hover:text-gray-800"
                          >
                            <Printer className="h-4 w-4" />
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

      {/* نافذة التعديل */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل التحويل #{selectedTransfer?.id}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <Label>الفرع المستلم</Label>
              <Select value={editBranchId} onValueChange={setEditBranchId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="اختر الفرع" />
                </SelectTrigger>
                <SelectContent>
                  {branches.map(branch => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>تاريخ التحويل</Label>
              <Input
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label>ملاحظات</Label>
              <Input
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="ملاحظات على التحويل..."
                className="mt-1"
              />
            </div>
            <div className="flex gap-2 justify-end pt-4">
              <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                إلغاء
              </Button>
              <Button onClick={handleUpdate} disabled={updateMutation.isPending}>
                {updateMutation.isPending ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
