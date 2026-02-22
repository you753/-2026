import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { useEffect } from "react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Separator } from "@/components/ui/separator";

const employeeFormSchema = z.object({
  name: z.string().min(1, "الاسم مطلوب"),
  email: z.string().email("البريد الإلكتروني غير صحيح").optional().or(z.literal("")),
  phone: z.string().optional(),
  position: z.string().optional(),
  department: z.string().optional(),
  salary: z.union([z.string(), z.number()]).transform(val => String(val)),
  hireDate: z.string().min(1, "تاريخ التوظيف مطلوب"),
  status: z.enum(["active", "inactive"]),
  address: z.string().optional(),
  nationalId: z.string().optional(),
  nationality: z.string().optional(),
  birthDate: z.string().optional(),
  maritalStatus: z.string().optional(),
  numberOfDependents: z.union([z.string(), z.number()]).optional().transform(val => val ? String(val) : ''),
  emergencyContact: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
  emergencyContact2: z.string().optional(),
  emergencyContact2Name: z.string().optional(),
  emergencyContact2Relation: z.string().optional(),
  previousAddress: z.string().optional(),
  previousExperience: z.string().optional(),
  qualifications: z.string().optional(),
  contractType: z.string().optional(),
  contractEndDate: z.string().optional(),
  bankName: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  iban: z.string().optional(),
  notes: z.string().optional(),
});

type EmployeeForm = z.infer<typeof employeeFormSchema>;

interface EmployeeFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingEmployee?: any;
  onSuccess?: () => void;
}

