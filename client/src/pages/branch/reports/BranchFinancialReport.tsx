import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart, TrendingUp, TrendingDown, DollarSign, FileText, Download, Calculator, Calendar } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

interface BranchFinancialReportProps {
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

export default function BranchFinancialReport({ branchId }: BranchFinancialReportProps) {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data: sales = [] } = useQuery<any[]>({
    queryKey: ['/api/sales', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/sales', branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch sales');
      return response.json();
    },
    enabled: !!branchId
  });

  const { data: purchases = [] } = useQuery<any[]>({
    queryKey: ['/api/purchases', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/purchases', branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch purchases');
      return response.json();
    },
    enabled: !!branchId
  });

  const { data: dailyExpenses = [] } = useQuery<any[]>({
    queryKey: ['/api/daily-expenses/branch', branchId],
    queryFn: async () => {
      const branchCode = localStorage.getItem(`branchCode_${branchId}`);
      let url = `/api/daily-expenses/branch/${branchId}`;
      if (branchCode) {
        url += `?branchCode=${encodeURIComponent(branchCode)}`;
      }
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch expenses');
      return response.json();
    },
    enabled: !!branchId
  });

  const { data: clients = [] } = useQuery<any[]>({
    queryKey: ['/api/clients', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/clients', branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    },
    enabled: !!branchId
  });

  const { data: suppliers = [] } = useQuery<any[]>({
    queryKey: ['/api/suppliers', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/suppliers', branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch suppliers');
      return response.json();
    },
    enabled: !!branchId
  });

  // جلب المنتجات لحساب تكلفة البضاعة المباعة
  const { data: products = [] } = useQuery<any[]>({
    queryKey: ['/api/products', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/products', branchId!), {
        credentials: 'include'
      });
      if (!response.ok) throw new Error('Failed to fetch products');
      return response.json();
    },
    enabled: !!branchId
  });

  // إنشاء خريطة لأسعار شراء المنتجات
  const productCostMap = useMemo(() => {
    const map: Record<number, number> = {};
    products.forEach((product: any) => {
      map[product.id] = parseFloat(product.purchasePrice || '0');
    });
    return map;
  }, [products]);

  const filterByDateRange = (items: any[]) => {
    if (!dateFrom && !dateTo) return items;
    
    return items.filter((item: any) => {
      const itemDate = new Date(item.date || item.createdAt);
      
      if (dateFrom && dateTo) {
        const from = new Date(dateFrom);
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        return itemDate >= from && itemDate <= to;
      } else if (dateFrom) {
        const from = new Date(dateFrom);
        return itemDate >= from;
      } else if (dateTo) {
        const to = new Date(dateTo);
        to.setHours(23, 59, 59, 999);
        return itemDate <= to;
      }
      
      return true;
    });
  };

  const filteredSales = useMemo(() => filterByDateRange(sales), [sales, dateFrom, dateTo]);
  const filteredPurchases = useMemo(() => filterByDateRange(purchases), [purchases, dateFrom, dateTo]);
  const filteredExpenses = useMemo(() => filterByDateRange(dailyExpenses), [dailyExpenses, dateFrom, dateTo]);

  const totalRevenue = filteredSales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
  const totalPurchases = filteredPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
  const totalExpenses = filteredExpenses.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0);
  
  // حساب تكلفة البضاعة المباعة (COGS) وعدد الأصناف المباعة
  const salesAnalysis = useMemo(() => {
    let totalCost = 0;
    let totalItemsSold = 0;
    const uniqueProducts = new Set<number>();
    
    filteredSales.forEach((sale: any) => {
      const items = sale.items || [];
      const itemsArray = typeof items === 'string' ? JSON.parse(items) : items;
      
      if (Array.isArray(itemsArray)) {
        itemsArray.forEach((item: any) => {
          const productId = item.productId || item.product_id;
          const quantity = parseFloat(item.quantity || '0');
          const purchasePrice = productCostMap[productId] || 0;
          
          totalCost += quantity * purchasePrice;
          totalItemsSold += quantity;
          if (productId) uniqueProducts.add(productId);
        });
      }
    });
    
    return {
      costOfGoodsSold: totalCost,
      totalItemsSold,
      uniqueProductsCount: uniqueProducts.size
    };
  }, [filteredSales, productCostMap]);
  
  const costOfGoodsSold = salesAnalysis.costOfGoodsSold;
  const totalItemsSold = salesAnalysis.totalItemsSold;
  const uniqueProductsCount = salesAnalysis.uniqueProductsCount;
  
  // إحصائيات حسب طريقة الدفع
  const paymentStats = useMemo(() => {
    let cash = 0, network = 0, credit = 0;
    let cashCount = 0, networkCount = 0, creditCount = 0;
    
    filteredSales.forEach((sale: any) => {
      const total = parseFloat(sale.total || '0');
      const method = (sale.paymentMethod || '').toString().trim();
      
      if (method === 'شبكة' || method.includes('card') || method.includes('بطاقة')) {
        network += total;
        networkCount++;
      } else if (method === 'آجل' || method.includes('تحويل') || method.includes('transfer') || method.includes('credit')) {
        credit += total;
        creditCount++;
      } else {
        cash += total;
        cashCount++;
      }
    });
    
    return { cash, network, credit, cashCount, networkCount, creditCount };
  }, [filteredSales]);
  
  // الربح الإجمالي = الإيرادات - تكلفة البضاعة المباعة
  const grossProfit = totalRevenue - costOfGoodsSold;
  // صافي الربح = الربح الإجمالي - المصروفات
  const netProfit = grossProfit - totalExpenses;
  const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
  const expenseRatio = totalRevenue > 0 ? (totalExpenses / totalRevenue) * 100 : 0;
  const cogsRatio = totalRevenue > 0 ? (costOfGoodsSold / totalRevenue) * 100 : 0;

  const clientBalances = clients.reduce((sum: number, client: any) => sum + parseFloat(client.balance || '0'), 0);
  const supplierBalances = suppliers.reduce((sum: number, supplier: any) => sum + parseFloat(supplier.balance || '0'), 0);
  
  const netCashFlow = totalRevenue - costOfGoodsSold - totalExpenses;

  const printReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const dateRangeText = dateFrom && dateTo 
      ? `${new Date(dateFrom).toLocaleDateString('en-GB')} - ${new Date(dateTo).toLocaleDateString('en-GB')}`
      : 'جميع الفترات';
    
    const zakatAmount = netProfit > 0 ? netProfit * 0.025 : 0;

    const reportContent = `
      <html dir="rtl">
        <head>
          <title>التقرير المالي - الفرع ${branchId}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 25px; color: #333; font-size: 13px; }
            .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #333; padding-bottom: 12px; }
            .header h1 { margin: 0 0 5px 0; font-size: 20px; }
            .header p { margin: 3px 0; color: #666; font-size: 12px; }
            .date-range { background: #f0f0f0; padding: 8px; margin-bottom: 15px; text-align: center; border: 1px solid #ccc; }
            
            .stats-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 15px; }
            .stat-box { border: 1px solid #ddd; padding: 10px 5px; text-align: center; }
            .stat-box .num { font-size: 18px; font-weight: bold; }
            .stat-box .lbl { font-size: 9px; color: #666; margin-top: 2px; }
            
            .two-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px; }
            .col-box { border: 1px solid #ddd; padding: 12px; }
            .col-box h3 { margin: 0 0 8px 0; font-size: 13px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
            .col-box .big-num { font-size: 20px; font-weight: bold; }
            .col-box .details { font-size: 10px; color: #666; margin-top: 5px; }
            
            .profit-section { border: 2px solid #333; margin-bottom: 15px; }
            .profit-section .title { background: #333; color: white; padding: 8px; font-weight: bold; font-size: 13px; }
            .profit-row { display: flex; justify-content: space-between; padding: 10px 12px; border-bottom: 1px solid #eee; }
            .profit-row:last-child { border-bottom: none; }
            .profit-row.sub { background: #f5f5f5; font-weight: bold; }
            .profit-row.final { background: #e8f5e9; font-weight: bold; font-size: 15px; }
            
            .ratios { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 15px; }
            .ratio-box { border: 1px solid #ddd; padding: 8px; text-align: center; }
            .ratio-box .val { font-size: 16px; font-weight: bold; }
            .ratio-box .lbl { font-size: 9px; color: #666; }
            
            .positive { color: #2e7d32; }
            .negative { color: #c62828; }
            .orange { color: #e65100; }
            .blue { color: #1565c0; }
            .purple { color: #7b1fa2; }
            
            .footer { text-align: center; margin-top: 20px; padding-top: 10px; border-top: 1px solid #ccc; font-size: 10px; color: #999; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>التقرير المالي التفصيلي</h1>
            <p>الفرع رقم ${branchId} | ${new Date().toLocaleDateString('en-GB')}</p>
          </div>
          
          <div class="date-range">الفترة: ${dateRangeText}</div>
          
          <div class="stats-row">
            <div class="stat-box">
              <div class="num blue">${filteredSales.length}</div>
              <div class="lbl">فاتورة مبيعات</div>
            </div>
            <div class="stat-box">
              <div class="num purple">${filteredPurchases.length}</div>
              <div class="lbl">فاتورة مشتريات</div>
            </div>
            <div class="stat-box">
              <div class="num" style="color: #303f9f;">${totalItemsSold.toLocaleString('en-US')}</div>
              <div class="lbl">قطعة مباعة</div>
            </div>
            <div class="stat-box">
              <div class="num" style="color: #00838f;">${uniqueProductsCount}</div>
              <div class="lbl">صنف مختلف</div>
            </div>
            <div class="stat-box">
              <div class="num orange">${filteredExpenses.length}</div>
              <div class="lbl">مصروف</div>
            </div>
            <div class="stat-box">
              <div class="num positive">${profitMargin.toFixed(1)}%</div>
              <div class="lbl">هامش الربح</div>
            </div>
          </div>
          
          <div class="two-cols">
            <div class="col-box">
              <h3 style="color: #1565c0;">المبيعات</h3>
              <div class="big-num blue">${totalRevenue.toLocaleString('en-US')} ريال</div>
              <div class="details">${filteredSales.length} فاتورة | ${totalItemsSold.toLocaleString('en-US')} قطعة | ${uniqueProductsCount} صنف</div>
            </div>
            <div class="col-box">
              <h3 style="color: #7b1fa2;">المشتريات</h3>
              <div class="big-num purple">${totalPurchases.toLocaleString('en-US')} ريال</div>
              <div class="details">${filteredPurchases.length} فاتورة | تكلفة المباع: ${costOfGoodsSold.toLocaleString('en-US')}</div>
            </div>
          </div>
          
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 15px;">
            <div style="border: 1px solid #4caf50; border-right: 4px solid #4caf50; padding: 10px;">
              <div style="font-size: 10px; color: #666;">مبيعات نقداً</div>
              <div style="font-size: 16px; font-weight: bold; color: #2e7d32;">${paymentStats.cash.toLocaleString('en-US')} ريال</div>
              <div style="font-size: 9px; color: #888;">${paymentStats.cashCount} فاتورة</div>
            </div>
            <div style="border: 1px solid #2196f3; border-right: 4px solid #2196f3; padding: 10px;">
              <div style="font-size: 10px; color: #666;">مبيعات شبكة</div>
              <div style="font-size: 16px; font-weight: bold; color: #1565c0;">${paymentStats.network.toLocaleString('en-US')} ريال</div>
              <div style="font-size: 9px; color: #888;">${paymentStats.networkCount} فاتورة</div>
            </div>
            <div style="border: 1px solid #e65100; border-right: 4px solid #e65100; padding: 10px;">
              <div style="font-size: 10px; color: #666;">مبيعات آجلة</div>
              <div style="font-size: 16px; font-weight: bold; color: #e65100;">${paymentStats.credit.toLocaleString('en-US')} ريال</div>
              <div style="font-size: 9px; color: #888;">${paymentStats.creditCount} فاتورة</div>
            </div>
          </div>
          
          <div class="profit-section">
            <div class="title">حساب الربح التفصيلي</div>
            <div class="profit-row">
              <span>إجمالي المبيعات</span>
              <span class="blue">${totalRevenue.toLocaleString('en-US')} ريال</span>
            </div>
            <div class="profit-row">
              <span>(-) تكلفة البضاعة المباعة</span>
              <span class="negative">${costOfGoodsSold.toLocaleString('en-US')} ريال</span>
            </div>
            <div class="profit-row sub">
              <span>= مجمل الربح</span>
              <span class="${grossProfit >= 0 ? 'blue' : 'negative'}">${grossProfit.toLocaleString('en-US')} ريال</span>
            </div>
            <div class="profit-row">
              <span>(-) المصروفات التشغيلية</span>
              <span class="orange">${totalExpenses.toLocaleString('en-US')} ريال</span>
            </div>
            <div class="profit-row final">
              <span>= صافي الربح</span>
              <span class="${netProfit >= 0 ? 'positive' : 'negative'}">${netProfit.toLocaleString('en-US')} ريال</span>
            </div>
            ${netProfit > 0 ? `
            <div class="profit-row" style="font-size: 11px; color: #888;">
              <span>الزكاة الشرعية (2.5%)</span>
              <span>${zakatAmount.toLocaleString('en-US')} ريال</span>
            </div>
            ` : ''}
          </div>
          
          <div class="ratios">
            <div class="ratio-box">
              <div class="val negative">${cogsRatio.toFixed(1)}%</div>
              <div class="lbl">نسبة التكلفة</div>
            </div>
            <div class="ratio-box">
              <div class="val orange">${expenseRatio.toFixed(1)}%</div>
              <div class="lbl">نسبة المصروفات</div>
            </div>
            <div class="ratio-box">
              <div class="val blue">${(100 - cogsRatio).toFixed(1)}%</div>
              <div class="lbl">هامش الربح الإجمالي</div>
            </div>
            <div class="ratio-box">
              <div class="val positive">${profitMargin.toFixed(1)}%</div>
              <div class="lbl">هامش الربح الصافي</div>
            </div>
          </div>
          
          <div class="footer">
            تاريخ الطباعة: ${new Date().toLocaleDateString('en-GB')} - ${new Date().toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'})}
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(reportContent);
    printWindow.document.close();
    printWindow.print();
  };

  return (
    <div className="p-6 space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-100 p-3 rounded-full">
            <BarChart className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">التقرير المالي</h1>
            <p className="text-gray-600">تقرير مالي شامل - الفرع رقم: {branchId}</p>
            {(dateFrom || dateTo) && (
              <div className="flex items-center gap-2 mt-1">
                <Calendar className="h-4 w-4 text-blue-600" />
                <span className="text-sm text-blue-700 font-medium">
                  {dateFrom && dateTo 
                    ? `من ${new Date(dateFrom).toLocaleDateString('en-GB')} إلى ${new Date(dateTo).toLocaleDateString('en-GB')}`
                    : dateFrom 
                    ? `من ${new Date(dateFrom).toLocaleDateString('en-GB')}`
                    : `حتى ${new Date(dateTo).toLocaleDateString('en-GB')}`}
                </span>
              </div>
            )}
          </div>
        </div>
        <Button onClick={printReport} className="bg-green-600 hover:bg-green-700" data-testid="button-print">
          <Download className="h-4 w-4 ml-2" />
          طباعة التقرير
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الإيرادات</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {totalRevenue.toLocaleString('en-US')} ريال
            </div>
            <p className="text-xs text-muted-foreground">
              {filteredSales.length} فاتورة مبيعات
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">تكلفة البضاعة المباعة</CardTitle>
            <TrendingDown className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">
              {costOfGoodsSold.toLocaleString('en-US')} ريال
            </div>
            <p className="text-xs text-muted-foreground">
              من {filteredSales.length} فاتورة مبيعات
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">المصروفات اليومية</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {totalExpenses.toLocaleString('en-US')} ريال
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="text-orange-600 font-semibold">
                {expenseRatio.toFixed(1)}%
              </span>
              {' '}من الإيرادات ({filteredExpenses.length} مصروف)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">صافي الربح</CardTitle>
            <Calculator className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {netProfit.toLocaleString('en-US')} ريال
            </div>
            <p className="text-xs text-muted-foreground">
              <span className={profitMargin >= 0 ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'}>
                {profitMargin.toFixed(1)}%
              </span>
              {' '}هامش الربح
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">التدفق النقدي</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${netCashFlow >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {netCashFlow.toLocaleString('en-US')} ريال
            </div>
            <p className="text-xs text-muted-foreground">صافي التدفق النقدي</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>تحديد الفترة الزمنية</CardTitle>
        </CardHeader>
        <CardContent>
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
                  data-testid="input-date-from"
                />
              </div>
              <div className="flex items-center gap-2 flex-1">
                <label className="text-sm font-medium text-gray-700 whitespace-nowrap">إلى تاريخ:</label>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="flex-1"
                  data-testid="input-date-to"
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
                  data-testid="button-clear-dates"
                >
                  مسح التاريخ
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="income" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="income">قائمة الدخل</TabsTrigger>
          <TabsTrigger value="expenses">المصروفات</TabsTrigger>
          <TabsTrigger value="balance">الميزانية</TabsTrigger>
          <TabsTrigger value="analysis">التحليل</TabsTrigger>
        </TabsList>

        <TabsContent value="income" className="space-y-4">
          {/* صف الإحصائيات العلوي */}
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-blue-700">{filteredSales.length}</p>
                <p className="text-xs text-blue-600">فاتورة مبيعات</p>
              </CardContent>
            </Card>
            <Card className="bg-purple-50 border-purple-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-purple-700">{filteredPurchases.length}</p>
                <p className="text-xs text-purple-600">فاتورة مشتريات</p>
              </CardContent>
            </Card>
            <Card className="bg-indigo-50 border-indigo-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-indigo-700">{totalItemsSold.toLocaleString('en-US')}</p>
                <p className="text-xs text-indigo-600">قطعة مباعة</p>
              </CardContent>
            </Card>
            <Card className="bg-cyan-50 border-cyan-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-cyan-700">{uniqueProductsCount}</p>
                <p className="text-xs text-cyan-600">صنف مختلف</p>
              </CardContent>
            </Card>
            <Card className="bg-orange-50 border-orange-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-orange-700">{filteredExpenses.length}</p>
                <p className="text-xs text-orange-600">مصروف</p>
              </CardContent>
            </Card>
            <Card className="bg-green-50 border-green-200">
              <CardContent className="p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{profitMargin.toFixed(1)}%</p>
                <p className="text-xs text-green-600">هامش الربح</p>
              </CardContent>
            </Card>
          </div>

          {/* بطاقات المبيعات والمشتريات */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-t-4 border-t-blue-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-blue-800">المبيعات</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-blue-600">{totalRevenue.toLocaleString('en-US')} <span className="text-sm">ريال</span></p>
                <div className="flex justify-between text-xs text-gray-500 mt-2">
                  <span>{filteredSales.length} فاتورة</span>
                  <span>{totalItemsSold.toLocaleString('en-US')} قطعة</span>
                  <span>{uniqueProductsCount} صنف</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-t-4 border-t-purple-500">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-purple-800">المشتريات</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-purple-600">{totalPurchases.toLocaleString('en-US')} <span className="text-sm">ريال</span></p>
                <div className="flex justify-between text-xs text-gray-500 mt-2">
                  <span>{filteredPurchases.length} فاتورة</span>
                  <span>تكلفة المباع: {costOfGoodsSold.toLocaleString('en-US')}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* تفصيل المبيعات حسب طريقة الدفع */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Card className="border-r-4 border-r-green-500" data-testid="report-card-cash-sales">
              <CardContent className="p-3">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs text-gray-500">مبيعات نقداً</p>
                    <p className="text-xl font-bold text-green-600" data-testid="report-text-cash-total">{paymentStats.cash.toLocaleString('en-US')} <span className="text-xs">ريال</span></p>
                  </div>
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded" data-testid="report-badge-cash-count">{paymentStats.cashCount} فاتورة</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-r-4 border-r-blue-500" data-testid="report-card-network-sales">
              <CardContent className="p-3">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs text-gray-500">مبيعات شبكة</p>
                    <p className="text-xl font-bold text-blue-600" data-testid="report-text-network-total">{paymentStats.network.toLocaleString('en-US')} <span className="text-xs">ريال</span></p>
                  </div>
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded" data-testid="report-badge-network-count">{paymentStats.networkCount} فاتورة</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-r-4 border-r-orange-500" data-testid="report-card-credit-sales">
              <CardContent className="p-3">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs text-gray-500">مبيعات آجلة</p>
                    <p className="text-xl font-bold text-orange-600" data-testid="report-text-credit-total">{paymentStats.credit.toLocaleString('en-US')} <span className="text-xs">ريال</span></p>
                  </div>
                  <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded" data-testid="report-badge-credit-count">{paymentStats.creditCount} فاتورة</span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* حساب الربح التفصيلي */}
          <Card className="border-2 border-gray-200">
            <CardHeader className="bg-gray-50 pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart className="h-5 w-5 text-gray-700" />
                حساب الربح التفصيلي
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                <div className="flex justify-between items-center p-3 hover:bg-gray-50">
                  <span className="text-gray-700">إجمالي المبيعات</span>
                  <span className="font-bold text-blue-600">{totalRevenue.toLocaleString('en-US')} ريال</span>
                </div>
                <div className="flex justify-between items-center p-3 hover:bg-gray-50">
                  <span className="text-gray-700">(-) تكلفة البضاعة المباعة</span>
                  <span className="font-bold text-red-600">{costOfGoodsSold.toLocaleString('en-US')} ريال</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-blue-50">
                  <span className="font-bold text-blue-900">= مجمل الربح</span>
                  <span className={`font-bold text-lg ${grossProfit >= 0 ? 'text-blue-600' : 'text-red-600'}`}>{grossProfit.toLocaleString('en-US')} ريال</span>
                </div>
                <div className="flex justify-between items-center p-3 hover:bg-gray-50">
                  <span className="text-gray-700">(-) المصروفات التشغيلية</span>
                  <span className="font-bold text-orange-600">{totalExpenses.toLocaleString('en-US')} ريال</span>
                </div>
                <div className="flex justify-between items-center p-4 bg-gradient-to-r from-green-100 to-emerald-100">
                  <span className="font-bold text-green-900 text-lg">= صافي الربح</span>
                  <span className={`font-bold text-2xl ${netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{netProfit.toLocaleString('en-US')} ريال</span>
                </div>
                {netProfit > 0 && (
                  <div className="flex justify-between items-center p-3 bg-amber-50 text-sm">
                    <span className="text-amber-800">الزكاة الشرعية (2.5%)</span>
                    <span className="font-semibold text-amber-700">{(netProfit * 0.025).toLocaleString('en-US')} ريال</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* نسب الأداء */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">نسبة التكلفة</p>
                <p className="text-xl font-bold text-red-600">{cogsRatio.toFixed(1)}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">نسبة المصروفات</p>
                <p className="text-xl font-bold text-orange-600">{expenseRatio.toFixed(1)}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">هامش الربح الإجمالي</p>
                <p className={`text-xl font-bold ${grossProfit >= 0 ? 'text-blue-600' : 'text-red-600'}`}>{(100 - cogsRatio).toFixed(1)}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 text-center">
                <p className="text-xs text-gray-500 mb-1">هامش الربح الصافي</p>
                <p className={`text-xl font-bold ${netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>{profitMargin.toFixed(1)}%</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="expenses" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>المصروفات اليومية التفصيلية</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {filteredExpenses.length === 0 ? (
                  <div className="text-center text-gray-500 py-8">
                    لا توجد مصروفات في الفترة المحددة
                  </div>
                ) : (
                  <>
                    <div className="bg-orange-50 p-4 rounded-lg border border-orange-200 mb-4">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-orange-800">إجمالي المصروفات:</span>
                        <span className="text-2xl font-bold text-orange-600">
                          {totalExpenses.toLocaleString('en-US')} ريال
                        </span>
                      </div>
                      <div className="text-sm text-orange-600 mt-2">
                        عدد المصروفات: {filteredExpenses.length}
                      </div>
                    </div>
                    
                    <div className="border rounded-lg overflow-hidden">
                      <table className="w-full">
                        <thead className="bg-gray-100">
                          <tr>
                            <th className="p-3 text-right">التاريخ</th>
                            <th className="p-3 text-right">الوصف</th>
                            <th className="p-3 text-right">المبلغ</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredExpenses.map((expense: any, index: number) => (
                            <tr key={index} className="border-t hover:bg-gray-50">
                              <td className="p-3">
                                {new Date(expense.date).toLocaleDateString('en-GB')}
                              </td>
                              <td className="p-3">{expense.description || 'مصروف'}</td>
                              <td className="p-3 font-semibold text-orange-600">
                                {parseFloat(expense.amount).toLocaleString('en-US')} ريال
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="balance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>الميزانية العمومية</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-blue-800 mb-3">💵 الأصول</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>أرصدة العملاء:</span>
                      <span className="font-semibold text-blue-600">
                        {clientBalances.toLocaleString('en-US')} ريال
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>عدد العملاء:</span>
                      <span className="font-semibold">{clients.length}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                  <h3 className="font-semibold text-purple-800 mb-3">💳 الخصوم</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span>أرصدة الموردين:</span>
                      <span className="font-semibold text-purple-600">
                        {supplierBalances.toLocaleString('en-US')} ريال
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>عدد الموردين:</span>
                      <span className="font-semibold">{suppliers.length}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 p-6 bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg border-2 border-green-300">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-bold text-green-900">💰 صافي التدفق النقدي:</span>
                  <span className={`text-3xl font-bold ${netCashFlow >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {netCashFlow.toLocaleString('en-US')} ريال
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analysis" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>التحليل المالي والمؤشرات</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-4 bg-gradient-to-br from-blue-50 to-cyan-50 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-blue-800 mb-4">📈 مؤشرات الربحية</h3>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm">هامش الربح الإجمالي:</span>
                        <span className="font-semibold text-blue-600">
                          {totalRevenue > 0 ? ((grossProfit / totalRevenue) * 100).toFixed(1) : 0}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${totalRevenue > 0 ? Math.min(((grossProfit / totalRevenue) * 100), 100) : 0}%` }}
                        ></div>
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm">هامش الربح الصافي:</span>
                        <span className={`font-semibold ${profitMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {profitMargin.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={profitMargin >= 0 ? 'bg-green-600 h-2 rounded-full' : 'bg-red-600 h-2 rounded-full'}
                          style={{ width: `${Math.min(Math.abs(profitMargin), 100)}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-gradient-to-br from-orange-50 to-amber-50 rounded-lg border border-orange-200">
                  <h3 className="font-semibold text-orange-800 mb-4">📊 مؤشرات التكاليف</h3>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm">نسبة تكلفة البضاعة المباعة:</span>
                        <span className="font-semibold text-orange-600">
                          {cogsRatio.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-orange-600 h-2 rounded-full"
                          style={{ width: `${Math.min(cogsRatio, 100)}%` }}
                        ></div>
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm">نسبة المصروفات اليومية:</span>
                        <span className="font-semibold text-orange-600">
                          {expenseRatio.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-amber-600 h-2 rounded-full"
                          style={{ width: `${Math.min(expenseRatio, 100)}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-gradient-to-br from-green-50 to-emerald-50 rounded-lg border border-green-200">
                  <h3 className="font-semibold text-green-800 mb-3">💼 ملخص الأداء</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span>متوسط قيمة الفاتورة:</span>
                      <span className="font-semibold">
                        {filteredSales.length > 0 ? (totalRevenue / filteredSales.length).toLocaleString('en-US') : 0} ريال
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>متوسط قيمة المصروف:</span>
                      <span className="font-semibold">
                        {filteredExpenses.length > 0 ? (totalExpenses / filteredExpenses.length).toLocaleString('en-US') : 0} ريال
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>الربح لكل فاتورة مبيعات:</span>
                      <span className="font-semibold">
                        {filteredSales.length > 0 ? (netProfit / filteredSales.length).toLocaleString('en-US') : 0} ريال
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg border border-purple-200">
                  <h3 className="font-semibold text-purple-800 mb-3">🎯 نقاط القوة والضعف</h3>
                  <div className="space-y-2 text-sm">
                    {profitMargin > 20 && (
                      <div className="text-green-700">✅ هامش ربح ممتاز ({profitMargin.toFixed(1)}%)</div>
                    )}
                    {profitMargin > 0 && profitMargin <= 20 && (
                      <div className="text-yellow-700">⚠️ هامش ربح معتدل ({profitMargin.toFixed(1)}%)</div>
                    )}
                    {profitMargin <= 0 && (
                      <div className="text-red-700">❌ خسارة ({profitMargin.toFixed(1)}%)</div>
                    )}
                    {expenseRatio > 30 && (
                      <div className="text-orange-700">⚠️ نسبة مصروفات مرتفعة ({expenseRatio.toFixed(1)}%)</div>
                    )}
                    {expenseRatio <= 30 && expenseRatio > 0 && (
                      <div className="text-green-700">✅ نسبة مصروفات معقولة ({expenseRatio.toFixed(1)}%)</div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
