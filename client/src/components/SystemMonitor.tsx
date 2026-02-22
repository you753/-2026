import { useState, useRef, useCallback } from 'react';
import {
  Monitor, RefreshCw, ExternalLink, Home, ArrowRight, ArrowLeft,
  ShoppingCart, Package, Users, Truck, BarChart3, Settings, FileText,
  Briefcase, CreditCard, Warehouse, GitBranch
} from 'lucide-react';

interface QuickLink {
  id: string;
  label: string;
  path: string;
  icon: any;
}

const QUICK_LINKS: QuickLink[] = [
  { id: 'dashboard', label: 'لوحة التحكم', path: '/', icon: Home },
  { id: 'products', label: 'المنتجات', path: '/products', icon: Package },
  { id: 'sales', label: 'المبيعات', path: '/sales', icon: ShoppingCart },
  { id: 'sales-invoices', label: 'فواتير البيع', path: '/sales-invoices', icon: FileText },
  { id: 'purchases', label: 'المشتريات', path: '/purchases', icon: Truck },
  { id: 'clients', label: 'العملاء', path: '/clients', icon: Users },
  { id: 'suppliers', label: 'الموردون', path: '/suppliers', icon: Briefcase },
  { id: 'inventory', label: 'المخزون', path: '/inventory', icon: Warehouse },
  { id: 'employees', label: 'الموظفون', path: '/employees', icon: Users },
  { id: 'reports', label: 'التقارير', path: '/reports', icon: BarChart3 },
  { id: 'settings', label: 'الإعدادات', path: '/settings', icon: Settings },
  { id: 'quotes', label: 'عروض الأسعار', path: '/quotes', icon: CreditCard },
  { id: 'branch-reports', label: 'تقارير الفروع', path: '/branch-reports', icon: GitBranch },
];

interface SystemMonitorProps {
  isDark: boolean;
}

export default function SystemMonitor({ isDark }: SystemMonitorProps) {
  const [currentPath, setCurrentPath] = useState('/');
  const [isLoaded, setIsLoaded] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const navigateTo = useCallback((path: string) => {
    setCurrentPath(path);
    setIsLoaded(false);
    if (iframeRef.current) {
      iframeRef.current.src = path;
    }
  }, []);

  const refresh = () => {
    setIsLoaded(false);
    if (iframeRef.current) {
      iframeRef.current.src = iframeRef.current.src;
    }
  };

  const currentLabel = QUICK_LINKS.find(l => l.path === currentPath)?.label || currentPath;

  const t = {
    card: isDark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200',
    cardInner: isDark ? 'bg-gray-800' : 'bg-gray-100',
    muted: isDark ? 'text-gray-400' : 'text-gray-500',
    border: isDark ? 'border-gray-800' : 'border-gray-200',
    hover: isDark ? 'hover:bg-gray-800' : 'hover:bg-gray-100',
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Monitor className="h-6 w-6 text-amber-500" />
          <h2 className="text-xl font-bold text-amber-500">النظام</h2>
          <span className={`text-xs ${t.muted} px-2 py-0.5 rounded ${t.cardInner}`}>{currentLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refresh}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${t.cardInner} ${t.muted} hover:text-amber-500 transition-colors text-xs`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            تحديث
          </button>
          <button
            onClick={() => window.open(currentPath, '_blank')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${t.cardInner} ${t.muted} hover:text-amber-500 transition-colors text-xs`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            فتح
          </button>
        </div>
      </div>

      <div className={`flex gap-1.5 flex-wrap p-2 rounded-xl ${t.card} border`}>
        {QUICK_LINKS.map(link => {
          const Icon = link.icon;
          const isActive = currentPath === link.path;
          return (
            <button
              key={link.id}
              onClick={() => navigateTo(link.path)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                isActive
                  ? 'bg-amber-500 text-black font-medium shadow-sm'
                  : `${t.muted} ${t.hover} hover:text-amber-500`
              }`}
            >
              <Icon className="h-3 w-3" />
              {link.label}
            </button>
          );
        })}
      </div>

      <div className={`${t.card} border rounded-xl overflow-hidden relative`} style={{ height: 'calc(100vh - 230px)' }}>
        {!isLoaded && (
          <div className="absolute inset-0 flex items-center justify-center z-10" style={{ background: isDark ? '#0a0a0a' : '#f9fafb' }}>
            <div className="flex flex-col items-center gap-3">
              <div className="h-8 w-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <span className={`text-sm ${t.muted}`}>جاري تحميل {currentLabel}...</span>
            </div>
          </div>
        )}
        <iframe
          ref={iframeRef}
          src={currentPath}
          className="w-full h-full border-0"
          title="النظام"
          onLoad={() => setIsLoaded(true)}
        />
      </div>
    </div>
  );
}