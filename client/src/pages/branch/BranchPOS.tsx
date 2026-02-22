import { useState, useMemo, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ShoppingCart, Plus, Minus, Trash2, Printer, Search, DollarSign, 
  ChevronsUpDown, Check, Camera, X, User, Lock, LogOut, Receipt,
  Package, Calculator, Clock, Hash
} from 'lucide-react';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';

const formatNumber = (num: number | string) => {
  if (!num) return '0';
  const number = typeof num === 'string' ? parseFloat(num) : num;
  if (isNaN(number)) return '0';
  return number.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

interface BranchPOSProps {
  branchId: number;
  isStandalone?: boolean;
}

interface POSItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
}

export default function BranchPOS({ branchId, isStandalone = false }: BranchPOSProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [posUser, setPosUser] = useState<{ name: string; pin: string } | null>(null);
  const [loginName, setLoginName] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [items, setItems] = useState<POSItem[]>([]);
  const [clientId, setClientId] = useState<string>('');
  const [clientOpen, setClientOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [discount, setDiscount] = useState(0);
  const [discountText, setDiscountText] = useState<string | undefined>(undefined);
  const [discountType, setDiscountType] = useState<'amount' | 'percent'>('amount');
  const [paymentMethod, setPaymentMethod] = useState('نقداً');
  const [notes, setNotes] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  const [branchCode, setBranchCode] = useState(() => {
    return localStorage.getItem(`branchCode_${branchId}`) || localStorage.getItem('branchCode') || '';
  });
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [codeVerified, setCodeVerified] = useState(!!branchCode);

  const handleVerifyCode = async () => {
    if (!codeInput.trim()) {
      setCodeError('يرجى إدخال كود الفرع');
      return;
    }
    setIsVerifyingCode(true);
    setCodeError('');
    try {
      const response = await fetch('/api/branches/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId, code: codeInput.trim() })
      });
      const result = await response.json();
      if (result.success) {
        const verifiedCode = result.verifiedCode || codeInput.trim();
        localStorage.setItem(`branchCode_${branchId}`, verifiedCode);
        setBranchCode(verifiedCode);
        setCodeVerified(true);
      } else {
        setCodeError('كود الفرع غير صحيح');
      }
    } catch {
      setCodeError('حدث خطأ في التحقق');
    }
    setIsVerifyingCode(false);
  };

  const { data: branch } = useQuery({
    queryKey: ['/api/branches', branchId],
    queryFn: async () => {
      const res = await fetch(`/api/branches/${branchId}`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!branchId
  });

  const { data: products = [] } = useQuery({
    queryKey: ['/api/products', branchId, branchCode],
    queryFn: async () => {
      const res = await fetch(`/api/products?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!branchId && !!branchCode && !!posUser
  });

  const { data: clients = [] } = useQuery({
    queryKey: ['/api/clients', branchId, branchCode],
    queryFn: async () => {
      const res = await fetch(`/api/clients?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!branchId && !!branchCode && !!posUser
  });

  const { data: creators = [] } = useQuery({
    queryKey: ['/api/branch-invoice-creators', branchId, branchCode],
    queryFn: async () => {
      const res = await fetch(`/api/branch-invoice-creators?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!branchId && !!branchCode
  });

  const todayStr = new Date().toISOString().split('T')[0];
  
  const { data: todaySales = [], isLoading: salesLoading } = useQuery({
    queryKey: ['/api/sales', branchId, branchCode, 'pos', posUser?.name, todayStr],
    queryFn: async () => {
      const res = await fetch(`/api/sales?branchId=${branchId}&branchCode=${branchCode}`);
      if (!res.ok) return [];
      const allSales = await res.json();
      return allSales.filter((s: any) => {
        const saleDate = new Date(s.date).toISOString().split('T')[0];
        return saleDate === todayStr && s.creatorName === posUser?.name;
      });
    },
    enabled: !!branchId && !!branchCode && !!posUser
  });

  const handleLogin = async () => {
    if (!loginName.trim() || !loginPin.trim()) {
      setLoginError('يرجى إدخال الاسم ورمز PIN');
      return;
    }
    setIsLoggingIn(true);
    setLoginError('');

    try {
      const matchedCreator = creators.find((c: any) => 
        c.name === loginName.trim() && c.pin === loginPin.trim()
      );

      if (matchedCreator) {
        setPosUser({ name: matchedCreator.name, pin: matchedCreator.pin });
        localStorage.setItem(`posUser_${branchId}`, JSON.stringify({ name: matchedCreator.name, pin: matchedCreator.pin }));
      } else {
        setLoginError('اسم المستخدم أو رمز PIN غير صحيح');
      }
    } catch {
      setLoginError('حدث خطأ في تسجيل الدخول');
    }
    setIsLoggingIn(false);
  };

  const handleLogout = () => {
    setPosUser(null);
    localStorage.removeItem(`posUser_${branchId}`);
    setItems([]);
    setDiscount(0);
    setNotes('');
    setClientId('');
  };

  useEffect(() => {
    if (creators.length > 0 && !posUser) {
      const saved = localStorage.getItem(`posUser_${branchId}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.name && parsed.pin) {
            const matched = creators.find((c: any) => c.name === parsed.name && c.pin === parsed.pin);
            if (matched) {
              setPosUser(parsed);
            }
          }
        } catch {}
      }
    }
  }, [creators, branchId]);

  const addProduct = (product: any) => {
    setItems(prev => {
      const existing = prev.find(i => i.productId === product.id.toString());
      if (existing) {
        return prev.map(i =>
          i.productId === product.id.toString()
            ? { ...i, quantity: i.quantity + 1 }
            : i
        );
      } else {
        return [...prev, {
          productId: product.id.toString(),
          productName: product.name,
          quantity: 1,
          price: parseFloat(product.salePrice || product.price || '0')
        }];
      }
    });
    setProductOpen(false);
    setProductSearch('');
  };

  const findProductByBarcode = (scannedCode: string) => {
    const code = scannedCode.trim();
    if (!code) return null;
    
    let found = products.find((p: any) => p.barcode === code || p.code === code);
    if (found) return found;
    
    const codeNoLeadingZeros = code.replace(/^0+/, '');
    found = products.find((p: any) => {
      const pBarcode = (p.barcode || '').replace(/^0+/, '');
      const pCode = (p.code || '').replace(/^0+/, '');
      return pBarcode === codeNoLeadingZeros || pCode === codeNoLeadingZeros ||
             pBarcode === code || pCode === code;
    });
    if (found) return found;
    
    found = products.find((p: any) => {
      const pBarcode = String(p.barcode || '');
      const pCode = String(p.code || '');
      return pBarcode.includes(code) || pCode.includes(code) || 
             code.includes(pBarcode) || code.includes(pCode) ||
             code.endsWith(pBarcode) || code.endsWith(pCode);
    });
    return found || null;
  };

  const handleBarcodeScann = (barcode: string) => {
    if (!barcode.trim()) return;
    const product = findProductByBarcode(barcode);
    if (product) {
      addProduct(product);
      toast({ title: `تم إضافة: ${product.name}` });
    } else {
      toast({ title: 'لم يتم العثور على المنتج', variant: 'destructive' });
    }
  };

  const updateQuantity = (index: number, qty: number) => {
    if (qty <= 0) {
      setItems(items.filter((_, i) => i !== index));
    } else {
      setItems(items.map((item, i) => i === index ? { ...item, quantity: qty } : item));
    }
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + (item.quantity * item.price), 0), [items]);
  const discountAmount = useMemo(() => {
    if (discountType === 'percent') return (subtotal * discount) / 100;
    return discount;
  }, [subtotal, discount, discountType]);
  const total = useMemo(() => subtotal - discountAmount, [subtotal, discountAmount]);

  const saveSaleMutation = useMutation({
    mutationFn: async (saleData: any) => {
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(saleData)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'فشل في حفظ الفاتورة');
      return result;
    },
    onSuccess: (data) => {
      toast({ title: 'تم حفظ الفاتورة بنجاح', description: `فاتورة رقم ${data.invoiceNumber}` });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      resetForm();
    },
    onError: (error: any) => {
      toast({ title: 'خطأ في حفظ الفاتورة', description: error.message, variant: 'destructive' });
    }
  });

  const resetForm = () => {
    setItems([]);
    setDiscount(0);
    setDiscountText(undefined);
    setDiscountType('amount');
    setNotes('');
    setClientId('');
    setPaymentMethod('نقداً');
  };

  const handleSave = () => {
    if (items.length === 0) {
      toast({ title: 'يجب إضافة منتج واحد على الأقل', variant: 'destructive' });
      return;
    }

    const invoiceItems = items.map(item => {
      const productId = parseInt(item.productId);
      const product = products.find((p: any) => p.id === productId);
      return {
        productId,
        productName: product?.name || item.productName,
        quantity: item.quantity,
        unitPrice: item.price,
        price: item.price,
        total: item.quantity * item.price
      };
    });

    const invoiceData = {
      clientId: clientId ? parseInt(clientId) : null,
      branchId,
      branchCode,
      items: invoiceItems,
      total: total,
      discount: discountAmount,
      tax: 0,
      notes: notes || 'فاتورة نقطة بيع',
      invoiceNumber: `POS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      date: new Date().toISOString().split('T')[0],
      status: 'unpaid',
      paymentMethod,
      creatorName: posUser?.name || null,
      creatorPin: posUser?.pin || null
    };

    saveSaleMutation.mutate(invoiceData);
  };

  const handlePrint = (sale?: any) => {
    const saleData = sale || {
      invoiceNumber: `POS-${Date.now()}`,
      date: new Date().toISOString(),
      items,
      total,
      discount: discountAmount,
      paymentMethod,
      notes
    };

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    
    const clientName = clientId ? clients.find((c: any) => c.id === parseInt(clientId))?.name || 'عميل افتراضي' : 'عميل افتراضي';
    const printItems = saleData.items || items;

    printWindow.document.write(`
      <html dir="rtl">
        <head>
          <title>فاتورة ${saleData.invoiceNumber}</title>
          <style>
            body { font-family: Arial; margin: 20px; font-size: 14px; }
            .header { text-align: center; border-bottom: 2px solid #000; padding: 15px 0; margin-bottom: 15px; }
            .header h2 { margin: 0 0 5px; font-size: 22px; }
            .header h3 { margin: 0; font-size: 18px; color: #555; }
            .info { margin: 10px 0; }
            .info p { margin: 4px 0; }
            table { width: 100%; border-collapse: collapse; margin: 15px 0; }
            th, td { border: 1px solid #000; padding: 8px; text-align: center; }
            th { background: #f0f0f0; }
            .totals { text-align: left; margin-top: 15px; }
            .totals p { margin: 5px 0; font-size: 15px; }
            .totals .grand { font-size: 18px; font-weight: bold; }
            .footer { text-align: center; margin-top: 30px; font-size: 12px; color: #888; border-top: 1px dashed #ccc; padding-top: 10px; }
            @media print { .no-print { display: none; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>${branch?.name || 'نقطة البيع'}</h2>
            <h3>فاتورة نقطة بيع</h3>
          </div>
          <div class="info">
            <p><strong>رقم الفاتورة:</strong> ${saleData.invoiceNumber}</p>
            <p><strong>التاريخ:</strong> ${new Date(saleData.date || Date.now()).toLocaleDateString('ar-SA')}</p>
            <p><strong>العميل:</strong> ${clientName}</p>
            <p><strong>طريقة الدفع:</strong> ${saleData.paymentMethod || paymentMethod}</p>
            <p><strong>الكاشير:</strong> ${posUser?.name || '-'}</p>
          </div>
          <table>
            <thead>
              <tr><th>#</th><th>المنتج</th><th>الكمية</th><th>السعر</th><th>المجموع</th></tr>
            </thead>
            <tbody>
              ${printItems.map((item: any, i: number) => `
                <tr>
                  <td>${i + 1}</td>
                  <td>${item.productName}</td>
                  <td>${item.quantity}</td>
                  <td>${item.unitPrice || item.price} ريال</td>
                  <td>${Math.round((item.quantity || 0) * (item.unitPrice || item.price || 0))} ريال</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="totals">
            <p>المجموع الفرعي: ${formatNumber(printItems.reduce((s: number, i: any) => s + (i.quantity * (i.unitPrice || i.price || 0)), 0))} ريال</p>
            ${(parseFloat(saleData.discount) || discountAmount) > 0 ? `<p>الخصم: ${formatNumber(parseFloat(saleData.discount) || discountAmount)} ريال</p>` : ''}
            <p class="grand">المجموع الكلي: ${formatNumber(parseFloat(saleData.total) || total)} ريال</p>
          </div>
          <div class="footer">
            <p>شكراً لتسوقكم معنا</p>
          </div>
          <script>window.onload=function(){window.print();window.onafterprint=function(){window.close();}}</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleSaveAndPrint = () => {
    if (items.length === 0) {
      toast({ title: 'يجب إضافة منتج واحد على الأقل', variant: 'destructive' });
      return;
    }
    handlePrint();
    handleSave();
  };

  const filteredProducts = useMemo(() => {
    if (!productSearch) return products;
    const term = productSearch.toLowerCase();
    return products.filter((p: any) =>
      p.name?.toLowerCase().includes(term) ||
      p.code?.toLowerCase().includes(term) ||
      p.barcode?.includes(term)
    );
  }, [products, productSearch]);

  const BrandLogo = ({ size = 'lg' }: { size?: 'sm' | 'lg' }) => {
    const isLarge = size === 'lg';
    return (
      <div className="flex flex-col items-center">
        <div className="relative">
          <svg width={isLarge ? 80 : 56} height={isLarge ? 90 : 63} viewBox="0 0 80 90" fill="none">
            <path d="M40 0 L52 8 L48 8 L48 4 L40 4 L32 4 L32 8 L28 8 Z" fill="#C8A35A"/>
            <path d="M35 2 L40 -3 L45 2" fill="none" stroke="#C8A35A" strokeWidth="2.5"/>
            <path d="M30 6 L35 0 L40 -5 L45 0 L50 6" fill="none" stroke="#C8A35A" strokeWidth="2"/>
            <path d="M15 15 L40 8 L65 15 L65 60 L40 75 L15 60 Z" fill="none" stroke="#C8A35A" strokeWidth="3"/>
            <path d="M18 17 L40 11 L62 17 L62 58 L40 72 L18 58 Z" fill="rgba(200,163,90,0.1)"/>
            <rect x="28" y="28" width="24" height="30" rx="3" fill="none" stroke="#C8A35A" strokeWidth="2.5"/>
            <rect x="30" y="24" width="20" height="6" rx="1.5" fill="#C8A35A"/>
            <line x1="33" y1="36" x2="47" y2="36" stroke="#C8A35A" strokeWidth="1.5"/>
            <line x1="33" y1="41" x2="47" y2="41" stroke="#C8A35A" strokeWidth="1.5"/>
            <line x1="33" y1="46" x2="47" y2="46" stroke="#C8A35A" strokeWidth="1.5"/>
            <line x1="33" y1="51" x2="47" y2="51" stroke="#C8A35A" strokeWidth="1.5"/>
            <line x1="37" y1="33" x2="37" y2="54" stroke="#C8A35A" strokeWidth="1"/>
            <line x1="43" y1="33" x2="43" y2="54" stroke="#C8A35A" strokeWidth="1"/>
          </svg>
        </div>
        <p className={`font-bold mt-2 ${isLarge ? 'text-2xl' : 'text-lg'}`} style={{ color: '#C8A35A', fontFamily: 'Arial, sans-serif' }}>
          المحاسب الأعظم
        </p>
      </div>
    );
  };

  if (isStandalone && !codeVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a1a 50%, #0a0a0a 100%)' }} dir="rtl">
        <Card className="w-full max-w-md shadow-2xl border-0" style={{ background: 'rgba(20,20,20,0.95)', borderColor: '#C8A35A', borderWidth: '1px' }}>
          <CardHeader className="text-center pb-2">
            <BrandLogo />
            <CardTitle className="text-2xl font-bold text-white mt-3">{branch?.name || 'نقطة البيع'}</CardTitle>
            <p className="text-sm mt-1" style={{ color: '#C8A35A' }}>أدخل كود الفرع للمتابعة</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {codeError && (
              <div className="p-3 rounded-lg text-sm text-center" style={{ background: 'rgba(220,38,38,0.15)', border: '1px solid rgba(220,38,38,0.3)', color: '#fca5a5' }}>
                {codeError}
              </div>
            )}
            <div>
              <Label className="text-gray-300">كود الفرع</Label>
              <div className="relative mt-1">
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: '#C8A35A' }} />
                <Input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="أدخل كود الفرع..."
                  className="pr-10 text-center tracking-widest bg-black/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-[#C8A35A]"
                  onKeyDown={(e) => e.key === 'Enter' && handleVerifyCode()}
                />
              </div>
            </div>
            <Button
              onClick={handleVerifyCode}
              disabled={isVerifyingCode}
              className="w-full h-12 text-lg text-black font-bold hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #C8A35A, #E8C975)' }}
            >
              {isVerifyingCode ? 'جاري التحقق...' : 'دخول'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!posUser && isStandalone) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a1a 50%, #0a0a0a 100%)' }} dir="rtl">
        <Card className="w-full max-w-md shadow-2xl border-0" style={{ background: 'rgba(20,20,20,0.95)', borderColor: '#C8A35A', borderWidth: '1px' }}>
          <CardHeader className="text-center pb-2">
            <BrandLogo />
            <CardTitle className="text-2xl font-bold text-white mt-3">{branch?.name || 'نقطة البيع'}</CardTitle>
            <p className="text-sm mt-1" style={{ color: '#C8A35A' }}>تسجيل دخول الكاشير</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {loginError && (
              <div className="p-3 rounded-lg text-sm text-center" style={{ background: 'rgba(220,38,38,0.15)', border: '1px solid rgba(220,38,38,0.3)', color: '#fca5a5' }}>
                {loginError}
              </div>
            )}
            <div>
              <Label className="text-gray-300">اسم المستخدم</Label>
              <div className="relative mt-1">
                <User className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: '#C8A35A' }} />
                <Input
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  placeholder="أدخل اسمك..."
                  className="pr-10 bg-black/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-[#C8A35A]"
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                />
              </div>
            </div>
            <div>
              <Label className="text-gray-300">رمز PIN</Label>
              <div className="relative mt-1">
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4" style={{ color: '#C8A35A' }} />
                <Input
                  type="password"
                  value={loginPin}
                  onChange={(e) => setLoginPin(e.target.value)}
                  placeholder="****"
                  className="pr-10 text-center tracking-[0.5em] bg-black/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-[#C8A35A]"
                  maxLength={6}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                />
              </div>
            </div>
            <Button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="w-full h-12 text-lg text-black font-bold hover:opacity-90"
              style={{ background: 'linear-gradient(135deg, #C8A35A, #E8C975)' }}
            >
              {isLoggingIn ? 'جاري الدخول...' : 'دخول'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!posUser && !isStandalone) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1a1a 50%, #0a0a0a 100%)' }} dir="rtl">
        <Card className="max-w-md w-full shadow-2xl border-0" style={{ background: 'rgba(20,20,20,0.95)', borderColor: '#C8A35A', borderWidth: '1px' }}>
          <CardHeader className="text-center">
            <BrandLogo size="sm" />
            <CardTitle className="text-xl text-white mt-2">{branch?.name || 'نقطة البيع'}</CardTitle>
            <p className="text-sm" style={{ color: '#C8A35A' }}>أدخل اسمك ورمز PIN للوصول</p>
          </CardHeader>
          <CardContent className="space-y-4">
            {loginError && (
              <div className="p-3 rounded-lg text-sm text-center" style={{ background: 'rgba(220,38,38,0.15)', border: '1px solid rgba(220,38,38,0.3)', color: '#fca5a5' }}>
                {loginError}
              </div>
            )}
            <div>
              <Label className="text-gray-300">اسم المستخدم</Label>
              <Input value={loginName} onChange={(e) => setLoginName(e.target.value)} placeholder="أدخل اسمك..." className="mt-1 bg-black/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-[#C8A35A]" onKeyDown={(e) => e.key === 'Enter' && handleLogin()} />
            </div>
            <div>
              <Label className="text-gray-300">رمز PIN</Label>
              <Input type="password" value={loginPin} onChange={(e) => setLoginPin(e.target.value)} placeholder="****" className="mt-1 text-center tracking-[0.5em] bg-black/50 border-gray-700 text-white placeholder:text-gray-500 focus:border-[#C8A35A]" maxLength={6} onKeyDown={(e) => e.key === 'Enter' && handleLogin()} />
            </div>
            <Button onClick={handleLogin} disabled={isLoggingIn} className="w-full h-12 text-lg text-black font-bold hover:opacity-90" style={{ background: 'linear-gradient(135deg, #C8A35A, #E8C975)' }}>
              {isLoggingIn ? 'جاري الدخول...' : 'دخول'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn("bg-gray-50 min-h-screen", isStandalone && "p-0")} dir="rtl">
      {/* Header */}
      <div className="bg-white border-b shadow-sm sticky top-0 z-30">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
              <ShoppingCart className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-800">{branch?.name || 'نقطة البيع'}</h1>
              <p className="text-xs text-gray-500">الكاشير: {posUser?.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" />
              {new Date().toLocaleDateString('ar-SA')}
            </Badge>
            <Button variant="outline" size="sm" onClick={handleLogout} className="gap-1 text-red-600 border-red-200 hover:bg-red-50">
              <LogOut className="h-4 w-4" />
              خروج
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4">
        {/* Right side - Products */}
        <div className="lg:col-span-2 space-y-4">
          {/* Barcode scanner */}
          <Card>
            <CardContent className="p-3">
              <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 mb-2">
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-sm font-medium text-blue-700">مسح الباركود</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowCameraScanner(true)}
                    className="bg-white hover:bg-blue-100"
                  >
                    <Camera className="h-4 w-4 ml-1" />
                    كاميرا
                  </Button>
                </div>
                <Input
                  ref={barcodeInputRef}
                  placeholder="امسح الباركود هنا أو اضغط على الكاميرا..."
                  className="bg-white"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleBarcodeScann((e.target as HTMLInputElement).value);
                      (e.target as HTMLInputElement).value = '';
                    }
                  }}
                />
              </div>
              <div className="flex gap-2">
                <Popover open={productOpen} onOpenChange={setProductOpen}>
                  <PopoverTrigger asChild>
                    <Button className="bg-blue-600 hover:bg-blue-700 gap-1">
                      <Plus className="h-4 w-4" />
                      إضافة منتج
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 p-0" align="start">
                    <Command>
                      <CommandInput placeholder="ابحث عن منتج..." value={productSearch} onValueChange={setProductSearch} />
                      <CommandList className="max-h-60">
                        <CommandEmpty>لم يتم العثور على منتج</CommandEmpty>
                        <CommandGroup>
                          {filteredProducts.slice(0, 30).map((product: any) => (
                            <CommandItem
                              key={product.id}
                              value={`${product.name} ${product.code || ''}`}
                              onSelect={() => addProduct(product)}
                              className="flex justify-between"
                            >
                              <div>
                                <span className="font-medium">{product.name}</span>
                                {product.code && <span className="text-xs text-gray-400 mr-2">({product.code})</span>}
                              </div>
                              <span className="text-green-600 font-bold">{product.salePrice || product.price} ريال</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            </CardContent>
          </Card>

          {/* Items table */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Package className="h-5 w-5" />
                المنتجات ({items.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {items.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <ShoppingCart className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>لا توجد منتجات - امسح الباركود أو أضف منتج</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-y">
                      <tr>
                        <th className="px-4 py-2 text-right">المنتج</th>
                        <th className="px-4 py-2 text-center w-36">الكمية</th>
                        <th className="px-4 py-2 text-center">السعر</th>
                        <th className="px-4 py-2 text-center">المجموع</th>
                        <th className="px-4 py-2 w-12"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index} className="border-b hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium">{item.productName}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-center gap-1">
                              <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => updateQuantity(index, item.quantity - 1)}>
                                <Minus className="h-3 w-3" />
                              </Button>
                              <Input
                                type="number"
                                value={item.quantity}
                                onChange={(e) => updateQuantity(index, parseInt(e.target.value) || 0)}
                                className="w-16 h-8 text-center"
                                min="1"
                              />
                              <Button size="sm" variant="outline" className="h-8 w-8 p-0" onClick={() => updateQuantity(index, item.quantity + 1)}>
                                <Plus className="h-3 w-3" />
                              </Button>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <Input
                              type="number"
                              value={item.price}
                              onChange={(e) => {
                                const newPrice = parseFloat(e.target.value) || 0;
                                setItems(items.map((it, i) => i === index ? { ...it, price: newPrice } : it));
                              }}
                              className="w-24 h-8 text-center mx-auto"
                            />
                          </td>
                          <td className="px-4 py-3 text-center font-bold text-green-700">
                            {formatNumber(item.quantity * item.price)} ريال
                          </td>
                          <td className="px-4 py-3">
                            <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-red-500 hover:text-red-700" onClick={() => removeItem(index)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Today's invoices for this creator */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-blue-600" />
                  فواتيري اليوم
                  <Badge variant="secondary" className="text-xs">{todaySales.length}</Badge>
                </CardTitle>
                <div className="flex items-center gap-1">
                  <span className="text-xs text-gray-500">{todayStr}</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {salesLoading ? (
                <div className="p-4 text-center text-gray-500 text-sm">جاري التحميل...</div>
              ) : todaySales.length === 0 ? (
                <div className="p-6 text-center text-gray-400">
                  <Receipt className="h-10 w-10 mx-auto mb-2 opacity-30" />
                  <p className="text-sm">لا توجد فواتير لك اليوم</p>
                  <p className="text-xs mt-1">ابدأ ببيع المنتجات لتظهر هنا</p>
                </div>
              ) : (
                <div className="divide-y max-h-60 overflow-y-auto">
                  {todaySales.map((sale: any) => (
                    <div key={sale.id} className="px-4 py-2 flex items-center justify-between hover:bg-gray-50">
                      <div className="flex items-center gap-2">
                        <Hash className="h-3.5 w-3.5 text-gray-400" />
                        <div>
                          <span className="font-medium text-sm">{sale.invoiceNumber || sale.invoice_number}</span>
                          <span className="text-xs text-gray-500 mr-2">
                            {new Date(sale.date || Date.now()).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-green-700">{formatNumber(parseFloat(sale.total) || 0)} ريال</span>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => handlePrint(sale)}>
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="px-4 py-2 bg-gray-50 text-center">
                    <span className="text-sm font-bold text-gray-700">
                      إجمالي اليوم: {formatNumber(todaySales.reduce((sum: number, s: any) => sum + (parseFloat(s.total) || 0), 0))} ريال
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Left side - Summary & Payment */}
        <div className="space-y-4">
          {/* Client selection */}
          <Card>
            <CardContent className="p-3 space-y-3">
              <Label className="text-sm font-medium">العميل (اختياري)</Label>
              <Popover open={clientOpen} onOpenChange={setClientOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between h-9">
                    <span className="truncate">
                      {clientId ? clients.find((c: any) => c.id === parseInt(clientId))?.name || 'عميل افتراضي' : 'عميل افتراضي'}
                    </span>
                    <ChevronsUpDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="ابحث عن عميل..." />
                    <CommandList className="max-h-48">
                      <CommandEmpty>لا يوجد عملاء</CommandEmpty>
                      <CommandGroup>
                        <CommandItem value="default" onSelect={() => { setClientId(''); setClientOpen(false); }}>
                          <Check className={cn("ml-2 h-4 w-4", !clientId ? "opacity-100" : "opacity-0")} />
                          عميل افتراضي
                        </CommandItem>
                        {clients.map((client: any) => (
                          <CommandItem
                            key={client.id}
                            value={client.name}
                            onSelect={() => { setClientId(client.id.toString()); setClientOpen(false); }}
                          >
                            <Check className={cn("ml-2 h-4 w-4", clientId === client.id.toString() ? "opacity-100" : "opacity-0")} />
                            {client.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              <Label className="text-sm font-medium">طريقة الدفع</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="نقداً">نقداً</SelectItem>
                  <SelectItem value="شبكة">شبكة</SelectItem>
                  <SelectItem value="تحويل">تحويل بنكي</SelectItem>
                  <SelectItem value="آجل">آجل</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {/* Totals */}
          <Card className="bg-gradient-to-b from-white to-gray-50">
            <CardContent className="p-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">المجموع الفرعي</span>
                <span className="font-medium">{formatNumber(subtotal)} ريال</span>
              </div>
              
              <div>
                <Label className="text-sm">الخصم</Label>
                <div className="flex gap-1 mt-1">
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={discountText ?? discount}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                        setDiscountText(val);
                        setDiscount(val === '' ? 0 : parseFloat(val) || 0);
                      }
                    }}
                    onBlur={() => setDiscountText(undefined)}
                    placeholder="0"
                    className="h-9 flex-1"
                  />
                  <div className="flex border rounded-md overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setDiscountType('amount')}
                      className={`px-3 h-9 text-sm font-medium transition-colors ${discountType === 'amount' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                    >
                      ريال
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('percent')}
                      className={`px-3 h-9 text-sm font-medium transition-colors ${discountType === 'percent' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                    >
                      %
                    </button>
                  </div>
                </div>
                {discountType === 'percent' && discount > 0 && (
                  <p className="text-xs text-gray-500 mt-1">= {formatNumber(discountAmount)} ريال</p>
                )}
              </div>

              <div className="border-t pt-3">
                <div className="flex justify-between items-center">
                  <span className="text-lg font-bold">المجموع الكلي</span>
                  <span className="text-2xl font-bold text-green-700">{formatNumber(total)} ريال</span>
                </div>
              </div>

              <div>
                <Label className="text-sm">ملاحظات</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ملاحظات..."
                  className="mt-1 h-9"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Button
                  onClick={handleSave}
                  disabled={items.length === 0 || saveSaleMutation.isPending}
                  className="h-12 bg-green-600 hover:bg-green-700 text-base font-bold"
                >
                  {saveSaleMutation.isPending ? 'جاري الحفظ...' : '💾 حفظ'}
                </Button>
                <Button
                  onClick={handleSaveAndPrint}
                  disabled={items.length === 0 || saveSaleMutation.isPending}
                  className="h-12 bg-blue-600 hover:bg-blue-700 text-base font-bold"
                >
                  🖨️ حفظ وطباعة
                </Button>
              </div>
              <Button
                variant="outline"
                onClick={resetForm}
                disabled={items.length === 0}
                className="w-full h-9 text-red-600 border-red-200 hover:bg-red-50"
              >
                <X className="h-4 w-4 ml-1" />
                مسح الكل
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* نافذة ماسح الباركود بالكاميرا */}
      <Dialog open={showCameraScanner} onOpenChange={(open) => {
        if (!open && scannerRef.current) {
          scannerRef.current.clear();
          scannerRef.current = null;
        }
        setShowCameraScanner(open);
      }}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600" />
              مسح الباركود بالكاميرا
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div 
              id="pos-barcode-scanner" 
              className="w-full min-h-[300px] bg-gray-100 rounded-lg overflow-hidden"
              ref={(el) => {
                if (el && showCameraScanner && !scannerRef.current) {
                  let lastScannedCode = '';
                  let lastScanTime = 0;
                  
                  setTimeout(() => {
                    try {
                      scannerRef.current = new Html5QrcodeScanner(
                        "pos-barcode-scanner",
                        { 
                          fps: 10, 
                          qrbox: { width: 250, height: 150 },
                          supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA],
                          rememberLastUsedCamera: true
                        },
                        false
                      );
                      
                      scannerRef.current.render(
                        (decodedText: string) => {
                          const now = Date.now();
                          if (decodedText === lastScannedCode && now - lastScanTime < 500) {
                            return;
                          }
                          lastScannedCode = decodedText;
                          lastScanTime = now;
                          
                          const foundProduct = findProductByBarcode(decodedText);
                          
                          if (foundProduct) {
                            addProduct(foundProduct);
                            toast({ 
                              title: `✓ ${foundProduct.name}`,
                              duration: 1000
                            });
                          } else {
                            toast({ 
                              title: `الباركود "${decodedText}" غير مسجل`, 
                              variant: 'destructive',
                              duration: 2000
                            });
                          }
                        },
                        (error: string) => {
                        }
                      );
                    } catch (err) {
                      console.error('Failed to initialize scanner:', err);
                    }
                  }, 100);
                }
              }}
            />
            
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (scannerRef.current) {
                  scannerRef.current.clear();
                  scannerRef.current = null;
                }
                setShowCameraScanner(false);
              }}
              className="w-full"
            >
              <X className="h-4 w-4 ml-2" />
              إغلاق
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
