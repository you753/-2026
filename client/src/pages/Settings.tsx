import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { queryClient, apiRequest } from '@/lib/queryClient';
import { Building, Settings as SettingsIcon, Save } from 'lucide-react';

export default function Settings() {
  const { toast } = useToast();

  // جلب الإعدادات المحفوظة من الخادم
  const { data: savedSettings } = useQuery({
    queryKey: ['/api/settings'],
  });

  const [companyInfo, setCompanyInfo] = useState({
    nameArabic: '',
    nameEnglish: 'Bedouin Market Gateway',
    taxNumber: '123456789012345',
    commercialRegister: '4030528128',
    phone: '0567537599',
    fax: '0126789012',
    mobile: '0567537599',
    email: 'byrwl8230@gmail.com',
    website: 'www.bedouinmarket.com',
    address: 'جدة البغدادية الشرقية',
    district: 'البغدادية الشرقية',
    postalCode: '222345',
    city: 'جدة',
    region: 'منطقة مكة المكرمة',
    country: 'المملكة العربية السعودية',
    vatNumber: '123456789012345',
    license: '40305281',
    bankAccount: 'SA0380000000608010167519',
    bankName: 'البنك الأهلي السعودي',
    iban: 'SA0380000000608010167519'
  });

  // تحديث البيانات عند تحميل الإعدادات المحفوظة
  useEffect(() => {
    try {
      const settings = savedSettings as Record<string, any>;
      if (settings && settings.company) {
        const company = settings.company;
        setCompanyInfo(prev => ({
          ...prev,
          nameArabic: company.arabicName || prev.nameArabic,
          nameEnglish: company.name || prev.nameEnglish,
          taxNumber: company.taxNumber || prev.taxNumber,
          commercialRegister: company.commercialRegister || prev.commercialRegister,
          phone: company.phone || prev.phone,
          email: company.email || prev.email,
          website: company.website || prev.website,
          address: company.address || prev.address,
          city: company.city || prev.city,
          country: company.country || prev.country,
          bankAccount: company.bankAccount || prev.bankAccount,
          bankName: company.bankName || prev.bankName,
          iban: company.iban || prev.iban,
        }));
      }
    } catch (error) {
      console.log('خطأ في تحميل الإعدادات:', error);
    }
  }, [savedSettings]);


  // استخدام mutation لحفظ الإعدادات
  const saveSettingsMutation = useMutation({
    mutationFn: async ({ section, data }: { section: string; data: any }) => {
      return await apiRequest('POST', '/api/settings', { section, data });
    },
    onSuccess: () => {
      toast({
        title: "تم الحفظ بنجاح",
        description: "تم حفظ الإعدادات بنجاح",
      });
      // إعادة جلب الإعدادات لتحديث الواجهة
      queryClient.invalidateQueries({ queryKey: ['/api/settings'] });
    },
    onError: (error: any) => {
      toast({
        title: "خطأ في الحفظ",
        description: "حدث خطأ أثناء حفظ الإعدادات",
        variant: "destructive",
      });
    }
  });

  const handleSave = async () => {
    // تحويل البيانات للتنسيق الذي يتوقعه الـ backend
    const data = {
      name: companyInfo.nameEnglish,
      arabicName: companyInfo.nameArabic,
      taxNumber: companyInfo.taxNumber,
      commercialRegister: companyInfo.commercialRegister,
      address: companyInfo.address,
      city: companyInfo.city,
      country: companyInfo.country,
      phone: companyInfo.phone,
      email: companyInfo.email,
      website: companyInfo.website,
      bankAccount: companyInfo.bankAccount,
      bankName: companyInfo.bankName,
      iban: companyInfo.iban,
      swiftCode: ''
    };
    saveSettingsMutation.mutate({ section: 'company', data });
  };

  return (
    <div className="container mx-auto p-6 space-y-6" dir="rtl">
      <div className="flex items-center gap-3">
        <SettingsIcon className="w-8 h-8 text-blue-600" />
        <h1 className="text-3xl font-bold">إعدادات الشركة</h1>
      </div>

      <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building className="w-5 h-5" />
                معلومات الشركة
              </CardTitle>
              <CardDescription>
                إدارة المعلومات الأساسية للشركة
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="nameArabic">اسم الشركة (عربي) *</Label>
                  <Input
                    id="nameArabic"
                    name="nameArabic"
                    type="text"
                    placeholder="أدخل اسم الشركة بالعربي"
                    value={companyInfo.nameArabic || ''}
                    onChange={(e) => setCompanyInfo(prev => ({ ...prev, nameArabic: e.target.value }))}
                    className="w-full"
                  />
                </div>
                <div>
                  <Label htmlFor="nameEnglish">اسم الشركة (إنجليزي)</Label>
                  <Input
                    id="nameEnglish"
                    name="nameEnglish"
                    type="text"
                    placeholder="Enter company name in English"
                    value={companyInfo.nameEnglish || ''}
                    onChange={(e) => setCompanyInfo(prev => ({ ...prev, nameEnglish: e.target.value }))}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="phone">رقم الهاتف</Label>
                  <Input
                    id="phone"
                    value={companyInfo.phone}
                    onChange={(e) => setCompanyInfo(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="05xxxxxxxx"
                  />
                </div>
                <div>
                  <Label htmlFor="email">البريد الإلكتروني</Label>
                  <Input
                    id="email"
                    type="email"
                    value={companyInfo.email}
                    onChange={(e) => setCompanyInfo(prev => ({ ...prev, email: e.target.value }))}
                    placeholder="example@company.com"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="address">العنوان</Label>
                <Input
                  id="address"
                  value={companyInfo.address}
                  onChange={(e) => setCompanyInfo(prev => ({ ...prev, address: e.target.value }))}
                  placeholder="المدينة - الحي"
                />
              </div>

              <div className="flex justify-end pt-4">
                <Button 
                  onClick={() => handleSave()}
                  disabled={saveSettingsMutation.isPending}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {saveSettingsMutation.isPending ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </Button>
              </div>
            </CardContent>
          </Card>
      </div>
    </div>
  );
}
