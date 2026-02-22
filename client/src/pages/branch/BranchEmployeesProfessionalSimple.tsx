import React from 'react';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Edit, Trash2, Users, UserCheck, UserX, DollarSign, Plus, Eye, User, Phone, Mail, MapPin, Calendar, Briefcase, Shield, Heart, Building2, GraduationCap, Landmark, Globe, FileText, Printer } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { apiRequest } from '@/lib/queryClient';
import { useNotification } from '@/hooks/useNotification';
import { usePagination } from '@/hooks/usePagination';
import { PaginationControls } from '@/components/branch/PaginationControls';

interface BranchEmployeesProfessionalProps {
  branchId: number;
}

// Form validation schema
const employeeSchema = z.object({
  name: z.string().min(2, 'الاسم يجب أن يكون على الأقل حرفين'),
  email: z.string().email('بريد إلكتروني غير صحيح').optional().or(z.literal('')),
  phone: z.string().min(1, 'رقم الهاتف مطلوب'),
  position: z.string().min(1, 'المنصب مطلوب'),
  department: z.string().min(1, 'القسم مطلوب'),
  baseSalary: z.string().min(1, 'الراتب مطلوب'),
  hireDate: z.string().optional(),
  address: z.string().optional(),
  previousAddress: z.string().optional(),
  homeCountryAddress: z.string().optional(),
  nationalId: z.string().optional(),
  nationality: z.string().optional(),
  birthDate: z.string().optional(),
  maritalStatus: z.string().optional(),
  numberOfDependents: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContact: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
  emergencyContact2Name: z.string().optional(),
  emergencyContact2: z.string().optional(),
  emergencyContact2Relation: z.string().optional(),
  homeCountryPhone: z.string().optional(),
  previousExperience: z.string().optional(),
  qualifications: z.string().optional(),
  contractType: z.string().optional(),
  contractEndDate: z.string().optional(),
  bankName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  iban: z.string().optional(),
  notes: z.string().optional(),
  status: z.enum(['active', 'inactive', 'on_leave'])
});

function ViewItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: any }) {
  return (
    <div className="flex items-center gap-3">
      {icon}
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-sm font-medium text-gray-900">{value || 'غير محدد'}</p>
      </div>
    </div>
  );
}

