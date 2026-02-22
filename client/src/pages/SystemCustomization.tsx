import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Settings, Palette, LayoutGrid, Type, Plus, Trash2, Save,
  GripVertical, Eye, EyeOff, ChevronDown, ChevronUp, RotateCcw,
  Paintbrush, Columns, FileText, Users, Package, Truck, Building2,
  Receipt, CreditCard, BarChart3, ShoppingCart, Boxes, DollarSign
} from 'lucide-react';

interface ThemeConfig {
  primaryColor: string;
  accentColor: string;
  sidebarColor: string;
  headerColor: string;
  fontFamily: string;
  fontSize: string;
  borderRadius: string;
  compactMode: boolean;
}

interface CustomField {
  id: string;
  name: string;
  nameAr: string;
  type: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'boolean';
  options?: string[];
  required: boolean;
  visible: boolean;
  order: number;
}

interface SectionConfig {
  id: string;
  nameAr: string;
  icon: string;
  visible: boolean;
  order: number;
}

const ENTITY_TYPES = [
  { id: 'clients', nameAr: 'العملاء', icon: Users },
  { id: 'suppliers', nameAr: 'الموردين', icon: Truck },
  { id: 'products', nameAr: 'المنتجات', icon: Package },
  { id: 'invoices', nameAr: 'الفواتير', icon: Receipt },
  { id: 'employees', nameAr: 'الموظفين', icon: Building2 },
];

const FIELD_TYPES = [
  { id: 'text', nameAr: 'نص' },
  { id: 'number', nameAr: 'رقم' },
  { id: 'date', nameAr: 'تاريخ' },
  { id: 'select', nameAr: 'قائمة اختيار' },
  { id: 'textarea', nameAr: 'نص طويل' },
  { id: 'boolean', nameAr: 'نعم/لا' },
];

const DEFAULT_SECTIONS: SectionConfig[] = [
  { id: 'dashboard', nameAr: 'لوحة التحكم', icon: 'BarChart3', visible: true, order: 0 },
  { id: 'sales', nameAr: 'المبيعات', icon: 'ShoppingCart', visible: true, order: 1 },
  { id: 'purchases', nameAr: 'المشتريات', icon: 'Boxes', visible: true, order: 2 },
  { id: 'clients', nameAr: 'العملاء', icon: 'Users', visible: true, order: 3 },
  { id: 'suppliers', nameAr: 'الموردين', icon: 'Truck', visible: true, order: 4 },
  { id: 'products', nameAr: 'المنتجات', icon: 'Package', visible: true, order: 5 },
  { id: 'employees', nameAr: 'الموظفين', icon: 'Building2', visible: true, order: 6 },
  { id: 'inventory', nameAr: 'المخزون', icon: 'Boxes', visible: true, order: 7 },
  { id: 'expenses', nameAr: 'المصروفات', icon: 'CreditCard', visible: true, order: 8 },
  { id: 'accounting', nameAr: 'المحاسبة', icon: 'DollarSign', visible: true, order: 9 },
  { id: 'reports', nameAr: 'التقارير', icon: 'BarChart3', visible: true, order: 10 },
  { id: 'branches', nameAr: 'الفروع', icon: 'Building2', visible: true, order: 11 },
  { id: 'pos', nameAr: 'نقطة البيع', icon: 'ShoppingCart', visible: true, order: 12 },
  { id: 'settings', nameAr: 'الإعدادات', icon: 'Settings', visible: true, order: 13 },
];

const DEFAULT_THEME: ThemeConfig = {
  primaryColor: '#d97706',
  accentColor: '#f59e0b',
  sidebarColor: '#1f2937',
  headerColor: '#111827',
  fontFamily: 'Cairo',
  fontSize: 'medium',
  borderRadius: 'medium',
  compactMode: false,
};

