import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import ProtectedSection from '@/components/ProtectedSection';
import {
  Users,
  UserPlus,
  Search,
  Edit,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Briefcase,
  Clock,
  UserCheck,
  Filter,
  Loader2,
  Key,
  User,
  Plus
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiRequest } from '@/lib/queryClient';

interface BranchEmployeesProps {
  branchId: number;
}

interface Employee {
  id: number;
  name: string;
  email?: string;
  phone?: string;
  position?: string;
  department?: string;
  salary?: number;
  hireDate?: string;
  address?: string;
  previousAddress?: string;
  nationalId?: string;
  nationality?: string;
  birthDate?: string;
  maritalStatus?: string;
  numberOfDependents?: number;
  emergencyContact?: string;
  emergencyContactName?: string;
  emergencyContactRelation?: string;
  emergencyContact2?: string;
  emergencyContact2Name?: string;
  emergencyContact2Relation?: string;
  previousExperience?: string;
  qualifications?: string;
  contractType?: string;
  contractEndDate?: string;
  bankName?: string;
  bankAccountNumber?: string;
  iban?: string;
  notes?: string;
  status?: string;
  branchId?: number;
}

export default function BranchEmployees({ branchId }: BranchEmployeesProps) {
  if (!branchId) return null;
  
  return (
    <ProtectedSection branchId={branchId} section="employees">
      <BranchEmployeesContent branchId={branchId} />
    </ProtectedSection>
  );
}

