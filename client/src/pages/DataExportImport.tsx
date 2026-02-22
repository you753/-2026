import { useState, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import {
  Loader2,
  CheckCircle,
  Download,
  Upload,
  Database,
  Building2,
  AlertCircle,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';

interface Branch {
  id: number;
  name: string;
}

export default function DataExportImport() {
  const { toast } = useToast();
  const [exportBranchId, setExportBranchId] = useState<string>('all');
  const [importBranchId, setImportBranchId] = useState<string>('all');
  const [importFileData, setImportFileData] = useState<any>(null);
  const [importFileName, setImportFileName] = useState('');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: branchesData } = useQuery({ queryKey: ['/api/branches'] });
  const branches: Branch[] = (branchesData as any) || [];

  const exportDbMutation = useMutation({
    mutationFn: async () => {
      setExportProgress(5);
      setExportStatus('جاري الاتصال بقاعدة البيانات...');
      const branchId = exportBranchId === 'all' ? null : parseInt(exportBranchId);

      const progressInterval = setInterval(() => {
        setExportProgress(prev => {
          if (prev >= 85) return prev;
          const step = prev < 30 ? 8 : prev < 60 ? 5 : 2;
          return prev + step;
        });
        setExportStatus(prev => {
          if (prev.includes('الاتصال')) return 'جاري قراءة الجداول...';
          if (prev.includes('قراءة')) return 'جاري تجميع البيانات...';
          if (prev.includes('تجميع')) return 'جاري تحضير الملف...';
          return prev;
        });
      }, 800);

      try {
        const res = await apiRequest('POST', '/api/backup/db/export', { branchId });
        clearInterval(progressInterval);
        setExportProgress(90);
        setExportStatus('جاري إعداد التحميل...');
        const responseData = await res.json();
        setExportProgress(100);
        setExportStatus('تم التصدير بنجاح!');
        return responseData;
      } catch (err) {
        clearInterval(progressInterval);
        throw err;
      }
    },
    onSuccess: (responseData: any) => {
      const exportPayload = responseData.data;
      if (!exportPayload) {
        toast({ title: 'خطأ', description: 'لم يتم استلام بيانات من الخادم', variant: 'destructive' });
        return;
      }
      const jsonStr = JSON.stringify(exportPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const branchName = exportBranchId === 'all' ? 'all' : branches.find(b => b.id === parseInt(exportBranchId))?.name || exportBranchId;
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `backup_${branchName}_${ts}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const meta = exportPayload.meta;
      toast({
        title: 'تم تصدير البيانات بنجاح',
        description: `${meta?.totalRecords || 0} سجل من ${meta?.totalTables || 0} جدول`,
      });
      setTimeout(() => { setExportProgress(0); setExportStatus(''); }, 3000);
    },
    onError: (error: any) => {
      setExportProgress(0);
      setExportStatus('');
      toast({ title: 'خطأ في تصدير البيانات', description: error.message, variant: 'destructive' });
    }
  });

  const importDbMutation = useMutation({
    mutationFn: async () => {
      if (!importFileData) throw new Error('لم يتم اختيار ملف');
      const targetBranchId = importBranchId === 'all' ? null : parseInt(importBranchId);
      const res = await apiRequest('POST', '/api/backup/db/import', { data: importFileData, targetBranchId });
      return await res.json();
    },
    onSuccess: (data: any) => {
      toast({
        title: 'تم استيراد البيانات بنجاح',
        description: data.message || `تم استيراد ${data.totalImported} سجل`,
      });
      setImportFileData(null);
      setImportFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
    onError: (error: any) => {
      toast({ title: 'خطأ في الاستيراد', description: error.message, variant: 'destructive' });
    }
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.json')) {
      toast({ title: 'صيغة غير صحيحة', description: 'يرجى اختيار ملف JSON فقط', variant: 'destructive' });
      return;
    }
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        setImportFileData(parsed);
      } catch {
        toast({ title: 'ملف تالف', description: 'تعذر قراءة محتوى الملف', variant: 'destructive' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-5 max-w-5xl" dir="rtl">
      <div className="flex items-center gap-3 pb-2 border-b">
        <div className="bg-slate-800 p-2.5 rounded-lg">
          <Database className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">تصدير واستيراد البيانات</h1>
          <p className="text-sm text-slate-500">نقل البيانات بين قواعد البيانات عبر ملفات JSON</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* تصدير */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 pt-4 px-5">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2 text-slate-800">
                <Download className="h-5 w-5" />
                تصدير البيانات
              </div>
              <Badge variant="outline" className="font-normal text-xs bg-slate-50">JSON</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-5 pb-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" />
                نطاق التصدير
              </label>
              <Select value={exportBranchId} onValueChange={setExportBranchId}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">جميع الفروع</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id.toString()}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {exportProgress > 0 && (
              <div className="space-y-2 bg-slate-50 rounded-lg p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">{exportStatus}</span>
                  <span className="font-mono text-slate-800 font-semibold">{exportProgress}%</span>
                </div>
                <Progress value={exportProgress} className="h-2" />
                {exportProgress === 100 && (
                  <div className="flex items-center gap-1.5 text-xs text-green-700">
                    <CheckCircle className="h-3.5 w-3.5" />
                    اكتمل التصدير
                  </div>
                )}
              </div>
            )}

            <Button
              onClick={() => exportDbMutation.mutate()}
              disabled={exportDbMutation.isPending}
              className="w-full h-10 gap-2 bg-slate-800 hover:bg-slate-900 text-white text-sm"
            >
              {exportDbMutation.isPending ? (
                <><Loader2 className="h-4 w-4 animate-spin" />جاري التصدير...</>
              ) : (
                <><Download className="h-4 w-4" />تصدير وتحميل الملف</>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* استيراد */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3 pt-4 px-5">
            <CardTitle className="flex items-center justify-between text-base">
              <div className="flex items-center gap-2 text-slate-800">
                <Upload className="h-5 w-5" />
                استيراد البيانات
              </div>
              <Badge variant="outline" className="font-normal text-xs bg-slate-50">JSON</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 px-5 pb-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" />
                الفرع المستهدف
              </label>
              <Select value={importBranchId} onValueChange={setImportBranchId}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">حسب الملف الأصلي</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id.toString()}>{b.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <input type="file" ref={fileInputRef} accept=".json" onChange={handleFileSelect} className="hidden" />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-20 border-2 border-dashed border-slate-300 rounded-lg flex flex-col items-center justify-center gap-1 hover:border-slate-400 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Upload className="h-5 w-5 text-slate-400" />
              <span className="text-xs text-slate-500">{importFileName || 'اضغط لاختيار ملف JSON'}</span>
            </button>

            {importFileData && (
              <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 border">
                <div className="flex items-center gap-1.5 text-green-700 font-medium">
                  <CheckCircle className="h-3.5 w-3.5" />
                  الملف جاهز
                </div>
                {importFileData.meta && (
                  <div className="text-slate-500 grid grid-cols-2 gap-x-4">
                    <span>الفرع: {importFileData.meta.branchName || 'جميع الفروع'}</span>
                    <span>السجلات: {importFileData.meta.totalRecords || '-'}</span>
                  </div>
                )}
              </div>
            )}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  disabled={!importFileData || importDbMutation.isPending}
                  className="w-full h-10 gap-2 bg-slate-800 hover:bg-slate-900 text-white text-sm"
                >
                  {importDbMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 animate-spin" />جاري الاستيراد...</>
                  ) : (
                    <><Database className="h-4 w-4" />استيراد البيانات</>
                  )}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent dir="rtl">
                <AlertDialogHeader>
                  <AlertDialogTitle>تأكيد الاستيراد</AlertDialogTitle>
                  <AlertDialogDescription>
                    سيتم إضافة البيانات من الملف إلى قاعدة البيانات. البيانات المتكررة ستُتجاهل تلقائياً.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2">
                  <AlertDialogCancel>إلغاء</AlertDialogCancel>
                  <AlertDialogAction onClick={() => importDbMutation.mutate()} className="bg-slate-800 hover:bg-slate-900">
                    تأكيد الاستيراد
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-400 px-1">
        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
        <p>يمكنك تصدير بيانات فرع محدد واستيرادها في قاعدة بيانات أخرى. البيانات المتكررة تُتجاهل تلقائياً عند الاستيراد.</p>
      </div>
    </div>
  );
}
