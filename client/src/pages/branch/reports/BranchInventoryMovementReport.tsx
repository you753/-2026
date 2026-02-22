import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { 
  Package, 
  TrendingUp, 
  TrendingDown, 
  Search, 
  Download, 
  Calendar,
  ShoppingCart,
  Plus,
  Warehouse
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

interface InventoryReportProduct {
  id: number;
  name: string;
  code: string;
  barcode: string;
  unit: string;
  currentStock: number;
  totalSold: number;
  totalAdded: number;
  sellingPrice: number;
  costPrice: number;
}

interface InventoryReportData {
  products: InventoryReportProduct[];
  summary: {
    totalProducts: number;
    totalUnitsSold: number;
    totalUnitsAdded: number;
    totalStock: number;
    totalSalesValue: number;
    totalStockValue: number;
  };
  dateRange: {
    from: string | null;
    to: string | null;
  };
}

interface BranchInventoryMovementReportProps {
  branchId?: number;
}

// دالة مساعدة لبناء URL مع كود الفرع للمصادقة
function buildBranchApiUrl(baseUrl: string, branchId: number): string {
  const branchCode = localStorage.getItem(`branchCode_${branchId}`);
  const separator = baseUrl.includes('?') ? '&' : '?';
  let url = `${baseUrl}${separator}branchId=${branchId}`;
  if (branchCode) {
    url += `&branchCode=${encodeURIComponent(branchCode)}`;
  }
  return url;
}

export default function BranchInventoryMovementReport({ branchId }: BranchInventoryMovementReportProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data: branch } = useQuery<any>({
    queryKey: [`/api/branches/${branchId}`],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl(`/api/branches/${branchId}`, branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch branch');
      return response.json();
    },
    enabled: !!branchId,
  });

  const { data: reportData, isLoading } = useQuery<InventoryReportData>({
    queryKey: [`/api/branches/${branchId}/inventory-report`, dateFrom, dateTo],
    queryFn: async () => {
      const branchCode = localStorage.getItem(`branchCode_${branchId}`);
      const queryParams = new URLSearchParams();
      if (dateFrom) queryParams.append('from', dateFrom);
      if (dateTo) queryParams.append('to', dateTo);
      if (branchCode) queryParams.append('branchCode', branchCode);
      
      const response = await fetch(`/api/branches/${branchId}/inventory-report?${queryParams.toString()}`, {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch report');
      return response.json();
    },
    enabled: !!branchId,
  });

  const products = reportData?.products || [];
  const summary = reportData?.summary || {
    totalProducts: 0,
    totalUnitsSold: 0,
    totalUnitsAdded: 0,
    totalStock: 0,
    totalSalesValue: 0,
    totalStockValue: 0
  };

  const filteredProducts = products.filter(product => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    const name = (product.name || '').toLowerCase();
    const code = (product.code || '').toLowerCase();
    const barcode = (product.barcode || '').toLowerCase();
    return name.includes(term) || code.includes(term) || barcode.includes(term);
  });

  const printReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const dateRangeText = dateFrom && dateTo 
      ? `الفترة من ${new Date(dateFrom).toLocaleDateString('en-GB')} إلى ${new Date(dateTo).toLocaleDateString('en-GB')}`
      : dateFrom 
      ? `من تاريخ ${new Date(dateFrom).toLocaleDateString('en-GB')}`
      : dateTo 
      ? `حتى تاريخ ${new Date(dateTo).toLocaleDateString('en-GB')}`
      : 'جميع الفترات';

    const branchName = branch?.name || `الفرع ${branchId}`;

    const reportContent = `
      <html dir="rtl">
        <head>
          <title>تقرير حركة المخزون - ${branchName}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
            .company-info { text-align: center; margin-bottom: 20px; }
            .date-range { background: #f0f9ff; padding: 10px; margin-bottom: 20px; text-align: center; border: 1px solid #3b82f6; border-radius: 5px; color: #1e40af; font-weight: bold; }
            .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 30px; }
            .stat-card { border: 1px solid #ddd; padding: 15px; text-align: center; background: #f9f9f9; border-radius: 8px; }
            .stat-value { font-size: 22px; font-weight: bold; color: #2563eb; }
            .stat-label { font-size: 13px; color: #666; margin-top: 5px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: right; }
            th { background-color: #1f2937; color: white; font-weight: bold; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            .footer { margin-top: 30px; text-align: center; font-size: 12px; color: #666; }
            .sold { color: #dc2626; font-weight: bold; }
            .added { color: #16a34a; font-weight: bold; }
            .stock { color: #2563eb; font-weight: bold; }
            @media print { body { margin: 10px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="company-info">
              <h2>تقرير حركة المخزون</h2>
              <p>${branchName}</p>
              <p>بتاريخ: ${new Date().toLocaleDateString('en-GB')}</p>
            </div>
          </div>
          
          <div class="date-range">
            📅 ${dateRangeText}
          </div>
          
          <div class="stats">
            <div class="stat-card">
              <div class="stat-value">${summary.totalProducts}</div>
              <div class="stat-label">إجمالي المنتجات</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color: #dc2626;">${summary.totalUnitsSold.toLocaleString('en-US')}</div>
              <div class="stat-label">إجمالي المباع</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color: #16a34a;">${summary.totalUnitsAdded.toLocaleString('en-US')}</div>
              <div class="stat-label">إجمالي المضاف</div>
            </div>
            <div class="stat-card">
              <div class="stat-value" style="color: #2563eb;">${summary.totalStock.toLocaleString('en-US')}</div>
              <div class="stat-label">المخزون الحالي</div>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>كود المنتج</th>
                <th>اسم المنتج</th>
                <th>الوحدة</th>
                <th>الكمية المباعة</th>
                <th>الكمية المضافة</th>
                <th>المخزون الحالي</th>
                <th>سعر التكلفة</th>
                <th>سعر البيع</th>
                <th>قيمة المبيعات</th>
              </tr>
            </thead>
            <tbody>
              ${filteredProducts.map((product, index) => `
                <tr>
                  <td>${index + 1}</td>
                  <td>${product.code}</td>
                  <td>${product.name}</td>
                  <td>${product.unit}</td>
                  <td class="sold">${product.totalSold.toLocaleString('en-US')}</td>
                  <td class="added">${product.totalAdded.toLocaleString('en-US')}</td>
                  <td class="stock">${product.currentStock.toLocaleString('en-US')}</td>
                  <td style="color: #ea580c;">${product.costPrice.toLocaleString('en-US')} ريال</td>
                  <td>${product.sellingPrice.toLocaleString('en-US')} ريال</td>
                  <td>${(product.totalSold * product.sellingPrice).toLocaleString('en-US')} ريال</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot>
              <tr style="background: #e5e7eb; font-weight: bold;">
                <td colspan="4">الإجمالي</td>
                <td class="sold">${summary.totalUnitsSold.toLocaleString('en-US')}</td>
                <td class="added">${summary.totalUnitsAdded.toLocaleString('en-US')}</td>
                <td class="stock">${summary.totalStock.toLocaleString('en-US')}</td>
                <td style="color: #ea580c;">${summary.totalStockValue.toLocaleString('en-US')} ريال</td>
                <td>-</td>
                <td>${summary.totalSalesValue.toLocaleString('en-US')} ريال</td>
              </tr>
            </tfoot>
          </table>
          
          <div class="footer">
            <p>تاريخ الطباعة: ${new Date().toLocaleDateString('en-GB')} - ${new Date().toLocaleTimeString('en-US')}</p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(reportContent);
    printWindow.document.close();
    printWindow.print();
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" dir="rtl">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-100 p-3 rounded-full">
            <Warehouse className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">تقرير حركة المخزون</h1>
            <p className="text-gray-600">تقرير شامل لحركة المنتجات - {branch?.name || `الفرع ${branchId}`}</p>
          </div>
        </div>
        <Button onClick={printReport} className="bg-green-600 hover:bg-green-700">
          <Download className="h-4 w-4 ml-2" />
          طباعة التقرير
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-blue-700 font-medium">إجمالي المنتجات</p>
                <p className="text-3xl font-bold text-blue-800">{summary.totalProducts}</p>
              </div>
              <div className="bg-blue-200 p-3 rounded-full">
                <Package className="h-6 w-6 text-blue-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-red-100 border-red-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-red-700 font-medium">إجمالي المباع</p>
                <p className="text-3xl font-bold text-red-800">{summary.totalUnitsSold.toLocaleString('en-US')}</p>
                <p className="text-xs text-red-600">{summary.totalSalesValue.toLocaleString('en-US')} ريال</p>
              </div>
              <div className="bg-red-200 p-3 rounded-full">
                <ShoppingCart className="h-6 w-6 text-red-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-green-700 font-medium">إجمالي المضاف</p>
                <p className="text-3xl font-bold text-green-800">{summary.totalUnitsAdded.toLocaleString('en-US')}</p>
                <p className="text-xs text-green-600">من المشتريات والتحويلات</p>
              </div>
              <div className="bg-green-200 p-3 rounded-full">
                <Plus className="h-6 w-6 text-green-700" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-purple-700 font-medium">المخزون الحالي</p>
                <p className="text-3xl font-bold text-purple-800">{summary.totalStock.toLocaleString('en-US')}</p>
                <p className="text-xs text-purple-600">{summary.totalStockValue.toLocaleString('en-US')} ريال</p>
              </div>
              <div className="bg-purple-200 p-3 rounded-full">
                <Warehouse className="h-6 w-6 text-purple-700" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-blue-600" />
            البحث والتصفية
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-col md:flex-row gap-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2 text-blue-700 font-semibold">
                <Calendar className="h-5 w-5" />
                <span>الفترة الزمنية:</span>
              </div>
              <div className="flex flex-col md:flex-row gap-3 flex-1">
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-sm font-medium text-gray-700 whitespace-nowrap">من تاريخ:</label>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="flex-1"
                  />
                </div>
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-sm font-medium text-gray-700 whitespace-nowrap">إلى تاريخ:</label>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="flex-1"
                  />
                </div>
                {(dateFrom || dateTo) && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDateFrom('');
                      setDateTo('');
                    }}
                    className="whitespace-nowrap"
                  >
                    مسح التاريخ
                  </Button>
                )}
              </div>
            </div>
            
            <div className="relative">
              <Search className="absolute right-3 top-3 h-4 w-4 text-gray-400" />
              <Input
                placeholder="البحث باسم المنتج أو الكود أو الباركود..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pr-10"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-indigo-600" />
            تفاصيل حركة المنتجات
            <Badge variant="secondary" className="mr-2">
              {filteredProducts.length} منتج
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-gray-900 text-white">
                  <th className="text-right py-3 px-4 font-semibold">#</th>
                  <th className="text-right py-3 px-4 font-semibold">كود المنتج</th>
                  <th className="text-right py-3 px-4 font-semibold">اسم المنتج</th>
                  <th className="text-right py-3 px-4 font-semibold">الوحدة</th>
                  <th className="text-center py-3 px-4 font-semibold">
                    <div className="flex items-center justify-center gap-1">
                      <TrendingDown className="h-4 w-4 text-red-400" />
                      الكمية المباعة
                    </div>
                  </th>
                  <th className="text-center py-3 px-4 font-semibold">
                    <div className="flex items-center justify-center gap-1">
                      <TrendingUp className="h-4 w-4 text-green-400" />
                      الكمية المضافة
                    </div>
                  </th>
                  <th className="text-center py-3 px-4 font-semibold">المخزون الحالي</th>
                  <th className="text-right py-3 px-4 font-semibold">سعر التكلفة</th>
                  <th className="text-right py-3 px-4 font-semibold">سعر البيع</th>
                  <th className="text-right py-3 px-4 font-semibold">قيمة المبيعات</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product, index) => (
                  <tr key={product.id} className="border-b hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4 text-gray-600">{index + 1}</td>
                    <td className="py-3 px-4 font-mono text-sm">{product.code}</td>
                    <td className="py-3 px-4 font-medium">{product.name}</td>
                    <td className="py-3 px-4 text-gray-600">{product.unit}</td>
                    <td className="py-3 px-4 text-center">
                      <Badge variant="destructive" className="font-bold">
                        {product.totalSold.toLocaleString('en-US')}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge className="bg-green-600 font-bold">
                        {product.totalAdded.toLocaleString('en-US')}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Badge variant="outline" className="font-bold text-blue-700 border-blue-300">
                        {product.currentStock.toLocaleString('en-US')}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-orange-700 font-medium">
                      {product.costPrice.toLocaleString('en-US')} ريال
                    </td>
                    <td className="py-3 px-4 text-gray-700">
                      {product.sellingPrice.toLocaleString('en-US')} ريال
                    </td>
                    <td className="py-3 px-4 font-semibold text-green-700">
                      {(product.totalSold * product.sellingPrice).toLocaleString('en-US')} ريال
                    </td>
                  </tr>
                ))}
              </tbody>
              {filteredProducts.length > 0 && (
                <tfoot>
                  <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                    <td colSpan={4} className="py-3 px-4 text-left">الإجمالي</td>
                    <td className="py-3 px-4 text-center text-red-700">
                      {summary.totalUnitsSold.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 text-center text-green-700">
                      {summary.totalUnitsAdded.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 text-center text-blue-700">
                      {summary.totalStock.toLocaleString('en-US')}
                    </td>
                    <td className="py-3 px-4 text-orange-700">
                      {summary.totalStockValue.toLocaleString('en-US')} ريال
                    </td>
                    <td className="py-3 px-4">-</td>
                    <td className="py-3 px-4 text-green-700">
                      {summary.totalSalesValue.toLocaleString('en-US')} ريال
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {filteredProducts.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <Package className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p className="text-lg">لا توجد منتجات متاحة</p>
              <p className="text-sm">جرب تغيير معايير البحث أو الفترة الزمنية</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
