import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Settings, Menu, X, Building, ChevronDown, Shield, Home, FileText, HardDrive, Package, Truck, ClipboardList, Receipt, ArrowUpFromLine, ArrowDownToLine, Warehouse, Banknote, Send, Database } from 'lucide-react';
import logoAlmuhasebAlaathim from '@assets/logo.png';

export default function MainTopNav() {
  const [location, setLocation] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rawMaterialsExpanded, setRawMaterialsExpanded] = useState(false);
  const [branchesExpanded, setBranchesExpanded] = useState(false);
  const [warehousesExpanded, setWarehousesExpanded] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(false);

  const isActive = (href: string) => {
    return location === href || (href !== '/' && location.startsWith(href));
  };

  const navigateAndClose = (href: string) => {
    setLocation(href);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Top Navigation Bar */}
      <nav className="bg-black dark:bg-black text-white shadow-lg z-40 border-b border-zinc-800">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">

            {/* Desktop Menu Items */}
            <div className="hidden lg:flex items-center gap-1">

              {/* لوحة التحكم */}
              <Link href="/">
                <Button
                  variant="ghost"
                  className={cn(
                    "text-white hover:bg-white/10 h-9",
                    isActive('/') && location === '/' && "bg-white/20"
                  )}
                  data-testid="nav-dashboard"
                >
                  <Home className="h-4 w-4 ml-1" />
                  <span className="text-sm">لوحة التحكم</span>
                </Button>
              </Link>

              {/* إدارة الفروع */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className={cn(
                      "text-white hover:bg-white/10 h-9",
                      (isActive('/branches') || isActive('/branch-permissions') || isActive('/branch-reports')) && "bg-white/20"
                    )}
                    data-testid="nav-branches"
                  >
                    <Building className="h-4 w-4 ml-1" />
                    <span className="text-sm">إدارة الفروع</span>
                    <ChevronDown className="h-3 w-3 mr-1" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem asChild>
                    <Link href="/branches">
                      <div className="flex items-center w-full cursor-pointer">
                        <Building className="h-4 w-4 ml-2" />
                        <span>إدارة الفروع</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/branch-permissions">
                      <div className="flex items-center w-full cursor-pointer">
                        <Shield className="h-4 w-4 ml-2" />
                        <span>صلاحيات الفروع</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/branch-reports">
                      <div className="flex items-center w-full cursor-pointer">
                        <FileText className="h-4 w-4 ml-2" />
                        <span>تقارير الفروع</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* المواد الخام */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className={cn(
                      "text-white hover:bg-white/10 h-9",
                      isActive('/raw-materials') && "bg-white/20"
                    )}
                    data-testid="nav-raw-materials"
                  >
                    <Package className="h-4 w-4 ml-1" />
                    <span className="text-sm">المواد الخام</span>
                    <ChevronDown className="h-3 w-3 mr-1" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials">
                      <div className="flex items-center w-full cursor-pointer">
                        <Package className="h-4 w-4 ml-2" />
                        <span>المواد الخام</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/purchases">
                      <div className="flex items-center w-full cursor-pointer">
                        <Receipt className="h-4 w-4 ml-2" />
                        <span>فواتير شراء المواد الخام</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/suppliers">
                      <div className="flex items-center w-full cursor-pointer">
                        <Truck className="h-4 w-4 ml-2" />
                        <span>الموردين</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/disburse">
                      <div className="flex items-center w-full cursor-pointer">
                        <ArrowUpFromLine className="h-4 w-4 ml-2" />
                        <span>سند صرف مواد خام</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/receipts">
                      <div className="flex items-center w-full cursor-pointer">
                        <ArrowDownToLine className="h-4 w-4 ml-2" />
                        <span>سند استلام منتجات من المورد</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/statements">
                      <div className="flex items-center w-full cursor-pointer">
                        <ClipboardList className="h-4 w-4 ml-2" />
                        <span>كشف حساب المورد</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/raw-materials/supplier-payments">
                      <div className="flex items-center w-full cursor-pointer">
                        <Banknote className="h-4 w-4 ml-2" />
                        <span>سند صرف للموردين</span>
                      </div>
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* المستودعات */}
              <Link href="/warehouses">
                <Button
                  variant="ghost"
                  className={cn(
                    "text-white hover:bg-white/10 h-9",
                    isActive('/warehouses') && "bg-white/20"
                  )}
                  data-testid="nav-warehouses"
                >
                  <Warehouse className="h-4 w-4 ml-1" />
                  <span className="text-sm">المستودعات</span>
                </Button>
              </Link>

              {/* الإعدادات */}
              <Link href="/settings">
                <Button
                  variant="ghost"
                  className={cn(
                    "text-white hover:bg-white/10 h-9",
                    isActive('/settings') && "bg-white/20"
                  )}
                  data-testid="nav-settings"
                >
                  <Settings className="h-4 w-4 ml-1" />
                  <span className="text-sm">الإعدادات</span>
                </Button>
              </Link>

              {/* النسخ الاحتياطي */}
              <Link href="/backup/google-drive">
                <Button
                  variant="ghost"
                  className={cn(
                    "text-white hover:bg-white/10 h-9",
                    isActive('/backup') && "bg-white/20"
                  )}
                  data-testid="nav-backup"
                >
                  <HardDrive className="h-4 w-4 ml-1" />
                  <span className="text-sm">النسخ الاحتياطي</span>
                </Button>
              </Link>


            </div>

            {/* Theme Toggle & Mobile Menu */}
            <div className="flex items-center gap-2">
              <ThemeToggle />
              
              {/* Mobile Menu Toggle */}
              <Button
                variant="ghost"
                size="sm"
                className="lg:hidden text-white hover:bg-white/10"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                data-testid="button-mobile-menu"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>

          </div>
        </div>

        {/* Mobile Menu Overlay */}
        {mobileMenuOpen && (
          <>
            {/* Background overlay */}
            <div 
              className="lg:hidden fixed inset-0 bg-black/70 z-40"
              onClick={() => setMobileMenuOpen(false)}
            />
            {/* Sidebar Menu */}
            <div className="lg:hidden fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90%] max-w-sm bg-zinc-900 rounded-xl shadow-2xl z-50 overflow-hidden" dir="rtl">
              {/* Header */}
              <div className="bg-amber-500 px-4 py-3 flex items-center justify-between">
                <h2 className="font-bold text-black text-lg">القائمة الرئيسية</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-black hover:bg-amber-600 h-8 w-8 p-0"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className="max-h-[60vh] overflow-y-auto">
                {/* لوحة التحكم */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                  onClick={() => navigateAndClose('/')}
                >
                  <div className="flex items-center gap-3">
                    <Home className="h-5 w-5 text-amber-500" />
                    <span className="text-white">لوحة التحكم</span>
                  </div>
                  <ChevronDown className="h-4 w-4 text-zinc-500 -rotate-90" />
                </div>

                {/* إدارة الفروع - قسم قابل للتوسيع */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                  onClick={() => setBranchesExpanded(!branchesExpanded)}
                >
                  <div className="flex items-center gap-3">
                    <Building className="h-5 w-5 text-amber-500" />
                    <span className="text-white">إدارة الفروع</span>
                  </div>
                  <ChevronDown className={cn("h-4 w-4 text-zinc-500 transition-transform", branchesExpanded ? "" : "-rotate-90")} />
                </div>

                {/* العناصر الفرعية لإدارة الفروع */}
                {branchesExpanded && (
                  <div className="bg-zinc-800/50">
                    {/* إدارة الفروع */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/branches')}
                    >
                      <div className="flex items-center gap-3">
                        <Building className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">إدارة الفروع</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* صلاحيات الفروع */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/branch-permissions')}
                    >
                      <div className="flex items-center gap-3">
                        <Shield className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">صلاحيات الفروع</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* تقارير الفروع */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/branch-reports')}
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">تقارير الفروع</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                  </div>
                )}

                {/* المستودعات - قسم قابل للتوسيع */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                  onClick={() => setWarehousesExpanded(!warehousesExpanded)}
                >
                  <div className="flex items-center gap-3">
                    <Warehouse className="h-5 w-5 text-amber-500" />
                    <span className="text-white">المستودعات</span>
                  </div>
                  <ChevronDown className={cn("h-4 w-4 text-zinc-500 transition-transform", warehousesExpanded ? "" : "-rotate-90")} />
                </div>

                {/* العناصر الفرعية للمستودعات */}
                {warehousesExpanded && (
                  <div className="bg-zinc-800/50">
                    {/* قائمة المستودعات */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/warehouses')}
                    >
                      <div className="flex items-center gap-3">
                        <Warehouse className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">قائمة المستودعات</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* سجل التحويلات */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/warehouse-transfers')}
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">سجل التحويلات</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>
                  </div>
                )}

                {/* المواد الخام - قسم قابل للتوسيع */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                  onClick={() => setRawMaterialsExpanded(!rawMaterialsExpanded)}
                >
                  <div className="flex items-center gap-3">
                    <Package className="h-5 w-5 text-amber-500" />
                    <span className="text-white">المواد الخام</span>
                  </div>
                  <ChevronDown className={cn("h-4 w-4 text-zinc-500 transition-transform", rawMaterialsExpanded ? "" : "-rotate-90")} />
                </div>

                {/* العناصر الفرعية للمواد الخام */}
                {rawMaterialsExpanded && (
                  <div className="bg-zinc-800/50">
                    {/* فواتير الشراء */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/purchases')}
                    >
                      <div className="flex items-center gap-3">
                        <Receipt className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">فواتير الشراء</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* الموردين */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/suppliers')}
                    >
                      <div className="flex items-center gap-3">
                        <Truck className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">الموردين</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* سند صرف مواد خام */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/disburse')}
                    >
                      <div className="flex items-center gap-3">
                        <ArrowUpFromLine className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">سند صرف مواد خام</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* سند استلام منتجات */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/receipts')}
                    >
                      <div className="flex items-center gap-3">
                        <ArrowDownToLine className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">سند استلام منتجات</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* أرصدة العهد */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/custody')}
                    >
                      <div className="flex items-center gap-3">
                        <ClipboardList className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">أرصدة العهد</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* دفعات الموردين */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/raw-materials/supplier-payments')}
                    >
                      <div className="flex items-center gap-3">
                        <Banknote className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">دفعات الموردين</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>
                  </div>
                )}

                {/* الإعدادات - قسم قابل للتوسيع */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b border-zinc-700 hover:bg-zinc-800 cursor-pointer"
                  onClick={() => setSettingsExpanded(!settingsExpanded)}
                >
                  <div className="flex items-center gap-3">
                    <Settings className="h-5 w-5 text-amber-500" />
                    <span className="text-white">الإعدادات</span>
                  </div>
                  <ChevronDown className={cn("h-4 w-4 text-zinc-500 transition-transform", settingsExpanded ? "" : "-rotate-90")} />
                </div>

                {/* العناصر الفرعية للإعدادات */}
                {settingsExpanded && (
                  <div className="bg-zinc-800/50">
                    {/* الإعدادات */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/settings')}
                    >
                      <div className="flex items-center gap-3">
                        <Settings className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">الإعدادات</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                    {/* النسخ الاحتياطي */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 pr-10 border-b border-zinc-700/50 hover:bg-zinc-700/50 cursor-pointer"
                      onClick={() => navigateAndClose('/backup/google-drive')}
                    >
                      <div className="flex items-center gap-3">
                        <HardDrive className="h-4 w-4 text-amber-400" />
                        <span className="text-zinc-200 text-sm">النسخ الاحتياطي</span>
                      </div>
                      <ChevronDown className="h-3 w-3 text-zinc-600 -rotate-90" />
                    </div>

                  </div>
                )}

              </div>
            </div>
          </>
        )}
      </nav>
    </>
  );
}
