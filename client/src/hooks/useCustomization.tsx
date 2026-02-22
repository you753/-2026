import { createContext, useContext, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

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

interface CustomizationContextType {
  theme: ThemeConfig | null;
  sections: SectionConfig[];
  customFields: Record<string, CustomField[]>;
  isSectionVisible: (sectionId: string) => boolean;
  getEntityCustomFields: (entityType: string) => CustomField[];
  isLoading: boolean;
}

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

const CustomizationContext = createContext<CustomizationContextType>({
  theme: null,
  sections: [],
  customFields: {},
  isSectionVisible: () => true,
  getEntityCustomFields: () => [],
  isLoading: true,
});

export function CustomizationProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeConfig | null>(null);
  const [sections, setSections] = useState<SectionConfig[]>([]);
  const [customFields, setCustomFields] = useState<Record<string, CustomField[]>>({});

  const { data: customizations, isLoading } = useQuery<Record<string, Record<string, any>>>({
    queryKey: ['/api/customizations/active'],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!customizations) return;

    if (customizations.theme?.config) {
      const themeConfig = { ...DEFAULT_THEME, ...customizations.theme.config };
      setTheme(themeConfig);

      document.documentElement.style.setProperty('--custom-primary', themeConfig.primaryColor);
      document.documentElement.style.setProperty('--custom-accent', themeConfig.accentColor);
      document.documentElement.style.setProperty('--custom-sidebar', themeConfig.sidebarColor);
      document.documentElement.style.setProperty('--custom-header', themeConfig.headerColor);

      if (themeConfig.fontFamily !== 'Cairo') {
        document.documentElement.style.setProperty('--custom-font', themeConfig.fontFamily);
      }

      const fontSizeMap: Record<string, string> = { small: '13px', medium: '14px', large: '16px' };
      document.documentElement.style.setProperty('--custom-font-size', fontSizeMap[themeConfig.fontSize] || '14px');

      const radiusMap: Record<string, string> = { none: '0', small: '4px', medium: '8px', large: '12px', full: '9999px' };
      document.documentElement.style.setProperty('--custom-radius', radiusMap[themeConfig.borderRadius] || '8px');
    }

    if (customizations.sections?.config) {
      setSections(customizations.sections.config);
    }

    if (customizations.custom_fields) {
      setCustomFields(customizations.custom_fields);
    }
  }, [customizations]);

  const isSectionVisible = (sectionId: string) => {
    if (sections.length === 0) return true;
    const section = sections.find(s => s.id === sectionId);
    return section ? section.visible : true;
  };

  const getEntityCustomFields = (entityType: string) => {
    return (customFields[entityType] || []).filter(f => f.visible).sort((a, b) => a.order - b.order);
  };

  return (
    <CustomizationContext.Provider value={{ theme, sections, customFields, isSectionVisible, getEntityCustomFields, isLoading }}>
      {children}
    </CustomizationContext.Provider>
  );
}

export function useCustomization() {
  return useContext(CustomizationContext);
}