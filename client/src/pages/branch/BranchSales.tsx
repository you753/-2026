import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardHeader,
  CardContent,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Plus, Minus, Eye, Trash2, FileText, Receipt, Search, DollarSign, Calendar, TrendingUp, Printer, Edit, Check, ChevronsUpDown, AlertTriangle, Send, Camera, X, Lock, Unlock, User, Upload, Download, ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import ProtectedSection from '@/components/ProtectedSection';
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode';
import * as XLSX from 'xlsx';
import { exportToExcel } from '@/lib/excel-utils';

// Simple number formatting function
const formatNumber = (num: number | string) => {
  if (!num) return '0';
  const number = typeof num === 'string' ? parseFloat(num) : num;
  if (isNaN(number)) return '0';
  return Math.round(number).toString();
};

// مستويات حجم النافذة - 5 مستويات من صغير جداً إلى كبير جداً (مناسب للجوال)
const DIALOG_SIZE_LEVELS = [
  "w-[95vw] max-w-[320px] max-h-[60vh]",   // 0: صغير جداً - جوال صغير
  "w-[95vw] max-w-[400px] max-h-[70vh]",   // 1: صغير - جوال (افتراضي)
  "w-[95vw] max-w-xl max-h-[80vh]",        // 2: متوسط
  "w-[95vw] max-w-3xl max-h-[85vh]",       // 3: كبير
  "!max-w-[98vw] !max-h-[95vh] !w-[98vw]", // 4: كبير جداً
];

const getDialogSizeClass = (level: number) => {
  const clampedLevel = Math.max(0, Math.min(level, DIALOG_SIZE_LEVELS.length - 1));
  return DIALOG_SIZE_LEVELS[clampedLevel];
};

const ARABIC_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function formatArabicDate(dateStr: string | Date | null | undefined): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    const day = d.getUTCDate();
    const month = ARABIC_MONTHS[d.getUTCMonth()];
    const year = d.getUTCFullYear();
    return `${day} ${month} ${year}`;
  } catch { return '-'; }
}

interface BranchSalesProps {
  branchId: number;
}

export default function BranchSales({ branchId }: BranchSalesProps) {
  if (!branchId) return null;
  
  return (
    <ProtectedSection branchId={branchId} section="sales">
      <BranchSalesContent branchId={branchId} />
    </ProtectedSection>
  );
}

// دالة مساعدة لبناء URL مع كود الفرع
function buildBranchApiUrl(baseUrl: string, branchId: number): string {
  const branchCode = localStorage.getItem(`branchCode_${branchId}`);
  const separator = baseUrl.includes('?') ? '&' : '?';
  let url = `${baseUrl}${separator}branchId=${branchId}`;
  if (branchCode) {
    url += `&branchCode=${encodeURIComponent(branchCode)}`;
  }
  return url;
}

