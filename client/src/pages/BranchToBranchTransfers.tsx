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
import { Send, Package, Trash2, CheckCircle2, Clock, Plus, Check, ChevronsUpDown, Eye, Printer, X } from "lucide-react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { cn } from "@/lib/utils";

interface BranchTransfer {
  id: number;
  transferNumber: string;
  fromBranchId: number;
  toBranchId: number;
  productId?: number;
  productName?: string;
  productCode?: string;
  quantity?: number;
  status: 'sent' | 'received' | 'cancelled';
  notes?: string;
  sentAt: string;
  receivedAt?: string;
  totalItems?: number;
  items?: Array<{
    id: number;
    productId: number;
    productName: string;
    productCode?: string;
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
  quantity: number;
  availableQuantity: number;
}

export default function BranchToBranchTransfers() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedFromBranchId, setSelectedFromBranchId] = useState<string>("");
  const [selectedToBranchId, setSelectedToBranchId] = useState<string>("");
  const [transferDate, setTransferDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<TransferItem[]>([]);
  
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [itemQuantity, setItemQuantity] = useState("");

  const [sentSearchQuery, setSentSearchQuery] = useState("");
  const [receivedSearchQuery, setReceivedSearchQuery] = useState("");

  const [selectedTransfer, setSelectedTransfer] = useState<BranchTransfer | null>(null);
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false);
  const [itemMappings, setItemMappings] = useState<Record<number, number | null>>({});
  const [mappingSearchOpen, setMappingSearchOpen] = useState<number | null>(null);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["/api/branches"],
  });

  const { data: allTransfers = [], isLoading: loadingTransfers } = useQuery<BranchTransfer[]>({
    queryKey: ["/api/branch-transfers/all"],
    queryFn: async () => {
      const response = await fetch("/api/branch-transfers/all");
      if (!response.ok) return [];
      return response.json();
    },
  });

  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["/api/products", selectedFromBranchId],
    queryFn: async () => {
      if (!selectedFromBranchId) return [];
      const response = await fetch(`/api/products?branchId=${selectedFromBranchId}`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!selectedFromBranchId,
  });

  const { data: targetBranchProducts = [] } = useQuery<Product[]>({
    queryKey: ["/api/products", selectedTransfer?.toBranchId],
    queryFn: async () => {
      if (!selectedTransfer?.toBranchId) return [];
      const response = await fetch(`/api/products?branchId=${selectedTransfer.toBranchId}`);
      if (!response.ok) return [];
      return response.json();
    },
    enabled: !!selectedTransfer?.toBranchId,
  });

  const sendMutation = useMutation({
    mutationFn: async (data: any) => {
      return apiRequest("POST", "/api/branch-transfers/send-multiple", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers/all"] });
      toast({
        title: "تم الإرسال بنجاح",
        description: "تم إرسال المنتجات إلى الفرع المستهدف",
      });
      setIsDialogOpen(false);
      resetForm();
    },
    onError: (error: any) => {
      toast({
        title: "خطأ في الإرسال",
        description: error.message || "حدث خطأ أثناء إرسال التحويل",
        variant: "destructive",
      });
    },
  });

  const registerProductsMutation = useMutation({
    mutationFn: async (data: { transferId: number; mappings: { itemIndex: number; targetProductId: number; quantity: number }[] }) => {
      return apiRequest("POST", `/api/branch-products/add-from-branch-transfer`, {
        branchId: selectedTransfer?.toBranchId,
        transferId: data.transferId,
        mappings: data.mappings
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers/all"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({
        title: "تم التسجيل بنجاح",
        description: "تم إضافة الكميات إلى المنتجات المختارة",
      });
      setIsDetailsDialogOpen(false);
      setSelectedTransfer(null);
      setItemMappings({});
    },
    onError: (error: any) => {
      toast({
        title: "خطأ في التسجيل",
        description: error.message || "حدث خطأ أثناء تسجيل المنتجات",
        variant: "destructive",
      });
    },
  });

  const confirmReceiveMutation = useMutation({
    mutationFn: async (transferId: number) => {
      return apiRequest("POST", `/api/branch-transfers/${transferId}/receive`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers/all"] });
      setIsDetailsDialogOpen(false);
      toast({
        title: "تم تأكيد الاستلام",
        description: "تم تأكيد استلام التحويل",
      });
    },
    onError: (error: any) => {
      toast({
        title: "خطأ في تأكيد الاستلام",
        description: error.message || "حدث خطأ أثناء تأكيد الاستلام",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return apiRequest("DELETE", `/api/branch-transfers/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/branch-transfers/all"] });
      toast({
        title: "تم الحذف بنجاح",
        description: "تم حذف التحويل وإرجاع الكمية للمخزون",
      });
    },
    onError: (error: any) => {
      toast({
        title: "خطأ في الحذف",
        description: error.message || "حدث خطأ أثناء حذف التحويل",
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setSelectedFromBranchId("");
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
        title: "تنبيه",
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
        title: "تنبيه",
        description: "الكمية يجب أن تكون أكبر من صفر",
        variant: "destructive",
      });
      return;
    }

    if (items.some(item => item.productId === selectedProductId)) {
      toast({
        title: "تنبيه",
        description: "هذا المنتج موجود بالفعل في القائمة",
        variant: "destructive",
      });
      return;
    }

    if (product.quantity < qty) {
      toast({
        title: "خطأ",
        description: `الكمية المتاحة: ${product.quantity} فقط`,
        variant: "destructive",
      });
      return;
    }

    setItems([...items, {
      productId: product.id,
      productName: product.name,
      productCode: product.code || product.barcode,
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
    if (!selectedFromBranchId || !selectedToBranchId) {
      toast({
        title: "تنبيه",
        description: "يرجى اختيار الفرع المصدر والفرع المستهدف",
        variant: "destructive",
      });
      return;
    }

    if (items.length === 0) {
      toast({
        title: "تنبيه",
        description: "يرجى إضافة منتج واحد على الأقل",
        variant: "destructive",
      });
      return;
    }

    sendMutation.mutate({
      fromBranchId: parseInt(selectedFromBranchId),
      toBranchId: parseInt(selectedToBranchId),
      transferDate,
      notes,
      items: items.map(item => ({
        productId: item.productId,
        quantity: item.quantity,
      })),
    });
  };

  const handleOpenDetails = (transfer: BranchTransfer) => {
    setSelectedTransfer(transfer);
    setItemMappings({});
    setIsDetailsDialogOpen(true);
  };

  const handleConfirmReceiveOnly = () => {
    if (!selectedTransfer) return;
    confirmReceiveMutation.mutate(selectedTransfer.id);
  };

  const handleConfirmWithRegister = () => {
    if (!selectedTransfer) return;
    
    const mappings: { itemIndex: number; targetProductId: number; quantity: number }[] = [];
    selectedTransfer.items?.forEach((item, idx) => {
      if (itemMappings[idx]) {
        mappings.push({
          itemIndex: idx,
          targetProductId: itemMappings[idx]!,
          quantity: item.quantity
        });
      }
    });

    if (mappings.length === 0) {
      toast({
        title: "تنبيه",
        description: "يرجى اختيار منتج مستهدف واحد على الأقل",
        variant: "destructive",
      });
      return;
    }

    registerProductsMutation.mutate({
      transferId: selectedTransfer.id,
      mappings
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'sent':
        return <Badge className="bg-amber-500"><Clock className="w-3 h-3 mr-1" /> معلق</Badge>;
      case 'received':
        return <Badge className="bg-green-600"><CheckCircle2 className="w-3 h-3 mr-1" /> مستلم</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">ملغي</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const selectedProduct = products.find(p => p.id === selectedProductId);
  const availableProducts = products.filter(p => p.quantity > 0);

  const sentTransfers = allTransfers.filter(t => t.status === 'sent');
  const receivedTransfers = allTransfers.filter(t => t.status === 'received');

  const filteredSentTransfers = sentTransfers.filter(t => {
    if (!sentSearchQuery) return true;
    const search = sentSearchQuery.toLowerCase();
    const fromBranch = branches.find(b => b.id === t.fromBranchId);
    const toBranch = branches.find(b => b.id === t.toBranchId);
    return (
      t.transferNumber?.toLowerCase().includes(search) ||
      t.productName?.toLowerCase().includes(search) ||
      fromBranch?.name?.toLowerCase().includes(search) ||
      toBranch?.name?.toLowerCase().includes(search)
    );
  });

  const filteredReceivedTransfers = receivedTransfers.filter(t => {
    if (!receivedSearchQuery) return true;
    const search = receivedSearchQuery.toLowerCase();
    const fromBranch = branches.find(b => b.id === t.fromBranchId);
    const toBranch = branches.find(b => b.id === t.toBranchId);
    return (
      t.transferNumber?.toLowerCase().includes(search) ||
      t.productName?.toLowerCase().includes(search) ||
      fromBranch?.name?.toLowerCase().includes(search) ||
      toBranch?.name?.toLowerCase().includes(search)
    );
  });

  const getMappedItemsCount = () => {
    return Object.values(itemMappings).filter(v => v !== null && v !== undefined).length;
  };

  return (
    <div className="p-6 space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">نظام تحويل المخزون الجديد</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-amber-500 hover:bg-amber-600 text-black">
              <Send className="w-4 h-4 ml-2" />
              إرسال منتج لفرع آخر
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir="rtl">
            <DialogHeader>
              <DialogTitle>إرسال منتجات لفرع آخر</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>من الفرع *</Label>
                  <Select value={selectedFromBranchId} onValueChange={(value) => {
                    setSelectedFromBranchId(value);
                    setItems([]);
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="اختر الفرع المصدر" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map((branch) => (
                        <SelectItem key={branch.id} value={branch.id.toString()}>
                          {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>إلى الفرع *</Label>
                  <Select value={selectedToBranchId} onValueChange={setSelectedToBranchId}>
                    <SelectTrigger>
                      <SelectValue placeholder="اختر الفرع المستهدف" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.filter(b => b.id.toString() !== selectedFromBranchId).map((branch) => (
                        <SelectItem key={branch.id} value={branch.id.toString()}>
                          {branch.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>تاريخ التحويل</Label>
                <Input
                  type="date"
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                />
              </div>

              {selectedFromBranchId && (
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
                            className="w-full justify-between"
                          >
                            {selectedProduct
                              ? `${selectedProduct.name} (${selectedProduct.code || 'بدون كود'})`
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
                                    value={`${product.name} ${product.code || ''}`}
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
                                        {product.code || 'بدون كود'} - الكمية المتاحة: {product.quantity}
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
                      <Label>الكمية *</Label>
                      <div className="flex gap-2">
                        <Input
                          type="number"
                          min="1"
                          value={itemQuantity}
                          onChange={(e) => setItemQuantity(e.target.value)}
                          placeholder="الكمية"
                        />
                        <Button type="button" onClick={handleAddItem} size="icon">
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {items.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-right">المنتج</TableHead>
                        <TableHead className="text-right">الكود</TableHead>
                        <TableHead className="text-right">الكمية</TableHead>
                        <TableHead className="text-right w-20"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item, index) => (
                        <TableRow key={index}>
                          <TableCell>{item.productName}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {item.productCode || '-'}
                          </TableCell>
                          <TableCell>{item.quantity}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveItem(index)}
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
                <Label>ملاحظات (اختياري)</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أدخل ملاحظات إضافية"
                />
              </div>

              <Button
                onClick={handleSend}
                disabled={sendMutation.isPending || items.length === 0}
                className="w-full"
              >
                {sendMutation.isPending ? "جاري الإرسال..." : `إرسال الآن (${items.length} منتج)`}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* التحويلات المرسلة (معلقة) */}
        <Card>
          <CardHeader className="bg-amber-50 dark:bg-amber-950/30">
            <div className="space-y-3">
              <CardTitle className="flex items-center gap-2">
                <Send className="w-5 h-5 text-amber-600" />
                التحويلات المرسلة ({filteredSentTransfers.length})
              </CardTitle>
              <Input
                placeholder="بحث في رقم التحويل، المنتج، أو الفرع المستهدف..."
                value={sentSearchQuery}
                onChange={(e) => setSentSearchQuery(e.target.value)}
                className="bg-white dark:bg-gray-800"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingTransfers ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : filteredSentTransfers.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                لا توجد تحويلات مرسلة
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
                        {transfer.items && transfer.items.length > 0 ? (
                          <div>
                            <div className="font-medium">{transfer.totalItems || transfer.items.length} منتج</div>
                            <div className="text-xs text-muted-foreground">
                              {transfer.items.slice(0, 2).map(item => item.productName).join(", ")}
                              {transfer.items.length > 2 && "..."}
                            </div>
                          </div>
                        ) : (
                          <div>{transfer.productName || "منتج"}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        {branches.find(b => b.id === transfer.toBranchId)?.name || `فرع ${transfer.toBranchId}`}
                      </TableCell>
                      <TableCell>{transfer.quantity || transfer.items?.reduce((sum, i) => sum + i.quantity, 0) || 0}</TableCell>
                      <TableCell>{getStatusBadge(transfer.status)}</TableCell>
                      <TableCell className="text-sm">
                        {(() => {
                          try {
                            return format(new Date(transfer.sentAt), "dd/MM/yyyy", { locale: ar });
                          } catch {
                            return '-';
                          }
                        })()}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetails(transfer)}
                        >
                          <Eye className="w-4 h-4 ml-1" />
                          عرض التفاصيل
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* التحويلات المستلمة */}
        <Card>
          <CardHeader className="bg-green-50 dark:bg-green-950/30">
            <div className="space-y-3">
              <CardTitle className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-600" />
                التحويلات المستلمة ({filteredReceivedTransfers.length})
              </CardTitle>
              <Input
                placeholder="بحث في رقم التحويل، المنتج، أو الفرع المرسل..."
                value={receivedSearchQuery}
                onChange={(e) => setReceivedSearchQuery(e.target.value)}
                className="bg-white dark:bg-gray-800"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {loadingTransfers ? (
              <div className="p-8 text-center text-muted-foreground">جاري التحميل...</div>
            ) : filteredReceivedTransfers.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                لا توجد تحويلات مستلمة
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-right">رقم التحويل</TableHead>
                    <TableHead className="text-right">المنتج</TableHead>
                    <TableHead className="text-right">من</TableHead>
                    <TableHead className="text-right">الكمية</TableHead>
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
                          <div>{transfer.productName || "منتج"}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        {branches.find(b => b.id === transfer.fromBranchId)?.name || `فرع ${transfer.fromBranchId}`}
                      </TableCell>
                      <TableCell>{transfer.quantity || transfer.items?.reduce((sum, i) => sum + i.quantity, 0) || 0}</TableCell>
                      <TableCell>{getStatusBadge(transfer.status)}</TableCell>
                      <TableCell className="text-sm">
                        {(() => {
                          try {
                            return format(new Date(transfer.sentAt), "dd/MM/yyyy", { locale: ar });
                          } catch {
                            return '-';
                          }
                        })()}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetails(transfer)}
                        >
                          <Eye className="w-4 h-4 ml-1" />
                          عرض التفاصيل
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* نافذة تفاصيل التحويل مع ربط المنتجات */}
      <Dialog open={isDetailsDialogOpen} onOpenChange={setIsDetailsDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-blue-600" />
              تسجيل المنتجات من الفرع
            </DialogTitle>
            <DialogDescription>
              فاتورة التحويل رقم: {selectedTransfer?.transferNumber} - اختر المنتج المستهدف لكل منتج مرسل
            </DialogDescription>
          </DialogHeader>
          
          {selectedTransfer && (
            <div className="space-y-4">
              {/* معلومات التحويل */}
              <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">الفرع المرسل:</span>
                  <span className="font-medium text-blue-600">
                    {branches.find(b => b.id === selectedTransfer.fromBranchId)?.name || 'فرع'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">تاريخ الإرسال:</span>
                  <span className="font-medium">
                    {(() => {
                      try {
                        return format(new Date(selectedTransfer.sentAt), "dd/MM/yyyy HH:mm", { locale: ar });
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
                  {selectedTransfer.items?.map((item, idx) => (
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
                        <Popover open={mappingSearchOpen === idx} onOpenChange={(open) => setMappingSearchOpen(open ? idx : null)}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              role="combobox"
                              className="flex-1 justify-between"
                            >
                              {itemMappings[idx] 
                                ? targetBranchProducts.find(p => p.id === itemMappings[idx])?.name || "منتج محدد"
                                : "اختر المنتج المستهدف..."
                              }
                              <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[400px] p-0" align="start">
                            <Command dir="rtl">
                              <CommandInput placeholder="ابحث عن منتج..." />
                              <CommandList>
                                <CommandEmpty>لا توجد منتجات</CommandEmpty>
                                <CommandGroup>
                                  {targetBranchProducts.map((product) => (
                                    <CommandItem
                                      key={product.id}
                                      value={`${product.name} ${product.code || ''}`}
                                      onSelect={() => {
                                        setItemMappings(prev => ({ ...prev, [idx]: product.id }));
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
                                          {product.code || 'بدون كود'} - الكمية الحالية: {product.quantity}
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
                    setIsDetailsDialogOpen(false);
                    setSelectedTransfer(null);
                    setItemMappings({});
                  }}
                >
                  <X className="w-4 h-4 ml-1" />
                  إغلاق
                </Button>
                
                {selectedTransfer.status === 'sent' && (
                  <>
                    <Button
                      variant="outline"
                      onClick={handleConfirmReceiveOnly}
                      disabled={confirmReceiveMutation.isPending}
                    >
                      <CheckCircle2 className="w-4 h-4 ml-1" />
                      تأكيد الاستلام فقط
                    </Button>
                    
                    <Button
                      onClick={handleConfirmWithRegister}
                      disabled={registerProductsMutation.isPending || getMappedItemsCount() === 0}
                      className="bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle2 className="w-4 h-4 ml-1" />
                      تأكيد + تسجيل ({getMappedItemsCount()})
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
