import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/queryClient';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Database, Users, Activity, AlertTriangle, Server, HardDrive,
  Shield, Plus, Edit, Trash2, Eye, RefreshCw, Search, LogOut,
  BarChart3, Clock, Cpu, MemoryStick, Layers, Terminal, ChevronLeft, X,
  Sun, Moon, ArrowUpDown, ArrowUp, ArrowDown, Filter, UserCheck, UserX, Ban,
  History, FileText, Settings, Monitor
} from 'lucide-react';
import SystemCustomization from './SystemCustomization';
import SystemMonitor from '@/components/SystemMonitor';

export default function AdminPanel() {
  const { user, isLoading: authLoading } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [showUserDialog, setShowUserDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM users LIMIT 10');
  const [sqlResult, setSqlResult] = useState<any>(null);
  const [sqlError, setSqlError] = useState('');
  const [userForm, setUserForm] = useState({ username: '', email: '', password: '', fullName: '', role: 'user', phone: '', status: 'active' });
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [isDark, setIsDark] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [userSpecialFilter, setUserSpecialFilter] = useState('');
  const [userSort, setUserSort] = useState<{ field: string; dir: 'asc' | 'desc' }>({ field: 'id', dir: 'asc' });
  const [showAuditDialog, setShowAuditDialog] = useState(false);
  const [auditUserId, setAuditUserId] = useState<number | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLocation('/login');
    } else if (user.role !== 'superadmin') {
      setLocation('/');
    }
  }, [user, authLoading, setLocation]);

  const { data: health } = useQuery({ queryKey: ['/api/admin/system-health'] });
  const { data: dbStats } = useQuery({ queryKey: ['/api/admin/db-stats'] });
  const usersQueryParams = new URLSearchParams();
  if (userSearch) usersQueryParams.set('q', userSearch);
  if (userRoleFilter !== 'all') usersQueryParams.set('role', userRoleFilter);
  if (userStatusFilter !== 'all') usersQueryParams.set('status', userStatusFilter);
  if (userSpecialFilter) usersQueryParams.set('filter', userSpecialFilter);
  usersQueryParams.set('sort', userSort.field);
  usersQueryParams.set('dir', userSort.dir);
  const usersUrl = `/api/admin/users?${usersQueryParams.toString()}`;
  const { data: users = [] } = useQuery({ queryKey: ['/api/admin/users', userSearch, userRoleFilter, userStatusFilter, userSpecialFilter, userSort.field, userSort.dir], queryFn: async () => { const res = await fetch(usersUrl, { credentials: 'include' }); if (!res.ok) throw new Error('Failed'); return res.json(); } });
  const { data: userStats } = useQuery({ queryKey: ['/api/admin/users/stats'] });
  const { data: auditHistory = [] } = useQuery({ queryKey: ['/api/admin/users', auditUserId, 'audit'], queryFn: async () => { const res = await fetch(`/api/admin/users/${auditUserId}/audit`, { credentials: 'include' }); if (!res.ok) throw new Error('Failed'); return res.json(); }, enabled: !!auditUserId });
  const { data: activityLogs = [] } = useQuery({ queryKey: ['/api/admin/activity-logs'] });
  const { data: tableDetails } = useQuery({
    queryKey: ['/api/admin/db-table', selectedTable],
    queryFn: async () => {
      const res = await fetch(`/api/admin/db-table/${selectedTable}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
    enabled: !!selectedTable
  });
  const { data: userData, isError: userDataError, refetch: refetchUserData } = useQuery({
    queryKey: ['/api/admin/user-data', selectedUserId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/user-data/${selectedUserId}`, { credentials: 'include' });
      if (!res.ok) {
        if (res.status === 401) setLocation('/login');
        throw new Error('Failed');
      }
      return res.json();
    },
    enabled: !!selectedUserId,
    retry: 1
  });
  const { data: errorLogsData = [] } = useQuery({ queryKey: ['/api/admin/error-logs'] });

  const clearErrorLogsMutation = useMutation({
    mutationFn: async () => apiRequest('DELETE', '/api/admin/error-logs'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['/api/admin/error-logs'] })
  });

  const createUserMutation = useMutation({
    mutationFn: async (data: any) => apiRequest('POST', '/api/admin/users', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] }); queryClient.invalidateQueries({ queryKey: ['/api/admin/users/stats'] }); setShowUserDialog(false); resetUserForm(); }
  });

  const updateUserMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      const res = await apiRequest('PUT', `/api/admin/users/${id}`, data);
      return res;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/users/stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/user-data', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/user-data'] });
      setShowUserDialog(false);
      resetUserForm();
    },
    onError: (error: any) => {
      if (error?.message?.includes('401') || error?.message?.includes('غير مسجل')) {
        alert('انتهت الجلسة - يرجى تسجيل الدخول مرة أخرى');
        setLocation('/login');
      } else {
        alert(error?.message || 'فشل في تحديث المستخدم');
      }
    }
  });

  const deleteUserMutation = useMutation({
    mutationFn: async (id: number) => apiRequest('DELETE', `/api/admin/users/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] }); queryClient.invalidateQueries({ queryKey: ['/api/admin/users/stats'] }); }
  });

  const resetUserForm = () => {
    setUserForm({ username: '', email: '', password: '', fullName: '', role: 'user', phone: '', status: 'active' });
    setEditingUser(null);
  };

  const handleEditUser = (u: any) => {
    setEditingUser(u);
    setUserForm({ username: u.username, email: u.email || '', password: '', fullName: u.fullName || '', role: u.role || 'user', phone: u.phone || '', status: u.status || 'active' });
    setShowUserDialog(true);
  };

  const handleSubmitUser = () => {
    if (editingUser) {
      updateUserMutation.mutate({ id: editingUser.id, data: userForm });
    } else {
      createUserMutation.mutate(userForm);
    }
  };

  const handleDeleteUser = (id: number) => {
    if (window.confirm('هل أنت متأكد من حذف هذا المستخدم؟')) {
      deleteUserMutation.mutate(id);
    }
  };

  const executeSql = async () => {
    setSqlError('');
    setSqlResult(null);
    try {
      const res = await fetch('/api/admin/db-query', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ query: sqlQuery })
      });
      const data = await res.json();
      if (!res.ok) { setSqlError(data.error || 'خطأ'); return; }
      setSqlResult(data);
    } catch (e: any) { setSqlError(e.message); }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setLocation('/login');
  };

  const formatUptime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h} ساعة ${m} دقيقة`;
  };

  const getRoleBadge = (role: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      superadmin: { label: 'مدير النظام', cls: 'bg-red-100 text-red-800 border-red-300' },
      admin: { label: 'مدير', cls: 'bg-blue-100 text-blue-800 border-blue-300' },
      user: { label: 'مستخدم', cls: 'bg-gray-100 text-gray-800 border-gray-300' },
    };
    const info = map[role] || map.user;
    return <Badge variant="outline" className={info.cls}>{info.label}</Badge>;
  };

  const getStatusBadge = (status: string) => {
    const map: Record<string, { label: string; cls: string; icon: any }> = {
      active: { label: 'نشط', cls: 'bg-green-100 text-green-800 border-green-300', icon: UserCheck },
      suspended: { label: 'معلق', cls: 'bg-yellow-100 text-yellow-800 border-yellow-300', icon: UserX },
      banned: { label: 'محظور', cls: 'bg-red-100 text-red-800 border-red-300', icon: Ban },
    };
    const info = map[status] || map.active;
    const Icon = info.icon;
    return <Badge variant="outline" className={`${info.cls} flex items-center gap-1 w-fit`}><Icon className="h-3 w-3" />{info.label}</Badge>;
  };

  const toggleSort = (field: string) => {
    setUserSort(prev => prev.field === field ? { field, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { field, dir: 'asc' });
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (userSort.field !== field) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return userSort.dir === 'asc' ? <ArrowUp className="h-3 w-3 text-amber-500" /> : <ArrowDown className="h-3 w-3 text-amber-500" />;
  };

  if (!user || user.role !== 'superadmin') return null;

  const t = {
    bg: isDark ? 'bg-gray-950' : 'bg-gray-50',
    text: isDark ? 'text-white' : 'text-gray-900',
    topBar: isDark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200 shadow-sm',
    sidebar: isDark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200',
    sideActive: isDark ? 'bg-amber-500/20 text-amber-500' : 'bg-amber-100 text-amber-700',
    sideInactive: isDark ? 'text-gray-400 hover:bg-gray-800 hover:text-gray-200' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
    card: isDark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200 shadow-sm',
    cardInner: isDark ? 'bg-gray-800' : 'bg-gray-100',
    cardInner2: isDark ? 'bg-gray-700' : 'bg-gray-200',
    textMuted: isDark ? 'text-gray-400' : 'text-gray-500',
    textMuted2: isDark ? 'text-gray-500' : 'text-gray-400',
    textContent: isDark ? 'text-gray-300' : 'text-gray-700',
    tableBorder: isDark ? 'border-gray-800' : 'border-gray-200',
    tableHover: isDark ? 'hover:bg-gray-800/50' : 'hover:bg-gray-50',
    input: isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-300',
    dialogBg: isDark ? 'bg-gray-900 border-gray-800 text-white' : 'bg-white border-gray-200 text-gray-900',
    sqlInput: isDark ? 'bg-gray-800 border-gray-700 text-green-400' : 'bg-gray-50 border-gray-300 text-green-700',
    errorBg: isDark ? 'bg-red-900/20 border-red-800' : 'bg-red-50 border-red-200',
  };

  return (
    <div className={`min-h-screen ${t.bg} ${t.text}`} dir="rtl">
      {/* Top Bar */}
      <div className={`${t.topBar} border-b px-6 py-3 flex items-center justify-between sticky top-0 z-50`}>
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-amber-500" />
          <div>
            <h1 className="text-lg font-bold text-amber-500">لوحة تحكم مدير النظام</h1>
            <p className={`text-xs ${t.textMuted}`}>Super Admin Panel</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsDark(!isDark)}
            className={`${t.textMuted} hover:text-amber-500`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          <Badge variant="outline" className="border-amber-500 text-amber-500">
            <Shield className="h-3 w-3 ml-1" />
            {user.fullName || user.username}
          </Badge>
          <Button variant="ghost" size="sm" onClick={handleLogout} className={`${t.textMuted} hover:text-red-400`}>
            <LogOut className="h-4 w-4 ml-1" />
            خروج
          </Button>
        </div>
      </div>

      <div className="flex">
        {/* Sidebar */}
        <div className={`w-56 ${t.sidebar} border-l min-h-[calc(100vh-56px)] p-3 space-y-1`}>
          {[
            { id: 'overview', icon: BarChart3, label: 'نظرة عامة' },
            { id: 'database', icon: Database, label: 'قاعدة البيانات' },
            { id: 'users', icon: Users, label: 'المستخدمين' },
            { id: 'activity', icon: Activity, label: 'سجل النشاطات' },
            { id: 'errors', icon: AlertTriangle, label: 'سجل الأخطاء' },
            { id: 'sql', icon: Terminal, label: 'استعلامات SQL' },
            { id: 'monitor', icon: Monitor, label: 'شاشة المراقبة' },
            { id: 'customization', icon: Settings, label: 'تخصيص النظام' },
          ].map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                activeTab === item.id ? t.sideActive + ' font-medium' : t.sideInactive
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6 space-y-6 overflow-auto max-h-[calc(100vh-56px)]">

          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className={`${t.card}`}>
                  <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Server className="h-4 w-4" />حالة الخادم</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-400">يعمل</div>
                    <p className="text-xs text-gray-500">{health?.server?.nodeVersion} | {health?.server?.platform}</p>
                  </CardContent>
                </Card>
                <Card className={`${t.card}`}>
                  <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Clock className="h-4 w-4" />وقت التشغيل</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-blue-400">{health?.server?.uptime ? formatUptime(health.server.uptime) : '---'}</div>
                  </CardContent>
                </Card>
                <Card className={`${t.card}`}>
                  <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><HardDrive className="h-4 w-4" />حجم قاعدة البيانات</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-amber-400">{dbStats?.databaseSize || '---'}</div>
                    <p className="text-xs text-gray-500">{dbStats?.tables?.length || 0} جدول</p>
                  </CardContent>
                </Card>
                <Card className={`${t.card}`}>
                  <CardHeader className="pb-2"><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Cpu className="h-4 w-4" />الذاكرة</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-purple-400">{health?.server?.memory?.heapUsed || 0} MB</div>
                    <p className="text-xs text-gray-500">من {health?.server?.memory?.heapTotal || 0} MB</p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className={`${t.card}`}>
                  <CardHeader><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Database className="h-4 w-4" />اتصالات قاعدة البيانات</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-cyan-400">{health?.database?.connections || 0}</div>
                    <p className="text-gray-500 text-sm">اتصال نشط</p>
                  </CardContent>
                </Card>
                <Card className={`${t.card}`}>
                  <CardHeader><CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Users className="h-4 w-4" />المستخدمين</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold text-emerald-400">{Array.isArray(users) ? users.length : 0}</div>
                    <p className="text-gray-500 text-sm">مستخدم مسجل</p>
                  </CardContent>
                </Card>
              </div>

              {/* Quick tables summary */}
              <Card className={`${t.card}`}>
                <CardHeader>
                  <CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Layers className="h-4 w-4" />ملخص الجداول الرئيسية</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {dbStats?.tables?.filter((tbl: any) => ['users', 'products', 'clients', 'suppliers', 'sales', 'purchases', 'employees', 'branches'].includes(tbl.name)).map((tbl: any) => (
                      <div key={tbl.name} className={`${t.cardInner} rounded-lg p-3 text-center cursor-pointer hover:opacity-80 transition-colors`} onClick={() => { setSelectedTable(tbl.name); setActiveTab('database'); }}>
                        <div className="text-xl font-bold">{tbl.rows}</div>
                        <div className={`text-xs ${t.textMuted}`}>{tbl.name}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {/* Database Tab */}
          {activeTab === 'database' && (
            <>
              {selectedTable ? (
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <Button variant="ghost" size="sm" onClick={() => setSelectedTable(null)} className="text-gray-400">
                      <ChevronLeft className="h-4 w-4 ml-1" />
                      رجوع
                    </Button>
                    <h2 className="text-lg font-bold text-amber-500">{selectedTable}</h2>
                    <Badge variant="outline" className="border-gray-600 text-gray-400">{tableDetails?.totalRows || 0} سجل</Badge>
                  </div>

                  <Card className="bg-gray-900 border-gray-800 mb-4">
                    <CardHeader><CardTitle className="text-sm text-gray-400">أعمدة الجدول</CardTitle></CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {tableDetails?.columns?.map((col: any) => (
                          <div key={col.column_name} className={`${t.cardInner} rounded p-2 text-xs`}>
                            <div className="font-mono text-cyan-400">{col.column_name}</div>
                            <div className={t.textMuted2}>{col.data_type} {col.is_nullable === 'NO' ? '(مطلوب)' : ''}</div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card className={`${t.card}`}>
                    <CardHeader><CardTitle className="text-sm text-gray-400">عينة من البيانات (أحدث 20 سجل)</CardTitle></CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className={t.tableBorder}>
                              {tableDetails?.columns?.slice(0, 8).map((col: any) => (
                                <TableHead key={col.column_name} className="text-gray-400 text-xs">{col.column_name}</TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {tableDetails?.sampleData?.map((row: any, i: number) => (
                              <TableRow key={i} className={t.tableBorder}>
                                {tableDetails?.columns?.slice(0, 8).map((col: any) => (
                                  <TableCell key={col.column_name} className="text-xs text-gray-300 max-w-[200px] truncate">
                                    {row[col.column_name] !== null ? String(row[col.column_name]).substring(0, 50) : <span className="text-gray-600">null</span>}
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : (
                <Card className={`${t.card}`}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-sm text-gray-400 flex items-center gap-2"><Database className="h-4 w-4" />جداول قاعدة البيانات</CardTitle>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="border-amber-500 text-amber-400">{dbStats?.databaseSize}</Badge>
                      <Button variant="ghost" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/admin/db-stats'] })} className="text-gray-400">
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow className={t.tableBorder}>
                          <TableHead className="text-gray-400">اسم الجدول</TableHead>
                          <TableHead className="text-gray-400">عدد السجلات</TableHead>
                          <TableHead className="text-gray-400">الحجم</TableHead>
                          <TableHead className="text-gray-400">عدد الأعمدة</TableHead>
                          <TableHead className="text-gray-400">إجراءات</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dbStats?.tables?.map((tbl: any) => (
                          <TableRow key={tbl.name} className={`${t.tableBorder} ${t.tableHover} cursor-pointer`} onClick={() => setSelectedTable(tbl.name)}>
                            <TableCell className="font-mono text-cyan-400 text-sm">{tbl.name}</TableCell>
                            <TableCell className="font-medium">{tbl.rows.toLocaleString()}</TableCell>
                            <TableCell className={t.textMuted}>{tbl.size}</TableCell>
                            <TableCell className={t.textMuted}>{tbl.columns}</TableCell>
                            <TableCell>
                              <Button variant="ghost" size="sm" className="text-amber-400 hover:text-amber-300">
                                <Eye className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Users Tab */}
          {activeTab === 'users' && (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-amber-500 flex items-center gap-2"><Users className="h-5 w-5" />إدارة المستخدمين المتقدمة</h2>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => { queryClient.invalidateQueries({ queryKey: ['/api/admin/users'] }); queryClient.invalidateQueries({ queryKey: ['/api/admin/users/stats'] }); }} className={t.textMuted}>
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                  <Button onClick={() => { resetUserForm(); setShowUserDialog(true); }} className="bg-amber-600 hover:bg-amber-700 text-black font-medium">
                    <Plus className="h-4 w-4 ml-1" />إضافة مستخدم
                  </Button>
                </div>
              </div>

              {userStats && (
                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-4">
                  {[
                    { label: 'إجمالي', value: userStats.total, color: 'text-blue-400', bg: 'border-blue-500/30' },
                    { label: 'نشط', value: userStats.active, color: 'text-green-400', bg: 'border-green-500/30' },
                    { label: 'معلق', value: userStats.suspended, color: 'text-yellow-400', bg: 'border-yellow-500/30' },
                    { label: 'محظور', value: userStats.banned, color: 'text-red-400', bg: 'border-red-500/30' },
                    { label: 'مديرين', value: userStats.admins, color: 'text-purple-400', bg: 'border-purple-500/30' },
                    { label: 'عاديين', value: userStats.regular, color: 'text-gray-400', bg: 'border-gray-500/30' },
                    { label: 'ناقصة', value: userStats.incomplete, color: 'text-orange-400', bg: 'border-orange-500/30' },
                  ].map(s => (
                    <div key={s.label} className={`${t.card} border ${s.bg} rounded-lg p-3 text-center`}>
                      <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
                      <div className={`text-xs ${t.textMuted}`}>{s.label}</div>
                    </div>
                  ))}
                </div>
              )}

              <Card className={`${t.card} mb-4`}>
                <CardContent className="pt-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className={`absolute right-3 top-2.5 h-4 w-4 ${t.textMuted}`} />
                      <Input
                        placeholder="بحث بالاسم، البريد، الهاتف..."
                        value={userSearch}
                        onChange={e => setUserSearch(e.target.value)}
                        className={`${t.input} pr-10 text-sm`}
                      />
                    </div>
                    <Select value={userRoleFilter} onValueChange={setUserRoleFilter}>
                      <SelectTrigger className={`${t.input} w-[130px] text-sm`}><SelectValue placeholder="الصلاحية" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">كل الصلاحيات</SelectItem>
                        <SelectItem value="superadmin">مدير النظام</SelectItem>
                        <SelectItem value="admin">مدير</SelectItem>
                        <SelectItem value="user">مستخدم</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={userStatusFilter} onValueChange={setUserStatusFilter}>
                      <SelectTrigger className={`${t.input} w-[120px] text-sm`}><SelectValue placeholder="الحالة" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">كل الحالات</SelectItem>
                        <SelectItem value="active">نشط</SelectItem>
                        <SelectItem value="suspended">معلق</SelectItem>
                        <SelectItem value="banned">محظور</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={userSpecialFilter || 'none'} onValueChange={v => setUserSpecialFilter(v === 'none' ? '' : v)}>
                      <SelectTrigger className={`${t.input} w-[130px] text-sm`}><Filter className="h-3 w-3 ml-1" /><SelectValue placeholder="فلاتر" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون فلتر</SelectItem>
                        <SelectItem value="incomplete">بيانات ناقصة</SelectItem>
                        <SelectItem value="newest">الأحدث أولاً</SelectItem>
                      </SelectContent>
                    </Select>
                    {(userSearch || userRoleFilter !== 'all' || userStatusFilter !== 'all' || userSpecialFilter) && (
                      <Button variant="ghost" size="sm" onClick={() => { setUserSearch(''); setUserRoleFilter('all'); setUserStatusFilter('all'); setUserSpecialFilter(''); }} className="text-red-400 text-xs">
                        <X className="h-3 w-3 ml-1" />مسح الفلاتر
                      </Button>
                    )}
                    <span className={`text-xs ${t.textMuted}`}>{Array.isArray(users) ? users.length : 0} نتيجة</span>
                  </div>
                </CardContent>
              </Card>

              <Card className={`${t.card}`}>
                <CardContent className="pt-4 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className={t.tableBorder}>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('id')}>
                          <span className="flex items-center gap-1">ID <SortIcon field="id" /></span>
                        </TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('username')}>
                          <span className="flex items-center gap-1">اسم المستخدم <SortIcon field="username" /></span>
                        </TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('fullName')}>
                          <span className="flex items-center gap-1">الاسم الكامل <SortIcon field="fullName" /></span>
                        </TableHead>
                        <TableHead className={t.textMuted}>البريد</TableHead>
                        <TableHead className={t.textMuted}>الهاتف</TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('role')}>
                          <span className="flex items-center gap-1">الصلاحية <SortIcon field="role" /></span>
                        </TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('status')}>
                          <span className="flex items-center gap-1">الحالة <SortIcon field="status" /></span>
                        </TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('lastLogin')}>
                          <span className="flex items-center gap-1">آخر دخول <SortIcon field="lastLogin" /></span>
                        </TableHead>
                        <TableHead className={`${t.textMuted} cursor-pointer select-none`} onClick={() => toggleSort('createdAt')}>
                          <span className="flex items-center gap-1">تاريخ الإنشاء <SortIcon field="createdAt" /></span>
                        </TableHead>
                        <TableHead className={t.textMuted}>إجراءات</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Array.isArray(users) && users.length === 0 && (
                        <TableRow><TableCell colSpan={10} className={`text-center py-8 ${t.textMuted}`}>لا توجد نتائج مطابقة</TableCell></TableRow>
                      )}
                      {Array.isArray(users) && users.map((u: any) => (
                        <TableRow key={u.id} className={`${t.tableBorder} ${t.tableHover}`}>
                          <TableCell className="text-gray-500 font-mono text-xs">{u.id}</TableCell>
                          <TableCell className={`font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{u.username}</TableCell>
                          <TableCell className={t.textContent}>{u.fullName || <span className="text-orange-400 text-xs">غير محدد</span>}</TableCell>
                          <TableCell className={`${t.textMuted} text-xs`}>{u.email || <span className="text-orange-400">---</span>}</TableCell>
                          <TableCell className={t.textMuted}>{u.phone || <span className="text-orange-400 text-xs">---</span>}</TableCell>
                          <TableCell>{getRoleBadge(u.role)}</TableCell>
                          <TableCell>{getStatusBadge(u.status || 'active')}</TableCell>
                          <TableCell className={`${t.textMuted} text-xs`}>{u.lastLogin ? new Date(u.lastLogin).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : <span className="text-gray-600">لم يدخل</span>}</TableCell>
                          <TableCell className={`${t.textMuted} text-xs`}>{u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB') : '---'}</TableCell>
                          <TableCell>
                            <div className="flex gap-0.5">
                              <Button variant="ghost" size="sm" onClick={() => { setSelectedUserId(u.id); queryClient.invalidateQueries({ queryKey: ['/api/admin/user-data', u.id] }); }} className="text-cyan-400 hover:text-cyan-300 h-7 w-7 p-0" title="عرض البيانات">
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => { setAuditUserId(u.id); setShowAuditDialog(true); }} className="text-purple-400 hover:text-purple-300 h-7 w-7 p-0" title="سجل النشاط">
                                <History className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => handleEditUser(u)} className="text-amber-400 hover:text-amber-300 h-7 w-7 p-0" title="تعديل">
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              {u.role !== 'superadmin' && (
                                <Button variant="ghost" size="sm" onClick={() => handleDeleteUser(u.id)} className="text-red-400 hover:text-red-300 h-7 w-7 p-0" title="حذف">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  {/* User Details Dialog */}
                  <Dialog open={!!selectedUserId} onOpenChange={(open) => { if (!open) setSelectedUserId(null); }}>
                    <DialogContent className={`${t.dialogBg} max-w-lg max-h-[85vh] overflow-y-auto`}>
                      <DialogHeader>
                        <DialogTitle className="text-amber-500 flex items-center gap-2"><Eye className="h-5 w-5" />بيانات المستخدم</DialogTitle>
                        <DialogDescription className={t.textMuted}>عرض كامل لبيانات المستخدم</DialogDescription>
                      </DialogHeader>
                      {userData?.user ? (
                        <div className="space-y-4">
                          <div className={`grid grid-cols-2 gap-3`}>
                            {[
                              { label: 'ID', value: userData.user.id },
                              { label: 'اسم المستخدم', value: userData.user.username },
                              { label: 'الاسم الكامل', value: userData.user.fullName },
                              { label: 'البريد الإلكتروني', value: userData.user.email },
                              { label: 'كلمة المرور', value: userData.user.password, highlight: true },
                              { label: 'الصلاحية', value: userData.user.role },
                              { label: 'الحالة', value: userData.user.status || 'active' },
                              { label: 'الهاتف', value: userData.user.phone },
                              { label: 'العنوان', value: userData.user.address },
                              { label: 'المهنة', value: userData.user.profession },
                              { label: 'آخر دخول', value: userData.user.lastLogin ? new Date(userData.user.lastLogin).toLocaleString('en-GB') : 'لم يدخل' },
                              { label: 'تاريخ الإنشاء', value: userData.user.createdAt ? new Date(userData.user.createdAt).toLocaleDateString('en-GB') : '---' },
                            ].map((item) => (
                              <div key={item.label} className={`${t.cardInner} rounded-lg p-3`}>
                                <div className={`text-xs ${t.textMuted} mb-1`}>{item.label}</div>
                                <div className={`text-sm font-medium ${item.highlight ? 'text-green-400 font-mono select-all' : ''}`}>
                                  {item.value || <span className="text-orange-400">غير محدد</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div>
                            <h4 className={`text-sm font-bold text-amber-400 mb-2`}>ملخص البيانات</h4>
                            <div className="grid grid-cols-4 gap-2">
                              {userData.dataCounts && Object.entries(userData.dataCounts).map(([table, count]) => (
                                <div key={table} className={`${t.cardInner2} rounded p-2 text-center`}>
                                  <div className="text-lg font-bold">{String(count)}</div>
                                  <div className={`text-xs ${t.textMuted}`}>{table}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : userDataError ? (
                        <div className="text-center py-4">
                          <AlertTriangle className="h-6 w-6 mx-auto text-red-500" />
                          <p className={`text-sm text-red-400 mt-2`}>فشل في تحميل البيانات - تأكد أنك مسجل دخول</p>
                          <Button variant="ghost" size="sm" className="mt-2 text-amber-500" onClick={() => refetchUserData()}>
                            <RefreshCw className="h-4 w-4 ml-1" />إعادة المحاولة
                          </Button>
                        </div>
                      ) : (
                        <div className="text-center py-4">
                          <RefreshCw className="h-6 w-6 animate-spin mx-auto text-amber-500" />
                          <p className={`text-sm ${t.textMuted} mt-2`}>جاري تحميل البيانات...</p>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>

                  {/* Audit History Dialog */}
                  <Dialog open={showAuditDialog} onOpenChange={(open) => { if (!open) { setShowAuditDialog(false); setAuditUserId(null); } }}>
                    <DialogContent className={`${t.dialogBg} max-w-2xl max-h-[85vh] overflow-y-auto`}>
                      <DialogHeader>
                        <DialogTitle className="text-purple-400 flex items-center gap-2"><History className="h-5 w-5" />سجل نشاط المستخدم</DialogTitle>
                        <DialogDescription className={t.textMuted}>آخر 100 نشاط مسجل للمستخدم</DialogDescription>
                      </DialogHeader>
                      {Array.isArray(auditHistory) && auditHistory.length > 0 ? (
                        <div className="space-y-2">
                          {auditHistory.map((log: any) => (
                            <div key={log.id} className={`${t.cardInner} rounded-lg p-3 flex items-start gap-3`}>
                              <div className={`rounded-full p-1.5 ${log.action === 'login' ? 'bg-green-500/20 text-green-400' : log.action === 'delete' ? 'bg-red-500/20 text-red-400' : 'bg-blue-500/20 text-blue-400'}`}>
                                <FileText className="h-3.5 w-3.5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className={`text-sm font-medium ${isDark ? 'text-white' : 'text-gray-900'}`}>{log.action}</span>
                                  {log.entityType && <Badge variant="outline" className="text-xs border-gray-600">{log.entityType}</Badge>}
                                </div>
                                <p className={`text-xs ${t.textMuted} mt-0.5`}>{log.details}</p>
                                <div className={`flex items-center gap-3 mt-1 text-xs ${t.textMuted2}`}>
                                  <span>{log.createdAt ? new Date(log.createdAt).toLocaleString('en-GB') : ''}</span>
                                  {log.ip && <span className="font-mono">{log.ip}</span>}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className={`text-center py-8 ${t.textMuted}`}>
                          <History className="h-8 w-8 mx-auto mb-2 opacity-30" />
                          <p>لا توجد سجلات نشاط لهذا المستخدم</p>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </CardContent>
              </Card>
            </>
          )}

          {/* Activity Tab */}
          {activeTab === 'activity' && (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-amber-500 flex items-center gap-2"><Activity className="h-5 w-5" />سجل نشاطات المستخدمين</h2>
                <Button variant="ghost" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/admin/activity-logs'] })} className="text-gray-400">
                  <RefreshCw className="h-4 w-4 ml-1" />تحديث
                </Button>
              </div>

              <Card className={`${t.card} mb-6`}>
                <CardContent className="pt-4 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className={t.tableBorder}>
                        <TableHead className="text-gray-400 text-right">الوقت</TableHead>
                        <TableHead className="text-gray-400 text-right">المستخدم</TableHead>
                        <TableHead className="text-gray-400 text-right">العملية</TableHead>
                        <TableHead className="text-gray-400 text-right">التفاصيل</TableHead>
                        <TableHead className="text-gray-400 text-right">العنوان</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(!activityLogs?.userActivities || activityLogs.userActivities.length === 0) && (
                        <TableRow><TableCell colSpan={5} className="text-center text-gray-500 py-8">لا توجد نشاطات مسجلة بعد - سيتم تسجيل عمليات تسجيل الدخول والتعديلات هنا</TableCell></TableRow>
                      )}
                      {activityLogs?.userActivities?.map((act: any) => (
                        <TableRow key={act.id} className={t.tableBorder}>
                          <TableCell className="text-gray-400 text-xs whitespace-nowrap">{new Date(act.timestamp).toLocaleString('en-GB')}</TableCell>
                          <TableCell className="text-cyan-400 text-sm font-medium">{act.username}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={
                              act.action === 'تسجيل دخول' ? 'border-green-500 text-green-400' :
                              act.action === 'تسجيل خروج' ? 'border-red-500 text-red-400' :
                              act.action === 'تعديل مستخدم' ? 'border-blue-500 text-blue-400' :
                              act.action === 'إنشاء مستخدم' ? 'border-emerald-500 text-emerald-400' :
                              act.action === 'حذف مستخدم' ? 'border-red-600 text-red-500' :
                              'border-gray-500 text-gray-400'
                            }>
                              {act.action}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-gray-300 text-xs">{act.details}</TableCell>
                          <TableCell className="text-gray-500 text-xs font-mono">{act.ip || '---'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-amber-500 flex items-center gap-2"><Database className="h-5 w-5" />اتصالات قاعدة البيانات</h2>
              </div>
              <Card className={`${t.card}`}>
                <CardContent className="pt-4 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className={t.tableBorder}>
                        <TableHead className="text-gray-400 text-right">PID</TableHead>
                        <TableHead className="text-gray-400 text-right">المستخدم</TableHead>
                        <TableHead className="text-gray-400 text-right">الحالة</TableHead>
                        <TableHead className="text-gray-400 text-right">التطبيق</TableHead>
                        <TableHead className="text-gray-400 text-right">العنوان</TableHead>
                        <TableHead className="text-gray-400 text-right">الاستعلام</TableHead>
                        <TableHead className="text-gray-400 text-right">وقت الاتصال</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(!activityLogs?.dbConnections || activityLogs.dbConnections.length === 0) && (
                        <TableRow><TableCell colSpan={7} className="text-center text-gray-500 py-8">لا توجد اتصالات</TableCell></TableRow>
                      )}
                      {activityLogs?.dbConnections?.map((log: any, i: number) => (
                        <TableRow key={i} className={t.tableBorder}>
                          <TableCell className="font-mono text-gray-500 text-xs">{log.pid}</TableCell>
                          <TableCell className="text-cyan-400 text-sm font-medium">{log.usename || '---'}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={log.state === 'active' ? 'border-green-500 text-green-400' : log.state === 'idle' ? 'border-blue-500 text-blue-400' : log.state === 'disabled' ? 'border-yellow-500 text-yellow-400' : 'border-gray-600 text-gray-400'}>
                              {log.state === 'active' ? 'نشط' : log.state === 'idle' ? 'خامل' : log.state === 'disabled' ? 'عملية خلفية' : log.state || '---'}
                              {log.duration_seconds ? ` (${log.duration_seconds}ث)` : ''}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-gray-300 text-xs">{log.application_name || '---'}</TableCell>
                          <TableCell className="text-gray-400 text-xs font-mono">{log.client_addr || '---'}</TableCell>
                          <TableCell className="text-gray-300 text-xs max-w-[300px] truncate font-mono" title={log.query || ''}>{log.query || '---'}</TableCell>
                          <TableCell className="text-gray-400 text-xs whitespace-nowrap">{log.backend_start ? new Date(log.backend_start).toLocaleString('en-GB') : '---'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </>
          )}

          {/* Error Logs Tab */}
          {activeTab === 'errors' && (
            <>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-amber-500 flex items-center gap-2"><AlertTriangle className="h-5 w-5" />سجل الأخطاء</h2>
                <div className="flex items-center gap-3">
                  <span className={`text-xs ${t.textMuted}`}>{Array.isArray(errorLogsData) ? errorLogsData.length : 0} سجل</span>
                  <Button variant="ghost" size="sm" onClick={() => queryClient.invalidateQueries({ queryKey: ['/api/admin/error-logs'] })} className="text-gray-400">
                    <RefreshCw className="h-4 w-4 ml-1" />تحديث
                  </Button>
                  {Array.isArray(errorLogsData) && errorLogsData.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => clearErrorLogsMutation.mutate()} className="text-red-400 hover:text-red-300">
                      <Trash2 className="h-4 w-4 ml-1" />مسح الكل
                    </Button>
                  )}
                </div>
              </div>

              {Array.isArray(errorLogsData) && errorLogsData.length === 0 ? (
                <Card className={`${t.card}`}>
                  <CardContent className="pt-6 text-center">
                    <AlertTriangle className="h-12 w-12 text-green-500 mx-auto mb-3" />
                    <p className="text-green-400 font-medium">لا توجد أخطاء مسجلة</p>
                    <p className="text-gray-500 text-sm">النظام يعمل بشكل طبيعي</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="bg-gray-950 border border-gray-800 rounded-lg overflow-hidden font-mono text-sm">
                  <div className="bg-gray-900 border-b border-gray-800 px-4 py-2 flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <div className="w-3 h-3 rounded-full bg-red-500"></div>
                      <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                      <div className="w-3 h-3 rounded-full bg-green-500"></div>
                    </div>
                    <span className="text-gray-500 text-xs mr-3">سجل أخطاء النظام — Terminal</span>
                  </div>
                  <div className="p-3 space-y-1 max-h-[70vh] overflow-y-auto" dir="ltr">
                    {Array.isArray(errorLogsData) && errorLogsData.map((log: any) => {
                      const levelColor = log.level === 'error' ? 'text-red-400' : log.level === 'warn' ? 'text-yellow-400' : 'text-green-400';
                      const levelBg = log.level === 'error' ? 'bg-red-500/10 border-red-900/50' : log.level === 'warn' ? 'bg-yellow-500/10 border-yellow-900/50' : 'bg-green-500/10 border-green-900/50';
                      const dotColor = log.level === 'error' ? 'bg-red-500' : log.level === 'warn' ? 'bg-yellow-500' : 'bg-green-500';
                      const time = new Date(log.timestamp);
                      const timeStr = time.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                      const dateStr = time.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' });

                      return (
                        <div key={log.id} className={`${levelBg} border rounded-md p-3 mb-2`}>
                          <div className="flex items-start gap-2">
                            <div className={`w-2.5 h-2.5 rounded-full ${dotColor} mt-1.5 shrink-0`}></div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-3 text-xs text-gray-500 mb-1">
                                <span>{dateStr} {timeStr}</span>
                                <span className="text-gray-700">|</span>
                                <span className={levelColor}>[ {log.level.toUpperCase()} ]</span>
                                <span className="text-gray-700">|</span>
                                <span className="text-cyan-500">{log.source}</span>
                                {log.method && <><span className="text-gray-700">|</span><span className="text-purple-400">{log.method}</span></>}
                                {log.statusCode && <><span className="text-gray-700">|</span><span className={log.statusCode >= 500 ? 'text-red-400' : 'text-yellow-400'}>{log.statusCode}</span></>}
                                {log.responseTime && <><span className="text-gray-700">|</span><span className="text-gray-500">{log.responseTime}ms</span></>}
                              </div>

                              <div className={`${levelColor} text-sm mb-1`}>
                                {log.url && <span className="text-gray-400 text-xs ml-2">{log.url} </span>}
                                {log.message}
                              </div>

                              {log.details && (
                                <div className="mt-2 space-y-0.5 text-xs">
                                  {Object.entries(log.details).map(([key, value]) => (
                                    <div key={key} className="flex items-start gap-2">
                                      <span className="text-gray-500 shrink-0">{key}:</span>
                                      <span className={`${value === null || value === undefined || value === 'غير معروف' || value === 'غير محدد' ? 'text-gray-600' : 'text-gray-300'} break-all`}>
                                        {value === null || value === undefined ? 'غير محدد' : String(value)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {log.requestBody && (
                                <div className="mt-2 text-xs">
                                  <span className="text-gray-500">البيانات المرسلة: </span>
                                  <span className="text-orange-400 break-all">{typeof log.requestBody === 'string' ? log.requestBody : JSON.stringify(log.requestBody)}</span>
                                </div>
                              )}

                              {log.stack && (
                                <details className="mt-2">
                                  <summary className="text-gray-600 text-xs cursor-pointer hover:text-gray-400">Stack Trace ▾</summary>
                                  <pre className="text-[10px] text-gray-600 mt-1 whitespace-pre-wrap leading-relaxed overflow-x-auto">{log.stack}</pre>
                                </details>
                              )}

                              {log.userId && (
                                <div className="mt-1 text-xs text-gray-600">
                                  المستخدم: {log.userId}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* SQL Console Tab */}
          {activeTab === 'sql' && (
            <>
              <h2 className="text-lg font-bold text-amber-500 flex items-center gap-2 mb-4"><Terminal className="h-5 w-5" />وحدة استعلامات SQL</h2>

              <Card className="bg-gray-900 border-gray-800 mb-4">
                <CardContent className="pt-4">
                  <div className="space-y-3">
                    <Textarea
                      value={sqlQuery}
                      onChange={(e) => setSqlQuery(e.target.value)}
                      className={`font-mono ${t.sqlInput} min-h-[100px]`}
                      placeholder="SELECT * FROM users LIMIT 10"
                      dir="ltr"
                    />
                    <div className="flex items-center gap-3">
                      <Button onClick={executeSql} className="bg-green-600 hover:bg-green-700 text-white">
                        <Terminal className="h-4 w-4 ml-1" />
                        تنفيذ الاستعلام
                      </Button>
                      <p className="text-xs text-gray-500">فقط استعلامات SELECT مسموح بها للأمان</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {sqlError && (
                <Card className={`${t.errorBg} mb-4`}>
                  <CardContent className="pt-4">
                    <div className="flex items-center gap-2 text-red-400">
                      <AlertTriangle className="h-4 w-4" />
                      <span className="font-mono text-sm">{sqlError}</span>
                    </div>
                  </CardContent>
                </Card>
              )}

              {sqlResult && (
                <Card className={`${t.card}`}>
                  <CardHeader>
                    <CardTitle className="text-sm text-gray-400">النتائج ({sqlResult.rowCount} سجل)</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className={t.tableBorder}>
                            {sqlResult.fields?.map((f: string) => (
                              <TableHead key={f} className="text-gray-400 text-xs font-mono">{f}</TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {sqlResult.rows?.map((row: any, i: number) => (
                            <TableRow key={i} className={t.tableBorder}>
                              {sqlResult.fields?.map((f: string) => (
                                <TableCell key={f} className="text-xs text-gray-300 max-w-[200px] truncate">
                                  {row[f] !== null && row[f] !== undefined ? String(row[f]).substring(0, 80) : <span className="text-gray-600">null</span>}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {activeTab === 'monitor' && (
            <SystemMonitor isDark={isDark} />
          )}

          {activeTab === 'customization' && (
            <SystemCustomization isDark={isDark} />
          )}
        </div>
      </div>

      {/* User Dialog */}
      <Dialog open={showUserDialog} onOpenChange={setShowUserDialog}>
        <DialogContent className={`${t.dialogBg} max-w-md`}>
          <DialogHeader>
            <DialogTitle className="text-amber-500">{editingUser ? 'تعديل المستخدم' : 'إضافة مستخدم جديد'}</DialogTitle>
            <DialogDescription className="text-gray-400">{editingUser ? 'تحديث بيانات المستخدم' : 'إنشاء حساب مستخدم جديد في النظام'}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-gray-400 mb-1 block">اسم المستخدم *</label>
              <Input value={userForm.username} onChange={e => setUserForm(p => ({ ...p, username: e.target.value }))} className={t.input} />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">الاسم الكامل</label>
              <Input value={userForm.fullName} onChange={e => setUserForm(p => ({ ...p, fullName: e.target.value }))} className={t.input} />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">البريد الإلكتروني</label>
              <Input value={userForm.email} onChange={e => setUserForm(p => ({ ...p, email: e.target.value }))} className={t.input} type="email" />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">{editingUser ? 'كلمة المرور (اتركها فارغة إذا لا تريد التغيير)' : 'كلمة المرور *'}</label>
              <Input value={userForm.password} onChange={e => setUserForm(p => ({ ...p, password: e.target.value }))} className={t.input} type="password" />
            </div>
            <div>
              <label className="text-sm text-gray-400 mb-1 block">الهاتف</label>
              <Input value={userForm.phone} onChange={e => setUserForm(p => ({ ...p, phone: e.target.value }))} className={t.input} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm text-gray-400 mb-1 block">الصلاحية</label>
                <Select value={userForm.role} onValueChange={v => setUserForm(p => ({ ...p, role: v }))}>
                  <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">مستخدم عادي</SelectItem>
                    <SelectItem value="admin">مدير</SelectItem>
                    <SelectItem value="superadmin">مدير النظام</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm text-gray-400 mb-1 block">الحالة</label>
                <Select value={userForm.status} onValueChange={v => setUserForm(p => ({ ...p, status: v }))}>
                  <SelectTrigger className={t.input}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">نشط</SelectItem>
                    <SelectItem value="suspended">معلق</SelectItem>
                    <SelectItem value="banned">محظور</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" onClick={() => setShowUserDialog(false)} className="text-gray-400">إلغاء</Button>
              <Button onClick={handleSubmitUser} className="bg-amber-600 hover:bg-amber-700 text-black font-medium" disabled={createUserMutation.isPending || updateUserMutation.isPending}>
                {createUserMutation.isPending || updateUserMutation.isPending ? 'جاري الحفظ...' : editingUser ? 'تحديث' : 'إضافة'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