function BranchSalesContent({ branchId }: { branchId: number }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State for dialogs and selected items
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [showEditPriceDialog, setShowEditPriceDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  // مستويات حجم النافذة: 0=صغير جداً، 1=صغير، 2=متوسط، 3=كبير، 4=كبير جداً
  const [dialogSizeLevel, setDialogSizeLevel] = useState(1);
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [editingSale, setEditingSale] = useState<any>(null);
  const [editingPriceSale, setEditingPriceSale] = useState<any>(null);
  const [saleToDelete, setSaleToDelete] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [clientSearchOpen, setClientSearchOpen] = useState(false);
  const [productSearchOpen, setProductSearchOpen] = useState<{[key: number]: boolean}>({});
  const [priceEditForm, setPriceEditForm] = useState({
    total: 0,
    discount: 0,
    tax: 0
  });
  
  // حالات إضافة صنف جديد
  const [showAddProductDialog, setShowAddProductDialog] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const [newProductData, setNewProductData] = useState({
    name: '',
    barcode: '',
    quantity: 1,
    costPrice: 0,
    sellingPrice: 0
  });

  const ITEMS_PER_PAGE = 10;

  // Form state for new sale
  const [newSale, setNewSale] = useState<{
    clientId: string;
    date: string;
    items: Array<{ productId: string; quantity: number; price: number; quantityText?: string; priceText?: string }>;
    discount: number;
    discountText?: string;
    discountType: 'amount' | 'percent';
    tax: number;
    notes: string;
    status: string;
    paymentMethod: string;
    creatorName: string;
    creatorPin: string;
  }>({
    clientId: '',
    date: new Date().toISOString().split('T')[0],
    items: [
      { productId: '', quantity: 1, price: 0 }
    ],
    discount: 0,
    discountType: 'amount',
    tax: 0,
    notes: '',
    status: 'completed',
    paymentMethod: 'نقداً',
    creatorName: '',
    creatorPin: ''
  });
  
  // حالة فتح القفل للفاتورة
  const [unlockDialog, setUnlockDialog] = useState<{open: boolean; sale: any}>({open: false, sale: null});
  const [unlockPin, setUnlockPin] = useState('');
  
  // حالات استيراد/تصدير Excel
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportDateFrom, setExportDateFrom] = useState('');
  const [exportDateTo, setExportDateTo] = useState('');
  const [exportBatchSize, setExportBatchSize] = useState(20);
  const [exportBatchStart, setExportBatchStart] = useState(0);
  const [selectedExportIds, setSelectedExportIds] = useState<Set<number>>(new Set());
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importResults, setImportResults] = useState<any>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sortField, setSortField] = useState<'invoiceNumber' | 'date' | 'total' | ''>('');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  const handleSort = (field: 'invoiceNumber' | 'date' | 'total') => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
    setCurrentPage(1);
  };

  // Fetch branch data
  const { data: branch } = useQuery<any>({
    queryKey: [`/api/branches/${branchId}`],
    enabled: !!branchId,
  });

  // Fetch sales data with branch code for security
  const { data: sales = [], isLoading: salesLoading } = useQuery<any[]>({
    queryKey: ['/api/sales', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/sales', branchId));
      if (!response.ok) throw new Error('Failed to fetch sales');
      return response.json();
    },
  });

  // Fetch clients with branch code for security
  const { data: clients = [] } = useQuery<any[]>({
    queryKey: ['/api/clients', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/clients', branchId));
      if (!response.ok) throw new Error('Failed to fetch clients');
      return response.json();
    },
  });

  // Fetch products with branch code for security
  const { data: products = [] } = useQuery<any[]>({
    queryKey: ['/api/products', branchId],
    queryFn: async () => {
      const response = await fetch(buildBranchApiUrl('/api/products', branchId));
      if (!response.ok) throw new Error('Failed to fetch products');
      return response.json();
    },
  });

  // Fetch invoice creators for this branch
  const branchCode = localStorage.getItem(`branchCode_${branchId}`) || localStorage.getItem('branchCode');
  const { data: invoiceCreators = [] } = useQuery<any[]>({
    queryKey: ['/api/branch-invoice-creators', branchId],
    queryFn: async () => {
      const response = await fetch(`/api/branch-invoice-creators?branchId=${branchId}&branchCode=${branchCode}`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!branchId
  });

  // Fetch sales returns
  const { data: salesReturns = [] } = useQuery<any[]>({
    queryKey: ['/api/sales-returns'],
  });

  // Reset page to 1 when search term changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  // حساب الكمية المرتجعة لمنتج معين في فاتورة معينة
  const getReturnedQuantity = (saleId: number, productId: number): number => {
    if (!salesReturns || salesReturns.length === 0) return 0;
    
    let totalReturned = 0;
    const saleIdNum = Number(saleId);
    const productIdNum = Number(productId);
    
    for (const sr of salesReturns) {
      if (Number(sr.saleId) !== saleIdNum) continue;
      if (!sr.items || !Array.isArray(sr.items)) continue;
      for (const item of sr.items) {
        if (Number(item.productId) === productIdNum) {
          totalReturned += Number(item.quantity || 0);
        }
      }
    }
    
    return totalReturned;
  };

  // إضافة منتج جديد من المبيعات
  const addProductMutation = useMutation({
    mutationFn: async (productData: typeof newProductData) => {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: productData.name,
          barcode: productData.barcode || undefined,
          quantity: productData.quantity,
          purchasePrice: productData.costPrice,
          salePrice: productData.sellingPrice,
          branchId: branchId
        })
      });
      if (!response.ok) throw new Error('فشل في إضافة المنتج');
      return response.json();
    },
    onSuccess: (newProduct: any) => {
      queryClient.invalidateQueries({ queryKey: ['/api/products', branchId] });
      
      if (newProduct && newProduct.id) {
        // إضافة المنتج للفاتورة مباشرة
        const updatedItems = [...newSale.items];
        updatedItems.push({
          productId: newProduct.id.toString(),
          quantity: newProductData.quantity,
          price: newProductData.sellingPrice
        });
        setNewSale({ ...newSale, items: updatedItems });
        
        toast({
          title: "✅ تم الإضافة",
          description: `تم إضافة "${newProductData.name}" للفاتورة`,
        });
      }
      
      setShowAddProductDialog(false);
      setNewProductData({ name: '', barcode: '', quantity: 1, costPrice: 0, sellingPrice: 0 });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ",
        description: error.message || "فشل في إضافة المنتج",
        variant: "destructive",
      });
    }
  });

  // Add sale mutation
  const addSaleMutation = useMutation({
    mutationFn: async (saleData: any) => {
      // إضافة branchCode للمصادقة
      const branchCode = localStorage.getItem(`branchCode_${branchId}`);
      const dataWithBranchCode = {
        ...saleData,
        branchId,
        branchCode
      };
      const response = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(dataWithBranchCode)
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        console.error('فشل في إنشاء الفاتورة:', result);
        throw new Error(result.message || 'Failed to create sale');
      }
      return result;
    },
    onSuccess: (data) => {
      toast({ title: 'تم حفظ الفاتورة بنجاح', description: `فاتورة رقم ${data.invoiceNumber}` });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      setShowAddDialog(false);
      setNewSale({
        clientId: '',
        date: new Date().toISOString().split('T')[0],
        items: [{ productId: '', quantity: 1, price: 0 }],
        discount: 0,
        discountType: 'amount',
        tax: 0,
        notes: '',
        status: 'completed',
        paymentMethod: 'نقداً',
        creatorName: '',
        creatorPin: ''
      });
    },
    onError: (error: any) => {
      console.error('خطأ في حفظ الفاتورة:', error);
      toast({ 
        title: 'خطأ في حفظ الفاتورة', 
        description: error.message || 'حدث خطأ غير متوقع',
        variant: 'destructive' 
      });
    }
  });

  // Send to client account mutation
  const sendToClientAccountMutation = useMutation({
    mutationFn: async (saleId: number) => {
      const response = await fetch(`/api/sales/${saleId}/send-to-client-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include'
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'فشل في إرسال الرصيد');
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "✅ تم إرسال الرصيد بنجاح",
        description: data.message || "تم إضافة رصيد الفاتورة إلى حساب العميل",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في إرسال الرصيد",
        description: error.message || "حدث خطأ أثناء إرسال رصيد الفاتورة إلى حساب العميل",
        variant: "destructive",
      });
    },
  });

  // Delete sale mutation
  const deleteSaleMutation = useMutation({
    mutationFn: async (saleId: string) => {
      const response = await fetch(`/api/sales/${saleId}`, { method: 'DELETE', credentials: 'include' });
      if (!response.ok) throw new Error('Failed to delete sale');
      return response.json();
    },
    onSuccess: (data, saleId) => {
      const deletedSale = saleToDelete;
      toast({ 
        title: '✓ تم الحذف بنجاح',
        description: deletedSale ? `تم حذف الفاتورة "${deletedSale.invoiceNumber}" بنجاح` : 'تم حذف الفاتورة بنجاح'
      });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      setShowDeleteDialog(false);
      setSaleToDelete(null);
      setIsDeleting(false);
    },
    onError: () => {
      toast({ title: 'خطأ في حذف الفاتورة', variant: 'destructive' });
      setIsDeleting(false);
    }
  });

  // Edit sale mutation
  const editSaleMutation = useMutation({
    mutationFn: async (saleData: any) => {
      const response = await fetch(`/api/sales/${saleData.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(saleData)
      });
      if (!response.ok) throw new Error('Failed to edit sale');
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: 'تم تعديل الفاتورة بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      setShowEditDialog(false);
      setEditingSale(null);
    },
    onError: () => {
      toast({ title: 'خطأ في تعديل الفاتورة', variant: 'destructive' });
    }
  });

  // Edit sale price mutation
  const editSalePriceMutation = useMutation({
    mutationFn: async (priceData: any) => {
      const response = await fetch(`/api/sales/${editingPriceSale.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editingPriceSale,
          total: priceData.total,
          grandTotal: priceData.total,
          discount: priceData.discount,
          tax: priceData.tax
        })
      });
      if (!response.ok) throw new Error('Failed to edit sale price');
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: 'تم تعديل السعر بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      setShowEditPriceDialog(false);
      setEditingPriceSale(null);
    },
    onError: () => {
      toast({ title: 'خطأ في تعديل السعر', variant: 'destructive' });
    }
  });

  // Helper functions
  const getClientName = (clientId: string | number | null | undefined) => {
    if (!clientId || clientId === '' || clientId === 'null') {
      return 'عميل افتراضي';
    }
    const client = clients.find((c: any) => c.id.toString() === clientId.toString());
    // إذا كان العميل رقم 16 (العميل الافتراضي)، نعرض "عميل افتراضي"
    if (clientId.toString() === '16') {
      return 'عميل افتراضي';
    }
    return client?.name || `عميل رقم ${clientId}`;
  };

  const handleEdit = (sale: any) => {
    setEditingSale({
      ...sale,
      clientId: sale.clientId.toString(),
      items: sale.items?.map((item: any) => ({
        productId: item.productId.toString(),
        quantity: item.quantity,
        price: item.unitPrice || item.price
      })) || [{ productId: '', quantity: 1, price: 0 }]
    });
    setShowEditDialog(true);
  };

  const handleEditSalePrice = (sale: any) => {
    setEditingPriceSale(sale);
    setPriceEditForm({
      total: parseFloat(sale.total || sale.grandTotal) || 0,
      discount: parseFloat(sale.discount) || 0,
      tax: parseFloat(sale.tax) || 0
    });
    setShowEditPriceDialog(true);
  };

  // دالة التحقق من القفل قبل التعديل
  const handleLockedAction = (sale: any, action: 'edit' | 'delete' | 'view') => {
    if (sale.is_locked && sale.creator_pin) {
      setUnlockDialog({ open: true, sale: { ...sale, pendingAction: action } });
    } else {
      executeAction(sale, action);
    }
  };

  // تنفيذ العملية بعد فتح القفل أو إذا لم تكن مقفلة
  const executeAction = (sale: any, action: string) => {
    if (action === 'view') {
      setSelectedSale(sale);
      setShowViewDialog(true);
    } else if (action === 'edit') {
      const items = Array.isArray(sale.items) ? sale.items : [];
      const mappedItems = items.map((item: any) => {
        const price = item.price || item.unitPrice || item.unit_price || 0;
        const quantity = item.quantity || 1;
        const productId = item.productId || item.product_id;
        return {
          productId: productId ? String(productId) : '',
          productName: item.productName || item.product_name || '',
          quantity: quantity,
          price: price,
          total: item.total || (quantity * price) || 0
        };
      });
      const clientId = sale.clientId || sale.client_id;
      setEditingSale({
        ...sale,
        clientId: clientId ? String(clientId) : '',
        items: mappedItems.length > 0 ? mappedItems : [{ productId: '', productName: '', quantity: 1, price: 0, total: 0 }],
        discount: sale.discount || 0,
        notes: sale.notes || ''
      });
      setShowEditDialog(true);
    } else if (action === 'delete') {
      confirmDeleteSale(sale);
    }
  };

  // التحقق من الرمز وفتح القفل
  const handleUnlock = () => {
    if (unlockDialog.sale && unlockPin === unlockDialog.sale.creator_pin) {
      toast({ title: "✅ تم فتح القفل", description: "يمكنك الآن تعديل الفاتورة" });
      executeAction(unlockDialog.sale, unlockDialog.sale.pendingAction);
      setUnlockDialog({ open: false, sale: null });
      setUnlockPin('');
    } else {
      toast({ title: "❌ رمز خاطئ", description: "الرمز المدخل غير صحيح", variant: "destructive" });
    }
  };

  const confirmDeleteSale = (sale: any) => {
    setSaleToDelete(sale);
    setShowDeleteDialog(true);
  };

  const handleDeleteSale = async () => {
    if (!saleToDelete) return;
    
    setIsDeleting(true);
    deleteSaleMutation.mutate(saleToDelete.id);
  };

  const handleSendToClientAccount = (sale: any) => {
    const clientName = getClientName(sale.clientId);
    if (confirm(`هل تريد إضافة رصيد هذه الفاتورة (${formatNumber(parseFloat(sale.total))} ريال) إلى حساب ${clientName}؟`)) {
      sendToClientAccountMutation.mutate(sale.id);
    }
  };

  const addItemToSale = () => {
    setNewSale({
      ...newSale,
      items: [...newSale.items, { productId: '', quantity: 1, price: 0 }]
    });
  };

  const removeItemFromSale = (index: number) => {
    if (newSale.items.length > 1) {
      setNewSale({
        ...newSale,
        items: newSale.items.filter((_, i) => i !== index)
      });
    }
  };

  const updateSaleItem = (index: number, field: string, value: any) => {
    const updatedItems = [...newSale.items];
    
    // الحفاظ على productId الحالي عند تحديث حقول أخرى
    const currentItem = updatedItems[index];
    updatedItems[index] = { ...currentItem, [field]: value };
    
    const updatedSale = { ...newSale, items: updatedItems };
    setNewSale(updatedSale);
  };

  const calculateTotal = () => {
    const subtotal = newSale.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    // حساب الخصم حسب النوع
    let discountAmount = 0;
    if (newSale.discountType === 'percent') {
      discountAmount = (subtotal * newSale.discount) / 100;
    } else {
      discountAmount = newSale.discount;
    }
    return subtotal - discountAmount + newSale.tax;
  };
  
  // حساب قيمة الخصم الفعلية
  const getDiscountAmount = () => {
    const subtotal = newSale.items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    if (newSale.discountType === 'percent') {
      return (subtotal * newSale.discount) / 100;
    }
    return newSale.discount;
  };

  // Filter sales based on search term
  const filteredSales = useMemo(() => {
    if (!Array.isArray(sales)) return [];
    
    let result = sales;
    if (searchTerm) {
      result = result.filter((sale: any) => 
        sale.invoiceNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        getClientName(sale.clientId).toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (sortField) {
      result = [...result].sort((a: any, b: any) => {
        let valA: any, valB: any;
        if (sortField === 'invoiceNumber') {
          const numA = parseInt((a.invoiceNumber || '').replace(/\D/g, '')) || 0;
          const numB = parseInt((b.invoiceNumber || '').replace(/\D/g, '')) || 0;
          valA = numA || a.id || 0;
          valB = numB || b.id || 0;
        } else if (sortField === 'date') {
          valA = a.date ? new Date(a.date).getTime() : 0;
          valB = b.date ? new Date(b.date).getTime() : 0;
        } else if (sortField === 'total') {
          valA = parseFloat(a.total || a.grandTotal || 0);
          valB = parseFloat(b.total || b.grandTotal || 0);
        }
        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [sales, searchTerm, clients, sortField, sortDirection]);

  // Calculate statistics
  
  const totalSales = Array.isArray(sales) ? sales.reduce((sum: number, sale: any) => sum + (parseFloat(sale.total || sale.grandTotal) || 0), 0) : 0;
  const completedSales = Array.isArray(sales) ? sales.filter((sale: any) => sale.status === 'completed' || sale.status === 'unpaid').length : 0;
  const averageSale = Array.isArray(sales) && sales.length > 0 ? totalSales / sales.length : 0;
  
  // إحصائيات حسب طريقة الدفع
  const paymentStats = useMemo(() => {
    if (!Array.isArray(sales)) return { cash: 0, network: 0, credit: 0, cashCount: 0, networkCount: 0, creditCount: 0 };
    
    let cash = 0, network = 0, credit = 0;
    let cashCount = 0, networkCount = 0, creditCount = 0;
    
    sales.forEach((sale: any) => {
      const total = parseFloat(sale.total || sale.grandTotal) || 0;
      const method = (sale.paymentMethod || '').toString().trim();
      
      if (method === 'شبكة' || method.includes('card') || method.includes('بطاقة')) {
        network += total;
        networkCount++;
      } else if (method === 'آجل' || method.includes('تحويل') || method.includes('transfer') || method.includes('credit')) {
        credit += total;
        creditCount++;
      } else {
        // نقداً أو أي قيمة أخرى/فارغة
        cash += total;
        cashCount++;
      }
    });
    
    return { cash, network, credit, cashCount, networkCount, creditCount };
  }, [sales]);

  const getFilteredExportSales = () => {
    if (!sales || sales.length === 0) return [];
    let filtered = [...sales];
    if (exportDateFrom || exportDateTo) {
      filtered = filtered.filter((sale: any) => {
        if (!sale.date) return false;
        let saleDate = '';
        try {
          const d = new Date(sale.date);
          const year = d.getUTCFullYear();
          const month = String(d.getUTCMonth() + 1).padStart(2, '0');
          const day = String(d.getUTCDate()).padStart(2, '0');
          saleDate = `${year}-${month}-${day}`;
        } catch {
          return false;
        }
        if (exportDateFrom && saleDate < exportDateFrom) return false;
        if (exportDateTo && saleDate > exportDateTo) return false;
        return true;
      });
    }
    if (sortField) {
      filtered.sort((a: any, b: any) => {
        let valA: any, valB: any;
        if (sortField === 'invoiceNumber') {
          const numA = parseInt((a.invoiceNumber || '').replace(/\D/g, '')) || 0;
          const numB = parseInt((b.invoiceNumber || '').replace(/\D/g, '')) || 0;
          valA = numA || a.id || 0;
          valB = numB || b.id || 0;
        } else if (sortField === 'date') {
          valA = a.date ? new Date(a.date).getTime() : 0;
          valB = b.date ? new Date(b.date).getTime() : 0;
        } else if (sortField === 'total') {
          valA = parseFloat(a.total || a.grandTotal || 0);
          valB = parseFloat(b.total || b.grandTotal || 0);
        }
        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return filtered;
  };

  const handleExportExcel = async () => {
    if (!sales || sales.length === 0) {
      toast({ title: "لا توجد بيانات", description: "لا توجد فواتير للتصدير", variant: "destructive" });
      return;
    }
    const salesToExport = selectedExportIds.size > 0
      ? sales.filter((s: any) => selectedExportIds.has(s.id))
      : sales;

    if (salesToExport.length === 0) {
      toast({ title: "لا توجد بيانات", description: "اختر فاتورة واحدة على الأقل", variant: "destructive" });
      return;
    }
    try {
      const exportData = salesToExport.map((sale: any) => {
        const items = Array.isArray(sale.items) ? sale.items : [];
        const itemsText = items.map((item: any, i: number) => {
          const product = products.find((p: any) => p.id?.toString() === item.productId?.toString());
          const name = product?.name || item.productName || `منتج ${item.productId}`;
          return `${name} × ${item.quantity} × ${item.unitPrice || item.price || 0}`;
        }).join(' | ');

        return {
          'رقم الفاتورة': sale.invoiceNumber || '',
          'التاريخ': formatArabicDate(sale.date),
          'العميل': getClientName(sale.clientId),
          'طريقة الدفع': sale.paymentMethod || 'نقداً',
          'الأصناف': itemsText,
          'الإجمالي': parseFloat(sale.total || sale.grandTotal) || 0,
          'الخصم': parseFloat(sale.discount) || 0,
          'الضريبة': parseFloat(sale.tax) || 0,
          'الصافي': (parseFloat(sale.total || sale.grandTotal) || 0) - (parseFloat(sale.discount) || 0),
          'الحالة': sale.status === 'completed' ? 'مكتملة' : sale.status === 'unpaid' ? 'غير مدفوعة' : sale.status || '',
          'صاحب الفاتورة': sale.creator_name || '',
          'ملاحظات': sale.notes || '',
        };
      });

      await exportToExcel(exportData, `فواتير_مبيعات_الفرع_${branchId}.xlsx`, 'فواتير المبيعات');
      toast({ title: "تم التصدير بنجاح", description: `تم تصدير ${salesToExport.length} فاتورة بنجاح` });
      setShowExportDialog(false);
      setSelectedExportIds(new Set());
    } catch (error) {
      console.error('Error exporting:', error);
      toast({ title: "خطأ في التصدير", description: "حدث خطأ أثناء تصدير البيانات", variant: "destructive" });
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setSelectedFile(file);
  };

  const resetImportDialog = (open: boolean) => {
    setShowImportDialog(open);
    if (!open) {
      setSelectedFile(null);
      setIsImporting(false);
      setImportProgress(0);
      setImportResults(null);
    }
  };

  const handleImportExcel = async () => {
    if (!selectedFile) {
      toast({ title: "خطأ", description: "يرجى اختيار ملف Excel أولاً", variant: "destructive" });
      return;
    }

    setIsImporting(true);
    setImportProgress(0);
    setImportResults(null);

    try {
      const data = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      setImportProgress(20);

      const branchCode = localStorage.getItem(`branchCode_${branchId}`);
      let successCount = 0;
      let errorCount = 0;

      for (let i = 0; i < jsonData.length; i++) {
        const row: any = jsonData[i];
        setImportProgress(20 + ((i + 1) / jsonData.length) * 70);

        try {
          const itemsText = row['الأصناف'] || row['Items'] || '';
          const items = itemsText.split('|').map((itemStr: string) => {
            const parts = itemStr.trim().split('×').map((s: string) => s.trim());
            const productName = (parts[0] || '').trim();
            const quantity = parseFloat(parts[1]) || 1;
            const price = parseFloat(parts[2]) || 0;

            const matchedProduct = products.find((p: any) => 
              p.name?.trim() === productName || 
              p.code?.trim() === productName ||
              p.name?.trim().includes(productName) ||
              productName.includes(p.name?.trim())
            );

            return {
              productId: matchedProduct?.id?.toString() || '',
              productName: matchedProduct?.name || productName,
              quantity,
              price,
              unitPrice: price,
              total: price * quantity
            };
          }).filter((item: any) => item.productName);

          if (items.length === 0) {
            errorCount++;
            continue;
          }

          const paymentMethod = row['طريقة الدفع'] || row['Payment Method'] || 'نقداً';
          const clientName = row['العميل'] || row['Client'] || '';
          const matchedClient = clients.find((c: any) => c.name === clientName);

          const discount = parseFloat(row['الخصم'] || row['Discount'] || '0');
          const tax = parseFloat(row['الضريبة'] || row['Tax'] || '0');
          const itemsTotal = items.reduce((sum: number, item: any) => sum + (item.price * item.quantity), 0);
          const total = itemsTotal - discount + tax;

          let rawDate = row['التاريخ'] || row['Date'] || '';
          let parsedDate = new Date().toISOString().split('T')[0];
          if (rawDate) {
            const arabicMonthMap: Record<string, number> = {
              'يناير': 0, 'فبراير': 1, 'مارس': 2, 'أبريل': 3, 'مايو': 4, 'يونيو': 5,
              'يوليو': 6, 'أغسطس': 7, 'سبتمبر': 8, 'أكتوبر': 9, 'نوفمبر': 10, 'ديسمبر': 11
            };
            const parts = rawDate.toString().trim().split(/\s+/);
            if (parts.length === 3) {
              const day = parseInt(parts[0]);
              const monthName = parts[1];
              const year = parseInt(parts[2]);
              if (arabicMonthMap[monthName] !== undefined && !isNaN(day) && !isNaN(year)) {
                const m = arabicMonthMap[monthName];
                parsedDate = `${year}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              }
            }
            if (parsedDate === new Date().toISOString().split('T')[0] && rawDate !== parsedDate) {
              const testDate = new Date(rawDate);
              if (!isNaN(testDate.getTime())) {
                parsedDate = testDate.toISOString().split('T')[0];
              }
            }
          }

          const saleData = {
            branchId,
            branchCode,
            clientId: matchedClient?.id || null,
            date: parsedDate,
            items,
            total,
            discount,
            tax,
            notes: row['ملاحظات'] || row['Notes'] || '',
            paymentMethod,
            status: 'completed',
            creatorName: row['صاحب الفاتورة'] || row['Creator'] || '',
          };

          const response = await fetch('/api/sales', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(saleData),
          });

          if (response.ok) {
            successCount++;
          } else {
            errorCount++;
          }
        } catch {
          errorCount++;
        }
      }

      setImportProgress(100);
      setImportResults({ total: jsonData.length, success: successCount, errors: errorCount });
      queryClient.invalidateQueries({ queryKey: ['/api/sales'] });
      queryClient.invalidateQueries({ queryKey: ['/api/products'] });
      queryClient.invalidateQueries({ queryKey: ['/api/clients'] });

      toast({
        title: "تم الاستيراد",
        description: `تم استيراد ${successCount} فاتورة من أصل ${jsonData.length}`,
      });
    } catch (error) {
      console.error('Error importing:', error);
      toast({ title: "خطأ في الاستيراد", description: "حدث خطأ أثناء استيراد البيانات", variant: "destructive" });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header with statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="flex items-center p-4">
            <div className="flex items-center space-x-2 space-x-reverse">
              <Receipt className="h-8 w-8 text-blue-600" />
              <div>
                <p className="text-xs font-medium text-gray-600">إجمالي الفواتير</p>
                <p className="text-xl font-bold">{sales.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center p-4">
            <div className="flex items-center space-x-2 space-x-reverse">
              <DollarSign className="h-8 w-8 text-green-600" />
              <div>
                <p className="text-xs font-medium text-gray-600">إجمالي المبيعات</p>
                <p className="text-xl font-bold text-green-600">{formatNumber(Math.round(totalSales))} ريال</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center p-4">
            <div className="flex items-center space-x-2 space-x-reverse">
              <TrendingUp className="h-8 w-8 text-purple-600" />
              <div>
                <p className="text-xs font-medium text-gray-600">متوسط الفاتورة</p>
                <p className="text-xl font-bold text-purple-600">{formatNumber(Math.round(averageSale))} ريال</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center p-4">
            <div className="flex items-center space-x-2 space-x-reverse">
              <Calendar className="h-8 w-8 text-orange-600" />
              <div>
                <p className="text-xs font-medium text-gray-600">الفواتير المكتملة</p>
                <p className="text-xl font-bold text-orange-600">{completedSales}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* إحصائيات طرق الدفع */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-t-4 border-t-green-500" data-testid="card-cash-sales">
          <CardContent className="p-4">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-gray-600">مبيعات نقداً</p>
                <p className="text-2xl font-bold text-green-600" data-testid="text-cash-total">{formatNumber(Math.round(paymentStats.cash))} ريال</p>
              </div>
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200" data-testid="badge-cash-count">
                {paymentStats.cashCount} فاتورة
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-blue-500" data-testid="card-network-sales">
          <CardContent className="p-4">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-gray-600">مبيعات شبكة</p>
                <p className="text-2xl font-bold text-blue-600" data-testid="text-network-total">{formatNumber(Math.round(paymentStats.network))} ريال</p>
              </div>
              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200" data-testid="badge-network-count">
                {paymentStats.networkCount} فاتورة
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-t-4 border-t-orange-500" data-testid="card-credit-sales">
          <CardContent className="p-4">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-medium text-gray-600">مبيعات آجلة</p>
                <p className="text-2xl font-bold text-orange-600" data-testid="text-credit-total">{formatNumber(Math.round(paymentStats.credit))} ريال</p>
              </div>
              <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200" data-testid="badge-credit-count">
                {paymentStats.creditCount} فاتورة
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Header with search and add button */}
      <div className="flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold">فواتير المبيعات</h2>
            <p className="text-gray-600">إدارة فواتير المبيعات والتحكم بالمبيعات</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:justify-end flex-wrap">
          <Button 
            onClick={() => setShowAddDialog(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 w-full sm:w-auto"
            data-testid="button-add-sale"
          >
            <Plus className="h-4 w-4 ml-2" />
            إضافة فاتورة
          </Button>
          
          <Button 
            onClick={() => setShowExportDialog(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 w-full sm:w-auto"
            disabled={!sales || sales.length === 0}
          >
            <Download className="h-4 w-4 ml-2" />
            تصدير Excel
          </Button>
          
          <Button 
            onClick={() => setShowImportDialog(true)}
            className="bg-orange-600 hover:bg-orange-700 text-white px-4 py-2 w-full sm:w-auto"
          >
            <Upload className="h-4 w-4 ml-2" />
            استيراد Excel
          </Button>
          
          <div className="relative w-full sm:w-64">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
            <Input
              placeholder="البحث في الفواتير..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pr-10"
              data-testid="input-search-sales"
            />
          </div>
        </div>
      </div>

      {/* Add Sale Dialog */}
      <Dialog open={showAddDialog} onOpenChange={(open) => {
        setShowAddDialog(open);
        if (!open) setDialogSizeLevel(1);
      }}>
        <DialogContent 
          className={cn(
            "overflow-y-auto transition-all duration-300",
            getDialogSizeClass(dialogSizeLevel)
          )} 
          dir="rtl"
        >
          <DialogHeader className="flex flex-row items-center justify-between">
            <DialogTitle>إضافة فاتورة مبيعات جديدة</DialogTitle>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDialogSizeLevel(prev => Math.max(0, prev - 1))}
                className="h-8 w-8 rounded-full hover:bg-gray-100"
                title="تصغير"
                disabled={dialogSizeLevel <= 0}
                data-testid="button-decrease-dialog-size"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDialogSizeLevel(prev => Math.min(4, prev + 1))}
                className="h-8 w-8 rounded-full hover:bg-gray-100"
                title="تكبير"
                disabled={dialogSizeLevel >= 4}
                data-testid="button-increase-dialog-size"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-6 mt-4">
            {/* Client Selection */}
            <div>
              <Label>العميل (اختياري)</Label>
              <Popover open={clientSearchOpen} onOpenChange={setClientSearchOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                      "w-full justify-between mt-1",
                      !newSale.clientId && "text-muted-foreground"
                    )}
                    data-testid="client-search-button"
                  >
                    {newSale.clientId
                      ? clients.find((c: any) => c.id.toString() === newSale.clientId.toString())?.name || "عميل افتراضي"
                      : "عميل افتراضي"}
                    <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="ابحث عن عميل..." />
                    <CommandList>
                      <CommandEmpty>لا توجد نتائج</CommandEmpty>
                      <CommandGroup>
                        {clients && clients.length > 0 ? (
                          clients.map((client: any) => (
                            <CommandItem
                              key={client.id}
                              value={client.name}
                              onSelect={() => {
                                setNewSale({...newSale, clientId: client.id.toString()});
                                setClientSearchOpen(false);
                              }}
                              data-testid={`client-option-${client.id}`}
                            >
                              <Check
                                className={cn(
                                  "ml-2 h-4 w-4",
                                  client.id.toString() === newSale.clientId.toString() ? "opacity-100" : "opacity-0"
                                )}
                              />
                              {client.name} - {client.phone || 'بدون هاتف'}
                            </CommandItem>
                          ))
                        ) : (
                          <CommandItem disabled>لا توجد عملاء</CommandItem>
                        )}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Creator Selection - اختيار منشئ الفاتورة */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm">صاحب الفاتورة</Label>
                {invoiceCreators.length > 0 ? (
                  <Select
                    value={newSale.creatorName}
                    onValueChange={(value) => {
                      const creator = invoiceCreators.find((c: any) => c.name === value);
                      setNewSale({
                        ...newSale, 
                        creatorName: value,
                        creatorPin: creator?.pin || ''
                      });
                    }}
                  >
                    <SelectTrigger className="mt-1 h-9 text-sm" data-testid="input-creator-name">
                      <SelectValue placeholder="اختر المستخدم..." />
                    </SelectTrigger>
                    <SelectContent>
                      {invoiceCreators.filter((c: any) => c.is_active !== false).map((creator: any) => (
                        <SelectItem key={creator.id} value={creator.name}>
                          {creator.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={newSale.creatorName}
                    onChange={(e) => setNewSale({...newSale, creatorName: e.target.value})}
                    className="mt-1 h-9 text-sm"
                    placeholder="أدخل اسمك..."
                    data-testid="input-creator-name"
                  />
                )}
              </div>
              <div>
                <Label className="text-sm">رمز القفل (PIN)</Label>
                <Input
                  type="text"
                  value={newSale.creatorPin}
                  readOnly
                  className="mt-1 h-9 text-sm text-center bg-gray-50"
                  placeholder="يتم تعبئته تلقائياً..."
                  maxLength={6}
                  data-testid="input-creator-pin"
                />
              </div>
            </div>
            
            {/* Date Field */}
            <div>
              <Label>التاريخ</Label>
              <Input
                type="date"
                value={newSale.date}
                onChange={(e) => setNewSale({...newSale, date: e.target.value})}
                className="mt-1"
                data-testid="input-sale-date"
              />
            </div>

            {/* Payment Method Field */}
            <div>
              <Label>طريقة الدفع</Label>
              <Select
                value={newSale.paymentMethod}
                onValueChange={(value) => setNewSale({...newSale, paymentMethod: value})}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="اختر طريقة الدفع" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="نقداً">نقداً</SelectItem>
                  <SelectItem value="شبكة">شبكة</SelectItem>
                  <SelectItem value="آجل">آجل</SelectItem>
                  <SelectItem value="تحويل">تحويل</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* حقل الباركود لقارئ الباركود */}
            <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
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
                placeholder="امسح الباركود هنا أو اضغط على الكاميرا..."
                className="bg-white"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const barcode = (e.target as HTMLInputElement).value.trim();
                    if (barcode) {
                      const foundProduct = products.find((p: any) => 
                        p.barcode === barcode || p.code === barcode
                      );
                      if (foundProduct) {
                        const price = parseFloat(foundProduct.salePrice || foundProduct.price) || 0;
                        const existingIndex = newSale.items.findIndex(item => item.productId === foundProduct.id.toString());
                        
                        if (existingIndex >= 0) {
                          const updatedItems = [...newSale.items];
                          updatedItems[existingIndex].quantity += 1;
                          setNewSale({ ...newSale, items: updatedItems });
                          toast({ title: `تم زيادة كمية ${foundProduct.name}` });
                        } else {
                          const updatedItems = [...newSale.items];
                          if (updatedItems.length === 1 && !updatedItems[0].productId) {
                            updatedItems[0] = { productId: foundProduct.id.toString(), quantity: 1, price };
                          } else {
                            updatedItems.push({ productId: foundProduct.id.toString(), quantity: 1, price });
                          }
                          setNewSale({ ...newSale, items: updatedItems });
                          toast({ title: `تم إضافة ${foundProduct.name}` });
                        }
                        (e.target as HTMLInputElement).value = '';
                      } else {
                        toast({ title: 'لم يتم العثور على المنتج', variant: 'destructive' });
                      }
                    }
                  }
                }}
              />
            </div>

            {/* Items Section */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <Label className="text-lg font-semibold">منتجات الفاتورة</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setShowAddProductDialog(true)}
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    <Plus className="h-4 w-4 ml-1" />
                    صنف جديد
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const newItem = { productId: '', quantity: 1, price: 0 };
                      const updatedSale = {...newSale, items: [...newSale.items, newItem]};
                      setNewSale(updatedSale);
                    }}
                    className="bg-green-50 hover:bg-green-100 text-green-700"
                  >
                    <Plus className="h-4 w-4 ml-1" />
                    إضافة منتج
                  </Button>
                </div>
              </div>
              
              <div className="space-y-3">
                {newSale.items.map((item, index) => (
                  <div key={index} className="p-3 border rounded-lg space-y-2">
                    {/* صف المنتج */}
                    <div className="w-full">
                      <Label className="text-xs">المنتج</Label>
                      <Popover 
                        open={productSearchOpen[index]} 
                        onOpenChange={(open) => setProductSearchOpen({...productSearchOpen, [index]: open})}
                      >
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            className={cn(
                              "w-full justify-between",
                              !item.productId && "text-muted-foreground"
                            )}
                            data-testid={`product-search-button-${index}`}
                          >
                            {item.productId
                              ? products.find((p: any) => p.id.toString() === item.productId.toString())?.name || "اختر المنتج"
                              : "اختر المنتج"}
                            <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-full p-0" align="start">
                          <Command>
                            <CommandInput placeholder="ابحث بالاسم أو الباركود..." />
                            <CommandList>
                              <CommandEmpty>لا توجد نتائج</CommandEmpty>
                              <CommandGroup>
                                {products && products.length > 0 ? (
                                  products.map((product: any) => (
                                    <CommandItem
                                      key={product.id}
                                      value={`${product.name} ${product.code || ''} ${product.barcode || ''}`}
                                      onSelect={() => {
                                        const price = parseFloat(product?.salePrice || product?.price) || 0;
                                        
                                        const updatedItems = [...newSale.items];
                                        updatedItems[index] = { 
                                          ...updatedItems[index], 
                                          productId: product.id.toString(), 
                                          price: price 
                                        };
                                        setNewSale({ ...newSale, items: updatedItems });
                                        setProductSearchOpen({...productSearchOpen, [index]: false});
                                      }}
                                      data-testid={`product-option-${product.id}`}
                                    >
                                      <Check
                                        className={cn(
                                          "ml-2 h-4 w-4",
                                          product.id.toString() === item.productId.toString() ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      <span className="flex-1">{product.name}</span>
                                      {product.barcode && <Badge variant="outline" className="mx-1 text-xs">{product.barcode}</Badge>}
                                      <span className="text-gray-500">{formatNumber(parseFloat(product.salePrice || product.price) || 0)} ريال</span>
                                    </CommandItem>
                                  ))
                                ) : (
                                  <CommandItem disabled>لا توجد منتجات</CommandItem>
                                )}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                    
                    {/* صف الكمية والسعر والإجمالي - متجاوب */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-xs">الكمية</Label>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={item.quantityText ?? item.quantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              const updatedItems = [...newSale.items];
                              updatedItems[index] = { 
                                ...updatedItems[index], 
                                quantityText: val,
                                quantity: val === '' ? 0 : parseFloat(val) || 0 
                              };
                              setNewSale({ ...newSale, items: updatedItems });
                            }
                          }}
                          onBlur={() => {
                            const updatedItems = [...newSale.items];
                            updatedItems[index] = { 
                              ...updatedItems[index], 
                              quantityText: undefined 
                            };
                            setNewSale({ ...newSale, items: updatedItems });
                          }}
                          className="h-9 text-sm"
                        />
                      </div>
                      
                      <div>
                        <Label className="text-xs">السعر</Label>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={item.priceText ?? item.price}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              const updatedItems = [...newSale.items];
                              updatedItems[index] = { 
                                ...updatedItems[index], 
                                priceText: val,
                                price: val === '' ? 0 : parseFloat(val) || 0 
                              };
                              setNewSale({ ...newSale, items: updatedItems });
                            }
                          }}
                          onBlur={() => {
                            const updatedItems = [...newSale.items];
                            updatedItems[index] = { 
                              ...updatedItems[index], 
                              priceText: undefined 
                            };
                            setNewSale({ ...newSale, items: updatedItems });
                          }}
                          className="h-9 text-sm"
                        />
                      </div>
                      
                      <div>
                        <Label className="text-xs">الإجمالي</Label>
                        <Input
                          value={formatNumber(item.quantity * item.price)}
                          disabled
                          className="bg-gray-50 h-9 text-sm"
                        />
                      </div>
                    </div>
                    
                    {/* زر الحذف */}
                    {newSale.items.length > 1 && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => removeItemFromSale(index)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50 h-8"
                        >
                          <Trash2 className="h-4 w-4 ml-1" />
                          حذف
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Discount and totals - متجاوب */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-sm">الخصم</Label>
                  <div className="flex gap-1 mt-1">
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={newSale.discountText ?? newSale.discount}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                          setNewSale({...newSale, discountText: val, discount: val === '' ? 0 : parseFloat(val) || 0});
                        }
                      }}
                      onBlur={() => setNewSale({...newSale, discountText: undefined})}
                      placeholder="0"
                      className="h-9 flex-1"
                    />
                    <div className="flex border rounded-md overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setNewSale({...newSale, discountType: 'amount'})}
                        className={`px-3 h-9 text-sm font-medium transition-colors ${
                          newSale.discountType === 'amount' 
                            ? 'bg-gray-800 text-white' 
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        ريال
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewSale({...newSale, discountType: 'percent'})}
                        className={`px-3 h-9 text-sm font-medium transition-colors ${
                          newSale.discountType === 'percent' 
                            ? 'bg-gray-800 text-white' 
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        %
                      </button>
                    </div>
                  </div>
                  {newSale.discountType === 'percent' && newSale.discount > 0 && (
                    <p className="text-xs text-gray-500 mt-1">
                      = {formatNumber(getDiscountAmount())} ريال
                    </p>
                  )}
                </div>
                <div>
                  <Label className="text-sm">الإجمالي النهائي</Label>
                  <Input
                    value={`${formatNumber(calculateTotal())} ريال`}
                    disabled
                    className="mt-1 h-9 bg-green-50 font-bold text-green-700"
                  />
                </div>
              </div>
            </div>

            <div>
              <Label className="text-sm">ملاحظات</Label>
              <Input
                value={newSale.notes}
                onChange={(e) => setNewSale({...newSale, notes: e.target.value})}
                placeholder="ملاحظات إضافية..."
                className="mt-1 h-9"
              />
            </div>

            {/* Action buttons */}
            <div className="flex gap-3 pt-4">
              <Button
                onClick={async () => {
                  try {
                    if (!newSale.items[0].productId || newSale.items[0].productId === '') {
                      toast({ title: 'يجب اختيار منتج صحيح', variant: 'destructive' });
                      return;
                    }
                    
                    const clientId = newSale.clientId || null;
                    const items = newSale.items;
                    
                    const total = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
                    const vat = Math.round(total * 0.15);
                    
                    const invoiceData = {
                      clientId: clientId ? parseInt(clientId) : null,
                      branchId: branchId || null,
                      items: items.map(item => {
                        // تحويل productId إلى رقم صحيح مع التعامل مع النصوص
                        let productId;
                        if (typeof item.productId === 'string') {
                          productId = parseInt(item.productId);
                        } else {
                          productId = item.productId;
                        }
                        
                        const product = products.find((p: any) => p.id === productId);
                        
                        return {
                          productId: productId,
                          productName: product?.name || `منتج رقم ${productId}`,
                          quantity: item.quantity,
                          unitPrice: item.price,
                          total: item.quantity * item.price
                        };
                      }),
                      total: total,
                      vat: vat,
                      grandTotal: total + vat,
                      discount: getDiscountAmount() || 0,
                      tax: newSale.tax || 0,
                      notes: newSale.notes || 'فاتورة من النظام',
                      invoiceNumber: `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
                      date: newSale.date || new Date().toISOString().split('T')[0],
                      status: 'unpaid',
                      paymentMethod: newSale.paymentMethod || 'نقداً',
                      creatorName: newSale.creatorName || null,
                      creatorPin: newSale.creatorPin || null
                    };
                    
                    addSaleMutation.mutate(invoiceData);
                  } catch (error) {
                    console.error('❌ خطأ في المعالجة:', error);
                    toast({ title: 'خطأ في المعالجة', variant: 'destructive' });
                  }
                }}
                disabled={addSaleMutation.isPending}
                className="bg-blue-600 hover:bg-blue-700 text-white flex-1 disabled:opacity-50"
              >
                {addSaleMutation.isPending ? (
                  <span className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    جاري الحفظ...
                  </span>
                ) : 'حفظ الفاتورة'}
              </Button>
              
              <Button 
                variant="outline" 
                onClick={() => setShowAddDialog(false)}
                className="flex-1"
              >
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sales table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            قائمة فواتير المبيعات
            <Badge variant="outline" className="mr-auto">
              {filteredSales.length} فاتورة
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {salesLoading ? (
            <div className="text-center py-8">
              <div className="w-8 h-8 border-4 border-green-200 border-t-green-600 rounded-full animate-spin mx-auto"></div>
              <p className="mt-2 text-gray-600">جاري تحميل فواتير المبيعات...</p>
            </div>
          ) : !sales || sales.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 text-lg">لا توجد فواتير مبيعات</p>
              <p className="text-gray-400 text-sm">ابدأ بإضافة فاتورة مبيعات جديدة</p>
              <div className="mt-4 text-xs text-gray-400">
                البيانات المحملة: {sales?.length || 0} فاتورة
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Label className="text-sm text-gray-600 whitespace-nowrap">ترتيب حسب:</Label>
                <Select
                  value={sortField ? `${sortField}-${sortDirection}` : 'default'}
                  onValueChange={(val) => {
                    if (val === 'default') {
                      setSortField('');
                      setSortDirection('desc');
                    } else {
                      const [field, dir] = val.split('-');
                      setSortField(field as any);
                      setSortDirection(dir as 'asc' | 'desc');
                    }
                  }}
                >
                  <SelectTrigger className="w-[220px]">
                    <SelectValue placeholder="الترتيب الافتراضي" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default">الترتيب الافتراضي</SelectItem>
                    <SelectItem value="invoiceNumber-asc">رقم الفاتورة (تصاعدي)</SelectItem>
                    <SelectItem value="invoiceNumber-desc">رقم الفاتورة (تنازلي)</SelectItem>
                    <SelectItem value="date-asc">التاريخ (الأقدم أولاً)</SelectItem>
                    <SelectItem value="date-desc">التاريخ (الأحدث أولاً)</SelectItem>
                    <SelectItem value="total-asc">المبلغ (الأقل أولاً)</SelectItem>
                    <SelectItem value="total-desc">المبلغ (الأكبر أولاً)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="text-right p-3 font-semibold cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('invoiceNumber')}>
                      <div className="flex items-center gap-1">
                        رقم الفاتورة
                        {sortField === 'invoiceNumber' ? (sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 text-gray-400" />}
                      </div>
                    </th>
                    <th className="text-right p-3 font-semibold">صاحب الفاتورة</th>
                    <th className="text-right p-3 font-semibold">العميل</th>
                    <th className="text-right p-3 font-semibold cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('date')}>
                      <div className="flex items-center gap-1">
                        التاريخ
                        {sortField === 'date' ? (sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 text-gray-400" />}
                      </div>
                    </th>
                    <th className="text-right p-3 font-semibold cursor-pointer hover:bg-gray-100 select-none" onClick={() => handleSort('total')}>
                      <div className="flex items-center gap-1">
                        المبلغ
                        {sortField === 'total' ? (sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 text-gray-400" />}
                      </div>
                    </th>
                    <th className="text-center p-3 font-semibold">العمليات</th>
                  </tr>
                </thead>
                <tbody>
                  {(filteredSales || sales || [])
                    .slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)
                    .map((sale: any, index: number) => (
                    <tr key={`sale-${sale.id}-${index}`} className="border-b hover:bg-gray-50 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {sale.is_locked && (
                            <Lock className="h-4 w-4 text-orange-500" />
                          )}
                          <div>
                            <div className="font-medium text-blue-600">{sale.invoiceNumber}</div>
                            <div className="text-xs text-gray-500">#{sale.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        {sale.creator_name ? (
                          <div className="flex items-center gap-1">
                            <User className="h-4 w-4 text-gray-400" />
                            <span className="font-medium">{sale.creator_name}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-sm">-</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{getClientName(sale.clientId)}</div>
                        {sale.clientId && (
                          <div className="text-xs text-gray-500">عميل رقم: {sale.clientId}</div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="font-medium">
                          {formatArabicDate(sale.date)}
                        </div>
                      </td>
                      <td className="p-3">
                        <div>
                          <div className="font-bold text-green-600">
                            {formatNumber(
                              (sale.items?.reduce((sum: number, item: any) => {
                                const returned = getReturnedQuantity(sale.id, item.productId);
                                const remaining = parseFloat(item.quantity) - returned;
                                const unitPrice = parseFloat(item.unitPrice || item.price) || 0;
                                return sum + (remaining * unitPrice);
                              }, 0) || 0) - (parseFloat(sale.discount) || 0)
                            )} ريال
                          </div>
                          {(parseFloat(sale.discount) || 0) > 0 && (
                            <div className="text-xs text-orange-600">
                              خصم: {formatNumber(parseFloat(sale.discount) || 0)} ريال
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-center gap-1">
                          {sale.clientId && !sale.sentToClientAccount && (
                            <Button 
                              size="sm"
                              variant="outline"
                              onClick={() => handleSendToClientAccount(sale)}
                              disabled={sendToClientAccountMutation.isPending}
                              className="h-8 w-8 p-0 text-orange-600 hover:text-orange-700 hover:bg-orange-50 border-orange-300"
                              title="إرسال الرصيد إلى حساب العميل"
                            >
                              <Send className="h-4 w-4" />
                            </Button>
                          )}
                          {sale.sentToClientAccount && (
                            <div 
                              className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded-md flex items-center gap-1 border border-green-300"
                              title={`تم الإرسال: ${sale.sentToClientAccountAt ? formatArabicDate(sale.sentToClientAccountAt) : ''}`}
                            >
                              <span className="text-green-600">✓</span>
                              <span>مُرسل</span>
                            </div>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              // جلب اسم الفرع الحالي من البيانات المحملة
                              const currentBranchName = branch?.name || '';
                              
                              // Print invoice
                              const printWindow = window.open('', '_blank');
                              if (printWindow) {
                                printWindow.document.write(`
                                  <html dir="rtl">
                                    <head>
                                      <title>فاتورة ${sale.invoiceNumber}</title>
                                      <style>
                                        body { font-family: Arial; margin: 20px; }
                                        .header { text-align: center; border-bottom: 2px solid #000; padding: 20px 0; margin-bottom: 20px; }
                                        .invoice-info { display: flex; justify-content: space-between; margin: 20px 0; }
                                        .items-table { width: 100%; border-collapse: collapse; }
                                        .items-table th, .items-table td { border: 1px solid #000; padding: 8px; text-align: center; }
                                        .total { text-align: left; margin-top: 20px; font-weight: bold; }
                                        @media print { .no-print { display: none; } }
                                      </style>
                                    </head>
                                    <body>
                                      <div class="header">
                                        ${currentBranchName ? `<h2 style="color: #2563eb; margin: 0 0 10px 0; font-size: 28px;">${currentBranchName}</h2>` : ''}
                                        <h3 style="margin: 0; font-size: 24px;">فاتورة مبيعات</h3>
                                      </div>
                                      <div class="invoice-info">
                                        <div>
                                          <strong>رقم الفاتورة:</strong> ${sale.invoiceNumber}<br>
                                          <strong>التاريخ:</strong> ${formatArabicDate(sale.date || sale.createdAt)}<br>
                                          <strong>العميل:</strong> ${getClientName(sale.clientId)}<br>
                                          <strong>طريقة الدفع:</strong> ${sale.paymentMethod || 'نقداً'}
                                        </div>
                                      </div>
                                      <table class="items-table">
                                        <thead>
                                          <tr>
                                            <th>المنتج</th>
                                            <th>الكمية</th>
                                            <th style="color: #dc2626;">المرتجع</th>
                                            <th style="color: #16a34a;">الباقي</th>
                                            <th>السعر</th>
                                            <th>المجموع</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          ${sale.items?.map((item: any) => {
                                            const returned = getReturnedQuantity(sale.id, item.productId);
                                            const remaining = parseFloat(item.quantity) - returned;
                                            const remainingTotal = remaining * (parseFloat(item.unitPrice) || 0);
                                            return `
                                            <tr>
                                              <td>${item.productName}</td>
                                              <td>${item.quantity}</td>
                                              <td style="color: #dc2626;">${returned > 0 ? returned : '-'}</td>
                                              <td style="color: #16a34a; font-weight: bold;">${remaining}</td>
                                              <td>${item.unitPrice} ريال</td>
                                              <td>${Math.round(remainingTotal)} ريال</td>
                                            </tr>
                                          `}).join('') || ''}
                                        </tbody>
                                      </table>
                                      <div class="total">
                                        <p>المجموع الفرعي: ${Math.round(sale.items?.reduce((sum: number, item: any) => {
                                          const returned = getReturnedQuantity(sale.id, item.productId);
                                          const remaining = parseFloat(item.quantity) - returned;
                                          return sum + (remaining * (parseFloat(item.unitPrice) || 0));
                                        }, 0) || 0)} ريال</p>
                                        <p>الخصم: ${sale.discount || 0} ريال</p>
                                        <p><strong>المجموع الكلي: ${Math.round((sale.items?.reduce((sum: number, item: any) => {
                                          const returned = getReturnedQuantity(sale.id, item.productId);
                                          const remaining = parseFloat(item.quantity) - returned;
                                          return sum + (remaining * (parseFloat(item.unitPrice) || 0));
                                        }, 0) || 0) - (parseFloat(sale.discount) || 0))} ريال</strong></p>
                                      </div>
                                      <script>
                                        window.onload = function() {
                                          window.print();
                                          window.onafterprint = function() {
                                            window.close();
                                          }
                                        }
                                      </script>
                                    </body>
                                  </html>
                                `);
                                printWindow.document.close();
                              }
                            }}
                            className="h-8 w-8 p-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                            title="طباعة الفاتورة"
                          >
                            <Printer className="h-4 w-4" />
                          </Button>
                          
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedSale(sale);
                              setShowViewDialog(true);
                            }}
                            className="h-8 w-8 p-0"
                            title="عرض الفاتورة"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleLockedAction(sale, 'edit')}
                            className="h-8 w-8 p-0 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                            title={sale.is_locked ? "فاتورة مقفلة - تعديل" : "تعديل الفاتورة"}
                          >
                            {sale.is_locked ? <Lock className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
                          </Button>
                          
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleLockedAction(sale, 'delete')}
                            className="h-8 w-8 p-0 bg-red-600 hover:bg-red-700"
                            title={sale.is_locked ? "فاتورة مقفلة - حذف" : "حذف الفاتورة"}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </div>
          )}
          
          {/* Pagination Controls */}
          {filteredSales.length > ITEMS_PER_PAGE && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t">
              <div className="text-sm text-gray-600">
                عرض {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, filteredSales.length)} من {filteredSales.length}
              </div>
              
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-3"
                >
                  السابق
                </Button>
                
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.ceil(filteredSales.length / ITEMS_PER_PAGE) }, (_, i) => i + 1).map((page) => (
                    <Button
                      key={page}
                      variant={currentPage === page ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className={`w-8 h-8 p-0 ${currentPage === page ? 'bg-blue-600 text-white' : ''}`}
                    >
                      {page}
                    </Button>
                  ))}
                </div>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage(prev => Math.min(Math.ceil(filteredSales.length / ITEMS_PER_PAGE), prev + 1))}
                  disabled={currentPage === Math.ceil(filteredSales.length / ITEMS_PER_PAGE)}
                  className="px-3"
                >
                  التالي
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View sale dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle>عرض فاتورة المبيعات</DialogTitle>
          </DialogHeader>
          
          {selectedSale && (
            <div className="space-y-6 mt-4">
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h3 className="font-semibold text-blue-800 mb-2">معلومات الفاتورة</h3>
                    <p><strong>رقم الفاتورة:</strong> {selectedSale.invoiceNumber}</p>
                    <p><strong>التاريخ:</strong> {formatArabicDate(selectedSale.createdAt || selectedSale.date)}</p>
                    <p><strong>الوقت:</strong> {new Date(selectedSale.createdAt || selectedSale.date).toLocaleTimeString('en-US')}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-blue-800 mb-2">معلومات العميل</h3>
                    <p><strong>اسم العميل:</strong> {getClientName(selectedSale.clientId)}</p>
                    <p><strong>رقم العميل:</strong> {selectedSale.clientId}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-3">تفاصيل المنتجات</h3>
                <div className="overflow-x-auto">
                  <table className="w-full border border-gray-200 rounded-lg">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="text-right p-3 border-b">المنتج</th>
                        <th className="text-right p-3 border-b">الكمية</th>
                        <th className="text-right p-3 border-b text-red-600">المرتجع</th>
                        <th className="text-right p-3 border-b text-green-600">الباقي</th>
                        <th className="text-right p-3 border-b">السعر</th>
                        <th className="text-right p-3 border-b">الإجمالي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSale.items?.map((item: any, index: number) => {
                        const product = products.find((p: any) => p.id === item.productId);
                        const returned = getReturnedQuantity(selectedSale.id, item.productId);
                        const remaining = parseFloat(item.quantity) - returned;
                        const unitPrice = parseFloat(item.unitPrice || item.price) || 0;
                        const remainingTotal = remaining * unitPrice;
                        return (
                          <tr key={index} className="border-b">
                            <td className="p-3">{product?.name || item.productName || `منتج رقم ${item.productId}`}</td>
                            <td className="p-3">{formatNumber(parseFloat(item.quantity) || 0)}</td>
                            <td className="p-3 text-red-600 font-semibold">{returned > 0 ? formatNumber(returned) : '-'}</td>
                            <td className="p-3 text-green-600 font-bold">{formatNumber(remaining)}</td>
                            <td className="p-3">{formatNumber(unitPrice)} ريال</td>
                            <td className="p-3 font-semibold">{formatNumber(remainingTotal)} ريال</td>
                          </tr>
                        );
                      }) || (
                        <tr>
                          <td colSpan={6} className="p-3 text-center text-gray-500">لا توجد منتجات مسجلة</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p><strong>المجموع الفرعي:</strong> {formatNumber(
                      selectedSale.items?.reduce((sum: number, item: any) => {
                        const returned = getReturnedQuantity(selectedSale.id, item.productId);
                        const remaining = parseFloat(item.quantity) - returned;
                        const unitPrice = parseFloat(item.unitPrice || item.price) || 0;
                        return sum + (remaining * unitPrice);
                      }, 0) || 0
                    )} ريال</p>
                    <p><strong>الخصم:</strong> {formatNumber(parseFloat(selectedSale.discount) || 0)} ريال</p>
                    <p><strong>الضريبة:</strong> {formatNumber(parseFloat(selectedSale.tax) || 0)} ريال</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold text-green-700">
                      <strong>المجموع النهائي:</strong> {formatNumber(
                        (selectedSale.items?.reduce((sum: number, item: any) => {
                          const returned = getReturnedQuantity(selectedSale.id, item.productId);
                          const remaining = parseFloat(item.quantity) - returned;
                          const unitPrice = parseFloat(item.unitPrice || item.price) || 0;
                          return sum + (remaining * unitPrice);
                        }, 0) || 0) - (parseFloat(selectedSale.discount) || 0)
                      )} ريال
                    </p>
                  </div>
                </div>
                {selectedSale.notes && (
                  <div className="mt-3 pt-3 border-t border-green-200">
                    <p><strong>ملاحظات:</strong> {selectedSale.notes}</p>
                  </div>
                )}
              </div>

              <div className="flex gap-3">
                <Button 
                  onClick={() => setShowViewDialog(false)}
                  className="flex-1"
                >
                  إغلاق
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit sale dialog */}
      <Dialog open={showEditDialog} onOpenChange={(open) => {
        setShowEditDialog(open);
        if (!open) setDialogSizeLevel(1);
      }}>
        <DialogContent 
          className={cn(
            "overflow-y-auto transition-all duration-300",
            getDialogSizeClass(dialogSizeLevel)
          )} 
          dir="rtl"
        >
          <DialogHeader className="flex flex-row items-center justify-between">
            <DialogTitle>تعديل فاتورة المبيعات</DialogTitle>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDialogSizeLevel(prev => Math.max(0, prev - 1))}
                className="h-8 w-8 rounded-full hover:bg-gray-100"
                title="تصغير"
                disabled={dialogSizeLevel <= 0}
                data-testid="button-decrease-edit-dialog-size"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDialogSizeLevel(prev => Math.min(4, prev + 1))}
                className="h-8 w-8 rounded-full hover:bg-gray-100"
                title="تكبير"
                disabled={dialogSizeLevel >= 4}
                data-testid="button-increase-edit-dialog-size"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </DialogHeader>
          
          {editingSale && (
            <div className="space-y-6 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>العميل</Label>
                  <Select 
                    value={editingSale.clientId} 
                    onValueChange={(value) => setEditingSale({...editingSale, clientId: value})}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="اختر عميل" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((client: any) => (
                        <SelectItem key={client.id} value={client.id.toString()}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>التاريخ</Label>
                  <Input
                    type="date"
                    className="mt-1"
                    value={editingSale.date ? new Date(editingSale.date).toISOString().split('T')[0] : ''}
                    onChange={(e) => setEditingSale({...editingSale, date: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-base font-medium">المنتجات</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingSale({
                        ...editingSale,
                        items: [...editingSale.items, { productId: '', quantity: 1, price: 0 }]
                      });
                    }}
                    className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                  >
                    <Plus className="h-4 w-4 ml-2" />
                    إضافة منتج
                  </Button>
                </div>
                
                <div className="space-y-3">
                  {editingSale.items.map((item: any, index: number) => (
                    <div key={index} className="flex gap-3 items-end bg-gray-50 p-3 rounded-lg">
                      <div className="flex-1">
                        <Label className="text-xs">المنتج</Label>
                        <Select 
                          value={item.productId} 
                          onValueChange={(value) => {
                            const product = products.find((p: any) => p.id.toString() === value);
                            const updatedItems = [...editingSale.items];
                            updatedItems[index] = { 
                              ...updatedItems[index], 
                              productId: value,
                              price: product?.salePrice || product?.purchasePrice || 0
                            };
                            setEditingSale({ ...editingSale, items: updatedItems });
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="اختر منتج" />
                          </SelectTrigger>
                          <SelectContent>
                            {products.map((product: any) => (
                              <SelectItem key={product.id} value={product.id.toString()}>
                                {product.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      
                      <div className="w-24">
                        <Label className="text-xs">الكمية</Label>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={item.quantityText ?? item.quantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              const updatedItems = [...editingSale.items];
                              updatedItems[index] = { ...updatedItems[index], quantityText: val, quantity: val === '' ? 0 : parseFloat(val) || 0 };
                              setEditingSale({ ...editingSale, items: updatedItems });
                            }
                          }}
                          onBlur={() => {
                            const updatedItems = [...editingSale.items];
                            updatedItems[index] = { ...updatedItems[index], quantityText: undefined };
                            setEditingSale({ ...editingSale, items: updatedItems });
                          }}
                          step="0.01"
                        />
                      </div>
                      
                      <div className="w-32">
                        <Label className="text-xs">السعر</Label>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={item.priceText ?? item.price}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                              const updatedItems = [...editingSale.items];
                              updatedItems[index] = { ...updatedItems[index], priceText: val, price: val === '' ? 0 : parseFloat(val) || 0 };
                              setEditingSale({ ...editingSale, items: updatedItems });
                            }
                          }}
                          onBlur={() => {
                            const updatedItems = [...editingSale.items];
                            updatedItems[index] = { ...updatedItems[index], priceText: undefined };
                            setEditingSale({ ...editingSale, items: updatedItems });
                          }}
                          step="0.01"
                        />
                      </div>
                      
                      <div className="w-32">
                        <Label className="text-xs">الإجمالي</Label>
                        <Input
                          value={formatNumber(item.quantity * item.price)}
                          disabled
                          className="bg-gray-50"
                        />
                      </div>
                      
                      {editingSale.items.length > 1 && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            const updatedItems = editingSale.items.filter((_: any, i: number) => i !== index);
                            setEditingSale({ ...editingSale, items: updatedItems });
                          }}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>الخصم (ريال)</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={editingSale.discountText ?? (editingSale.discount || 0)}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                        setEditingSale({...editingSale, discountText: val, discount: val === '' ? 0 : parseFloat(val) || 0});
                      }
                    }}
                    onBlur={() => setEditingSale({...editingSale, discountText: undefined})}
                    step="0.01"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>الإجمالي النهائي</Label>
                  <Input
                    value={`${formatNumber(
                      editingSale.items.reduce((sum: number, item: any) => sum + (item.quantity * item.price), 0) - (editingSale.discount || 0)
                    )} ريال`}
                    disabled
                    className="mt-1 bg-green-50 font-bold text-green-700"
                  />
                </div>
              </div>

              <div>
                <Label>ملاحظات</Label>
                <Input
                  value={editingSale.notes || ''}
                  onChange={(e) => setEditingSale({...editingSale, notes: e.target.value})}
                  placeholder="ملاحظات إضافية..."
                  className="mt-1"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <Button
                  onClick={async () => {
                    try {
                      const total = editingSale.items.reduce((sum: number, item: any) => sum + (item.quantity * item.price), 0);
                      const finalTotal = total - (editingSale.discount || 0);
                      
                      const updatedSale = {
                        ...editingSale,
                        total: finalTotal,
                        grandTotal: finalTotal,
                        items: editingSale.items.map((item: any) => ({
                          ...item,
                          productName: products.find((p: any) => p.id.toString() === item.productId.toString())?.name || 'منتج غير محدد',
                          unitPrice: item.price,
                          total: item.quantity * item.price
                        }))
                      };
                      
                      editSaleMutation.mutate(updatedSale);
                    } catch (error) {
                      toast({ title: 'خطأ في التعديل', variant: 'destructive' });
                    }
                  }}
                  disabled={editSaleMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700 text-white flex-1"
                >
                  {editSaleMutation.isPending ? 'جاري الحفظ...' : 'حفظ التعديل'}
                </Button>
                
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setShowEditDialog(false);
                    setEditingSale(null);
                  }}
                  className="flex-1"
                >
                  إلغاء
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit price dialog */}
      <Dialog open={showEditPriceDialog} onOpenChange={setShowEditPriceDialog}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل سعر الفاتورة</DialogTitle>
          </DialogHeader>
          
          {editingPriceSale && (
            <div className="space-y-4 mt-4">
              <div>
                <Label>رقم الفاتورة</Label>
                <Input
                  value={editingPriceSale.invoiceNumber || editingPriceSale.id}
                  disabled
                  className="mt-1 bg-gray-50"
                />
              </div>
              
              <div>
                <Label>المبلغ الأساسي</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={priceEditForm.total}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                      setPriceEditForm({
                        ...priceEditForm,
                        total: val === '' ? 0 : parseFloat(val) || 0
                      });
                    }
                  }}
                  className="mt-1"
                />
              </div>
              
              <div>
                <Label>الخصم</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={priceEditForm.discount}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                      setPriceEditForm({
                        ...priceEditForm,
                        discount: val === '' ? 0 : parseFloat(val) || 0
                      });
                    }
                  }}
                  className="mt-1"
                />
              </div>
              
              <div>
                <Label>الضريبة</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={priceEditForm.tax}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^[0-9]*\.?[0-9]*$/.test(val)) {
                      setPriceEditForm({
                        ...priceEditForm,
                        tax: val === '' ? 0 : parseFloat(val) || 0
                      });
                    }
                  }}
                  className="mt-1"
                />
              </div>
              
              <div>
                <Label>المبلغ النهائي</Label>
                <Input
                  value={`${formatNumber(priceEditForm.total - priceEditForm.discount + priceEditForm.tax)} ريال`}
                  disabled
                  className="mt-1 bg-green-50 font-bold text-green-700"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <Button
                  onClick={() => {
                    editSalePriceMutation.mutate(priceEditForm);
                  }}
                  disabled={editSalePriceMutation.isPending}
                  className="bg-blue-600 hover:bg-blue-700 text-white flex-1"
                >
                  {editSalePriceMutation.isPending ? 'جاري الحفظ...' : 'حفظ السعر'}
                </Button>
                
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setShowEditPriceDialog(false);
                    setEditingPriceSale(null);
                  }}
                  className="flex-1"
                >
                  إلغاء
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* نافذة تأكيد الحذف */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent dir="rtl" className="max-w-md">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-red-100 p-3 rounded-full">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              <AlertDialogTitle className="text-xl">تأكيد حذف الفاتورة</AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-base text-gray-700 pr-2">
              {saleToDelete && (
                <div className="space-y-3">
                  <p>هل أنت متأكد من حذف الفاتورة التالية؟</p>
                  <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <p className="font-semibold text-gray-900 text-lg mb-2">
                      {saleToDelete.invoiceNumber}
                    </p>
                    <div className="space-y-1 text-sm">
                      <p className="text-gray-600">
                        <strong>العميل:</strong> {getClientName(saleToDelete.clientId)}
                      </p>
                      <p className="text-gray-600">
                        <strong>التاريخ:</strong> {formatArabicDate(saleToDelete.createdAt || saleToDelete.date)}
                      </p>
                      <p className="text-green-600 font-semibold">
                        <strong>المبلغ:</strong> {formatNumber(parseFloat(saleToDelete.total || saleToDelete.grandTotal) || 0)} ريال
                      </p>
                      {saleToDelete.items && saleToDelete.items.length > 0 && (
                        <p className="text-orange-600 mt-2 font-medium">
                          تحذير: تحتوي الفاتورة على {saleToDelete.items.length} منتج
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-red-600 font-medium">
                    ⚠️ سيتم حذف الفاتورة واسترجاع الكميات للمخزون وتحديث رصيد العميل!
                  </p>
                  <p className="text-red-600 font-medium">
                    هذا الإجراء لا يمكن التراجع عنه!
                  </p>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex gap-3">
            <AlertDialogCancel 
              className="flex-1"
              disabled={isDeleting}
            >
              إلغاء
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteSale}
              disabled={isDeleting}
              className="flex-1 bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeleting ? (
                <>
                  <span className="ml-2">جاري الحذف...</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 ml-2" />
                  حذف نهائي
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* نافذة فتح القفل */}
      <Dialog open={unlockDialog.open} onOpenChange={(open) => {
        if (!open) {
          setUnlockDialog({ open: false, sale: null });
          setUnlockPin('');
        }
      }}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-orange-500" />
              فاتورة مقفلة
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="text-center">
              <p className="text-gray-600 mb-2">هذه الفاتورة مقفلة بواسطة:</p>
              <p className="font-bold text-lg text-blue-600">{unlockDialog.sale?.creator_name || 'غير معروف'}</p>
            </div>
            <div>
              <Label>أدخل الرمز السري (PIN)</Label>
              <Input
                type="password"
                value={unlockPin}
                onChange={(e) => setUnlockPin(e.target.value)}
                placeholder="أدخل الرمز..."
                className="mt-2 text-center text-lg tracking-widest"
                maxLength={6}
                onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
              />
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setUnlockDialog({ open: false, sale: null });
                  setUnlockPin('');
                }}
                className="flex-1"
              >
                إلغاء
              </Button>
              <Button
                onClick={handleUnlock}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                <Unlock className="h-4 w-4 ml-2" />
                فتح القفل
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* نافذة إضافة صنف جديد */}
      <Dialog open={showAddProductDialog} onOpenChange={setShowAddProductDialog}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-green-600" />
              إضافة صنف جديد
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>اسم الصنف *</Label>
              <Input
                value={newProductData.name}
                onChange={(e) => setNewProductData({ ...newProductData, name: e.target.value })}
                placeholder="أدخل اسم الصنف"
              />
            </div>
            
            <div className="space-y-2">
              <Label>الباركود</Label>
              <Input
                value={newProductData.barcode}
                onChange={(e) => setNewProductData({ ...newProductData, barcode: e.target.value })}
                placeholder="باركود الصنف (اختياري)"
              />
            </div>
            
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>الكمية</Label>
                <Input
                  type="number"
                  min="1"
                  value={newProductData.quantity}
                  onChange={(e) => setNewProductData({ ...newProductData, quantity: parseInt(e.target.value) || 1 })}
                />
              </div>
              
              <div className="space-y-2">
                <Label>سعر الشراء</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProductData.costPrice}
                  onChange={(e) => setNewProductData({ ...newProductData, costPrice: parseFloat(e.target.value) || 0 })}
                />
              </div>
              
              <div className="space-y-2">
                <Label>سعر البيع</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={newProductData.sellingPrice}
                  onChange={(e) => setNewProductData({ ...newProductData, sellingPrice: parseFloat(e.target.value) || 0 })}
                />
              </div>
            </div>
            
            <div className="flex gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAddProductDialog(false);
                  setNewProductData({ name: '', barcode: '', quantity: 1, costPrice: 0, sellingPrice: 0 });
                }}
                className="flex-1"
              >
                إلغاء
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (!newProductData.name.trim()) {
                    toast({
                      title: "تنبيه",
                      description: "يجب إدخال اسم الصنف",
                      variant: "destructive",
                    });
                    return;
                  }
                  addProductMutation.mutate(newProductData);
                }}
                disabled={addProductMutation.isPending || !newProductData.name.trim()}
                className="flex-1 bg-green-600 hover:bg-green-700"
              >
                {addProductMutation.isPending ? 'جاري الإضافة...' : 'إضافة الصنف'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
              id="barcode-scanner" 
              className="w-full min-h-[300px] bg-gray-100 rounded-lg overflow-hidden"
              ref={(el) => {
                if (el && showCameraScanner && !scannerRef.current) {
                  let lastScannedCode = '';
                  let lastScanTime = 0;
                  
                  setTimeout(() => {
                    try {
                      scannerRef.current = new Html5QrcodeScanner(
                        "barcode-scanner",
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
                          // منع المسح المكرر لنفس الباركود خلال نصف ثانية فقط (سريع جداً)
                          const now = Date.now();
                          if (decodedText === lastScannedCode && now - lastScanTime < 500) {
                            return;
                          }
                          lastScannedCode = decodedText;
                          lastScanTime = now;
                          
                          const scannedCode = decodedText.trim();
                          const codeNoZeros = scannedCode.replace(/^0+/, '');
                          const foundProduct = products.find((p: any) => {
                            const pb = String(p.barcode || '');
                            const pc = String(p.code || '');
                            if (pb === scannedCode || pc === scannedCode) return true;
                            const pbNz = pb.replace(/^0+/, '');
                            const pcNz = pc.replace(/^0+/, '');
                            if (pbNz === codeNoZeros || pcNz === codeNoZeros) return true;
                            if (pb && (scannedCode.includes(pb) || scannedCode.endsWith(pb))) return true;
                            if (pc && (scannedCode.includes(pc) || scannedCode.endsWith(pc))) return true;
                            return false;
                          });
                          
                          if (foundProduct) {
                            const price = parseFloat(foundProduct.salePrice || foundProduct.price) || 0;
                            
                            // استخدام setState بالشكل الصحيح لتجنب مشاكل التزامن
                            setNewSale(prevSale => {
                              const existingIndex = prevSale.items.findIndex(item => item.productId === foundProduct.id.toString());
                              
                              if (existingIndex >= 0) {
                                // المنتج موجود - زيادة الكمية
                                const updatedItems = [...prevSale.items];
                                updatedItems[existingIndex] = {
                                  ...updatedItems[existingIndex],
                                  quantity: updatedItems[existingIndex].quantity + 1
                                };
                                return { ...prevSale, items: updatedItems };
                              } else {
                                // منتج جديد - إضافة خانة جديدة تلقائياً
                                const updatedItems = [...prevSale.items];
                                // إذا كانت الخانة الأولى فارغة استخدمها
                                if (updatedItems.length === 1 && !updatedItems[0].productId) {
                                  updatedItems[0] = { productId: foundProduct.id.toString(), quantity: 1, price };
                                } else {
                                  // أضف خانة جديدة تلقائياً
                                  updatedItems.push({ productId: foundProduct.id.toString(), quantity: 1, price });
                                }
                                return { ...prevSale, items: updatedItems };
                              }
                            });
                            
                            // رسالة نجاح قصيرة
                            toast({ 
                              title: `✓ ${foundProduct.name}`,
                              duration: 1000
                            });
                          } else {
                            toast({ 
                              title: `الباركود "${decodedText}" غير مسجل`, 
                              description: 'يمكنك إضافة المنتج من زر "صنف جديد"',
                              variant: 'destructive',
                              duration: 2000
                            });
                          }
                        },
                        (error: string) => {
                          // تجاهل أخطاء البحث العادية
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

      {/* Dialog تصدير فواتير إلى Excel */}
      <Dialog open={showExportDialog} onOpenChange={(open) => { setShowExportDialog(open); if (!open) { setSelectedExportIds(new Set()); } }}>
        <DialogContent className="max-w-lg" dir="rtl">
          <DialogHeader>
            <DialogTitle>تصدير فواتير المبيعات إلى Excel</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
              <p className="text-sm text-blue-700">
                {selectedExportIds.size === 0
                  ? <span>سيتم تصدير <strong>جميع الفواتير ({sales?.length || 0})</strong></span>
                  : <span>تم اختيار <strong>{selectedExportIds.size}</strong> فاتورة من أصل {sales?.length || 0}</span>
                }
              </p>
            </div>
            <div className="flex items-center gap-2 border-b pb-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <input
                  type="checkbox"
                  className="w-4 h-4 rounded"
                  checked={sales && sales.length > 0 && selectedExportIds.size === sales.length}
                  onChange={(e) => {
                    if (e.target.checked && sales) {
                      setSelectedExportIds(new Set(sales.map((s: any) => s.id)));
                    } else {
                      setSelectedExportIds(new Set());
                    }
                  }}
                />
                تحديد الكل
              </label>
              {selectedExportIds.size > 0 && (
                <Button variant="ghost" size="sm" className="text-red-500 text-xs mr-auto" onClick={() => setSelectedExportIds(new Set())}>
                  إلغاء التحديد
                </Button>
              )}
            </div>
            <div className="max-h-[350px] overflow-y-auto space-y-1 border rounded-lg p-2">
              {sales && sales.length > 0 ? sales.map((sale: any) => (
                <label
                  key={sale.id}
                  className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${selectedExportIds.has(sale.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-gray-50 border border-transparent'}`}
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 rounded flex-shrink-0"
                    checked={selectedExportIds.has(sale.id)}
                    onChange={(e) => {
                      const newSet = new Set(selectedExportIds);
                      if (e.target.checked) {
                        newSet.add(sale.id);
                      } else {
                        newSet.delete(sale.id);
                      }
                      setSelectedExportIds(newSet);
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">{sale.invoiceNumber || `#${sale.id}`}</span>
                      <span className="text-sm font-bold text-emerald-700">{parseFloat(sale.total || sale.grandTotal || 0).toLocaleString()} ريال</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500 mt-0.5">
                      <span>{formatArabicDate(sale.date)}</span>
                      <span>{getClientName(sale.clientId)}</span>
                    </div>
                  </div>
                </label>
              )) : (
                <p className="text-center text-gray-500 py-4">لا توجد فواتير</p>
              )}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button variant="outline" onClick={() => { setShowExportDialog(false); setSelectedExportIds(new Set()); }}>إلغاء</Button>
              <Button onClick={handleExportExcel} disabled={!sales || sales.length === 0} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Download className="h-4 w-4 ml-2" />
                {selectedExportIds.size > 0 ? `تصدير ${selectedExportIds.size} فاتورة` : `تصدير الكل (${sales?.length || 0})`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog استيراد فواتير من Excel */}
      <Dialog open={showImportDialog} onOpenChange={resetImportDialog}>
        <DialogContent className="max-w-2xl" dir="rtl">
          <DialogHeader>
            <DialogTitle>استيراد فواتير المبيعات من Excel</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-2">
              <p className="text-sm text-green-700 font-medium">الفواتير المستوردة ستُضاف كفواتير جديدة بدون حذف أو تعديل الفواتير الموجودة حالياً ({sales?.length || 0} فاتورة)</p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h4 className="font-semibold text-blue-800 mb-2">تنسيق الملف المطلوب:</h4>
              <p className="text-sm text-blue-700">يجب أن يحتوي ملف Excel على الأعمدة التالية:</p>
              <div className="mt-2 text-xs text-blue-600 space-y-1">
                <p>• <strong>العميل</strong> - اسم العميل (يجب أن يكون موجود في قائمة العملاء)</p>
                <p>• <strong>الأصناف</strong> - بالتنسيق: اسم المنتج × الكمية × السعر | اسم المنتج × الكمية × السعر</p>
                <p>• <strong>طريقة الدفع</strong> - نقداً / شبكة / آجل</p>
                <p>• <strong>الخصم</strong> - مبلغ الخصم (اختياري)</p>
                <p>• <strong>الضريبة</strong> - مبلغ الضريبة (اختياري)</p>
                <p>• <strong>ملاحظات</strong> - ملاحظات إضافية (اختياري)</p>
                <p>• <strong>صاحب الفاتورة</strong> - اسم منشئ الفاتورة (اختياري)</p>
              </div>
              <p className="text-xs text-blue-500 mt-2">صدّر فواتيرك الحالية أولاً لتحصل على نموذج جاهز</p>
            </div>

            <div className="space-y-2">
              <Label>اختر ملف Excel</Label>
              <Input
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                disabled={isImporting}
              />
            </div>

            {isImporting && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>جاري الاستيراد...</span>
                  <span>{importProgress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div className="bg-blue-600 h-2 rounded-full transition-all" style={{ width: `${importProgress}%` }}></div>
                </div>
              </div>
            )}

            {importResults && (
              <div className={`p-4 rounded-lg ${importResults.errors > 0 ? 'bg-yellow-50 border-yellow-200' : 'bg-green-50 border-green-200'} border`}>
                <p className="font-semibold">{importResults.errors > 0 ? '⚠️ تم الاستيراد مع تحذيرات' : '✅ تم الاستيراد بنجاح'}</p>
                <p className="text-sm mt-1">الإجمالي: {importResults.total} | نجح: {importResults.success} | فشل: {importResults.errors}</p>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <Button
                onClick={handleImportExcel}
                disabled={!selectedFile || isImporting}
                className="bg-green-600 hover:bg-green-700 text-white flex-1"
              >
                {isImporting ? 'جاري الاستيراد...' : 'بدء الاستيراد'}
              </Button>
              <Button
                variant="outline"
                onClick={() => resetImportDialog(false)}
                disabled={isImporting}
                className="flex-1"
              >
                إلغاء
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}