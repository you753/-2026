import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Send, Package, Trash2, CheckCircle2, XCircle, Clock, Plus, Check, ChevronsUpDown, Printer } from "lucide-react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { cn } from "@/lib/utils";
import BranchTransferInvoice from "./BranchTransferInvoice";

interface BranchTransfer {
  id: number;
  transferNumber: string;
  fromBranchId: number;
  toBranchId: number;
  productId?: number;
  productName?: string;
  productCode?: string;
  productBarcode?: string;
  quantity?: number;
  status: 'sent' | 'received' | 'cancelled';
  notes?: string;
  sentBy?: number;
  receivedBy?: number;
  receivedProductId?: number;
  sentAt: string;
  receivedAt?: string;
  createdAt: string;
  totalItems?: number;
  items?: Array<{
    id: number;
    productId: number;
    productName: string;
    productCode?: string;
    productBarcode?: string;
    quantity: number;
  }>;
}

interface Product {
  id: number;
  name: string;
  code?: string;
  barcode?: string;
  quantity: number;
  branchId?: number;
}

interface Branch {
  id: number;
  name: string;
  code: string;
}

interface TransferItem {
  productId: number;
  productName: string;
  productCode?: string;
  productBarcode?: string;
  quantity: number;
  availableQuantity: number;
}