function BranchEmployeesContent({ branchId }: { branchId: number }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const branchCode = localStorage.getItem('branchCode');
  const [activeTab, setActiveTab] = useState('employees');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('الكل');
  const [selectedStatus, setSelectedStatus] = useState('الكل');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    position: '',
    department: '',
    salary: '',
    hireDate: '',
    address: '',
    previousAddress: '',
    nationalId: '',
    nationality: '',
    birthDate: '',
    maritalStatus: '',
    numberOfDependents: '',
    emergencyContact: '',
    emergencyContactName: '',
    emergencyContactRelation: '',
    emergencyContact2: '',
    emergencyContact2Name: '',
    emergencyContact2Relation: '',
    previousExperience: '',
    qualifications: '',
    contractType: '',
    contractEndDate: '',
    bankName: '',
    bankAccountNumber: '',
    iban: '',
    notes: '',
    status: 'نشط'
  });

  // حالة منشئي الفواتير
  const [showAddCreatorDialog, setShowAddCreatorDialog] = useState(false);
  const [showEditCreatorDialog, setShowEditCreatorDialog] = useState(false);
  const [editingCreator, setEditingCreator] = useState<any>(null);
  const [creatorFormData, setCreatorFormData] = useState({ name: '', pin: '' });

  // جلب منشئي الفواتير
  const { data: invoiceCreators = [], isLoading: creatorsLoading } = useQuery({
    queryKey: ['/api/branch-invoice-creators', branchId],
    queryFn: async () => {
      const res = await fetch(`/api/branch-invoice-creators?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) throw new Error('فشل في جلب البيانات');
      return res.json();
    },
    enabled: !!branchId
  });

  // إضافة منشئ فاتورة
  const addCreatorMutation = useMutation({
    mutationFn: async (data: { name: string; pin: string }) => {
      return apiRequest('POST', '/api/branch-invoice-creators', { branchId, branchCode, name: data.name, pin: data.pin });
    },
    onSuccess: () => {
      toast({ title: '✅ تم إضافة المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
      setShowAddCreatorDialog(false);
      setCreatorFormData({ name: '', pin: '' });
    },
    onError: (error: any) => {
      toast({ title: error.message || 'خطأ في إضافة المستخدم', variant: 'destructive' });
    }
  });

  // تعديل منشئ فاتورة
  const updateCreatorMutation = useMutation({
    mutationFn: async (data: { id: number; name: string; pin: string }) => {
      return apiRequest('PUT', `/api/branch-invoice-creators/${data.id}`, { branchId, branchCode, name: data.name, pin: data.pin });
    },
    onSuccess: () => {
      toast({ title: '✅ تم تعديل المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
      setShowEditCreatorDialog(false);
      setEditingCreator(null);
    },
    onError: (error: any) => {
      toast({ title: error.message || 'خطأ في تعديل المستخدم', variant: 'destructive' });
    }
  });

  // حذف منشئ فاتورة
  const deleteCreatorMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest('DELETE', `/api/branch-invoice-creators/${id}?branchId=${branchId}&branchCode=${branchCode}`);
    },
    onSuccess: () => {
      toast({ title: '✅ تم حذف المستخدم بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/branch-invoice-creators', branchId] });
    },
    onError: () => {
      toast({ title: 'خطأ في حذف المستخدم', variant: 'destructive' });
    }
  });

  // جلب الموظفين من قاعدة البيانات
  const { data: employees = [], isLoading, error } = useQuery<Employee[]>({
    queryKey: ['/api/branches', branchId, 'employees'],
    queryFn: async () => {
      const response = await fetch(`/api/branches/${branchId}/employees`);
      if (!response.ok) {
        throw new Error('فشل في تحميل الموظفين');
      }
      return response.json();
    },
    enabled: !!branchId,
  });

  // إضافة موظف جديد
  const addEmployeeMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch(`/api/branches/${branchId}/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!response.ok) {
        throw new Error('فشل في إضافة الموظف');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/branches', branchId, 'employees'] });
      toast({ title: 'تم إضافة الموظف بنجاح' });
      setIsDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  });

  // تحديث موظف
  const updateEmployeeMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch(`/api/employees/${data.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!response.ok) {
        throw new Error('فشل في تحديث الموظف');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/branches', branchId, 'employees'] });
      toast({ title: 'تم تحديث الموظف بنجاح' });
      setIsEditDialogOpen(false);
      setEditingEmployee(null);
    },
    onError: (error: any) => {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  });

  // حذف موظف
  const deleteEmployeeMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/employees/${id}`, {
        method: 'DELETE'
      });
      if (!response.ok) {
        throw new Error('فشل في حذف الموظف');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/branches', branchId, 'employees'] });
      toast({ title: 'تم حذف الموظف بنجاح' });
    },
    onError: (error: any) => {
      toast({ title: 'خطأ', description: error.message, variant: 'destructive' });
    }
  });

  const resetForm = () => {
    setFormData({
      name: '',
      email: '',
      phone: '',
      position: '',
      department: '',
      salary: '',
      hireDate: '',
      address: '',
      previousAddress: '',
      nationalId: '',
      nationality: '',
      birthDate: '',
      maritalStatus: '',
      numberOfDependents: '',
      emergencyContact: '',
      emergencyContactName: '',
      emergencyContactRelation: '',
      emergencyContact2: '',
      emergencyContact2Name: '',
      emergencyContact2Relation: '',
      previousExperience: '',
      qualifications: '',
      contractType: '',
      contractEndDate: '',
      bankName: '',
      bankAccountNumber: '',
      iban: '',
      notes: '',
      status: 'نشط'
    });
  };

  const departments = ['الكل', 'المبيعات', 'المحاسبة', 'المخازن', 'الإدارة', 'النقل'];
  const statuses = ['الكل', 'نشط', 'إجازة', 'متوقف'];

  // حساب الإحصائيات
  const stats = {
    totalEmployees: employees.length,
    activeEmployees: employees.filter(emp => emp.status === 'نشط').length,
    onLeave: employees.filter(emp => emp.status === 'إجازة').length,
    suspended: employees.filter(emp => emp.status === 'متوقف').length,
    totalSalaries: employees.reduce((sum, emp) => sum + (emp.salary || 0), 0),
    averageSalary: employees.length > 0 ? employees.reduce((sum, emp) => sum + (emp.salary || 0), 0) / employees.length : 0
  };

  // تصفية الموظفين
  const filteredEmployees = employees.filter(employee => {
    const matchesSearch = (employee.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (employee.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (employee.phone || '').includes(searchTerm);
    const matchesDepartment = selectedDepartment === 'الكل' || employee.department === selectedDepartment;
    const matchesStatus = selectedStatus === 'الكل' || employee.status === selectedStatus;
    return matchesSearch && matchesDepartment && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { className: string; text: string }> = {
      'نشط': { className: 'bg-green-100 text-green-800 border-green-200', text: 'نشط' },
      'إجازة': { className: 'bg-yellow-100 text-yellow-800 border-yellow-200', text: 'إجازة' },
      'متوقف': { className: 'bg-red-100 text-red-800 border-red-200', text: 'متوقف' }
    };
    
    const config = statusConfig[status] || statusConfig['نشط'];
    return <Badge className={config.className}>{config.text}</Badge>;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) {
      toast({ title: 'خطأ', description: 'يرجى إدخال اسم الموظف', variant: 'destructive' });
      return;
    }
    addEmployeeMutation.mutate({
      ...formData,
      salary: parseFloat(formData.salary) || 0,
      branchId
    });
  };

  const handleEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;
    updateEmployeeMutation.mutate(editingEmployee);
  };

  const handleDelete = (employeeId: number) => {
    if (confirm('هل أنت متأكد من حذف هذا الموظف؟')) {
      deleteEmployeeMutation.mutate(employeeId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <span className="mr-2">جاري تحميل بيانات الموظفين...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64 text-red-600">
        <p>حدث خطأ في تحميل البيانات</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" dir="rtl">
      {/* العنوان والأزرار */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">إدارة الموظفين</h1>
          <p className="text-gray-600 mt-1">الفرع {branchId}</p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2 bg-blue-600 hover:bg-blue-700" data-testid="button-add-employee">
              <UserPlus className="h-4 w-4" />
              إضافة موظف جديد
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>إضافة موظف جديد</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold mb-3">البيانات الأساسية</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="name">الاسم الكامل *</Label>
                    <Input id="name" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} required data-testid="input-employee-name" />
                  </div>
                  <div>
                    <Label htmlFor="phone">رقم الهاتف</Label>
                    <Input id="phone" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} data-testid="input-employee-phone" />
                  </div>
                  <div>
                    <Label htmlFor="email">البريد الإلكتروني</Label>
                    <Input id="email" type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} data-testid="input-employee-email" />
                  </div>
                  <div>
                    <Label htmlFor="nationalId">رقم الهوية / الإقامة</Label>
                    <Input id="nationalId" value={formData.nationalId} onChange={(e) => setFormData({...formData, nationalId: e.target.value})} placeholder="1xxxxxxxxx" />
                  </div>
                  <div>
                    <Label htmlFor="nationality">الجنسية</Label>
                    <Input id="nationality" value={formData.nationality} onChange={(e) => setFormData({...formData, nationality: e.target.value})} placeholder="سعودي، مصري، يمني..." />
                  </div>
                  <div>
                    <Label htmlFor="birthDate">تاريخ الميلاد</Label>
                    <Input id="birthDate" type="date" value={formData.birthDate} onChange={(e) => setFormData({...formData, birthDate: e.target.value})} />
                  </div>
                  <div>
                    <Label htmlFor="maritalStatus">الحالة الاجتماعية</Label>
                    <Select value={formData.maritalStatus} onValueChange={(value) => setFormData({...formData, maritalStatus: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="أعزب">أعزب</SelectItem>
                        <SelectItem value="متزوج">متزوج</SelectItem>
                        <SelectItem value="مطلق">مطلق</SelectItem>
                        <SelectItem value="أرمل">أرمل</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="numberOfDependents">عدد المعالين</Label>
                    <Input id="numberOfDependents" type="number" value={formData.numberOfDependents} onChange={(e) => setFormData({...formData, numberOfDependents: e.target.value})} placeholder="0" />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">بيانات العمل</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="position">المنصب</Label>
                    <Input id="position" value={formData.position} onChange={(e) => setFormData({...formData, position: e.target.value})} data-testid="input-employee-position" />
                  </div>
                  <div>
                    <Label htmlFor="department">القسم</Label>
                    <Select value={formData.department} onValueChange={(value) => setFormData({...formData, department: value})}>
                      <SelectTrigger data-testid="select-employee-department"><SelectValue placeholder="اختر القسم" /></SelectTrigger>
                      <SelectContent>
                        {departments.slice(1).map((dept) => (
                          <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="salary">الراتب</Label>
                    <Input id="salary" type="number" value={formData.salary} onChange={(e) => setFormData({...formData, salary: e.target.value})} data-testid="input-employee-salary" />
                  </div>
                  <div>
                    <Label htmlFor="hireDate">تاريخ التوظيف</Label>
                    <Input id="hireDate" type="date" value={formData.hireDate} onChange={(e) => setFormData({...formData, hireDate: e.target.value})} data-testid="input-employee-hiredate" />
                  </div>
                  <div>
                    <Label htmlFor="contractType">نوع العقد</Label>
                    <Select value={formData.contractType} onValueChange={(value) => setFormData({...formData, contractType: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر نوع العقد" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="دائم">دائم</SelectItem>
                        <SelectItem value="مؤقت">مؤقت</SelectItem>
                        <SelectItem value="جزئي">دوام جزئي</SelectItem>
                        <SelectItem value="تجربة">فترة تجربة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="contractEndDate">تاريخ انتهاء العقد</Label>
                    <Input id="contractEndDate" type="date" value={formData.contractEndDate} onChange={(e) => setFormData({...formData, contractEndDate: e.target.value})} />
                  </div>
                  <div>
                    <Label htmlFor="status">الحالة</Label>
                    <Select value={formData.status} onValueChange={(value) => setFormData({...formData, status: value})}>
                      <SelectTrigger data-testid="select-employee-status"><SelectValue placeholder="اختر الحالة" /></SelectTrigger>
                      <SelectContent>
                        {statuses.slice(1).map((status) => (
                          <SelectItem key={status} value={status}>{status}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">العنوان</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="address">العنوان الحالي</Label>
                    <Input id="address" value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} data-testid="input-employee-address" placeholder="المدينة، الحي، الشارع" />
                  </div>
                  <div>
                    <Label htmlFor="previousAddress">العنوان السابق</Label>
                    <Input id="previousAddress" value={formData.previousAddress} onChange={(e) => setFormData({...formData, previousAddress: e.target.value})} placeholder="العنوان القديم" />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">جهات الاتصال للطوارئ</h3>
                <p className="text-sm text-gray-500 mb-3">أرقام الأقارب أو المعارف للتواصل في حالات الطوارئ</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <div>
                    <Label>اسم جهة الطوارئ 1</Label>
                    <Input value={formData.emergencyContactName} onChange={(e) => setFormData({...formData, emergencyContactName: e.target.value})} placeholder="الاسم" />
                  </div>
                  <div>
                    <Label>رقم هاتف الطوارئ 1</Label>
                    <Input value={formData.emergencyContact} onChange={(e) => setFormData({...formData, emergencyContact: e.target.value})} placeholder="05xxxxxxxx" />
                  </div>
                  <div>
                    <Label>صلة القرابة</Label>
                    <Input value={formData.emergencyContactRelation} onChange={(e) => setFormData({...formData, emergencyContactRelation: e.target.value})} placeholder="أب، أخ، زوجة..." />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>اسم جهة الطوارئ 2</Label>
                    <Input value={formData.emergencyContact2Name} onChange={(e) => setFormData({...formData, emergencyContact2Name: e.target.value})} placeholder="الاسم" />
                  </div>
                  <div>
                    <Label>رقم هاتف الطوارئ 2</Label>
                    <Input value={formData.emergencyContact2} onChange={(e) => setFormData({...formData, emergencyContact2: e.target.value})} placeholder="05xxxxxxxx" />
                  </div>
                  <div>
                    <Label>صلة القرابة</Label>
                    <Input value={formData.emergencyContact2Relation} onChange={(e) => setFormData({...formData, emergencyContact2Relation: e.target.value})} placeholder="صديق، جار..." />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">الخبرات والمؤهلات</h3>
                <div className="space-y-4">
                  <div>
                    <Label>المؤهلات العلمية</Label>
                    <Textarea value={formData.qualifications} onChange={(e) => setFormData({...formData, qualifications: e.target.value})} rows={2} placeholder="الشهادات والمؤهلات العلمية" />
                  </div>
                  <div>
                    <Label>الخبرات السابقة</Label>
                    <Textarea value={formData.previousExperience} onChange={(e) => setFormData({...formData, previousExperience: e.target.value})} rows={3} placeholder="الوظائف والخبرات السابقة" />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">البيانات البنكية</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>اسم البنك</Label>
                    <Input value={formData.bankName} onChange={(e) => setFormData({...formData, bankName: e.target.value})} placeholder="البنك الأهلي، الراجحي..." />
                  </div>
                  <div>
                    <Label>رقم الحساب</Label>
                    <Input value={formData.bankAccountNumber} onChange={(e) => setFormData({...formData, bankAccountNumber: e.target.value})} placeholder="رقم الحساب البنكي" />
                  </div>
                  <div>
                    <Label>رقم الآيبان</Label>
                    <Input value={formData.iban} onChange={(e) => setFormData({...formData, iban: e.target.value})} placeholder="SA..." />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <Label htmlFor="notes">ملاحظات</Label>
                <Textarea id="notes" value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} rows={2} data-testid="input-employee-notes" />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>إلغاء</Button>
                <Button type="submit" disabled={addEmployeeMutation.isPending} data-testid="button-save-employee">
                  {addEmployeeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                  حفظ
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* بطاقات الإحصائيات */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">إجمالي الموظفين</p>
                <p className="text-2xl font-bold text-blue-600">{stats.totalEmployees}</p>
              </div>
              <Users className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-green-500">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">موظفين نشطين</p>
                <p className="text-2xl font-bold text-green-600">{stats.activeEmployees}</p>
              </div>
              <UserCheck className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-yellow-500">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">في إجازة</p>
                <p className="text-2xl font-bold text-yellow-600">{stats.onLeave}</p>
              </div>
              <Clock className="h-8 w-8 text-yellow-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-purple-500">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">إجمالي الرواتب</p>
                <p className="text-2xl font-bold text-purple-600">{stats.totalSalaries.toLocaleString('en-US')} ريال</p>
              </div>
              <Briefcase className="h-8 w-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* شريط البحث والفلاتر */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="بحث بالاسم أو الهاتف أو البريد..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pr-10"
                  data-testid="input-search-employee"
                />
              </div>
            </div>
            <div className="flex gap-2 items-center">
              <Filter className="h-4 w-4 text-gray-500" />
              <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue placeholder="القسم" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue placeholder="الحالة" />
                </SelectTrigger>
                <SelectContent>
                  {statuses.map((status) => (
                    <SelectItem key={status} value={status}>{status}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* قائمة الموظفين */}
      {filteredEmployees.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Users className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 text-lg">
              {employees.length === 0 ? 'لا يوجد موظفين مسجلين' : 'لا توجد نتائج للبحث'}
            </p>
            {employees.length === 0 && (
              <Button className="mt-4" onClick={() => setIsDialogOpen(true)}>
                <UserPlus className="h-4 w-4 ml-2" />
                إضافة أول موظف
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEmployees.map((employee) => (
            <Card key={employee.id} className="hover:shadow-lg transition-shadow" data-testid={`card-employee-${employee.id}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center">
                      <span className="text-blue-600 font-bold text-lg">
                        {employee.name?.charAt(0) || '?'}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{employee.name}</h3>
                      <p className="text-sm text-gray-500">{employee.position || 'بدون منصب'}</p>
                    </div>
                  </div>
                  {getStatusBadge(employee.status || 'نشط')}
                </div>

                <div className="space-y-2 text-sm text-gray-600">
                  {employee.department && (
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-gray-400" />
                      <span>{employee.department}</span>
                    </div>
                  )}
                  {employee.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-gray-400" />
                      <span dir="ltr">{employee.phone}</span>
                    </div>
                  )}
                  {employee.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-gray-400" />
                      <span className="truncate">{employee.email}</span>
                    </div>
                  )}
                  {employee.salary && (
                    <div className="flex items-center gap-2 text-green-600 font-medium">
                      <span>الراتب: {employee.salary.toLocaleString('en-US')} ريال</span>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mt-4 pt-3 border-t">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => handleEdit(employee)}
                    data-testid={`button-edit-employee-${employee.id}`}
                  >
                    <Edit className="h-4 w-4 ml-1" />
                    تعديل
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDelete(employee.id)}
                    disabled={deleteEmployeeMutation.isPending}
                    data-testid={`button-delete-employee-${employee.id}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* نافذة تعديل الموظف */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>تعديل بيانات الموظف</DialogTitle>
          </DialogHeader>
          {editingEmployee && (
            <form onSubmit={handleSaveEdit} className="space-y-6">
              <div>
                <h3 className="text-lg font-semibold mb-3">البيانات الأساسية</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>الاسم الكامل *</Label>
                    <Input value={editingEmployee.name || ''} onChange={(e) => setEditingEmployee({...editingEmployee, name: e.target.value})} required />
                  </div>
                  <div>
                    <Label>رقم الهاتف</Label>
                    <Input value={editingEmployee.phone || ''} onChange={(e) => setEditingEmployee({...editingEmployee, phone: e.target.value})} />
                  </div>
                  <div>
                    <Label>البريد الإلكتروني</Label>
                    <Input type="email" value={editingEmployee.email || ''} onChange={(e) => setEditingEmployee({...editingEmployee, email: e.target.value})} />
                  </div>
                  <div>
                    <Label>رقم الهوية / الإقامة</Label>
                    <Input value={editingEmployee.nationalId || ''} onChange={(e) => setEditingEmployee({...editingEmployee, nationalId: e.target.value})} />
                  </div>
                  <div>
                    <Label>الجنسية</Label>
                    <Input value={editingEmployee.nationality || ''} onChange={(e) => setEditingEmployee({...editingEmployee, nationality: e.target.value})} />
                  </div>
                  <div>
                    <Label>تاريخ الميلاد</Label>
                    <Input type="date" value={editingEmployee.birthDate || ''} onChange={(e) => setEditingEmployee({...editingEmployee, birthDate: e.target.value})} />
                  </div>
                  <div>
                    <Label>الحالة الاجتماعية</Label>
                    <Select value={editingEmployee.maritalStatus || ''} onValueChange={(value) => setEditingEmployee({...editingEmployee, maritalStatus: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="أعزب">أعزب</SelectItem>
                        <SelectItem value="متزوج">متزوج</SelectItem>
                        <SelectItem value="مطلق">مطلق</SelectItem>
                        <SelectItem value="أرمل">أرمل</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>عدد المعالين</Label>
                    <Input type="number" value={editingEmployee.numberOfDependents || ''} onChange={(e) => setEditingEmployee({...editingEmployee, numberOfDependents: parseInt(e.target.value) || 0})} />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">بيانات العمل</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>المنصب</Label>
                    <Input value={editingEmployee.position || ''} onChange={(e) => setEditingEmployee({...editingEmployee, position: e.target.value})} />
                  </div>
                  <div>
                    <Label>القسم</Label>
                    <Select value={editingEmployee.department || ''} onValueChange={(value) => setEditingEmployee({...editingEmployee, department: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر القسم" /></SelectTrigger>
                      <SelectContent>
                        {departments.slice(1).map((dept) => (
                          <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>الراتب</Label>
                    <Input type="number" value={editingEmployee.salary || ''} onChange={(e) => setEditingEmployee({...editingEmployee, salary: parseFloat(e.target.value) || 0})} />
                  </div>
                  <div>
                    <Label>نوع العقد</Label>
                    <Select value={editingEmployee.contractType || ''} onValueChange={(value) => setEditingEmployee({...editingEmployee, contractType: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر نوع العقد" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="دائم">دائم</SelectItem>
                        <SelectItem value="مؤقت">مؤقت</SelectItem>
                        <SelectItem value="جزئي">دوام جزئي</SelectItem>
                        <SelectItem value="تجربة">فترة تجربة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>تاريخ انتهاء العقد</Label>
                    <Input type="date" value={editingEmployee.contractEndDate || ''} onChange={(e) => setEditingEmployee({...editingEmployee, contractEndDate: e.target.value})} />
                  </div>
                  <div>
                    <Label>الحالة</Label>
                    <Select value={editingEmployee.status || 'نشط'} onValueChange={(value) => setEditingEmployee({...editingEmployee, status: value})}>
                      <SelectTrigger><SelectValue placeholder="اختر الحالة" /></SelectTrigger>
                      <SelectContent>
                        {statuses.slice(1).map((status) => (
                          <SelectItem key={status} value={status}>{status}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">العنوان</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>العنوان الحالي</Label>
                    <Input value={editingEmployee.address || ''} onChange={(e) => setEditingEmployee({...editingEmployee, address: e.target.value})} />
                  </div>
                  <div>
                    <Label>العنوان السابق</Label>
                    <Input value={editingEmployee.previousAddress || ''} onChange={(e) => setEditingEmployee({...editingEmployee, previousAddress: e.target.value})} />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">جهات الاتصال للطوارئ</h3>
                <p className="text-sm text-gray-500 mb-3">أرقام الأقارب أو المعارف للتواصل في حالات الطوارئ</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <div>
                    <Label>اسم جهة الطوارئ 1</Label>
                    <Input value={editingEmployee.emergencyContactName || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContactName: e.target.value})} />
                  </div>
                  <div>
                    <Label>رقم هاتف الطوارئ 1</Label>
                    <Input value={editingEmployee.emergencyContact || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContact: e.target.value})} />
                  </div>
                  <div>
                    <Label>صلة القرابة</Label>
                    <Input value={editingEmployee.emergencyContactRelation || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContactRelation: e.target.value})} />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>اسم جهة الطوارئ 2</Label>
                    <Input value={editingEmployee.emergencyContact2Name || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContact2Name: e.target.value})} />
                  </div>
                  <div>
                    <Label>رقم هاتف الطوارئ 2</Label>
                    <Input value={editingEmployee.emergencyContact2 || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContact2: e.target.value})} />
                  </div>
                  <div>
                    <Label>صلة القرابة</Label>
                    <Input value={editingEmployee.emergencyContact2Relation || ''} onChange={(e) => setEditingEmployee({...editingEmployee, emergencyContact2Relation: e.target.value})} />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">الخبرات والمؤهلات</h3>
                <div className="space-y-4">
                  <div>
                    <Label>المؤهلات العلمية</Label>
                    <Textarea value={editingEmployee.qualifications || ''} onChange={(e) => setEditingEmployee({...editingEmployee, qualifications: e.target.value})} rows={2} />
                  </div>
                  <div>
                    <Label>الخبرات السابقة</Label>
                    <Textarea value={editingEmployee.previousExperience || ''} onChange={(e) => setEditingEmployee({...editingEmployee, previousExperience: e.target.value})} rows={3} />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <h3 className="text-lg font-semibold mb-3">البيانات البنكية</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>اسم البنك</Label>
                    <Input value={editingEmployee.bankName || ''} onChange={(e) => setEditingEmployee({...editingEmployee, bankName: e.target.value})} />
                  </div>
                  <div>
                    <Label>رقم الحساب</Label>
                    <Input value={editingEmployee.bankAccountNumber || ''} onChange={(e) => setEditingEmployee({...editingEmployee, bankAccountNumber: e.target.value})} />
                  </div>
                  <div>
                    <Label>رقم الآيبان</Label>
                    <Input value={editingEmployee.iban || ''} onChange={(e) => setEditingEmployee({...editingEmployee, iban: e.target.value})} />
                  </div>
                </div>
              </div>

              <hr className="border-gray-200" />

              <div>
                <Label>ملاحظات</Label>
                <Textarea value={editingEmployee.notes || ''} onChange={(e) => setEditingEmployee({...editingEmployee, notes: e.target.value})} rows={2} />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>إلغاء</Button>
                <Button type="submit" disabled={updateEmployeeMutation.isPending}>
                  {updateEmployeeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                  حفظ التعديلات
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