export default function SystemCustomization({ isDark }: { isDark: boolean }) {
  const queryClient = useQueryClient();
  const [activeSubTab, setActiveSubTab] = useState('custom_fields');
  const [selectedEntity, setSelectedEntity] = useState('clients');
  const [showAddField, setShowAddField] = useState(false);
  const [newField, setNewField] = useState<Partial<CustomField>>({ name: '', nameAr: '', type: 'text', required: false, visible: true, options: [] });
  const [newOption, setNewOption] = useState('');
  const [themeConfig, setThemeConfig] = useState<ThemeConfig>(DEFAULT_THEME);
  const [sections, setSections] = useState<SectionConfig[]>(DEFAULT_SECTIONS);
  const [hasThemeChanges, setHasThemeChanges] = useState(false);
  const [hasSectionChanges, setHasSectionChanges] = useState(false);

  const t = {
    bg: isDark ? 'bg-gray-950' : 'bg-gray-50',
    text: isDark ? 'text-white' : 'text-gray-900',
    card: isDark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200 shadow-sm',
    cardInner: isDark ? 'bg-gray-800' : 'bg-gray-100',
    textMuted: isDark ? 'text-gray-400' : 'text-gray-500',
    textContent: isDark ? 'text-gray-300' : 'text-gray-700',
    input: isDark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300',
    dialogBg: isDark ? 'bg-gray-900 border-gray-800 text-white' : 'bg-white border-gray-200 text-gray-900',
    tableBorder: isDark ? 'border-gray-800' : 'border-gray-200',
    tableHover: isDark ? 'hover:bg-gray-800/50' : 'hover:bg-gray-50',
    sectionItem: isDark ? 'bg-gray-800 border-gray-700' : 'bg-gray-50 border-gray-200',
  };

  const { data: customizations = [] } = useQuery({
    queryKey: ['/api/admin/customizations'],
    queryFn: async () => {
      const res = await fetch('/api/admin/customizations', { credentials: 'include' });
      if (!res.ok) throw new Error('Failed');
      return res.json();
    }
  });

  useEffect(() => {
    const themeSetting = customizations.find((c: any) => c.category === 'theme' && c.key === 'config');
    if (themeSetting) {
      setThemeConfig({ ...DEFAULT_THEME, ...themeSetting.value });
    }
    const sectionsSetting = customizations.find((c: any) => c.category === 'sections' && c.key === 'config');
    if (sectionsSetting) {
      setSections(sectionsSetting.value);
    }
  }, [customizations]);

  const saveMutation = useMutation({
    mutationFn: async (data: { category: string; key: string; value: any }) =>
      apiRequest('POST', '/api/admin/customizations', data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/customizations'] });
      queryClient.invalidateQueries({ queryKey: ['/api/customizations/active'] });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => apiRequest('DELETE', `/api/admin/customizations/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/customizations'] });
      queryClient.invalidateQueries({ queryKey: ['/api/customizations/active'] });
    }
  });

  const getEntityFields = () => {
    const entityCustom = customizations.find((c: any) => c.category === 'custom_fields' && c.key === selectedEntity);
    return entityCustom?.value || [];
  };

  const saveEntityFields = (fields: CustomField[]) => {
    saveMutation.mutate({ category: 'custom_fields', key: selectedEntity, value: fields });
  };

  const addField = () => {
    if (!newField.nameAr) return;
    const fields = getEntityFields();
    const field: CustomField = {
      id: `cf_${Date.now()}`,
      name: newField.name || newField.nameAr!.replace(/\s+/g, '_'),
      nameAr: newField.nameAr!,
      type: (newField.type as any) || 'text',
      options: newField.options || [],
      required: newField.required || false,
      visible: newField.visible !== false,
      order: fields.length,
    };
    saveEntityFields([...fields, field]);
    setNewField({ name: '', nameAr: '', type: 'text', required: false, visible: true, options: [] });
    setShowAddField(false);
  };

  const removeField = (fieldId: string) => {
    const fields = getEntityFields().filter((f: CustomField) => f.id !== fieldId);
    saveEntityFields(fields);
  };

  const toggleFieldVisibility = (fieldId: string) => {
    const fields = getEntityFields().map((f: CustomField) =>
      f.id === fieldId ? { ...f, visible: !f.visible } : f
    );
    saveEntityFields(fields);
  };

  const moveField = (fieldId: string, direction: 'up' | 'down') => {
    const fields = [...getEntityFields()];
    const idx = fields.findIndex((f: CustomField) => f.id === fieldId);
    if (direction === 'up' && idx > 0) {
      [fields[idx], fields[idx - 1]] = [fields[idx - 1], fields[idx]];
    } else if (direction === 'down' && idx < fields.length - 1) {
      [fields[idx], fields[idx + 1]] = [fields[idx + 1], fields[idx]];
    }
    fields.forEach((f: CustomField, i: number) => f.order = i);
    saveEntityFields(fields);
  };

  const saveTheme = () => {
    saveMutation.mutate({ category: 'theme', key: 'config', value: themeConfig });
    setHasThemeChanges(false);
  };

  const resetTheme = () => {
    setThemeConfig(DEFAULT_THEME);
    setHasThemeChanges(true);
  };

  const saveSections = () => {
    saveMutation.mutate({ category: 'sections', key: 'config', value: sections });
    setHasSectionChanges(false);
  };

  const toggleSection = (sectionId: string) => {
    setSections(prev => prev.map(s => s.id === sectionId ? { ...s, visible: !s.visible } : s));
    setHasSectionChanges(true);
  };

  const moveSection = (sectionId: string, direction: 'up' | 'down') => {
    setSections(prev => {
      const arr = [...prev];
      const idx = arr.findIndex(s => s.id === sectionId);
      if (direction === 'up' && idx > 0) {
        [arr[idx], arr[idx - 1]] = [arr[idx - 1], arr[idx]];
      } else if (direction === 'down' && idx < arr.length - 1) {
        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
      }
      arr.forEach((s, i) => s.order = i);
      return arr;
    });
    setHasSectionChanges(true);
  };

  const resetSections = () => {
    setSections(DEFAULT_SECTIONS);
    setHasSectionChanges(true);
  };

  const subTabs = [
    { id: 'custom_fields', label: 'الحقول المخصصة', icon: Type },
    { id: 'sections', label: 'الأقسام والقوائم', icon: LayoutGrid },
    { id: 'theme', label: 'الألوان والمظهر', icon: Palette },
  ];

  const entityFields = getEntityFields();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Settings className="h-6 w-6 text-amber-500" />
          <div>
            <h2 className="text-xl font-bold text-amber-500">تخصيص النظام</h2>
            <p className={`text-sm ${t.textMuted}`}>تحكم كامل بالحقول والأقسام والألوان</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {subTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-all ${
              activeSubTab === tab.id
                ? 'bg-amber-500/20 text-amber-500 font-medium border border-amber-500/30'
                : `${t.textMuted} ${isDark ? 'hover:bg-gray-800' : 'hover:bg-gray-100'} border border-transparent`
            }`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {activeSubTab === 'custom_fields' && (
        <div className="space-y-4">
          <Card className={t.card}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className={`text-sm ${t.textMuted} flex items-center gap-2`}>
                  <FileText className="h-4 w-4" />
                  اختر الكيان لإضافة حقول مخصصة
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2 flex-wrap">
                {ENTITY_TYPES.map(entity => (
                  <button
                    key={entity.id}
                    onClick={() => setSelectedEntity(entity.id)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm transition-all ${
                      selectedEntity === entity.id
                        ? 'bg-amber-500 text-black font-medium'
                        : `${t.sectionItem} border ${t.textContent}`
                    }`}
                  >
                    <entity.icon className="h-4 w-4" />
                    {entity.nameAr}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className={t.card}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-amber-500 text-base flex items-center gap-2">
                  <Type className="h-4 w-4" />
                  الحقول المخصصة - {ENTITY_TYPES.find(e => e.id === selectedEntity)?.nameAr}
                  <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30 mr-2">{entityFields.length}</Badge>
                </CardTitle>
                <Button
                  size="sm"
                  onClick={() => setShowAddField(true)}
                  className="bg-amber-600 hover:bg-amber-700 text-black font-medium"
                >
                  <Plus className="h-4 w-4 ml-1" />
                  إضافة حقل
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {showAddField && (
                <div className={`${t.cardInner} rounded-lg p-4 mb-4 border ${t.tableBorder}`}>
                  <h4 className="text-amber-500 text-sm font-medium mb-3">حقل جديد</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>اسم الحقل (عربي) *</label>
                      <Input
                        value={newField.nameAr || ''}
                        onChange={e => setNewField(p => ({ ...p, nameAr: e.target.value }))}
                        className={t.input}
                        placeholder="مثال: رقم السجل"
                      />
                    </div>
                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>معرف الحقل (إنجليزي)</label>
                      <Input
                        value={newField.name || ''}
                        onChange={e => setNewField(p => ({ ...p, name: e.target.value }))}
                        className={t.input}
                        placeholder="مثال: register_number"
                      />
                    </div>
                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>نوع الحقل</label>
                      <Select value={newField.type || 'text'} onValueChange={v => setNewField(p => ({ ...p, type: v as any }))}>
                        <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {FIELD_TYPES.map(ft => (
                            <SelectItem key={ft.id} value={ft.id}>{ft.nameAr}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {newField.type === 'select' && (
                    <div className="mt-3">
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>خيارات القائمة</label>
                      <div className="flex gap-2 flex-wrap mb-2">
                        {(newField.options || []).map((opt, i) => (
                          <Badge key={i} className="bg-amber-500/20 text-amber-500 border-amber-500/30 flex items-center gap-1">
                            {opt}
                            <button onClick={() => setNewField(p => ({ ...p, options: p.options?.filter((_, j) => j !== i) }))}>
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          value={newOption}
                          onChange={e => setNewOption(e.target.value)}
                          className={`${t.input} flex-1`}
                          placeholder="اكتب خيار واضغط إضافة"
                          onKeyDown={e => {
                            if (e.key === 'Enter' && newOption) {
                              setNewField(p => ({ ...p, options: [...(p.options || []), newOption] }));
                              setNewOption('');
                            }
                          }}
                        />
                        <Button
                          size="sm"
                          onClick={() => { if (newOption) { setNewField(p => ({ ...p, options: [...(p.options || []), newOption] })); setNewOption(''); } }}
                          className="bg-amber-600 hover:bg-amber-700 text-black"
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-6 mt-3">
                    <label className={`flex items-center gap-2 text-sm ${t.textContent}`}>
                      <Switch checked={newField.required || false} onCheckedChange={v => setNewField(p => ({ ...p, required: v }))} />
                      مطلوب
                    </label>
                  </div>
                  <div className="flex justify-end gap-2 mt-3">
                    <Button variant="ghost" size="sm" onClick={() => setShowAddField(false)} className={t.textMuted}>إلغاء</Button>
                    <Button size="sm" onClick={addField} className="bg-amber-600 hover:bg-amber-700 text-black font-medium" disabled={!newField.nameAr}>
                      <Save className="h-3 w-3 ml-1" />
                      حفظ الحقل
                    </Button>
                  </div>
                </div>
              )}

              {entityFields.length === 0 ? (
                <div className={`text-center py-8 ${t.textMuted}`}>
                  <Type className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>لا توجد حقول مخصصة لهذا الكيان</p>
                  <p className="text-xs mt-1">اضغط "إضافة حقل" لإنشاء حقل مخصص جديد</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {entityFields.map((field: CustomField, index: number) => (
                    <div
                      key={field.id}
                      className={`flex items-center justify-between p-3 rounded-lg border ${t.sectionItem} transition-all ${
                        !field.visible ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <GripVertical className={`h-4 w-4 ${t.textMuted}`} />
                        <div>
                          <span className={`text-sm font-medium ${t.textContent}`}>{field.nameAr}</span>
                          <span className={`text-xs ${t.textMuted} mr-2`}>({field.name})</span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-gray-600">
                              {FIELD_TYPES.find(ft => ft.id === field.type)?.nameAr}
                            </Badge>
                            {field.required && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-red-600 text-red-400">مطلوب</Badge>
                            )}
                            {field.type === 'select' && field.options?.length ? (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-blue-600 text-blue-400">
                                {field.options.length} خيارات
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => moveField(field.id, 'up')} disabled={index === 0} className={t.textMuted}>
                          <ChevronUp className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => moveField(field.id, 'down')} disabled={index === entityFields.length - 1} className={t.textMuted}>
                          <ChevronDown className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => toggleFieldVisibility(field.id)} className={t.textMuted}>
                          {field.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => removeField(field.id)} className="text-red-400 hover:text-red-300">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeSubTab === 'sections' && (
        <div className="space-y-4">
          <Card className={t.card}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-amber-500 text-base flex items-center gap-2">
                  <LayoutGrid className="h-4 w-4" />
                  أقسام القائمة الرئيسية
                  <Badge className="bg-amber-500/20 text-amber-500 border-amber-500/30 mr-2">
                    {sections.filter(s => s.visible).length} / {sections.length}
                  </Badge>
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={resetSections} className={t.textMuted}>
                    <RotateCcw className="h-3 w-3 ml-1" />
                    إعادة تعيين
                  </Button>
                  {hasSectionChanges && (
                    <Button size="sm" onClick={saveSections} className="bg-amber-600 hover:bg-amber-700 text-black font-medium" disabled={saveMutation.isPending}>
                      <Save className="h-3 w-3 ml-1" />
                      {saveMutation.isPending ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {sections.map((section, index) => (
                  <div
                    key={section.id}
                    className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                      section.visible ? t.sectionItem : `${t.sectionItem} opacity-40`
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <GripVertical className={`h-4 w-4 ${t.textMuted}`} />
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                        section.visible ? 'bg-amber-500/20 text-amber-500' : `${t.cardInner} ${t.textMuted}`
                      }`}>
                        <LayoutGrid className="h-4 w-4" />
                      </div>
                      <div>
                        <span className={`text-sm font-medium ${t.textContent}`}>{section.nameAr}</span>
                        <span className={`text-xs ${t.textMuted} mr-2`}>({section.id})</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => moveSection(section.id, 'up')} disabled={index === 0} className={t.textMuted}>
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => moveSection(section.id, 'down')} disabled={index === sections.length - 1} className={t.textMuted}>
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                      <Switch checked={section.visible} onCheckedChange={() => toggleSection(section.id)} />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeSubTab === 'theme' && (
        <div className="space-y-4">
          <Card className={t.card}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-amber-500 text-base flex items-center gap-2">
                  <Paintbrush className="h-4 w-4" />
                  تخصيص الألوان والمظهر
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={resetTheme} className={t.textMuted}>
                    <RotateCcw className="h-3 w-3 ml-1" />
                    الإعدادات الافتراضية
                  </Button>
                  {hasThemeChanges && (
                    <Button size="sm" onClick={saveTheme} className="bg-amber-600 hover:bg-amber-700 text-black font-medium" disabled={saveMutation.isPending}>
                      <Save className="h-3 w-3 ml-1" />
                      {saveMutation.isPending ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className={`text-sm font-medium ${t.textContent} flex items-center gap-2`}>
                    <Palette className="h-4 w-4 text-amber-500" />
                    الألوان
                  </h4>

                  <div className="space-y-3">
                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>اللون الرئيسي</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={themeConfig.primaryColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, primaryColor: e.target.value })); setHasThemeChanges(true); }}
                          className="w-10 h-10 rounded cursor-pointer border-0"
                        />
                        <Input
                          value={themeConfig.primaryColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, primaryColor: e.target.value })); setHasThemeChanges(true); }}
                          className={`${t.input} flex-1 font-mono text-sm`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>لون التمييز</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={themeConfig.accentColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, accentColor: e.target.value })); setHasThemeChanges(true); }}
                          className="w-10 h-10 rounded cursor-pointer border-0"
                        />
                        <Input
                          value={themeConfig.accentColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, accentColor: e.target.value })); setHasThemeChanges(true); }}
                          className={`${t.input} flex-1 font-mono text-sm`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>لون القائمة الجانبية</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={themeConfig.sidebarColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, sidebarColor: e.target.value })); setHasThemeChanges(true); }}
                          className="w-10 h-10 rounded cursor-pointer border-0"
                        />
                        <Input
                          value={themeConfig.sidebarColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, sidebarColor: e.target.value })); setHasThemeChanges(true); }}
                          className={`${t.input} flex-1 font-mono text-sm`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className={`text-xs ${t.textMuted} mb-1 block`}>لون الشريط العلوي</label>
                      <div className="flex items-center gap-3">
                        <input
                          type="color"
                          value={themeConfig.headerColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, headerColor: e.target.value })); setHasThemeChanges(true); }}
                          className="w-10 h-10 rounded cursor-pointer border-0"
                        />
                        <Input
                          value={themeConfig.headerColor}
                          onChange={e => { setThemeConfig(p => ({ ...p, headerColor: e.target.value })); setHasThemeChanges(true); }}
                          className={`${t.input} flex-1 font-mono text-sm`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <h4 className={`text-xs ${t.textMuted} mb-2`}>ألوان سريعة</h4>
                    <div className="flex gap-2 flex-wrap">
                      {[
                        { name: 'ذهبي', primary: '#d97706', accent: '#f59e0b' },
                        { name: 'أزرق', primary: '#2563eb', accent: '#3b82f6' },
                        { name: 'أخضر', primary: '#059669', accent: '#10b981' },
                        { name: 'بنفسجي', primary: '#7c3aed', accent: '#8b5cf6' },
                        { name: 'أحمر', primary: '#dc2626', accent: '#ef4444' },
                        { name: 'وردي', primary: '#db2777', accent: '#ec4899' },
                        { name: 'فيروزي', primary: '#0891b2', accent: '#06b6d4' },
                      ].map(preset => (
                        <button
                          key={preset.name}
                          onClick={() => {
                            setThemeConfig(p => ({ ...p, primaryColor: preset.primary, accentColor: preset.accent }));
                            setHasThemeChanges(true);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs border ${t.tableBorder} ${t.textContent} transition-all hover:scale-105`}
                          style={{ borderColor: preset.primary }}
                        >
                          <span className="inline-block w-3 h-3 rounded-full ml-1" style={{ backgroundColor: preset.primary }} />
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className={`text-sm font-medium ${t.textContent} flex items-center gap-2`}>
                    <Columns className="h-4 w-4 text-amber-500" />
                    المظهر العام
                  </h4>

                  <div>
                    <label className={`text-xs ${t.textMuted} mb-1 block`}>نوع الخط</label>
                    <Select value={themeConfig.fontFamily} onValueChange={v => { setThemeConfig(p => ({ ...p, fontFamily: v })); setHasThemeChanges(true); }}>
                      <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cairo">Cairo</SelectItem>
                        <SelectItem value="Tajawal">Tajawal</SelectItem>
                        <SelectItem value="Almarai">Almarai</SelectItem>
                        <SelectItem value="Noto Sans Arabic">Noto Sans Arabic</SelectItem>
                        <SelectItem value="IBM Plex Sans Arabic">IBM Plex Sans Arabic</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className={`text-xs ${t.textMuted} mb-1 block`}>حجم الخط</label>
                    <Select value={themeConfig.fontSize} onValueChange={v => { setThemeConfig(p => ({ ...p, fontSize: v })); setHasThemeChanges(true); }}>
                      <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">صغير</SelectItem>
                        <SelectItem value="medium">متوسط (افتراضي)</SelectItem>
                        <SelectItem value="large">كبير</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label className={`text-xs ${t.textMuted} mb-1 block`}>استدارة الحواف</label>
                    <Select value={themeConfig.borderRadius} onValueChange={v => { setThemeConfig(p => ({ ...p, borderRadius: v })); setHasThemeChanges(true); }}>
                      <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون استدارة</SelectItem>
                        <SelectItem value="small">خفيفة</SelectItem>
                        <SelectItem value="medium">متوسطة (افتراضي)</SelectItem>
                        <SelectItem value="large">كبيرة</SelectItem>
                        <SelectItem value="full">دائرية كاملة</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-lg border ${t.tableBorder}">
                    <label className={`text-sm ${t.textContent}`}>الوضع المضغوط</label>
                    <Switch
                      checked={themeConfig.compactMode}
                      onCheckedChange={v => { setThemeConfig(p => ({ ...p, compactMode: v })); setHasThemeChanges(true); }}
                    />
                  </div>

                  <div className={`${t.cardInner} rounded-lg p-4 mt-4`}>
                    <h4 className={`text-xs ${t.textMuted} mb-3`}>معاينة</h4>
                    <div
                      className="rounded-lg overflow-hidden border border-gray-700"
                      style={{ fontFamily: themeConfig.fontFamily }}
                    >
                      <div className="p-3" style={{ backgroundColor: themeConfig.headerColor }}>
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded" style={{ backgroundColor: themeConfig.primaryColor }} />
                          <span className="text-white text-sm font-bold">نظام المحاسبة</span>
                        </div>
                      </div>
                      <div className="flex">
                        <div className="w-24 p-2" style={{ backgroundColor: themeConfig.sidebarColor }}>
                          {['الرئيسية', 'المبيعات', 'العملاء'].map(item => (
                            <div key={item} className="text-white text-[10px] py-1 px-2 rounded mb-1 hover:opacity-80" style={{ backgroundColor: item === 'الرئيسية' ? themeConfig.primaryColor : 'transparent' }}>
                              {item}
                            </div>
                          ))}
                        </div>
                        <div className="flex-1 p-3 bg-gray-100">
                          <div className="flex gap-2 mb-2">
                            <div className="h-6 rounded px-3 flex items-center text-white text-[10px]" style={{ backgroundColor: themeConfig.primaryColor, borderRadius: themeConfig.borderRadius === 'none' ? '0' : themeConfig.borderRadius === 'full' ? '9999px' : themeConfig.borderRadius === 'large' ? '12px' : themeConfig.borderRadius === 'small' ? '4px' : '8px' }}>
                              زر رئيسي
                            </div>
                            <div className="h-6 rounded px-3 flex items-center text-white text-[10px]" style={{ backgroundColor: themeConfig.accentColor, borderRadius: themeConfig.borderRadius === 'none' ? '0' : themeConfig.borderRadius === 'full' ? '9999px' : themeConfig.borderRadius === 'large' ? '12px' : themeConfig.borderRadius === 'small' ? '4px' : '8px' }}>
                              زر فرعي
                            </div>
                          </div>
                          <div className={`bg-white rounded p-2 text-gray-800 ${themeConfig.fontSize === 'small' ? 'text-[10px]' : themeConfig.fontSize === 'large' ? 'text-sm' : 'text-xs'}`}>
                            هذا نص تجريبي لمعاينة المظهر
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}