export default function NewBranchTransfers({ branchId }: { branchId: number }) {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedToBranchId, setSelectedToBranchId] = useState<string>("");
  const [transferDate, setTransferDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  
  // للبحث عن المنتجات
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [itemQuantity, setItemQuantity] = useState("");

  // للطباعة
  const [printTransferId, setPrintTransferId] = useState<number | null>(null);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);

  // للبحث
  const [sentSearchQuery, setSentSearchQuery] = useState("");
  const [receivedSearchQuery, setReceivedSearchQuery] = useState("");

  // لعرض تحويل المستودع
  const [selectedWarehouseTransfer, setSelectedWarehouseTransfer] = useState<any | null>(null);
  const [isWarehouseTransferDialogOpen, setIsWarehouseTransferDialogOpen] = useState(false);
  const [itemMappings, setItemMappings] = useState<Record<number, number | null>>({});
  const [mappingSearchOpen, setMappingSearchOpen] = useState<number | null>(null);

  // لعرض تحويل الفرع
  const [selectedBranchTransfer, setSelectedBranchTransfer] = useState<BranchTransfer | null>(null);
  const [isBranchTransferDialogOpen, setIsBranchTransferDialogOpen] = useState(false);
  const [branchItemMappings, setBranchItemMappings] = useState<Record<number, number | null>>({});
  const [branchMappingSearchOpen, setBranchMappingSearchOpen] = useState<number | null>(null);

  const handlePrintTransfer = (transferId: number) => {
    setPrintTransferId(transferId);
    setIsPrintDialogOpen(true);
  };

  const handleOpenWarehouseTransfer = (transfer: any) => {
    setSelectedWarehouseTransfer(transfer);
    setItemMappings({});
    setIsWarehouseTransferDialogOpen(true);
  };

  const handleOpenBranchTransfer = (transfer: BranchTransfer) => {
    setSelectedBranchTransfer(transfer);
    setBranchItemMappings({});
    setIsBranchTransferDialogOpen(true);
  };

  // تسجيل المنتجات في مخزون الفرع
  const registerProductsMutation = useMutation({
    mutationFn: async (data: { transferId: string; mappings: { itemIndex: number; targetProductId: number; quantity: number }[] }) => {
      return apiRequest("POST", `/api/branch-products/add-from-warehouse`, {
        branchId,
        mappings: data.mappings
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products", branchId] });
      toast({
        title: "✅ تم التسجيل بنجاح",
        description: "تم إضافة الكميات إلى المنتجات المختارة",
      });
      setIsWarehouseTransferDialogOpen(false);
      setSelectedWarehouseTransfer(null);
      setItemMappings({});
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في التسجيل",
        description: error.message || "حدث خطأ أثناء تسجيل المنتجات",
        variant: "destructive",
      });
    },
  });

  // جلب التحويلات بين الفروع
  const { data: transfers = [], isLoading: loadingTransfers } = useQuery<BranchTransfer[]>({
    queryKey: ["/api/branch-transfers", branchId],
    queryFn: async () => {
      const response = await fetch(`/api/branch-transfers?branchId=${branchId}`);
      if (!response.ok) throw new Error("Failed to fetch transfers");
      return response.json();
    },
  });

  // جلب التحويلات الواردة من المستودعات
  const { data: warehouseTransfers = [] } = useQuery<any[]>({
    queryKey: ["/api/warehouse-transfers-to-branch", branchId],
    queryFn: async () => {
      const response = await fetch(`/api/warehouse-transfers?toBranchId=${branchId}`);
      if (!response.ok) return [];
      return response.json();
    },
  });

  // جلب المنتجات
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["/api/products", branchId],
    queryFn: async () => {
      const response = await fetch(`/api/products?branchId=${branchId}`);
      if (!response.ok) throw new Error("Failed to fetch products");
      return response.json();
    },
  });

  // جلب الفروع
  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["/api/branches"],
    queryFn: async () => {
      const response = await fetch("/api/branches");
      if (!response.ok) throw new Error("Failed to fetch branches");
      return response.json();
    },
  });

  // إرسال تحويل
  const sendMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest("POST", "/api/branch-transfers/send-multiple", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers", branchId] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", branchId] });
      toast({
        title: "✅ تم الإرسال بنجاح",
        description: "تم إرسال المنتجات إلى الفرع المستهدف",
      });
      setIsDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في الإرسال",
        description: error.message || "حدث خطأ أثناء إرسال التحويل",
        variant: "destructive",
      });
    },
  });

  // استلام تحويل
  const receiveMutation = useMutation({
    mutationFn: async ({ id, receivedBy }: { id: number; receivedBy?: number }) => {
      return apiRequest("POST", `/api/branch-transfers/${id}/receive`, { receivedBy });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers", branchId] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", branchId] });
      toast({
        title: "✅ تم الاستلام بنجاح",
        description: "تم استلام المنتج وإضافته للمخزون",
      });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في الاستلام",
        description: error.message || "حدث خطأ أثناء استلام التحويل",
        variant: "destructive",
      });
    },
  });

  // حذف تحويل
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("DELETE", `/api/branch-transfers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers", branchId] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", branchId] });
      toast({
        title: "✅ تم الحذف بنجاح",
        description: "تم حذف التحويل وإرجاع الكمية للمخزون",
      });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في الحذف",
        description: error.message || "حدث خطأ أثناء حذف التحويل",
        variant: "destructive",
      });
    },
  });

  // تأكيد استلام تحويل من المستودع
  const confirmWarehouseReceiveMutation = useMutation({
    mutationFn: async (transferId: number) => {
      return apiRequest("PUT", `/api/warehouse-transfers/${transferId}/receive`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/warehouse-transfers-to-branch", branchId] });
      setIsWarehouseTransferDialogOpen(false);
      toast({
        title: "✅ تم تأكيد الاستلام",
        description: "تم تأكيد استلام التحويل من المستودع",
      });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في تأكيد الاستلام",
        description: error.message || "حدث خطأ أثناء تأكيد الاستلام",
        variant: "destructive",
      });
    },
  });

  // تسجيل المنتجات من تحويل الفرع
  const registerBranchProductsMutation = useMutation({
    mutationFn: async (data: { transferId: number; mappings: { itemIndex: number; targetProductId: number; quantity: number }[] }) => {
      return apiRequest("POST", `/api/branch-products/add-from-branch-transfer`, {
        branchId,
        transferId: data.transferId,
        mappings: data.mappings
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers", branchId] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", branchId] });
      setIsBranchTransferDialogOpen(false);
      setSelectedBranchTransfer(null);
      setBranchItemMappings({});
      toast({
        title: "✅ تم التسجيل بنجاح",
        description: "تم إضافة الكميات إلى المنتجات المختارة",
      });
    },
    onError: (error: any) => {
      toast({
        title: "❌ خطأ في التسجيل",
        description: error.message || "حدث خطأ أثناء تسجيل المنتجات",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setSelectedToBranchId("");
    setTransferDate(format(new Date(), "yyyy-MM-dd"));
    setNotes("");
    setItems([]);
    setSelectedProductId(null);
    setItemQuantity("");
  };

  const handleAddItem = () => {
    if (!selectedProductId || !itemQuantity) {
      toast({
        title: "⚠️ تنبيه",
        description: "يرجى اختيار المنتج وإدخال الكمية",
        variant: "destructive",
      });
      return;
    }

    const product = products.find((p) => p.id === selectedProductId);
    if (!product) return;

    const qty = parseInt(itemQuantity);
    if (qty <= 0) {
      toast({
        title: "⚠️ تنبيه",
        description: "الكمية يجب أن تكون أكبر من صفر",
        variant: "destructive",
      });
      return;
    }

    // التحقق من عدم تكرار المنتج
    if (items.some(item => item.productId === selectedProductId)) {
      toast({
        title: "⚠️ تنبيه",
        description: "هذا المنتج موجود بالفعل في القائمة",
        variant: "destructive",
      });
      return;
    }

    if (product.quantity < qty) {
      toast({
        title: "❌ خطأ",
        description: `الكمية المتاحة: ${product.quantity} فقط`,
        variant: "destructive",
      });
      return;
    }

    setItems([...items, {
      productId: product.id,
      productName: product.name,
      productCode: product.code,
      productBarcode: product.barcode,
      quantity: qty,
      availableQuantity: product.quantity,
    }]);

    setSelectedProductId(null);
    setItemQuantity("");
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleSend = () => {
    if (!selectedToBranchId || items.length === 0) {
      toast({
        title: "⚠️ تنبيه",
        description: "يرجى اختيار الفرع المستهدف وإضافة منتج واحد على الأقل",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      fromBranchId: branchId,
      toBranchId: parseInt(selectedToBranchId),
      transferDate,
      notes: notes || undefined,
      items: items.map(item => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
      sentBy: 1,
    });
  };

  const getStatusBadge = (status: string, fromWarehouse?: boolean) => {
    switch (status) {
      case 'sent':
        // تحويلات المستودع تظهر كـ "معلق" حتى يتم تأكيد الاستلام
        if (fromWarehouse) {
          return <Badge className="bg-yellow-500"><Clock className="w-3 h-3 mr-1" /> معلق</Badge>;
        }
        return <Badge className="bg-blue-500"><Clock className="w-3 h-3 mr-1" /> تم الإرسال</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-500"><Clock className="w-3 h-3 mr-1" /> معلق</Badge>;
      case 'received':
        return <Badge className="bg-green-500"><CheckCircle2 className="w-3 h-3 mr-1" /> تم الاستلام</Badge>;
      case 'cancelled':
        return <Badge variant="destructive"><XCircle className="w-3 h-3 mr-1" /> ملغي</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const sentTransfers = transfers.filter(t => t.fromBranchId === branchId);
  const branchReceivedTransfers = transfers.filter(t => t.toBranchId === branchId);
  
  // تحويل التحويلات من المستودعات لنفس الشكل
  const warehouseReceivedTransfers = warehouseTransfers.map((wt: any) => ({
    id: `wh-${wt.id}`,
    transferNumber: `WT-${wt.id}`,
    fromBranchId: null,
    toBranchId: branchId,
    status: (wt.status === 'received' ? 'received' : 'sent') as 'sent' | 'received',
    sentAt: wt.createdAt,
    createdAt: wt.createdAt,
    fromWarehouse: true,
    warehouseName: wt.warehouseName || 'مستودع',
    items: Array.isArray(wt.items) ? wt.items : (typeof wt.items === 'string' ? JSON.parse(wt.items) : []),
    totalItems: Array.isArray(wt.items) ? wt.items.length : 0,
  }));
  
  // دمج التحويلات الواردة من الفروع والمستودعات
  const receivedTransfers = [...branchReceivedTransfers, ...warehouseReceivedTransfers];

  // فلترة التحويلات المرسلة حسب البحث
  const filteredSentTransfers = sentTransfers.filter(transfer => {
    if (!sentSearchQuery) return true;
    const query = sentSearchQuery.toLowerCase();
    const toBranchName = branches.find(b => b.id === transfer.toBranchId)?.name || "";
    const productNames = transfer.items?.map(i => i.productName).join(" ") || transfer.productName || "";
    
    return (
      transfer.transferNumber.toLowerCase().includes(query) ||
      toBranchName.toLowerCase().includes(query) ||
      productNames.toLowerCase().includes(query)
    );
  });

  // فلترة التحويلات الواردة حسب البحث
  const filteredReceivedTransfers = receivedTransfers.filter((transfer: any) => {
    if (!receivedSearchQuery) return true;
    const query = receivedSearchQuery.toLowerCase();
    const fromName = transfer.fromWarehouse 
      ? (transfer.warehouseName || 'مستودع')
      : (branches.find(b => b.id === transfer.fromBranchId)?.name || "");
    const productNames = transfer.items?.map((i: any) => i.productName).join(" ") || transfer.productName || "";
    
    return (
      transfer.transferNumber.toLowerCase().includes(query) ||
      fromName.toLowerCase().includes(query) ||
      productNames.toLowerCase().includes(query)
    );
  });

  const availableProducts = products.filter(p => p.quantity > 0);
  const selectedProduct = products.find(p => p.id === selectedProductId);

  return (
    <div className="container mx-auto p-6 space-y-6" dir="rtl">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">نظام تحويل المخزون الجديد</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-new-transfer">
              <Send className="w-4 h-4 ml-2" />
              إرسال منتج لفرع آخر
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto" dir="rtl">
            <DialogHeader>
              <DialogTitle>إرسال منتج لفرع آخر</DialogTitle>
              <DialogDescription>
                اختر المنتج والفرع المستهدف والكمية المطلوبة
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="transferDate">التاريخ *</Label>
                  <Input
                    id="transferDate"
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    data-testid="input-transfer-date"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="toBranch">الفرع المستهدف *</Label>
                  <Select value={selectedToBranchId} onValueChange={setSelectedToBranchId}>
                    <SelectTrigger data-testid="select-branch">
                      <SelectValue placeholder="اختر الفرع" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.filter(b => b.id !== branchId).map((branch) => (
                        <SelectItem key={branch.id} value={branch.id.toString()}>
                          {branch.name} ({branch.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="border rounded-lg p-4 space-y-3 bg-muted/30">
                <h3 className="font-semibold text-sm">إضافة منتج</h3>
                
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>المنتج *</Label>
                    <Popover open={productSearchOpen} onOpenChange={setProductSearchOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={productSearchOpen}
                          className="w-full justify-between"
                          data-testid="button-search-product"
                        >
                          {selectedProduct
                            ? `${selectedProduct.name} (${selectedProduct.code || selectedProduct.barcode || 'بدون كود'})`
                            : "ابحث عن المنتج..."}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[400px] p-0" align="start">
                        <Command dir="rtl">
                          <CommandInput placeholder="ابحث عن المنتج..." />
                          <CommandList>
                            <CommandEmpty>لا توجد منتجات</CommandEmpty>
                            <CommandGroup>
                              {availableProducts.map((product) => (
                                <CommandItem
                                  key={product.id}
                                  value={`${product.name} ${product.code || ''} ${product.barcode || ''}`}
                                  onSelect={() => {
                                    setSelectedProductId(product.id);
                                    setProductSearchOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "ml-2 h-4 w-4",
                                      selectedProductId === product.id ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  <div className="flex-1">
                                    <div>{product.name}</div>
                                    <div className="text-xs text-muted-foreground">
                                      {product.code || product.barcode || 'بدون كود'} - الكمية المتاحة: {product.quantity}
                                    </div>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="itemQuantity">الكمية *</Label>
                    <div className="flex gap-2">
                      <Input
                        id="itemQuantity"
                        type="number"
                        min="1"
                        value={itemQuantity}
                        onChange={(e) => setItemQuantity(e.target.value)}
                        placeholder="الكمية"
                        data-testid="input-item-quantity"
                      />
                      <Button
                        type="button"
                        onClick={handleAddItem}
                        size="icon"
                        data-testid="button-add-item"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>

              {items.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">المنتج</TableHead>
                        <TableHead className="text-right">الكود</TableHead>
                        <TableHead className="text-right">الكمية</TableHead>
                        <TableHead className="text-right">المتاح</TableHead>
                        <TableHead className="text-right w-20"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item, index) => (
                        <TableRow key={index}>
                          <TableCell>{item.productName}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {item.productCode || item.productBarcode || '-'}
                          </TableCell>
                          <TableCell>{item.quantity}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {item.availableQuantity}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveItem(index)}
                              data-testid={`button-remove-item-${index}`}
                            >
                              <Trash2 className="w-4 h-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="notes">ملاحظات (اختياري)</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أدخل ملاحظات إضافية"
                  data-testid="input-notes"
                />
              </div>

              <Button
                onClick={handleSend}
                disabled={sendMutation.isPending || items.length === 0}
                className="w-full"
                data-testid="button-confirm-send"
              >
                {sendMutation.isPending ? "جاري الإرسال..." : `إرسال الآن (${items.length} منتج)`}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* التحويلات المرسلة */}
        <Card>
          <CardHeader className="bg-blue-50 dark:bg-blue-950">
            <div className="space-y-3">
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5" />
                التحويلات المرسلة ({filteredSentTransfers.length})
              </CardTitle>
              <Input
                placeholder="بحث في رقم التحويل، المنتج، أو الفرع المستهدف..."
                value={sentSearchQuery}
                onChange={(e) => setSentSearchQuery(e.target.value)}
                className="bg-white dark:bg-gray-800"
                data-testid="input-search-sent"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingTransfers ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : filteredSentTransfers.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                {sentSearchQuery ? "لا توجد نتائج للبحث" : "لا توجد تحويلات مرسلة"}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">رقم التحويل</TableHead>
                    <TableHead className="text-right">المنتج</TableHead>
                    <TableHead className="text-right">إلى</TableHead>
                    <TableHead className="text-right">الكمية</TableHead>
                    <TableHead className="text-right">الحالة</TableHead>
                    <TableHead className="text-right">التاريخ</TableHead>
                    <TableHead className="text-right">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSentTransfers.map((transfer) => (
                    <TableRow key={transfer.id}>
                      <TableCell className="font-medium">{transfer.transferNumber}</TableCell>
                      <TableCell>
                        <div>{transfer.productName}</div>
                        {transfer.productCode && (
                          <div className="text-xs text-muted-foreground">كود: {transfer.productCode}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        {branches.find(b => b.id === transfer.toBranchId)?.name || `فرع ${transfer.toBranchId}`}
                      </TableCell>
                      <TableCell>{transfer.quantity}</TableCell>
                      <TableCell>{getStatusBadge(transfer.status)}</TableCell>
                      <TableCell className="text-sm">
                        {format(new Date(transfer.sentAt), "dd/MM/yyyy", { locale: ar })}
                      </TableCell>
                      <TableCell>
                        {transfer.status === 'sent' && (
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => deleteMutation.mutate(transfer.id)}
                            disabled={deleteMutation.isPending}
                            data-testid={`button-delete-${transfer.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* التحويلات الواردة */}
        <Card>
          <CardHeader className="bg-green-50 dark:bg-green-950">
            <div className="space-y-3">
              <CardTitle className="flex items-center gap-2">
                <Package className="w-5 h-5" />
                التحويلات الواردة ({filteredReceivedTransfers.length})
              </CardTitle>
              <Input
                placeholder="بحث في رقم التحويل، المنتج، أو الفرع المرسل..."
                value={receivedSearchQuery}
                onChange={(e) => setReceivedSearchQuery(e.target.value)}
                className="bg-white dark:bg-gray-800"
                data-testid="input-search-received"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingTransfers ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : filteredReceivedTransfers.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                {receivedSearchQuery ? "لا توجد نتائج للبحث" : "لا توجد تحويلات واردة"}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">رقم التحويل</TableHead>
                    <TableHead className="text-right">المنتجات</TableHead>
                    <TableHead className="text-right">من</TableHead>
                    <TableHead className="text-right">الحالة</TableHead>
                    <TableHead className="text-right">التاريخ</TableHead>
                    <TableHead className="text-right">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReceivedTransfers.map((transfer) => (
                    <TableRow key={transfer.id}>
                      <TableCell className="font-medium">{transfer.transferNumber}</TableCell>
                      <TableCell>
                        {transfer.items && transfer.items.length > 0 ? (
                          <div>
                            <div className="font-medium">{transfer.totalItems || transfer.items.length} منتج</div>
                            <div className="text-xs text-muted-foreground">
                              {transfer.items.slice(0, 2).map(item => item.productName).join(", ")}
                              {transfer.items.length > 2 && "..."}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div>{transfer.productName || "منتج واحد"}</div>
                            {transfer.productCode && (
                              <div className="text-xs text-muted-foreground">كود: {transfer.productCode}</div>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {(transfer as any).fromWarehouse 
                          ? <span className="text-blue-600">{(transfer as any).warehouseName || 'مستودع'}</span>
                          : (branches.find(b => b.id === transfer.fromBranchId)?.name || `فرع ${transfer.fromBranchId}`)
                        }
                      </TableCell>
                      <TableCell>{getStatusBadge(transfer.status, (transfer as any).fromWarehouse)}</TableCell>
                      <TableCell className="text-sm">
                        {(() => {
                          const dateStr = transfer.sentAt || transfer.createdAt;
                          if (!dateStr) return '-';
                          try {
                            const date = new Date(dateStr);
                            if (isNaN(date.getTime())) return '-';
                            return format(date, "dd/MM/yyyy", { locale: ar });
                          } catch {
                            return '-';
                          }
                        })()}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {(transfer as any).fromWarehouse ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenWarehouseTransfer(transfer)}
                              data-testid={`button-view-wh-${transfer.id}`}
                            >
                              <Package className="w-4 h-4 ml-1" />
                              عرض التفاصيل
                            </Button>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenBranchTransfer(transfer)}
                              data-testid={`button-view-branch-${transfer.id}`}
                            >
                              <Package className="w-4 h-4 ml-1" />
                              عرض التفاصيل
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* نافذة الطباعة */}
      {printTransferId && (
        <BranchTransferInvoice
          transferId={printTransferId}
          isOpen={isPrintDialogOpen}
          onClose={() => {
            setIsPrintDialogOpen(false);
            setPrintTransferId(null);
          }}
        />
      )}

      {/* نافذة تفاصيل تحويل المستودع */}
      <Dialog open={isWarehouseTransferDialogOpen} onOpenChange={setIsWarehouseTransferDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-blue-600" />
              تسجيل المنتجات من المستودع
            </DialogTitle>
            <DialogDescription>
              فاتورة التحويل رقم: {selectedWarehouseTransfer?.transferNumber} - اختر المنتج المستهدف لكل منتج مرسل
            </DialogDescription>
          </DialogHeader>
          
          {selectedWarehouseTransfer && (
            <div className="space-y-4">
              {/* معلومات التحويل */}
              <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">المستودع المرسل:</span>
                  <span className="font-medium text-blue-600">{selectedWarehouseTransfer.warehouseName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">تاريخ الإرسال:</span>
                  <span className="font-medium">
                    {(() => {
                      const dateStr = selectedWarehouseTransfer.sentAt || selectedWarehouseTransfer.createdAt;
                      if (!dateStr) return '-';
                      try {
                        const date = new Date(dateStr);
                        if (isNaN(date.getTime())) return '-';
                        return format(date, "dd/MM/yyyy HH:mm", { locale: ar });
                      } catch {
                        return '-';
                      }
                    })()}
                  </span>
                </div>
              </div>

              {/* قائمة المنتجات مع اختيار المنتج المستهدف */}
              <div>
                <h4 className="font-medium mb-2">اختر المنتج المستهدف في مخزون الفرع لكل منتج:</h4>
                <div className="space-y-3">
                  {selectedWarehouseTransfer.items?.map((item: any, idx: number) => (
                    <div key={idx} className="border rounded-lg p-3 bg-white dark:bg-gray-900">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <span className="font-medium">{item.productName || item.name}</span>
                          {item.productCode && (
                            <span className="text-xs text-muted-foreground mr-2">({item.productCode})</span>
                          )}
                        </div>
                        <Badge variant="secondary">الكمية: {item.quantity}</Badge>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">إضافة إلى:</span>
                        <Popover open={mappingSearchOpen === idx} onOpenChange={(open) => setMappingSearchOpen(open ? idx : null)}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              className="flex-1 justify-between"
                            >
                              {itemMappings[idx] 
                                ? products.find(p => p.id === itemMappings[idx])?.name || "منتج محدد"
                                : "اختر المنتج المستهدف..."
                              }
                              <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] p-0" align="start">
                            <Command>
                              <CommandInput placeholder="ابحث عن منتج..." />
                              <CommandList>
                                <CommandEmpty>لا توجد منتجات</CommandEmpty>
                                <CommandGroup>
                                  {products.map((product) => (
                                    <CommandItem
                                      key={product.id}
                                      value={`${product.name} ${product.code || ''}`}
                                      onSelect={() => {
                                        setItemMappings(prev => ({
                                          ...prev,
                                          [idx]: product.id
                                        }));
                                        setMappingSearchOpen(null);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "ml-2 h-4 w-4",
                                          itemMappings[idx] === product.id ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      <div className="flex-1">
                                        <div>{product.name}</div>
                                        <div className="text-xs text-muted-foreground">
                                          {product.code && `كود: ${product.code} | `}
                                          المخزون الحالي: {product.quantity || 0}
                                        </div>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        {itemMappings[idx] && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setItemMappings(prev => {
                                const newMappings = { ...prev };
                                delete newMappings[idx];
                                return newMappings;
                              });
                            }}
                          >
                            <XCircle className="w-4 h-4 text-red-500" />
                          </Button>
                        )}
                      </div>
                      
                      {itemMappings[idx] && (
                        <div className="mt-2 text-sm text-green-600 flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          سيتم إضافة {item.quantity} إلى مخزون "{products.find(p => p.id === itemMappings[idx])?.name}"
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* أزرار */}
              <div className="flex gap-2 justify-between pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => {
                    const printContent = `
                      <html dir="rtl">
                        <head>
                          <title>فاتورة تحويل ${selectedWarehouseTransfer.transferNumber}</title>
                          <style>
                            body { font-family: Arial, sans-serif; padding: 20px; }
                            .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
                            .info { margin: 15px 0; }
                            .info-row { display: flex; justify-content: space-between; padding: 5px 0; }
                            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
                            th, td { border: 1px solid #000; padding: 8px; text-align: right; }
                            th { background: #f0f0f0; }
                          </style>
                        </head>
                        <body>
                          <div class="header">
                            <h2>فاتورة تحويل من المستودع</h2>
                            <p>رقم التحويل: ${selectedWarehouseTransfer.transferNumber}</p>
                          </div>
                          <div class="info">
                            <div class="info-row"><span>المستودع المرسل:</span><span>${selectedWarehouseTransfer.warehouseName}</span></div>
                            <div class="info-row"><span>الحالة:</span><span>تم الاستلام</span></div>
                          </div>
                          <table>
                            <thead><tr><th>المنتج</th><th>الكود</th><th>الكمية</th></tr></thead>
                            <tbody>
                              ${(selectedWarehouseTransfer.items || []).map((item: any) => 
                                `<tr><td>${item.productName || item.name}</td><td>${item.productCode || '-'}</td><td>${item.quantity}</td></tr>`
                              ).join('')}
                            </tbody>
                          </table>
                        </body>
                      </html>
                    `;
                    const printWindow = window.open('', '_blank');
                    if (printWindow) {
                      printWindow.document.write(printContent);
                      printWindow.document.close();
                      printWindow.print();
                    }
                  }}
                >
                  <Printer className="w-4 h-4 ml-1" />
                  طباعة الفاتورة
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setIsWarehouseTransferDialogOpen(false)}
                  >
                    إغلاق
                  </Button>
                  
                  {/* زر تأكيد الاستلام فقط */}
                  {selectedWarehouseTransfer.status !== 'received' && (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        const whId = parseInt(String(selectedWarehouseTransfer.id).replace('wh-', ''));
                        confirmWarehouseReceiveMutation.mutate(whId);
                      }}
                      disabled={confirmWarehouseReceiveMutation.isPending}
                    >
                      {confirmWarehouseReceiveMutation.isPending ? (
                        <>جاري التأكيد...</>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 ml-1" />
                          تأكيد الاستلام فقط
                        </>
                      )}
                    </Button>
                  )}
                  
                  {/* زر تأكيد الاستلام وتسجيل المنتجات */}
                  <Button
                    onClick={() => {
                      const items = selectedWarehouseTransfer.items || [];
                      const mappings = items
                        .map((item: any, idx: number) => {
                          if (!itemMappings[idx]) return null;
                          return {
                            itemIndex: idx,
                            targetProductId: itemMappings[idx],
                            quantity: item.quantity
                          };
                        })
                        .filter(Boolean);
                      
                      if (mappings.length === 0) {
                        toast({
                          title: "تنبيه",
                          description: "الرجاء اختيار منتج مستهدف واحد على الأقل",
                          variant: "destructive",
                        });
                        return;
                      }
                      
                      // تسجيل المنتجات أولاً ثم تأكيد الاستلام
                      registerProductsMutation.mutate({
                        transferId: selectedWarehouseTransfer.id,
                        mappings
                      }, {
                        onSuccess: () => {
                          // تأكيد الاستلام بعد تسجيل المنتجات
                          const whId = parseInt(String(selectedWarehouseTransfer.id).replace('wh-', ''));
                          confirmWarehouseReceiveMutation.mutate(whId);
                        }
                      });
                    }}
                    disabled={registerProductsMutation.isPending || confirmWarehouseReceiveMutation.isPending || Object.keys(itemMappings).length === 0 || selectedWarehouseTransfer.status === 'received'}
                  >
                    {(registerProductsMutation.isPending || confirmWarehouseReceiveMutation.isPending) ? (
                      <>جاري التسجيل...</>
                    ) : selectedWarehouseTransfer.status === 'received' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 ml-1" />
                        تم الاستلام مسبقاً
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 ml-1" />
                        تأكيد + تسجيل ({Object.keys(itemMappings).length})
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* نافذة تفاصيل تحويل الفرع */}
      <Dialog open={isBranchTransferDialogOpen} onOpenChange={setIsBranchTransferDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-blue-600" />
              تسجيل المنتجات من الفرع
            </DialogTitle>
            <DialogDescription>
              فاتورة التحويل رقم: {selectedBranchTransfer?.transferNumber} - اختر المنتج المستهدف لكل منتج مرسل
            </DialogDescription>
          </DialogHeader>
          
          {selectedBranchTransfer && (
            <div className="space-y-4">
              {/* معلومات التحويل */}
              <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">الفرع المرسل:</span>
                  <span className="font-medium text-blue-600">
                    {branches.find(b => b.id === selectedBranchTransfer.fromBranchId)?.name || 'فرع'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">تاريخ الإرسال:</span>
                  <span className="font-medium">
                    {(() => {
                      const dateStr = selectedBranchTransfer.sentAt || selectedBranchTransfer.createdAt;
                      if (!dateStr) return '-';
                      try {
                        const date = new Date(dateStr);
                        if (isNaN(date.getTime())) return '-';
                        return format(date, "dd/MM/yyyy HH:mm", { locale: ar });
                      } catch {
                        return '-';
                      }
                    })()}
                  </span>
                </div>
              </div>

              {/* قائمة المنتجات مع اختيار المنتج المستهدف */}
              <div>
                <h4 className="font-medium mb-2">اختر المنتج المستهدف في مخزون الفرع لكل منتج:</h4>
                <div className="space-y-3">
                  {selectedBranchTransfer.items?.map((item, idx) => (
                    <div key={idx} className="border rounded-lg p-3 bg-white dark:bg-gray-900">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <span className="font-medium">{item.productName}</span>
                          {item.productCode && (
                            <span className="text-xs text-muted-foreground mr-2">({item.productCode})</span>
                          )}
                        </div>
                        <Badge variant="secondary">الكمية: {item.quantity}</Badge>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-muted-foreground">إضافة إلى:</span>
                        <Popover open={branchMappingSearchOpen === idx} onOpenChange={(open) => setBranchMappingSearchOpen(open ? idx : null)}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              className="flex-1 justify-between"
                            >
                              {branchItemMappings[idx] 
                                ? products.find(p => p.id === branchItemMappings[idx])?.name || "منتج محدد"
                                : "اختر المنتج المستهدف..."
                              }
                              <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] p-0" align="start">
                            <Command>
                              <CommandInput placeholder="ابحث عن منتج..." />
                              <CommandList>
                                <CommandEmpty>لا توجد منتجات</CommandEmpty>
                                <CommandGroup>
                                  {products.map((product) => (
                                    <CommandItem
                                      key={product.id}
                                      value={`${product.name} ${product.code || ''}`}
                                      onSelect={() => {
                                        setBranchItemMappings(prev => ({ ...prev, [idx]: product.id }));
                                        setBranchMappingSearchOpen(null);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "ml-2 h-4 w-4",
                                          branchItemMappings[idx] === product.id ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      <div className="flex-1">
                                        <div>{product.name}</div>
                                        <div className="text-xs text-muted-foreground">
                                          {product.code || product.barcode || 'بدون كود'} - الكمية الحالية: {product.quantity}
                                        </div>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* أزرار الإجراءات */}
              <div className="flex flex-wrap gap-2 pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsBranchTransferDialogOpen(false);
                    setSelectedBranchTransfer(null);
                    setBranchItemMappings({});
                  }}
                >
                  إغلاق
                </Button>
                
                {selectedBranchTransfer.status === 'sent' && (
                  <>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        receiveMutation.mutate({ id: selectedBranchTransfer.id, receivedBy: 1 });
                        setIsBranchTransferDialogOpen(false);
                      }}
                      disabled={receiveMutation.isPending}
                    >
                      <CheckCircle2 className="w-4 h-4 ml-1" />
                      تأكيد الاستلام فقط
                    </Button>
                    
                    <Button
                      onClick={() => {
                        const items = selectedBranchTransfer.items || [];
                        const mappings = items
                          .map((item, idx) => {
                            if (!branchItemMappings[idx]) return null;
                            return {
                              itemIndex: idx,
                              targetProductId: branchItemMappings[idx],
                              quantity: item.quantity
                            };
                          })
                          .filter(Boolean) as { itemIndex: number; targetProductId: number; quantity: number }[];
                        
                        if (mappings.length === 0) {
                          toast({
                            title: "تنبيه",
                            description: "الرجاء اختيار منتج مستهدف واحد على الأقل",
                            variant: "destructive",
                          });
                          return;
                        }
                        
                        registerBranchProductsMutation.mutate({
                          transferId: selectedBranchTransfer.id,
                          mappings
                        });
                      }}
                      disabled={registerBranchProductsMutation.isPending || Object.keys(branchItemMappings).length === 0}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      {registerBranchProductsMutation.isPending ? (
                        <>جاري التسجيل...</>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 ml-1" />
                          تأكيد + تسجيل ({Object.keys(branchItemMappings).length})
                        </>
                      )}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
