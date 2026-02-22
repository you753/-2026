import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { queryClient, apiRequest } from '@/lib/queryClient';
import { 
  Settings, ShoppingCart, Package, Warehouse, Users, Truck, UsersRound, DollarSign
} from 'lucide-react';

interface BranchPermissionsProps {
  branchId?: number;
}

interface BranchPermission {
  id: number;
  branch_id: number;
  section_id: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

const SECTIONS = [
  { id: 'products', label: 'الأصناف', icon: Package },
  { id: 'sales', label: 'المبيعات', icon: ShoppingCart },
  { id: 'purchases', label: 'المشتريات', icon: Truck },
  { id: 'inventory', label: 'المخزون', icon: Warehouse },
  { id: 'clients', label: 'العملاء', icon: Users },
  { id: 'suppliers', label: 'الموردين', icon: Truck },
  { id: 'employees', label: 'الموظفين', icon: UsersRound },
  { id: 'expenses', label: 'المصروفات اليومية', icon: DollarSign },
];

export default function BranchPermissions({ branchId }: BranchPermissionsProps) {
  const { toast } = useToast();
  
  if (!branchId) {
    return (
      <div className="flex items-center justify-center h-96" dir="rtl">
        <div className="text-lg text-red-500">خطأ: لم يتم تحديد الفرع</div>
      </div>
    );
  }

  const { data: permissions = [], isLoading } = useQuery<BranchPermission[]>({
    queryKey: [`/api/branches/${branchId}/permissions`],
  });

  const { data: branch } = useQuery<any>({
    queryKey: [`/api/branches/${branchId}`],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ section, is_enabled }: { section: string; is_enabled: boolean }) => {
      return apiRequest('PUT', `/api/branches/${branchId}/permissions/${section}`, { is_enabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/branches/${branchId}/permissions`] });
      toast({ title: 'تم تحديث الصلاحيات بنجاح' });
    },
    onError: (error: any) => {
      toast({
        variant: 'destructive',
        title: 'خطأ في تحديث الصلاحيات',
        description: error.message || 'حدث خطأ',
      });
    },
  });

  const getPermission = (sectionId: string): BranchPermission | undefined => {
    return permissions.find(p => p.section_id === sectionId);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96" dir="rtl">
        <div className="text-lg">جاري التحميل...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold">إعدادات الصلاحيات</h1>
        <p className="text-sm text-muted-foreground">{branch?.name || 'الفرع'}</p>
      </div>

      <Card>
        <CardHeader className="bg-gradient-to-r from-green-50 to-emerald-50 border-b">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-green-600" />
            <CardTitle>إعدادات الصلاحيات</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <div className="space-y-2">
            {SECTIONS.map(({ id, label, icon: Icon }) => {
              const permission = getPermission(id);
              const isEnabled = permission?.is_enabled ?? true;

              return (
                <div key={id} className="flex items-center justify-between py-3 px-4 border rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <Icon className="h-5 w-5 text-gray-600" />
                    <span className="font-medium">{label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">
                      {isEnabled ? 'مفعّل' : 'معطّل'}
                    </span>
                    <Switch
                      checked={isEnabled}
                      onCheckedChange={() => updateMutation.mutate({ section: id, is_enabled: !isEnabled })}
                      disabled={updateMutation.isPending}
                      data-testid={`switch-${id}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
