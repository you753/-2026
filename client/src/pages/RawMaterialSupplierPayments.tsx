import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { Banknote, Plus, Search, Printer, Trash2 } from 'lucide-react';

interface Payment {
  id: number;
  voucherNumber: string;
  paymentDate: string;
  supplierId: number;
  amount: number;
  paymentMethod: string;
  reference?: string;
  notes?: string;
  supplierName?: string;
}

interface Supplier {
  id: number;
  name: string;
  balance?: number;
}

export default function RawMaterialSupplierPayments() {
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [newPayment, setNewPayment] = useState({
    voucherNumber: '',
    paymentDate: new Date().toISOString().split('T')[0],
    supplierId: '',
    amount: '',
    paymentMethod: 'cash',
    reference: '',
    notes: ''
  });

  const { data: payments = [], isLoading } = useQuery<Payment[]>({
    queryKey: ['/api/raw-material-supplier-payments'],
  });

  const { data: suppliers = [] } = useQuery<Supplier[]>({
    queryKey: ['/api/raw-material-suppliers'],
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest('POST', '/api/raw-material-supplier-payments', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-supplier-payments'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      resetForm();
      setIsAddOpen(false);
      toast({ title: 'تم إضافة سند الصرف بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في إضافة سند الصرف', variant: 'destructive' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest('DELETE', `/api/raw-material-supplier-payments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-supplier-payments'] });
      queryClient.invalidateQueries({ queryKey: ['/api/raw-material-suppliers'] });
      toast({ title: 'تم حذف سند الصرف بنجاح' });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف السند', variant: 'destructive' });
    }
  });

  const handleDelete = (id: number) => {
    if (confirm('هل أنت متأكد من حذف هذا السند؟')) {
      deleteMutation.mutate(id);
    }
  };

  const resetForm = () => {
    setNewPayment({
      voucherNumber: '',
      paymentDate: new Date().toISOString().split('T')[0],
      supplierId: '',
      amount: '',
      paymentMethod: 'cash',
      reference: '',
      notes: ''
    });
  };

  const handleSubmit = () => {
    if (!newPayment.voucherNumber || !newPayment.supplierId || !newPayment.amount) {
      toast({ title: 'يرجى تعبئة جميع الحقول المطلوبة', variant: 'destructive' });
      return;
    }
    addMutation.mutate({
      ...newPayment,
      supplierId: Number(newPayment.supplierId),
      amount: Number(newPayment.amount)
    });
  };

  const formatDate = (date: any): string => {
    if (!date) return '-';
    if (typeof date === 'string') return date.split('T')[0];
    if (date instanceof Date) return date.toISOString().split('T')[0];
    if (typeof date === 'object' && date !== null) {
      try {
        return new Date(date).toISOString().split('T')[0];
      } catch {
        return '-';
      }
    }
    return '-';
  };

  const safeString = (val: any): string => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'string') return val || '-';
    if (typeof val === 'object') return '-';
    return String(val);
  };

  const filteredPayments = payments.filter(p =>
    safeString(p.voucherNumber).toLowerCase().includes(searchTerm.toLowerCase()) ||
    safeString(p.supplierName).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const safePayments = filteredPayments.map(p => ({
    id: p.id,
    voucherNumber: safeString(p.voucherNumber),
    paymentDate: formatDate(p.paymentDate),
    supplierName: safeString(p.supplierName),
    amount: Number(p.amount) || 0,
    paymentMethod: safeString(p.paymentMethod),
    reference: safeString(p.reference),
    notes: safeString(p.notes),
  }));

  const getPaymentMethodName = (method: string) => {
    const methods: Record<string, string> = {
      'cash': 'نقدي',
      'bank': 'تحويل بنكي',
      'check': 'شيك'
    };
    return methods[method] || method;
  };

  const handlePrint = (payment: typeof safePayments[0]) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>سند صرف - ${payment.voucherNumber}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, sans-serif; padding: 30px; background: white; }
          .voucher { max-width: 600px; margin: 0 auto; border: 2px solid #333; padding: 25px; }
          .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 15px; margin-bottom: 20px; }
          .header h1 { font-size: 22px; margin-bottom: 5px; }
          .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
          .info-item { padding: 10px; background: #f5f5f5; border-radius: 5px; }
          .info-item label { display: block; font-size: 12px; color: #666; margin-bottom: 3px; }
          .info-item span { font-weight: bold; font-size: 14px; }
          .amount-section { text-align: center; padding: 20px; background: #333; color: white; margin: 20px 0; }
          .amount-section .label { font-size: 14px; margin-bottom: 5px; }
          .amount-section .value { font-size: 28px; font-weight: bold; }
          .footer { text-align: center; margin-top: 30px; padding-top: 15px; border-top: 1px dashed #333; }
          .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 40px; }
          .signature { text-align: center; padding-top: 40px; border-top: 1px solid #333; }
          @media print { body { padding: 0; } .voucher { border: none; } }
        </style>
      </head>
      <body>
        <div class="voucher">
          <div class="header">
            <h1>سند صرف نقدي</h1>
            <p>رقم السند: ${payment.voucherNumber}</p>
          </div>
          
          <div class="info-grid">
            <div class="info-item">
              <label>التاريخ</label>
              <span>${payment.paymentDate}</span>
            </div>
            <div class="info-item">
              <label>طريقة الدفع</label>
              <span>${getPaymentMethodName(payment.paymentMethod)}</span>
            </div>
            <div class="info-item">
              <label>المورد</label>
              <span>${payment.supplierName}</span>
            </div>
            <div class="info-item">
              <label>المرجع</label>
              <span>${payment.reference}</span>
            </div>
          </div>
          
          <div class="amount-section">
            <div class="label">المبلغ المصروف</div>
            <div class="value">${payment.amount.toLocaleString()} ر.س</div>
          </div>
          
          ${payment.notes !== '-' ? `<p style="margin-top:15px;"><strong>ملاحظات:</strong> ${payment.notes}</p>` : ''}
          
          <div class="signatures">
            <div class="signature">المستلم</div>
            <div class="signature">المحاسب</div>
          </div>
          
          <div class="footer">
            <p>تم الطباعة بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</p>
          </div>
        </div>
        <script>window.onload = function() { window.print(); }</script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const totalPayments = safePayments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <Card>
        <CardHeader className="border-b">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <Banknote className="h-6 w-6 text-gray-600" />
              <div>
                <CardTitle>سندات صرف للموردين</CardTitle>
                <p className="text-sm text-gray-500 mt-1">إجمالي المصروفات: {totalPayments.toLocaleString()} ر.س</p>
              </div>
            </div>
            <Dialog open={isAddOpen} onOpenChange={(open) => { setIsAddOpen(open); if (!open) resetForm(); }}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 ml-2" />
                  سند صرف جديد
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>سند صرف جديد</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 mt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>رقم السند *</Label>
                      <Input
                        value={newPayment.voucherNumber}
                        onChange={(e) => setNewPayment({...newPayment, voucherNumber: e.target.value})}
                        placeholder="مثال: PAY-001"
                      />
                    </div>
                    <div>
                      <Label>التاريخ</Label>
                      <Input
                        type="date"
                        value={newPayment.paymentDate}
                        onChange={(e) => setNewPayment({...newPayment, paymentDate: e.target.value})}
                      />
                    </div>
                  </div>
                  <div>
                    <Label>المورد *</Label>
                    <Select value={newPayment.supplierId} onValueChange={(v) => setNewPayment({...newPayment, supplierId: v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="اختر المورد" />
                      </SelectTrigger>
                      <SelectContent>
                        {suppliers.map(s => (
                          <SelectItem key={s.id} value={String(s.id)}>
                            {s.name} {s.balance ? `(الرصيد: ${Number(s.balance).toLocaleString()} ر.س)` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>المبلغ *</Label>
                      <Input
                        type="number"
                        value={newPayment.amount}
                        onChange={(e) => setNewPayment({...newPayment, amount: e.target.value})}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <Label>طريقة الدفع</Label>
                      <Select value={newPayment.paymentMethod} onValueChange={(v) => setNewPayment({...newPayment, paymentMethod: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">نقدي</SelectItem>
                          <SelectItem value="bank">تحويل بنكي</SelectItem>
                          <SelectItem value="check">شيك</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>رقم المرجع / الشيك</Label>
                    <Input
                      value={newPayment.reference}
                      onChange={(e) => setNewPayment({...newPayment, reference: e.target.value})}
                      placeholder="رقم الشيك أو رقم التحويل"
                    />
                  </div>
                  <div>
                    <Label>ملاحظات</Label>
                    <Textarea
                      value={newPayment.notes}
                      onChange={(e) => setNewPayment({...newPayment, notes: e.target.value})}
                      placeholder="ملاحظات إضافية..."
                      rows={2}
                    />
                  </div>
                  <Button onClick={handleSubmit} className="w-full" disabled={addMutation.isPending}>
                    {addMutation.isPending ? 'جاري الحفظ...' : 'حفظ السند'}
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
                placeholder="بحث برقم السند أو اسم المورد..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="text-center py-8 text-gray-500">جاري التحميل...</div>
          ) : safePayments.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Banknote className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p>لا توجد سندات صرف</p>
            </div>
          ) : (
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-right p-3 font-medium">رقم السند</th>
                    <th className="text-right p-3 font-medium">التاريخ</th>
                    <th className="text-right p-3 font-medium">المورد</th>
                    <th className="text-right p-3 font-medium">المبلغ</th>
                    <th className="text-right p-3 font-medium">طريقة الدفع</th>
                    <th className="text-right p-3 font-medium">المرجع</th>
                    <th className="text-center p-3 font-medium">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {safePayments.map((payment) => (
                    <tr key={payment.id} className="border-t hover:bg-gray-50">
                      <td className="p-3 font-medium">{payment.voucherNumber}</td>
                      <td className="p-3">{payment.paymentDate}</td>
                      <td className="p-3">{payment.supplierName}</td>
                      <td className="p-3 font-medium text-green-700">{payment.amount.toLocaleString()} ر.س</td>
                      <td className="p-3">{getPaymentMethodName(payment.paymentMethod)}</td>
                      <td className="p-3 text-gray-500">{payment.reference}</td>
                      <td className="p-3 text-center">
                        <div className="flex justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handlePrint(payment)}
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(payment.id)}
                            className="text-red-500 hover:text-red-700"
                          >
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