export default function BranchEmployeesProfessionalSimple({ branchId }: BranchEmployeesProfessionalProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<any>(null);
  
  const { success, error } = useNotification();
  const queryClient = useQueryClient();

  const emptyDefaults = {
    name: '', email: '', phone: '', position: '', department: '', baseSalary: '',
    hireDate: '', address: '', previousAddress: '', homeCountryAddress: '',
    nationalId: '', nationality: '', birthDate: '', maritalStatus: '', numberOfDependents: '',
    emergencyContactName: '', emergencyContact: '', emergencyContactRelation: '',
    emergencyContact2Name: '', emergencyContact2: '', emergencyContact2Relation: '',
    homeCountryPhone: '', previousExperience: '', qualifications: '',
    contractType: '', contractEndDate: '',
    bankName: '', bankAccountNumber: '', iban: '', notes: '',
    status: 'active' as const
  };

  const form = useForm<z.infer<typeof employeeSchema>>({
    resolver: zodResolver(employeeSchema),
    defaultValues: emptyDefaults
  });

  // Fetch employees data
  const { data: employees = [], isLoading } = useQuery({
    queryKey: [`/api/branches/${branchId}/employees`],
  });

  // Safe array handling
  const employeeList = Array.isArray(employees) ? employees : [];
  
  // Filter employees based on search
  const filteredEmployees = employeeList.filter((employee: any) =>
    employee.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    employee.position?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    employee.department?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    employee.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // تطبيق pagination
  const {
    currentPage,
    setCurrentPage,
    pageCount,
    paginatedData: paginatedEmployees,
    startIndex,
    endIndex
  } = usePagination({
    data: filteredEmployees,
    itemsPerPage: 10,
    resetTriggers: [searchTerm]
  });

  // Calculate statistics
  const totalEmployees = employeeList.length;
  const activeEmployees = employeeList.filter((e: any) => e.status === 'active').length;
  const inactiveEmployees = employeeList.filter((e: any) => e.status === 'inactive').length;
  const totalSalaries = employeeList.reduce((sum: number, e: any) => sum + parseFloat(e.baseSalary || e.salary || 0), 0);

  const cleanFormData = (data: z.infer<typeof employeeSchema>) => {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value === '' || value === undefined || value === null) continue;
      cleaned[key] = value;
    }
    if (data.baseSalary && data.baseSalary !== '') {
      const parsed = parseFloat(data.baseSalary);
      if (!isNaN(parsed)) {
        cleaned.salary = parsed;
        cleaned.baseSalary = parsed;
      }
    }
    if (data.numberOfDependents !== undefined && data.numberOfDependents !== '') {
      const parsed = parseInt(data.numberOfDependents);
      if (!isNaN(parsed)) {
        cleaned.numberOfDependents = parsed;
      }
    }
    return cleaned;
  };

  const addEmployeeMutation = useMutation({
    mutationFn: async (data: z.infer<typeof employeeSchema>) => {
      return apiRequest('POST', `/api/branches/${branchId}/employees`, cleanFormData(data));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/employees`] });
      success('تم إضافة الموظف بنجاح');
      form.reset();
      setShowForm(false);
      setEditingId(null);
    },
    onError: () => {
      error('فشل في إضافة الموظف');
    },
  });

  // Update employee - نسخة محسنة جديدة
  const updateEmployeeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: z.infer<typeof employeeSchema> }) => {
      console.log('بدء تحديث الموظف:', id, data);
      
      const response = await fetch(`/api/branches/${branchId}/employees/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanFormData(data))
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'فشل في التحديث');
      }
      
      const result = await response.json();
      console.log('نتيجة التحديث:', result);
      return result;
    },
    onSuccess: async () => {
      console.log('تم التحديث بنجاح، تحديث البيانات...');
      
      // إعادة تحميل البيانات فوراً
      await queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/employees`] });
      await queryClient.refetchQueries({ queryKey: [`/api/branches/${branchId}/employees`] });
      
      success('تم تحديث بيانات الموظف بنجاح ✅');
      form.reset();
      setShowForm(false);
      setEditingId(null);
    },
    onError: (err: any) => {
      console.error('خطأ في التحديث:', err);
      error('فشل في تحديث الموظف ❌');
    },
  });

  // Delete employee mutation
  const deleteEmployeeMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest('DELETE', `/api/branches/${branchId}/employees/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/employees`] });
      success('تم حذف الموظف بنجاح');
    },
    onError: () => {
      error('فشل في حذف الموظف');
    },
  });

  // Handlers
  const handleView = (employee: any) => {
    setViewingEmployee(employee);
    setShowViewDialog(true);
  };

  const handleEdit = (employee: any) => {
    setEditingId(employee.id);
    let formattedHireDate = '';
    if (employee.hireDate) {
      const date = new Date(employee.hireDate);
      formattedHireDate = date.toISOString().split('T')[0];
    }
    form.reset({
      name: employee.name || '',
      email: employee.email || '',
      phone: employee.phone || '',
      position: employee.position || '',
      department: employee.department || '',
      baseSalary: String(employee.baseSalary || employee.salary || ''),
      hireDate: formattedHireDate,
      address: employee.address || '',
      previousAddress: employee.previousAddress || employee.previous_address || '',
      homeCountryAddress: employee.homeCountryAddress || employee.home_country_address || '',
      nationalId: employee.nationalId || employee.national_id || '',
      nationality: employee.nationality || '',
      birthDate: employee.birthDate || employee.birth_date || '',
      maritalStatus: employee.maritalStatus || employee.marital_status || '',
      numberOfDependents: String(employee.numberOfDependents || employee.number_of_dependents || ''),
      emergencyContactName: employee.emergencyContactName || employee.emergency_contact_name || '',
      emergencyContact: employee.emergencyContact || employee.emergency_contact || '',
      emergencyContactRelation: employee.emergencyContactRelation || employee.emergency_contact_relation || '',
      emergencyContact2Name: employee.emergencyContact2Name || employee.emergency_contact_2_name || '',
      emergencyContact2: employee.emergencyContact2 || employee.emergency_contact_2 || '',
      emergencyContact2Relation: employee.emergencyContact2Relation || employee.emergency_contact_2_relation || '',
      homeCountryPhone: employee.homeCountryPhone || employee.home_country_phone || '',
      previousExperience: employee.previousExperience || employee.previous_experience || '',
      qualifications: employee.qualifications || '',
      contractType: employee.contractType || employee.contract_type || '',
      contractEndDate: employee.contractEndDate || employee.contract_end_date || '',
      bankName: employee.bankName || employee.bank_name || '',
      bankAccountNumber: employee.bankAccountNumber || employee.bank_account_number || '',
      iban: employee.iban || '',
      notes: employee.notes || '',
      status: employee.status || 'active'
    });
    setShowForm(true);
  };

  const handleAdd = () => {
    setEditingId(null);
    form.reset(emptyDefaults);
    setShowForm(true);
  };

  const handleDelete = (id: number) => {
    if (window.confirm('هل أنت متأكد من حذف هذا الموظف؟')) {
      deleteEmployeeMutation.mutate(id);
    }
  };

  const handlePrintEmployee = (emp: any) => {
    const v = (val: any) => val || '---';
    const statusMap: Record<string, string> = { active: 'نشط', inactive: 'غير نشط', on_leave: 'في إجازة' };
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>بيانات الموظف - ${emp.name}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Cairo','Segoe UI',Tahoma,sans-serif;padding:20px;color:#000;direction:rtl;font-size:13px}
.header{text-align:center;border-bottom:3px solid #000;padding-bottom:15px;margin-bottom:20px}
.header h1{font-size:20px;margin-bottom:5px}
.header h2{font-size:16px;font-weight:normal;color:#333}
.emp-name{text-align:center;font-size:18px;font-weight:bold;margin:15px 0;padding:10px;background:#f0f0f0;border:1px solid #ccc}
.section{margin-bottom:15px;border:1px solid #ccc}
.section-title{background:#333;color:#fff;padding:6px 12px;font-size:14px;font-weight:bold}
.section-body{padding:10px}
.row{display:flex;border-bottom:1px dotted #ddd;padding:4px 0}
.row:last-child{border-bottom:none}
.label{width:160px;font-weight:bold;color:#333;flex-shrink:0}
.value{flex:1}
.two-col{display:grid;grid-template-columns:1fr 1fr;gap:15px}
.footer{text-align:center;margin-top:20px;padding-top:10px;border-top:2px solid #000;font-size:11px;color:#666}
@media print{body{padding:10px}@page{margin:15mm}}
</style></head><body>
<div class="header">
<h1>بطاقة بيانات الموظف</h1>
<h2>Employee Information Card</h2>
</div>
<div class="emp-name">${emp.name} - ${v(emp.position)}</div>
<div class="two-col">
<div class="section">
<div class="section-title">المعلومات الشخصية</div>
<div class="section-body">
<div class="row"><span class="label">الاسم:</span><span class="value">${v(emp.name)}</span></div>
<div class="row"><span class="label">رقم الهاتف:</span><span class="value">${v(emp.phone)}</span></div>
<div class="row"><span class="label">البريد الإلكتروني:</span><span class="value">${v(emp.email)}</span></div>
<div class="row"><span class="label">رقم الهوية:</span><span class="value">${v(emp.nationalId || emp.national_id)}</span></div>
<div class="row"><span class="label">الجنسية:</span><span class="value">${v(emp.nationality)}</span></div>
<div class="row"><span class="label">تاريخ الميلاد:</span><span class="value">${v(emp.birthDate || emp.birth_date)}</span></div>
<div class="row"><span class="label">الحالة الاجتماعية:</span><span class="value">${v(emp.maritalStatus || emp.marital_status)}</span></div>
<div class="row"><span class="label">عدد المعالين:</span><span class="value">${v(emp.numberOfDependents || emp.number_of_dependents)}</span></div>
</div></div>
<div class="section">
<div class="section-title">بيانات العمل</div>
<div class="section-body">
<div class="row"><span class="label">المنصب:</span><span class="value">${v(emp.position)}</span></div>
<div class="row"><span class="label">القسم:</span><span class="value">${v(emp.department)}</span></div>
<div class="row"><span class="label">الراتب:</span><span class="value">${formatCurrency(parseFloat(emp.baseSalary || emp.salary || 0))}</span></div>
<div class="row"><span class="label">تاريخ التوظيف:</span><span class="value">${emp.hireDate ? new Date(emp.hireDate).toLocaleDateString('en-GB') : '---'}</span></div>
<div class="row"><span class="label">نوع العقد:</span><span class="value">${v(emp.contractType || emp.contract_type)}</span></div>
<div class="row"><span class="label">انتهاء العقد:</span><span class="value">${v(emp.contractEndDate || emp.contract_end_date)}</span></div>
<div class="row"><span class="label">الحالة:</span><span class="value">${statusMap[emp.status] || emp.status}</span></div>
</div></div>
</div>
<div class="two-col" style="margin-top:15px">
<div class="section">
<div class="section-title">العناوين</div>
<div class="section-body">
<div class="row"><span class="label">العنوان الحالي:</span><span class="value">${v(emp.address)}</span></div>
<div class="row"><span class="label">العنوان السابق:</span><span class="value">${v(emp.previousAddress || emp.previous_address)}</span></div>
<div class="row"><span class="label">عنوان البلد الأم:</span><span class="value">${v(emp.homeCountryAddress || emp.home_country_address)}</span></div>
</div></div>
<div class="section">
<div class="section-title">جهات الطوارئ</div>
<div class="section-body">
<div class="row"><span class="label">جهة الطوارئ 1:</span><span class="value">${v(emp.emergencyContactName || emp.emergency_contact_name)} - ${v(emp.emergencyContact || emp.emergency_contact)} (${v(emp.emergencyContactRelation || emp.emergency_contact_relation)})</span></div>
<div class="row"><span class="label">جهة الطوارئ 2:</span><span class="value">${v(emp.emergencyContact2Name || emp.emergency_contact_2_name)} - ${v(emp.emergencyContact2 || emp.emergency_contact_2)} (${v(emp.emergencyContact2Relation || emp.emergency_contact_2_relation)})</span></div>
<div class="row"><span class="label">هاتف البلد الأم:</span><span class="value">${v(emp.homeCountryPhone || emp.home_country_phone)}</span></div>
</div></div>
</div>
${(emp.qualifications || emp.previousExperience || emp.previous_experience) ? `
<div class="section" style="margin-top:15px">
<div class="section-title">المؤهلات والخبرات</div>
<div class="section-body">
${emp.qualifications ? `<div class="row"><span class="label">المؤهلات:</span><span class="value">${emp.qualifications}</span></div>` : ''}
${(emp.previousExperience || emp.previous_experience) ? `<div class="row"><span class="label">الخبرات السابقة:</span><span class="value">${emp.previousExperience || emp.previous_experience}</span></div>` : ''}
</div></div>` : ''}
${(emp.bankName || emp.bank_name || emp.iban) ? `
<div class="section" style="margin-top:15px">
<div class="section-title">البيانات البنكية</div>
<div class="section-body">
<div class="row"><span class="label">البنك:</span><span class="value">${v(emp.bankName || emp.bank_name)}</span></div>
<div class="row"><span class="label">رقم الحساب:</span><span class="value">${v(emp.bankAccountNumber || emp.bank_account_number)}</span></div>
<div class="row"><span class="label">الآيبان:</span><span class="value">${v(emp.iban)}</span></div>
</div></div>` : ''}
${emp.notes ? `<div class="section" style="margin-top:15px"><div class="section-title">ملاحظات</div><div class="section-body">${emp.notes}</div></div>` : ''}
<div class="footer">تم الطباعة بتاريخ: ${new Date().toLocaleDateString('en-GB')} - ${new Date().toLocaleTimeString('en-GB')}</div>
</body></html>`);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); }, 500);
  };

  // Form submission
  const onSubmit = (data: z.infer<typeof employeeSchema>) => {
    console.log('📝 إرسال النموذج:', { editingId, data });
    
    if (editingId) {
      console.log('🔄 وضع التحديث - تحديث الموظف رقم:', editingId);
      updateEmployeeMutation.mutate({ id: editingId, data });
    } else {
      console.log('➕ وضع الإضافة - إضافة موظف جديد');
      addEmployeeMutation.mutate(data);
    }
  };

  // Status badge helper
  const getStatusBadge = (status: string) => {
    const statusMap = {
      active: { label: 'نشط', className: 'bg-green-100 text-green-800' },
      inactive: { label: 'غير نشط', className: 'bg-red-100 text-red-800' },
      on_leave: { label: 'في إجازة', className: 'bg-yellow-100 text-yellow-800' }
    };
    
    const statusInfo = statusMap[status as keyof typeof statusMap] || statusMap.active;
    return (
      <Badge variant="secondary" className={statusInfo.className}>
        {statusInfo.label}
      </Badge>
    );
  };

  // Format currency
  const formatCurrency = (amount: number): string => {
    return amount.toLocaleString('en-US', {
      style: 'currency',
      currency: 'SAR',
      minimumFractionDigits: 2
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-lg">جاري التحميل...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">إدارة الموظفين - الفرع 117</h1>
          <p className="text-gray-600 mt-2">إدارة شاملة لبيانات الموظفين والرواتب</p>
        </div>
        <Button 
          onClick={handleAdd}
          className="bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-lg hover:shadow-xl transition-all duration-200 px-6 py-3"
          size="lg"
        >
          <Plus className="h-5 w-5 mr-2" />
          إضافة موظف جديد
        </Button>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الموظفين</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalEmployees}</div>
            <p className="text-xs text-muted-foreground">موظف</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الموظفون النشطون</CardTitle>
            <UserCheck className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{activeEmployees}</div>
            <p className="text-xs text-muted-foreground">موظف نشط</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">الموظفون غير النشطين</CardTitle>
            <UserX className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{inactiveEmployees}</div>
            <p className="text-xs text-muted-foreground">موظف غير نشط</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الرواتب</CardTitle>
            <DollarSign className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{formatCurrency(totalSalaries)}</div>
            <p className="text-xs text-muted-foreground">ريال سعودي</p>
          </CardContent>
        </Card>
      </div>

      {/* Search */}
      <Card>
        <CardHeader>
          <CardTitle>البحث والتصفية</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <Search className="absolute right-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="البحث في الموظفين..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pr-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Employees Table */}
      <Card>
        <CardHeader>
          <CardTitle>قائمة الموظفين</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className="text-right">المنصب</TableHead>
                  <TableHead className="text-right">القسم</TableHead>
                  <TableHead className="text-right">الهاتف</TableHead>
                  <TableHead className="text-right">الراتب</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">الإجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.length > 0 ? (
                  paginatedEmployees.map((employee: any) => (
                    <TableRow key={employee.id}>
                      <TableCell className="font-medium">{employee.name}</TableCell>
                      <TableCell>{employee.position}</TableCell>
                      <TableCell>{employee.department}</TableCell>
                      <TableCell>{employee.phone}</TableCell>
                      <TableCell>{formatCurrency(parseFloat(employee.baseSalary || employee.salary || 0))}</TableCell>
                      <TableCell>
                        {getStatusBadge(employee.status)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleView(employee)}
                            className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 border-blue-200 hover:border-blue-300"
                            title="معاينة الموظف"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(employee)}
                            className="text-green-600 hover:text-green-800 hover:bg-green-50 border-green-200 hover:border-green-300"
                            title="تعديل الموظف"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(employee.id)}
                            className="text-red-600 hover:text-red-800 hover:bg-red-50 border-red-200 hover:border-red-300"
                            title="حذف الموظف"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                      {searchTerm ? 'لا توجد نتائج للبحث' : 'لا توجد موظفين مسجلين'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {filteredEmployees.length > 0 && (
            <PaginationControls
              currentPage={currentPage}
              pageCount={pageCount}
              totalItems={filteredEmployees.length}
              startIndex={startIndex}
              endIndex={endIndex}
              onPageChange={setCurrentPage}
              itemName="موظف"
            />
          )}
        </CardContent>
      </Card>

      {/* Professional View Employee Dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <User className="h-5 w-5 text-blue-600" />
              تفاصيل الموظف
            </DialogTitle>
            <DialogDescription>
              معاينة شاملة لجميع بيانات الموظف ومعلوماته
            </DialogDescription>
          </DialogHeader>
          
          {viewingEmployee && (
            <div className="grid gap-6 py-4">
              <div className="flex items-center gap-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200">
                <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center text-white text-xl font-bold">
                  {viewingEmployee.name?.charAt(0) || 'M'}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-gray-900">{viewingEmployee.name}</h3>
                  <p className="text-blue-600 font-medium">{viewingEmployee.position}</p>
                  <p className="text-gray-600 text-sm">{viewingEmployee.department}</p>
                </div>
                <div className="text-left">{getStatusBadge(viewingEmployee.status)}</div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <User className="h-4 w-4 text-blue-600" />
                      المعلومات الشخصية
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ViewItem icon={<Phone className="h-4 w-4 text-gray-500" />} label="رقم الهاتف" value={viewingEmployee.phone} />
                    <ViewItem icon={<Mail className="h-4 w-4 text-gray-500" />} label="البريد الإلكتروني" value={viewingEmployee.email} />
                    <ViewItem icon={<FileText className="h-4 w-4 text-gray-500" />} label="رقم الهوية / الإقامة" value={viewingEmployee.nationalId || viewingEmployee.national_id} />
                    <ViewItem icon={<Globe className="h-4 w-4 text-gray-500" />} label="الجنسية" value={viewingEmployee.nationality} />
                    <ViewItem icon={<Calendar className="h-4 w-4 text-gray-500" />} label="تاريخ الميلاد" value={viewingEmployee.birthDate || viewingEmployee.birth_date} />
                    <ViewItem icon={<Heart className="h-4 w-4 text-gray-500" />} label="الحالة الاجتماعية" value={viewingEmployee.maritalStatus || viewingEmployee.marital_status} />
                    <ViewItem icon={<Users className="h-4 w-4 text-gray-500" />} label="عدد المعالين" value={viewingEmployee.numberOfDependents || viewingEmployee.number_of_dependents} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-blue-600" />
                      معلومات العمل
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ViewItem icon={<Briefcase className="h-4 w-4 text-gray-500" />} label="المنصب" value={viewingEmployee.position} />
                    <ViewItem icon={<Users className="h-4 w-4 text-gray-500" />} label="القسم" value={viewingEmployee.department} />
                    <div className="flex items-center gap-3">
                      <DollarSign className="h-4 w-4 text-gray-500" />
                      <div>
                        <p className="text-xs text-gray-500">الرصيد الافتتاحي</p>
                        <p className="text-sm font-bold text-green-600">{formatCurrency(parseFloat(viewingEmployee.baseSalary || viewingEmployee.salary || 0))}</p>
                      </div>
                    </div>
                    <ViewItem icon={<Calendar className="h-4 w-4 text-gray-500" />} label="تاريخ التوظيف" value={viewingEmployee.hireDate ? new Date(viewingEmployee.hireDate).toLocaleDateString('en-GB') : null} />
                    <ViewItem icon={<FileText className="h-4 w-4 text-gray-500" />} label="نوع العقد" value={viewingEmployee.contractType || viewingEmployee.contract_type} />
                    <ViewItem icon={<Calendar className="h-4 w-4 text-gray-500" />} label="تاريخ انتهاء العقد" value={viewingEmployee.contractEndDate || viewingEmployee.contract_end_date} />
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-blue-600" />
                      العناوين
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ViewItem icon={<MapPin className="h-4 w-4 text-gray-500" />} label="العنوان الحالي" value={viewingEmployee.address} />
                    <ViewItem icon={<MapPin className="h-4 w-4 text-gray-500" />} label="العنوان السابق" value={viewingEmployee.previousAddress || viewingEmployee.previous_address} />
                    <ViewItem icon={<Globe className="h-4 w-4 text-gray-500" />} label="عنوان البلد الأم" value={viewingEmployee.homeCountryAddress || viewingEmployee.home_country_address} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <Shield className="h-4 w-4 text-red-600" />
                      جهات الطوارئ
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ViewItem icon={<Phone className="h-4 w-4 text-gray-500" />} label="جهة الطوارئ 1" value={[viewingEmployee.emergencyContactName || viewingEmployee.emergency_contact_name, viewingEmployee.emergencyContact || viewingEmployee.emergency_contact, viewingEmployee.emergencyContactRelation || viewingEmployee.emergency_contact_relation].filter(Boolean).join(' - ') || null} />
                    <ViewItem icon={<Phone className="h-4 w-4 text-gray-500" />} label="جهة الطوارئ 2" value={[viewingEmployee.emergencyContact2Name || viewingEmployee.emergency_contact_2_name, viewingEmployee.emergencyContact2 || viewingEmployee.emergency_contact_2, viewingEmployee.emergencyContact2Relation || viewingEmployee.emergency_contact_2_relation].filter(Boolean).join(' - ') || null} />
                    <ViewItem icon={<Phone className="h-4 w-4 text-gray-500" />} label="رقم الهاتف في البلد الأم" value={viewingEmployee.homeCountryPhone || viewingEmployee.home_country_phone} />
                  </CardContent>
                </Card>
              </div>

              {(viewingEmployee.qualifications || viewingEmployee.previousExperience || viewingEmployee.previous_experience) && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <GraduationCap className="h-4 w-4 text-blue-600" />
                      الخبرات والمؤهلات
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {(viewingEmployee.qualifications) && <ViewItem icon={<GraduationCap className="h-4 w-4 text-gray-500" />} label="المؤهلات" value={viewingEmployee.qualifications} />}
                    {(viewingEmployee.previousExperience || viewingEmployee.previous_experience) && <ViewItem icon={<Briefcase className="h-4 w-4 text-gray-500" />} label="الخبرات السابقة" value={viewingEmployee.previousExperience || viewingEmployee.previous_experience} />}
                  </CardContent>
                </Card>
              )}

              {(viewingEmployee.bankName || viewingEmployee.bank_name || viewingEmployee.iban) && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-gray-900 flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-blue-600" />
                      البيانات البنكية
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <ViewItem icon={<Building2 className="h-4 w-4 text-gray-500" />} label="البنك" value={viewingEmployee.bankName || viewingEmployee.bank_name} />
                    <ViewItem icon={<FileText className="h-4 w-4 text-gray-500" />} label="رقم الحساب" value={viewingEmployee.bankAccountNumber || viewingEmployee.bank_account_number} />
                    <ViewItem icon={<FileText className="h-4 w-4 text-gray-500" />} label="الآيبان" value={viewingEmployee.iban} />
                  </CardContent>
                </Card>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t">
                <Button variant="outline" onClick={() => setShowViewDialog(false)} className="px-6">إغلاق</Button>
                <Button onClick={() => handlePrintEmployee(viewingEmployee)} className="bg-gray-700 hover:bg-gray-800 text-white px-6">
                  <Printer className="h-4 w-4 mr-2" />
                  طباعة
                </Button>
                <Button onClick={() => { setShowViewDialog(false); handleEdit(viewingEmployee); }} className="bg-green-600 hover:bg-green-700 text-white px-6">
                  <Edit className="h-4 w-4 mr-2" />
                  تعديل الموظف
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Employee Form Dialog */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <User className="h-5 w-5 text-blue-600" />
              {editingId ? 'تعديل الموظف' : 'إضافة موظف جديد'}
            </DialogTitle>
            <DialogDescription>
              {editingId ? `تحديث بيانات الموظف رقم ${editingId}` : 'إضافة موظف جديد إلى النظام'}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

              {/* القسم 1: البيانات الأساسية */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <User className="h-4 w-4 text-blue-600" />
                  البيانات الأساسية
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem><FormLabel>الاسم الكامل *</FormLabel><FormControl><Input placeholder="اسم الموظف" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="phone" render={({ field }) => (
                    <FormItem><FormLabel>رقم الهاتف *</FormLabel><FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="email" render={({ field }) => (
                    <FormItem><FormLabel>البريد الإلكتروني</FormLabel><FormControl><Input placeholder="employee@company.com" type="email" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="nationalId" render={({ field }) => (
                    <FormItem><FormLabel>رقم الهوية / الإقامة</FormLabel><FormControl><Input placeholder="1xxxxxxxxx" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="nationality" render={({ field }) => (
                    <FormItem><FormLabel>الجنسية</FormLabel><FormControl><Input placeholder="سعودي، مصري، يمني..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="birthDate" render={({ field }) => (
                    <FormItem><FormLabel>تاريخ الميلاد</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="maritalStatus" render={({ field }) => (
                    <FormItem>
                      <FormLabel>الحالة الاجتماعية</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || ''}>
                        <FormControl><SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="أعزب">أعزب</SelectItem>
                          <SelectItem value="متزوج">متزوج</SelectItem>
                          <SelectItem value="مطلق">مطلق</SelectItem>
                          <SelectItem value="أرمل">أرمل</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="numberOfDependents" render={({ field }) => (
                    <FormItem><FormLabel>عدد المعالين</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>

              <Separator />

              {/* القسم 2: بيانات العمل */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <Briefcase className="h-4 w-4 text-blue-600" />
                  بيانات العمل
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="position" render={({ field }) => (
                    <FormItem><FormLabel>المنصب *</FormLabel><FormControl><Input placeholder="مدير، محاسب، عامل..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="department" render={({ field }) => (
                    <FormItem><FormLabel>القسم *</FormLabel><FormControl><Input placeholder="المبيعات، المحاسبة..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="baseSalary" render={({ field }) => (
                    <FormItem><FormLabel>الرصيد الافتتاحي *</FormLabel><FormControl><Input placeholder="5000" type="number" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="hireDate" render={({ field }) => (
                    <FormItem><FormLabel>تاريخ التوظيف</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="contractType" render={({ field }) => (
                    <FormItem>
                      <FormLabel>نوع العقد</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || ''}>
                        <FormControl><SelectTrigger><SelectValue placeholder="اختر نوع العقد" /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="دائم">دائم</SelectItem>
                          <SelectItem value="مؤقت">مؤقت</SelectItem>
                          <SelectItem value="جزئي">دوام جزئي</SelectItem>
                          <SelectItem value="تجربة">فترة تجربة</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="contractEndDate" render={({ field }) => (
                    <FormItem><FormLabel>تاريخ انتهاء العقد</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="status" render={({ field }) => (
                    <FormItem>
                      <FormLabel>الحالة</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="اختر الحالة" /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="active">نشط</SelectItem>
                          <SelectItem value="inactive">غير نشط</SelectItem>
                          <SelectItem value="on_leave">في إجازة</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                </div>
              </div>

              <Separator />

              {/* القسم 3: العناوين */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  العنوان ومكان الإقامة
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField control={form.control} name="address" render={({ field }) => (
                    <FormItem><FormLabel>العنوان الحالي</FormLabel><FormControl><Input placeholder="المدينة، الحي، الشارع" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="previousAddress" render={({ field }) => (
                    <FormItem><FormLabel>العنوان السابق</FormLabel><FormControl><Input placeholder="العنوان القديم" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="homeCountryAddress" render={({ field }) => (
                    <FormItem className="md:col-span-2"><FormLabel>عنوان البلد الأم</FormLabel><FormControl><Input placeholder="عنوان الموظف في بلده الأصلي" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>

              <Separator />

              {/* القسم 4: أرقام الطوارئ */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <Shield className="h-4 w-4 text-red-600" />
                  جهات الاتصال للطوارئ
                </h3>
                <p className="text-sm text-gray-500 mb-3">أرقام الأقارب أو المعارف للتواصل في حالات الطوارئ</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <FormField control={form.control} name="emergencyContactName" render={({ field }) => (
                    <FormItem><FormLabel>اسم جهة الطوارئ 1</FormLabel><FormControl><Input placeholder="الاسم" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="emergencyContact" render={({ field }) => (
                    <FormItem><FormLabel>رقم هاتف الطوارئ 1</FormLabel><FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="emergencyContactRelation" render={({ field }) => (
                    <FormItem><FormLabel>صلة القرابة</FormLabel><FormControl><Input placeholder="أب، أخ، زوجة..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <FormField control={form.control} name="emergencyContact2Name" render={({ field }) => (
                    <FormItem><FormLabel>اسم جهة الطوارئ 2</FormLabel><FormControl><Input placeholder="الاسم" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="emergencyContact2" render={({ field }) => (
                    <FormItem><FormLabel>رقم هاتف الطوارئ 2</FormLabel><FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="emergencyContact2Relation" render={({ field }) => (
                    <FormItem><FormLabel>صلة القرابة</FormLabel><FormControl><Input placeholder="صديق، جار..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
                <FormField control={form.control} name="homeCountryPhone" render={({ field }) => (
                  <FormItem><FormLabel>رقم الهاتف في البلد الأم</FormLabel><FormControl><Input placeholder="رقم التواصل في بلدك" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>

              <Separator />

              {/* القسم 5: الخبرات والمؤهلات */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <GraduationCap className="h-4 w-4 text-blue-600" />
                  الخبرات والمؤهلات
                </h3>
                <div className="space-y-4">
                  <FormField control={form.control} name="qualifications" render={({ field }) => (
                    <FormItem><FormLabel>المؤهلات العلمية</FormLabel><FormControl><Textarea placeholder="الشهادات والمؤهلات العلمية" rows={2} {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="previousExperience" render={({ field }) => (
                    <FormItem><FormLabel>الخبرات السابقة</FormLabel><FormControl><Textarea placeholder="الوظائف والخبرات السابقة" rows={3} {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>

              <Separator />

              {/* القسم 6: البيانات البنكية */}
              <div>
                <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2 mb-3">
                  <Landmark className="h-4 w-4 text-blue-600" />
                  البيانات البنكية
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField control={form.control} name="bankName" render={({ field }) => (
                    <FormItem><FormLabel>اسم البنك</FormLabel><FormControl><Input placeholder="البنك الأهلي، الراجحي..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="bankAccountNumber" render={({ field }) => (
                    <FormItem><FormLabel>رقم الحساب</FormLabel><FormControl><Input placeholder="رقم الحساب البنكي" {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="iban" render={({ field }) => (
                    <FormItem><FormLabel>رقم الآيبان</FormLabel><FormControl><Input placeholder="SA..." {...field} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </div>

              <Separator />

              {/* ملاحظات */}
              <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem><FormLabel>ملاحظات</FormLabel><FormControl><Textarea placeholder="أي ملاحظات إضافية حول الموظف" rows={2} {...field} /></FormControl><FormMessage /></FormItem>
              )} />

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="px-6">إلغاء</Button>
                <Button type="submit" disabled={addEmployeeMutation.isPending || updateEmployeeMutation.isPending} className="bg-blue-600 hover:bg-blue-700 text-white px-6">
                  {addEmployeeMutation.isPending || updateEmployeeMutation.isPending ? 'جاري الحفظ...' : editingId ? 'تحديث الموظف' : 'إضافة الموظف'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}