export default function EmployeeFormComponent({ 
  open, 
  onOpenChange, 
  editingEmployee, 
  onSuccess 
}: EmployeeFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const defaultValues = {
    name: '', email: '', phone: '', position: '', department: '', salary: '',
    hireDate: '', status: 'active' as const, address: '', nationalId: '', nationality: '',
    birthDate: '', maritalStatus: '', numberOfDependents: '',
    emergencyContact: '', emergencyContactName: '', emergencyContactRelation: '',
    emergencyContact2: '', emergencyContact2Name: '', emergencyContact2Relation: '',
    previousAddress: '', previousExperience: '', qualifications: '',
    contractType: '', contractEndDate: '',
    bankName: '', bankAccountNumber: '', iban: '', notes: '',
  };

  const form = useForm<EmployeeForm>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (editingEmployee) {
      form.reset({
        name: editingEmployee.name || '',
        email: editingEmployee.email || '',
        phone: editingEmployee.phone || '',
        position: editingEmployee.position || '',
        department: editingEmployee.department || '',
        salary: editingEmployee.salary || '',
        hireDate: editingEmployee.hireDate ? new Date(editingEmployee.hireDate).toISOString().split('T')[0] : '',
        status: editingEmployee.status || 'active',
        address: editingEmployee.address || '',
        nationalId: editingEmployee.nationalId || editingEmployee.national_id || '',
        nationality: editingEmployee.nationality || '',
        birthDate: editingEmployee.birthDate || editingEmployee.birth_date || '',
        maritalStatus: editingEmployee.maritalStatus || editingEmployee.marital_status || '',
        numberOfDependents: editingEmployee.numberOfDependents || editingEmployee.number_of_dependents || '',
        emergencyContact: editingEmployee.emergencyContact || editingEmployee.emergency_contact || '',
        emergencyContactName: editingEmployee.emergencyContactName || editingEmployee.emergency_contact_name || '',
        emergencyContactRelation: editingEmployee.emergencyContactRelation || editingEmployee.emergency_contact_relation || '',
        emergencyContact2: editingEmployee.emergencyContact2 || editingEmployee.emergency_contact_2 || '',
        emergencyContact2Name: editingEmployee.emergencyContact2Name || editingEmployee.emergency_contact_2_name || '',
        emergencyContact2Relation: editingEmployee.emergencyContact2Relation || editingEmployee.emergency_contact_2_relation || '',
        previousAddress: editingEmployee.previousAddress || editingEmployee.previous_address || '',
        previousExperience: editingEmployee.previousExperience || editingEmployee.previous_experience || '',
        qualifications: editingEmployee.qualifications || '',
        contractType: editingEmployee.contractType || editingEmployee.contract_type || '',
        contractEndDate: editingEmployee.contractEndDate || editingEmployee.contract_end_date || '',
        bankName: editingEmployee.bankName || editingEmployee.bank_name || '',
        bankAccountNumber: editingEmployee.bankAccountNumber || editingEmployee.bank_account_number || '',
        iban: editingEmployee.iban || '',
        notes: editingEmployee.notes || '',
      });
    } else {
      form.reset(defaultValues);
    }
  }, [editingEmployee, form]);

  const createEmployeeMutation = useMutation({
    mutationFn: async (data: EmployeeForm) => {
      return apiRequest({ method: 'POST', url: '/api/employees', body: data });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/employees'] });
      onOpenChange(false);
      form.reset();
      onSuccess?.();
      toast({ title: "نجح", description: "تم إضافة الموظف بنجاح" });
    },
    onError: () => {
      toast({ title: "خطأ", description: "فشل في إضافة الموظف", variant: "destructive" });
    },
  });

  const updateEmployeeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: EmployeeForm }) => {
      return apiRequest({ method: 'PUT', url: `/api/employees/${id}`, body: data });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/employees'] });
      onOpenChange(false);
      form.reset();
      onSuccess?.();
      toast({ title: "نجح", description: "تم تحديث الموظف بنجاح" });
    },
    onError: () => {
      toast({ title: "خطأ", description: "فشل في تحديث الموظف", variant: "destructive" });
    },
  });

  const onSubmit = (data: EmployeeForm) => {
    if (editingEmployee) {
      updateEmployeeMutation.mutate({ id: editingEmployee.id, data });
    } else {
      createEmployeeMutation.mutate(data);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editingEmployee ? "تعديل الموظف" : "إضافة موظف جديد"}
          </DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold mb-3">البيانات الأساسية</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>اسم الموظف *</FormLabel>
                    <FormControl><Input placeholder="الاسم الكامل" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="phone" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم الهاتف</FormLabel>
                    <FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>البريد الإلكتروني</FormLabel>
                    <FormControl><Input type="email" placeholder="example@company.com" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="nationalId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم الهوية / الإقامة</FormLabel>
                    <FormControl><Input placeholder="1xxxxxxxxx" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="nationality" render={({ field }) => (
                  <FormItem>
                    <FormLabel>الجنسية</FormLabel>
                    <FormControl><Input placeholder="سعودي، مصري، يمني..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="birthDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>تاريخ الميلاد</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="maritalStatus" render={({ field }) => (
                  <FormItem>
                    <FormLabel>الحالة الاجتماعية</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="اختر" /></SelectTrigger>
                      </FormControl>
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
                  <FormItem>
                    <FormLabel>عدد المعالين</FormLabel>
                    <FormControl><Input type="number" placeholder="0" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-3">بيانات العمل</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="position" render={({ field }) => (
                  <FormItem>
                    <FormLabel>المنصب</FormLabel>
                    <FormControl><Input placeholder="مدير، محاسب، عامل..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="department" render={({ field }) => (
                  <FormItem>
                    <FormLabel>القسم</FormLabel>
                    <FormControl><Input placeholder="المبيعات، المحاسبة..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="salary" render={({ field }) => (
                  <FormItem>
                    <FormLabel>الرصيد الافتتاحي</FormLabel>
                    <FormControl><Input type="number" placeholder="5000" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="hireDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>تاريخ التوظيف *</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="contractType" render={({ field }) => (
                  <FormItem>
                    <FormLabel>نوع العقد</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ''}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="اختر نوع العقد" /></SelectTrigger>
                      </FormControl>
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
                  <FormItem>
                    <FormLabel>تاريخ انتهاء العقد</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="status" render={({ field }) => (
                  <FormItem>
                    <FormLabel>الحالة</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="اختر حالة الموظف" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">نشط</SelectItem>
                        <SelectItem value="inactive">غير نشط</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-3">العنوان</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="address" render={({ field }) => (
                  <FormItem>
                    <FormLabel>العنوان الحالي</FormLabel>
                    <FormControl><Input placeholder="المدينة، الحي، الشارع" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="previousAddress" render={({ field }) => (
                  <FormItem>
                    <FormLabel>العنوان السابق</FormLabel>
                    <FormControl><Input placeholder="العنوان القديم" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-3">جهات الاتصال للطوارئ</h3>
              <p className="text-sm text-muted-foreground mb-3">أرقام الأقارب أو المعارف للتواصل في حالات الطوارئ</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <FormField control={form.control} name="emergencyContactName" render={({ field }) => (
                  <FormItem>
                    <FormLabel>اسم جهة الطوارئ 1</FormLabel>
                    <FormControl><Input placeholder="الاسم" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="emergencyContact" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم هاتف الطوارئ 1</FormLabel>
                    <FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="emergencyContactRelation" render={({ field }) => (
                  <FormItem>
                    <FormLabel>صلة القرابة</FormLabel>
                    <FormControl><Input placeholder="أب، أخ، زوجة..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField control={form.control} name="emergencyContact2Name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>اسم جهة الطوارئ 2</FormLabel>
                    <FormControl><Input placeholder="الاسم" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="emergencyContact2" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم هاتف الطوارئ 2</FormLabel>
                    <FormControl><Input placeholder="05xxxxxxxx" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="emergencyContact2Relation" render={({ field }) => (
                  <FormItem>
                    <FormLabel>صلة القرابة</FormLabel>
                    <FormControl><Input placeholder="صديق، جار..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-3">الخبرات والمؤهلات</h3>
              <div className="space-y-4">
                <FormField control={form.control} name="qualifications" render={({ field }) => (
                  <FormItem>
                    <FormLabel>المؤهلات العلمية</FormLabel>
                    <FormControl><Textarea placeholder="الشهادات والمؤهلات العلمية" rows={2} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="previousExperience" render={({ field }) => (
                  <FormItem>
                    <FormLabel>الخبرات السابقة</FormLabel>
                    <FormControl><Textarea placeholder="الوظائف والخبرات السابقة" rows={3} {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="text-lg font-semibold mb-3">البيانات البنكية</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField control={form.control} name="bankName" render={({ field }) => (
                  <FormItem>
                    <FormLabel>اسم البنك</FormLabel>
                    <FormControl><Input placeholder="البنك الأهلي، الراجحي..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="bankAccountNumber" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم الحساب</FormLabel>
                    <FormControl><Input placeholder="رقم الحساب البنكي" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="iban" render={({ field }) => (
                  <FormItem>
                    <FormLabel>رقم الآيبان</FormLabel>
                    <FormControl><Input placeholder="SA..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
            </div>

            <Separator />

            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel>ملاحظات</FormLabel>
                <FormControl><Textarea placeholder="أي ملاحظات إضافية حول الموظف" rows={2} {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
              <Button type="submit" disabled={createEmployeeMutation.isPending || updateEmployeeMutation.isPending}>
                {editingEmployee ? "تحديث" : "حفظ"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
