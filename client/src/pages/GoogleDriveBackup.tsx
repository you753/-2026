import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { queryClient, apiRequest } from '@/lib/queryClient';
import {
  CloudUpload,
  Trash2,
  HardDrive,
  FileJson,
  Calendar,
  Loader2,
  CheckCircle,
  AlertCircle,
  RotateCcw,
  ExternalLink,
} from 'lucide-react';
import { SiGoogledrive } from 'react-icons/si';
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
import { Progress } from '@/components/ui/progress';

interface BackupFile {
  id: string;
  name: string;
  createdTime: string;
  size: string;
  webViewLink: string;
}

export default function GoogleDriveBackup() {
  const { toast } = useToast();
  const [selectedBackup, setSelectedBackup] = useState<BackupFile | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [downloadProgress, setDownloadProgress] = useState(0);

  const { data: backupsData, isLoading: isLoadingBackups } = useQuery({
    queryKey: ['/api/backup/google-drive/list'],
    refetchInterval: 30000
  });

  const backups: BackupFile[] = (backupsData as any)?.files || [];

  const uploadBackupMutation = useMutation({
    mutationFn: async () => {
      setUploadProgress(0);
      const res = await apiRequest('POST', '/api/backup/google-drive/upload', {});
      return await res.json();
    },
    onSuccess: (data: any) => {
      setUploadProgress(100);
      toast({ title: 'تم رفع النسخة الاحتياطية بنجاح', description: data.fileName || '' });
      queryClient.invalidateQueries({ queryKey: ['/api/backup/google-drive/list'] });
    },
    onError: (error: any) => {
      setUploadProgress(0);
      toast({ title: 'خطأ في رفع النسخة الاحتياطية', description: error.message, variant: 'destructive' });
    }
  });

  const deleteBackupMutation = useMutation({
    mutationFn: async (fileId: string) => {
      const res = await fetch(`/api/backup/google-drive/${fileId}`, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error('فشل في حذف النسخة');
      return res.json();
    },
    onSuccess: () => {
      toast({ title: 'تم حذف النسخة بنجاح' });
      queryClient.invalidateQueries({ queryKey: ['/api/backup/google-drive/list'] });
      setSelectedBackup(null);
    },
    onError: (error: any) => {
      toast({ title: 'خطأ في الحذف', description: error.message, variant: 'destructive' });
    }
  });

  const restoreBackupMutation = useMutation({
    mutationFn: async (fileId: string) => {
      setDownloadProgress(0);
      const res = await apiRequest('POST', `/api/backup/google-drive/restore/${fileId}`, {});
      return await res.json();
    },
    onSuccess: (data: any) => {
      setDownloadProgress(100);
      toast({ title: 'تم استعادة البيانات بنجاح', description: `تم استعادة ${data.restoredTables?.length || 0} جدول` });
      setSelectedBackup(null);
    },
    onError: (error: any) => {
      setDownloadProgress(0);
      toast({ title: 'خطأ في الاستعادة', description: error.message, variant: 'destructive' });
    }
  });

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (uploadBackupMutation.isPending && uploadProgress < 90) {
      interval = setInterval(() => setUploadProgress(prev => prev < 90 ? prev + 10 : prev), 300);
    }
    return () => clearInterval(interval);
  }, [uploadBackupMutation.isPending, uploadProgress]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (restoreBackupMutation.isPending && downloadProgress < 90) {
      interval = setInterval(() => setDownloadProgress(prev => prev < 90 ? prev + 10 : prev), 400);
    }
    return () => clearInterval(interval);
  }, [restoreBackupMutation.isPending, downloadProgress]);

  const formatFileSize = (bytes: string) => {
    const size = parseInt(bytes);
    if (isNaN(size)) return '0 B';
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-5 max-w-5xl" dir="rtl">
      {/* Header */}
      <div className="flex items-center gap-3 pb-1">
        <div className="bg-slate-800 p-2.5 rounded-lg">
          <HardDrive className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">النسخ الاحتياطي وإدارة البيانات</h1>
          <p className="text-sm text-slate-500">Google Drive - النسخ الاحتياطي</p>
        </div>
      </div>

      {/* =============== النسخ الاحتياطي =============== */}
      <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="border-2 border-dashed border-blue-200 bg-blue-50/50 hover:border-blue-400 transition-colors">
              <CardContent className="p-6 text-center">
                <div className="flex justify-center mb-3">
                  <div className="bg-blue-100 p-3 rounded-full">
                    <CloudUpload className="h-8 w-8 text-blue-600" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-1">إنشاء نسخة احتياطية</h3>
                <p className="text-sm text-gray-600 mb-4">رفع جميع البيانات إلى Google Drive</p>
                <Button
                  onClick={() => uploadBackupMutation.mutate()}
                  disabled={uploadBackupMutation.isPending}
                  className="gap-2 bg-blue-600 hover:bg-blue-700"
                >
                  {uploadBackupMutation.isPending ? (
                    <><Loader2 className="h-4 w-4 animate-spin" />رفع {uploadProgress}%</>
                  ) : (
                    <><CloudUpload className="h-4 w-4" />إنشاء نسخة الآن</>
                  )}
                </Button>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-green-50 to-emerald-50">
              <CardContent className="p-6">
                <div className="flex items-start gap-3">
                  <div className="bg-green-100 p-2.5 rounded-full">
                    <CheckCircle className="h-7 w-7 text-green-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 mb-1">الحالة: متصل</h3>
                    <p className="text-sm text-gray-600 mb-2">حسابك مربوط بـ Google Drive بنجاح</p>
                    <div className="flex items-center gap-1 text-sm text-gray-500">
                      <HardDrive className="h-4 w-4" />
                      <span>{backups.length} نسخة محفوظة</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileJson className="h-5 w-5 text-blue-600" />
                النسخ المحفوظة
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLoadingBackups ? (
                <div className="flex items-center justify-center py-10 text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin ml-2" />
                  <span className="text-sm">جاري التحميل...</span>
                </div>
              ) : backups.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <CloudUpload className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p className="text-sm">لا توجد نسخ احتياطية بعد</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {backups.map((backup) => (
                    <div
                      key={backup.id}
                      className={`flex items-center justify-between p-3.5 rounded-lg border transition-colors cursor-pointer ${
                        selectedBackup?.id === backup.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-200 hover:bg-gray-50'
                      }`}
                      onClick={() => setSelectedBackup(backup)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="bg-orange-100 p-2 rounded-lg">
                          <FileJson className="h-5 w-5 text-orange-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{backup.name}</p>
                          <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                            <span className="flex items-center gap-0.5">
                              <Calendar className="h-3 w-3" />
                              {formatDate(backup.createdTime)}
                            </span>
                            <Badge variant="outline" className="text-[10px] py-0">{formatFileSize(backup.size)}</Badge>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {backup.webViewLink && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => { e.stopPropagation(); window.open(backup.webViewLink, '_blank'); }}>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs text-green-600 hover:text-green-700 hover:bg-green-50" onClick={(e) => e.stopPropagation()}>
                              <RotateCcw className="h-3.5 w-3.5" />استعادة
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent dir="rtl">
                            <AlertDialogHeader>
                              <AlertDialogTitle>تأكيد الاستعادة</AlertDialogTitle>
                              <AlertDialogDescription>سيتم استبدال جميع البيانات الحالية. هل أنت متأكد؟</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="gap-2">
                              <AlertDialogCancel>إلغاء</AlertDialogCancel>
                              <AlertDialogAction onClick={() => restoreBackupMutation.mutate(backup.id)} className="bg-green-600 hover:bg-green-700" disabled={restoreBackupMutation.isPending}>
                                {restoreBackupMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'تأكيد'}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-red-600" onClick={(e) => e.stopPropagation()}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent dir="rtl">
                            <AlertDialogHeader>
                              <AlertDialogTitle>حذف النسخة</AlertDialogTitle>
                              <AlertDialogDescription>لا يمكن التراجع عن هذا الإجراء.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="gap-2">
                              <AlertDialogCancel>إلغاء</AlertDialogCancel>
                              <AlertDialogAction onClick={() => deleteBackupMutation.mutate(backup.id)} className="bg-red-600 hover:bg-red-700">
                                {deleteBackupMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'حذف'}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
      </div>

      {/* ملاحظة */}
      <div className="flex items-start gap-2 text-xs text-slate-400 px-1">
        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
        <p>يُنصح بإنشاء نسخة احتياطية دورياً للحفاظ على بياناتك.</p>
      </div>
    </div>
  );
}
