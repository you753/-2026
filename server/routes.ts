import express, { Express } from "express";
import { createServer, type Server } from "http";
import session from 'express-session';
import multer from "multer";
import path from "path";
import fs from "fs";

// Error tracking system
interface ErrorLogEntry {
  id: number;
  timestamp: string;
  level: 'error' | 'warn' | 'info';
  message: string;
  stack?: string;
  source: string;
  url?: string;
  userId?: number;
  method?: string;
  statusCode?: number;
  requestBody?: any;
  responseTime?: number;
  details?: Record<string, any>;
}

const errorLogs: ErrorLogEntry[] = [];
let errorLogId = 0;
const MAX_ERROR_LOGS = 500;

interface ActivityEntry {
  id: number;
  timestamp: string;
  userId: number;
  username: string;
  action: string;
  details: string;
  ip?: string;
}

const activityLogs: ActivityEntry[] = [];
let activityLogId = 0;
const MAX_ACTIVITY_LOGS = 500;

function trackActivity(userId: number, username: string, action: string, details: string, ip?: string) {
  activityLogs.unshift({
    id: ++activityLogId,
    timestamp: new Date().toISOString(),
    userId,
    username,
    action,
    details,
    ip
  });
  if (activityLogs.length > MAX_ACTIVITY_LOGS) activityLogs.length = MAX_ACTIVITY_LOGS;
}

function addErrorLog(level: ErrorLogEntry['level'], message: string, source: string, stack?: string, url?: string, userId?: number) {
  errorLogs.unshift({
    id: ++errorLogId,
    timestamp: new Date().toISOString(),
    level,
    message: message.substring(0, 500),
    stack: stack?.substring(0, 1000),
    source,
    url,
    userId
  });
  if (errorLogs.length > MAX_ERROR_LOGS) errorLogs.length = MAX_ERROR_LOGS;
}
import { storage } from "./memory-storage-fixed";
import { db, pool, safeQuery, getDatabaseStatus, switchToBackup, switchToPrimary, testConnection, checkAndFailover } from "./db";
import { 
  uploadBackupToGoogleDrive, 
  listBackupsFromGoogleDrive, 
  downloadBackupFromGoogleDrive, 
  deleteBackupFromGoogleDrive,
  restoreFromBackup,
  createFullBackup 
} from "./google-drive-backup";
import { dbStorage } from "./db-storage";
import { inventoryTransfers, sales as salesTable } from "@shared/schema";
import { eq, sql } from "drizzle-orm";
import { 
  type InsertUser, 
  type Employee, 
  type Deduction, 
  type InsertEmployee, 
  type InsertDeduction,
  type InsertProduct,
  type Product,
  type Sale,
  type InsertSale,
  type Purchase,
  type InsertPurchase,
  type Client,
  type InsertClient,
  type Supplier,
  type InsertSupplier,
  type Quote,
  type InsertQuote,
  type SalesReturn,
  type InsertSalesReturn,
  type PurchaseReturn,
  type InsertPurchaseReturn,
  type Salary,
  type InsertSalary,
  type Holiday,
  type InsertHoliday,
  type Branch,
  type InsertBranch
} from "@shared/schema";

declare module 'express-session' {
  interface SessionData {
    userId?: number;
    tempUser?: {
      id: number;
      username: string;
      email: string;
      fullName: string;
      role: string;
      avatar?: string;
      phone?: string;
      address?: string;
      bio?: string;
      profession?: string;
    }
  }
}

let branchClients: any[] = [];
let branchUsers: any[] = [];
let branchProducts: any[] = [];
let branchSales: any[] = [];
let branches: any[] = [];

// دالة مساعدة للتحقق من كود الفرع وإرجاع userId
async function verifyBranchCodeAndGetUserId(branchId: number, branchCode: string | undefined): Promise<number | null> {
  if (!branchCode) {
    return null;
  }
  
  
  const result = await safeQuery(
    'SELECT user_id, code FROM branches WHERE id = $1',
    [branchId]
  );
  
  if (result.rows.length === 0) {
    return null;
  }
  
  const branch = result.rows[0];
  // التحقق من صحة كود الفرع
  if (branch.code !== branchCode) {
    return null;
  }
  
  return branch.user_id;
}

// Mock data for development
const mockBranches = [
  { id: 1, name: 'الفرع الرئيسي', code: 'MAIN', manager: 'أحمد محمد', phone: '011234567', isActive: true },
  { id: 2, name: 'فرع الرياض', code: 'RYD', manager: 'سارة أحمد', phone: '011234568', isActive: true }
];

const mockClients = [
  { id: 1, name: 'عميل أول', phone: '0501234567', email: 'client1@example.com' },
  { id: 2, name: 'عميل ثاني', phone: '0501234568', email: 'client2@example.com' }
];

const products = storage.getAllProducts();
const sales = storage.getAllSales();
const clients = storage.getAllClients();

const mockRecentTransactions = [
  { id: 1, type: 'sale', amount: 1250.00, client: 'عميل أول', date: new Date().toISOString() },
  { id: 2, type: 'purchase', amount: 800.00, supplier: 'مورد رئيسي', date: new Date().toISOString() }
];

const mockStats = {
  totalSales: sales.length,
  totalPurchases: 0,
  totalClients: clients.length,
  totalProducts: products.length,
  branchProducts: products.length,
  branchClients: clients.length,
  terminals: []
};

interface RequestSession extends Request {
  session: any;
}

function requireAuth(req: any, res: any, next: any) {
  if (!req.session?.userId) {
    return res.status(401).json({ message: "غير مسجل دخول" });
  }
  next();
}

function generateId() {
  return Date.now() + Math.floor(Math.random() * 1000);
}

function generateBarcodeFromId(id: number): string {
  return `BAR${id.toString().padStart(8, '0')}`;
}

// Generate barcode for products that don't have one
function ensureProductBarcode(product: any) {
  if (!product.barcode) {
    product.barcode = generateBarcodeFromId(product.id);
  }
  return product;
}

export function registerRoutes(app: Express): Server {
  
  // إنشاء مجلد uploads إذا لم يكن موجوداً
  const uploadsDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // إعداد multer لرفع الصور
  const storage_multer = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
  });

  const upload = multer({ 
    storage: storage_multer,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: (req, file, cb) => {
      if (file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('يجب أن تكون الملفات صوراً فقط'));
      }
    }
  });

  // إتاحة ملفات uploads للعرض
  app.use('/uploads', express.static(uploadsDir));
  
  // Session configuration
  app.use(session({
    secret: 'your-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false,
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24 // 24 hours
    }
  }));

  // Error tracking middleware - captures all API errors (400, 403, 404, 409, 500+)
  const skipErrorLogPaths = ['/api/admin/', '/api/auth/me'];
  app.use('/api', (req: Request, res: Response, next: any) => {
    const startTime = Date.now();
    const originalJson = res.json.bind(res);
    res.json = function(body: any) {
      const statusCode = res.statusCode;
      const duration = Date.now() - startTime;
      const shouldSkip = skipErrorLogPaths.some(p => req.originalUrl.startsWith(p)) || (statusCode === 401 && req.originalUrl === '/api/auth/me');

      if (!shouldSkip && statusCode >= 400) {
        const isServerError = statusCode >= 500;
        const isForbidden = statusCode === 403;
        const isNotFound = statusCode === 404;
        const isConflict = statusCode === 409;
        const isBadRequest = statusCode === 400;

        const level: ErrorLogEntry['level'] = isServerError ? 'error' : (isForbidden || isConflict) ? 'warn' : 'info';
        const actionMap: Record<string, string> = { DELETE: 'حذف', POST: 'إنشاء', PUT: 'تعديل', PATCH: 'تحديث', GET: 'جلب' };
        const action = actionMap[req.method] || req.method;

        const pathParts = req.originalUrl.replace(/\?.*/, '').split('/').filter(Boolean);
        const entityMap: Record<string, string> = {
          sales: 'فاتورة', invoices: 'فاتورة', clients: 'عميل', suppliers: 'مورد',
          products: 'منتج', employees: 'موظف', purchases: 'مشتريات', branches: 'فرع',
          expenses: 'مصروف', daily_expenses: 'مصروف يومي', accounts: 'حساب',
          'journal-entries': 'قيد', users: 'مستخدم', categories: 'تصنيف',
          transfers: 'تحويل', receipts: 'سند قبض', payments: 'سند صرف',
          quotes: 'عرض سعر', returns: 'مرتجع', salaries: 'راتب',
          attendance: 'حضور', holidays: 'إجازة', allowances: 'بدل'
        };
        const entityKey = pathParts.find(p => entityMap[p]) || pathParts[1] || '';
        const entityName = entityMap[entityKey] || entityKey;
        const entityId = pathParts[pathParts.length - 1]?.match(/^\d+$/) ? pathParts[pathParts.length - 1] : undefined;

        let message = '';
        if (isServerError) {
          message = `خطأ في ${action} ${entityName}: ${body?.error || body?.message || 'خطأ في الخادم'}`;
        } else if (isForbidden) {
          message = `وصول غير مصرح: ${action} ${entityName}`;
        } else if (isNotFound) {
          message = `${entityName} غير موجود${entityId ? ` (ID: ${entityId})` : ''}: فشل ${action}`;
        } else if (isConflict) {
          message = `تعارض في ${action} ${entityName}: ${body?.error || body?.message || 'تعارض'}`;
        } else if (isBadRequest) {
          message = `فشل ${action} ${entityName}: ${body?.error || body?.message || 'بيانات غير صحيحة'}`;
        } else {
          message = `خطأ ${statusCode}: ${body?.error || body?.message || 'Unknown'}`;
        }

        const safeBody = req.body && Object.keys(req.body).length > 0 ? JSON.stringify(req.body).substring(0, 300) : undefined;

        errorLogs.unshift({
          id: ++errorLogId, timestamp: new Date().toISOString(), level,
          message, source: isServerError ? 'server' : 'api',
          url: `${req.method} ${req.originalUrl}`, userId: req.session?.userId,
          method: req.method, statusCode, responseTime: duration,
          requestBody: safeBody,
          stack: body?.stack || undefined,
          details: {
            العملية: `${action} ${entityName}`,
            الرابط: req.originalUrl,
            الطريقة: req.method,
            الكود: statusCode,
            ...(entityId && { المعرف: entityId }),
            المستخدم: req.session?.userId || 'غير مسجل',
            التفاصيل: body?.error || body?.message || 'غير معروف',
            الاستجابة: typeof body === 'object' ? JSON.stringify(body).substring(0, 200) : String(body).substring(0, 200),
            الفرق: `${duration} مللي ثانية`
          }
        });
        if (errorLogs.length > MAX_ERROR_LOGS) errorLogs.length = MAX_ERROR_LOGS;
      }
      return originalJson(body);
    };
    next();
  });

  // مسارات المصادقة
  app.post("/api/auth/register", async (req, res) => {
    try {
      const { username, email, fullName, password, role } = req.body;
      
      if (!username || !email || !fullName || !password) {
        return res.status(400).json({ message: "جميع الحقول مطلوبة" });
      }

      // إنشاء المستخدم الجديد
      const newUser = storage.createUser({
        username,
        email,
        fullName,
        password, // في الإنتاج يجب تشفير كلمة المرور
        role: role || 'user'
      });

      // تسجيل دخول المستخدم مباشرة بعد إنشاء الحساب
      req.session.userId = newUser.id;
      req.session.tempUser = newUser;

      console.log(`تم إنشاء حساب جديد وتسجيل الدخول: ${newUser.id}`);

      // إزالة كلمة المرور من الاستجابة
      const { password: _, ...safeUser } = newUser;
      res.status(201).json(safeUser);
    } catch (error) {
      console.error("خطأ في إنشاء الحساب:", error);
      res.status(500).json({ message: "حدث خطأ أثناء إنشاء الحساب" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      console.log(`تسجيل دخول: اسم المستخدم="${username}", كلمة المرور="${password}"`);
      
      // البحث عن المستخدم في memory storage أولاً
      let user = storage.getUserByUsername(username);
      
      // إذا لم يوجد في memory storage، ابحث في PostgreSQL
      if (!user) {
        console.log(`لم يتم العثور على المستخدم في memory storage، البحث في PostgreSQL...`);
        const result = await safeQuery(
          'SELECT id, username, email, password, full_name as "fullName", profession, phone, address, bio, avatar, role, created_at as "createdAt" FROM users WHERE username = $1',
          [username]
        );
        
        if (result.rows.length > 0) {
          user = result.rows[0];
          console.log(`✅ تم العثور على المستخدم في PostgreSQL: ${username}`);
        }
      }
      
      if (user && user.password === password) {
        const userResponse = {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role || 'user',
          avatar: user.avatar,
          phone: user.phone,
          address: user.address,
          bio: user.bio,
          profession: user.profession,
          createdAt: user.createdAt || new Date().toISOString()
        };
        
        req.session.userId = user.id;
        req.session.tempUser = userResponse as any;
        console.log(`✅ تم حفظ المستخدم في الجلسة: ${req.session.userId}`);
        
        trackActivity(user.id, user.username, 'تسجيل دخول', `تسجيل دخول ناجح - الصلاحية: ${userResponse.role}`, req.ip);
        safeQuery('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]).catch(() => {});
        safeQuery('INSERT INTO audit_log (user_id, username, action, entity_type, entity_id, details, ip) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [user.id, user.username, 'login', 'user', user.id, `تسجيل دخول ناجح`, req.ip]).catch(() => {});
        res.json(userResponse);
      } else {
        console.log(`❌ فشل تسجيل الدخول للمستخدم: ${username}`);
        addErrorLog('warn', `محاولة دخول فاشلة للمستخدم: ${username}`, 'auth', undefined, '/api/auth/login');
        res.status(401).json({ message: "بيانات الدخول غير صحيحة" });
      }
    } catch (error: any) {
      console.error("خطأ في تسجيل الدخول:", error);
      addErrorLog('error', `خطأ في تسجيل الدخول: ${error.message}`, 'auth', error.stack, '/api/auth/login');
      res.status(500).json({ message: "حدث خطأ في الخادم" });
    }
  });

  app.get("/api/auth/me", (req, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: "غير مسجل دخول" });
    }
    res.json(req.session.tempUser);
  });

  app.post("/api/auth/logout", (req, res) => {
    const userId = req.session?.userId;
    const username = (req.session?.tempUser as any)?.username || 'unknown';
    if (userId) trackActivity(userId, username, 'تسجيل خروج', 'تسجيل خروج من النظام', req.ip);
    req.session.destroy(() => {
      res.json({ message: "تم تسجيل الخروج بنجاح" });
    });
  });

  // Profile management routes
  app.get("/api/auth/user", (req, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: "غير مسجل دخول" });
    }
    
    // إرجاع بيانات المستخدم المحفوظة في الجلسة
    if (req.session.tempUser) {
      res.json(req.session.tempUser);
    } else {
      res.status(404).json({ message: "بيانات المستخدم غير موجودة" });
    }
  });

  app.put("/api/auth/profile", (req, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: "غير مسجل دخول" });
    }

    try {
      const { username, email, fullName, phone, address, bio, profession, profileImageUrl } = req.body;
      
      console.log("تحديث الملف الشخصي:", { username, email, fullName, phone, address, bio, profession });
      
      // تحديث بيانات المستخدم في الجلسة
      if (req.session.tempUser) {
        req.session.tempUser = {
          ...req.session.tempUser,
          username: username || req.session.tempUser.username,
          email: email || req.session.tempUser.email,
          fullName: fullName || req.session.tempUser.fullName,
          phone: phone || req.session.tempUser.phone,
          address: address || req.session.tempUser.address,
          bio: bio || req.session.tempUser.bio,
          profession: profession || req.session.tempUser.profession,
          avatar: profileImageUrl || req.session.tempUser.avatar
        };
        
        console.log("المستخدم بعد التحديث:", req.session.tempUser);
        res.json(req.session.tempUser);
      } else {
        res.status(404).json({ message: "بيانات المستخدم غير موجودة" });
      }
    } catch (error) {
      console.error("Profile update error:", error);
      res.status(500).json({ message: "فشل في تحديث الملف الشخصي" });
    }
  });

  // رفع صورة الملف الشخصي
  app.post("/api/upload/profile-image", upload.single('image'), (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "لم يتم اختيار صورة" });
      }

      const imageUrl = `/uploads/${req.file.filename}`;
      res.json({ imageUrl });
    } catch (error) {
      console.error("خطأ في رفع الصورة:", error);
      res.status(500).json({ message: "فشل في رفع الصورة" });
    }
  });

  // رفع صورة الملف الشخصي للمستخدم
  app.post("/api/auth/upload-avatar", upload.single('avatar'), (req, res) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: "غير مسجل دخول" });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ message: "لم يتم اختيار صورة" });
      }

      const avatarUrl = `/uploads/${req.file.filename}`;
      
      // تحديث صورة المستخدم في الجلسة
      if (req.session.tempUser) {
        req.session.tempUser.avatar = avatarUrl;
        console.log("تم تحديث الصورة الشخصية:", avatarUrl);
        res.json({ avatar: avatarUrl, user: req.session.tempUser });
      } else {
        res.status(404).json({ message: "بيانات المستخدم غير موجودة" });
      }
    } catch (error) {
      console.error("خطأ في رفع الصورة الشخصية:", error);
      res.status(500).json({ message: "فشل في رفع الصورة" });
    }
  });

  // مسارات المنتجات - يدعم الدخول المباشر للفروع مع التحقق من كود الفرع
  app.get("/api/products", async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      let userId = req.session.userId;
      
      // جلب المنتجات من PostgreSQL مباشرة
      
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع أولاً
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: "كود الفرع غير صحيح أو مفقود" });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      let query = 'SELECT * FROM products WHERE user_id = $1';
      const params: any[] = [userId];
      
      if (branchId !== undefined) {
        query += ' AND branch_id = $2';
        params.push(branchId);
      }
      
      query += ' ORDER BY created_at DESC';
      
      const result = await safeQuery(query, params);
      const products = result.rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        barcode: row.barcode || `${row.id}`,
        description: row.description || '',
        category: row.category || '',
        purchasePrice: row.purchase_price,
        salePrice: row.sale_price,
        quantity: row.quantity,
        minQuantity: row.min_quantity || row.min_stock || 0,
        minStock: row.min_stock || row.min_quantity || 0,
        branchId: row.branch_id,
        createdAt: row.created_at
      }));
      
      res.json(products);
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ error: "Failed to fetch products" });
    }
  });

  app.get("/api/products/:id", async (req, res) => {
    try {
      
      const productId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const result = await safeQuery(
        'SELECT * FROM products WHERE id = $1 AND user_id = $2',
        [productId, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Product not found or unauthorized" });
      }
      
      const row = result.rows[0];
      const product = {
        id: row.id,
        name: row.name,
        code: row.code,
        barcode: row.barcode || `${row.id}`,
        description: row.description || '',
        category: row.category || '',
        purchasePrice: row.purchase_price,
        salePrice: row.sale_price,
        quantity: row.quantity,
        minQuantity: row.min_quantity,
        branchId: row.branch_id,
        createdAt: row.created_at
      };
      
      res.json(product);
    } catch (error) {
      console.error("Error fetching product:", error);
      res.status(500).json({ error: "Failed to fetch product" });
    }
  });

  app.post("/api/products", async (req, res) => {
    try {
      
      let userId = req.session.userId;
      
      // 🔥 إذا لم يكن هناك userId في الجلسة، نحاول التحقق من branchCode
      if (!userId && req.body.branchId && req.body.branchCode) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(req.body.branchId, req.body.branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
          console.log(`✅ تم التحقق من الفرع ${req.body.branchId} - userId: ${userId}`);
        }
      }
      
      // 🔥 إذا لم يكن هناك userId وكان هناك branchId، نبحث عن مالك الفرع
      if (!userId && req.body.branchId) {
        const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
        if (branchResult.rows.length > 0 && branchResult.rows[0].user_id) {
          userId = branchResult.rows[0].user_id;
          console.log(`✅ تم العثور على مالك الفرع ${req.body.branchId} - userId: ${userId}`);
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized - يرجى تسجيل الدخول أولاً" });
      }
      
      // توليد code تلقائي إذا لم يتم توفيره
      let productCode = req.body.code;
      const branchId = req.body.branchId;
      
      if (!productCode) {
        if (branchId) {
          // جلب آخر code في الفرع
          const lastCodeResult = await safeQuery(
            `SELECT code FROM products 
             WHERE branch_id = $1 AND user_id = $2 AND code ~ '^[0-9]+$'
             ORDER BY CAST(code AS INTEGER) DESC 
             LIMIT 1`,
            [branchId, userId]
          );
          
          if (lastCodeResult.rows.length > 0) {
            const lastCode = parseInt(lastCodeResult.rows[0].code);
            productCode = String(lastCode + 1);
          } else {
            productCode = '1';
          }
        } else {
          productCode = `AUTO-${Date.now()}`;
        }
      }
      
      let productBarcode = req.body.barcode;
      if (!productBarcode || productBarcode.trim() === '') {
        productBarcode = `BR-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      }
      
      // حفظ المنتج مباشرة في PostgreSQL مع user_id
      const result = await safeQuery(
        `INSERT INTO products (name, code, barcode, description, category, purchase_price, sale_price, quantity, min_quantity, branch_id, user_id) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          req.body.name, 
          productCode, 
          productBarcode, 
          req.body.description || '',
          req.body.category || '',
          req.body.purchasePrice || '0', 
          req.body.salePrice || '0', 
          req.body.quantity || 0,
          req.body.minQuantity || 0, 
          branchId || null,
          userId
        ]
      );
      
      const dbProduct = result.rows[0];
      const product = {
        id: dbProduct.id,
        name: dbProduct.name,
        code: dbProduct.code,
        barcode: dbProduct.barcode || `${dbProduct.id}`,
        description: dbProduct.description,
        category: dbProduct.category,
        purchasePrice: dbProduct.purchase_price,
        salePrice: dbProduct.sale_price,
        quantity: dbProduct.quantity,
        minQuantity: dbProduct.min_quantity,
        branchId: dbProduct.branch_id
      };
      
      // حفظ في الذاكرة أيضاً للتوافق
      storage.createProduct({
        id: product.id,
        ...req.body
      });
      
      console.log('✅ تم حفظ المنتج في قاعدة البيانات:', product);
      res.status(201).json(product);
    } catch (error) {
      console.error("Error creating product:", error);
      res.status(500).json({ 
        error: "Failed to create product",
        message: error instanceof Error ? error.message : 'حدث خطأ غير متوقع'
      });
    }
  });

  app.put("/api/products/:id", async (req, res) => {
    try {
      const productId = parseInt(req.params.id);
      
      let userId = req.session.userId;
      
      // 🔥 دعم الدخول المباشر للفرع بدون جلسة
      if (!userId && req.body.branchId && req.body.branchCode) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(req.body.branchId, req.body.branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        }
      }
      
      if (!userId && req.body.branchId) {
        const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
        if (branchResult.rows.length > 0) {
          userId = branchResult.rows[0].user_id;
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // تحديث المنتج فقط إذا كان ينتمي للمستخدم
      const result = await safeQuery(
        `UPDATE products SET 
         name = $1, code = $2, barcode = $3, description = $4, category = $5, 
         purchase_price = $6, sale_price = $7, quantity = $8, min_quantity = $9, branch_id = $10
         WHERE id = $11 AND user_id = $12
         RETURNING *`,
        [
          req.body.name, 
          req.body.code || '', 
          req.body.barcode || `${productId}`, 
          req.body.description || '',
          req.body.category || '',
          req.body.purchasePrice || '0', 
          req.body.salePrice || '0', 
          req.body.quantity || 0,
          req.body.minQuantity || 0, 
          req.body.branchId || null,
          productId,
          userId
        ]
      );
      
      if (result.rowCount === 0) {
        return res.status(404).json({ error: "Product not found or unauthorized" });
      }
      
      const updatedRow = result.rows[0];
      const product = {
        id: updatedRow.id,
        name: updatedRow.name,
        code: updatedRow.code,
        barcode: updatedRow.barcode,
        description: updatedRow.description,
        category: updatedRow.category,
        purchasePrice: updatedRow.purchase_price,
        salePrice: updatedRow.sale_price,
        quantity: updatedRow.quantity,
        minQuantity: updatedRow.min_quantity,
        branchId: updatedRow.branch_id
      };
      
      console.log('✅ تم تحديث المنتج في قاعدة البيانات:', product);
      res.json(product);
    } catch (error) {
      console.error("Error updating product:", error);
      res.status(500).json({ 
        error: "Failed to update product",
        message: error instanceof Error ? error.message : 'حدث خطأ غير متوقع'
      });
    }
  });

  app.delete("/api/products/:id", async (req, res) => {
    try {
      const productId = parseInt(req.params.id);
      
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // حذف المنتج فقط إذا كان ينتمي للمستخدم
      const result = await safeQuery(
        'DELETE FROM products WHERE id = $1 AND user_id = $2 RETURNING id',
        [productId, userId]
      );
      
      if (result.rowCount === 0) {
        return res.status(404).json({ error: "Product not found or unauthorized" });
      }
      
      // حذف من الذاكرة أيضاً
      storage.deleteProduct(productId);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting product:", error);
      res.status(500).json({ error: "Failed to delete product" });
    }
  });

  // Inventory movement tracking
  app.get("/api/inventory-movements", (req, res) => {
    const movements = storage.getAllInventoryMovements();
    res.json(movements);
  });

  app.get("/api/inventory-movements/summary", (req, res) => {
    const movements = storage.getAllInventoryMovements();
    const summary = movements.reduce((acc, movement) => {
      const productId = movement.productId.toString();
      if (!acc[productId]) {
        acc[productId] = { 
          productId: movement.productId,
          productName: movement.productName,
          totalIn: 0, 
          totalOut: 0, 
          net: 0,
          movements: []
        };
      }
      
      const quantity = movement.quantity;
      if (movement.movementType === 'in') {
        acc[productId].totalIn += quantity;
      } else {
        acc[productId].totalOut += quantity;
      }
      acc[productId].net = acc[productId].totalIn - acc[productId].totalOut;
      acc[productId].movements.push(movement);
      
      return acc;
    }, {});
    
    res.json(Object.values(summary));
  });

  app.post("/api/inventory-movements", async (req, res) => {
    try {
      console.log('إنشاء حركة مخزون جديدة:', req.body);
      
      // الحصول على بيانات المنتج
      const product = storage.getProduct(req.body.productId);
      if (!product) {
        return res.status(404).json({ error: "Product not found" });
      }

      // إنشاء حركة المخزون
      const movementData = {
        productId: req.body.productId,
        productName: product.name,
        productCode: product.code,
        movementType: req.body.movementType,
        quantity: parseInt(req.body.quantity),
        referenceType: req.body.referenceType || 'manual',
        referenceNumber: req.body.referenceNumber || '',
        notes: req.body.notes || '',
        branchId: req.body.branchId || 1,
        createdBy: req.body.createdBy || 1,
        movementDate: req.body.movementDate || new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      const movement = storage.addInventoryMovement(movementData);

      // تحديث كمية المنتج
      const currentQuantity = parseInt(product.quantity || '0') || 0;
      let newQuantity = currentQuantity;
      
      if (req.body.movementType === 'in') {
        newQuantity = currentQuantity + parseInt(req.body.quantity);
      } else if (req.body.movementType === 'out') {
        newQuantity = Math.max(0, currentQuantity - parseInt(req.body.quantity));
      } else if (req.body.movementType === 'adjustment') {
        newQuantity = parseInt(req.body.quantity);
      }

      storage.updateProduct(req.body.productId, { quantity: newQuantity.toString() });
      
      console.log(`تم تحديث كمية المنتج ${product.name} من ${currentQuantity} إلى ${newQuantity}`);

      res.status(201).json(movement);
    } catch (error) {
      console.error("خطأ في إنشاء حركة المخزون:", error);
      res.status(500).json({ error: "Failed to create inventory movement" });
    }
  });

  // مسارات الأرصدة الافتتاحية للمخزون
  app.get("/api/inventory-opening-balances", (req, res) => {
    try {
      const openingBalances = storage.getAllInventoryOpeningBalances();
      res.json(openingBalances);
    } catch (error) {
      console.error("Error fetching inventory opening balances:", error);
      res.status(500).json({ error: "Failed to fetch inventory opening balances" });
    }
  });

  app.post("/api/inventory-opening-balances", async (req, res) => {
    try {
      console.log('إنشاء رصيد افتتاحي جديد:', req.body);
      
      const openingBalanceData = {
        productId: req.body.productId,
        productName: req.body.productName,
        openingQuantity: parseFloat(req.body.openingQuantity || '0'),
        openingValue: parseFloat(req.body.openingValue || '0'),
        date: req.body.date || new Date().toISOString().split('T')[0],
        notes: req.body.notes || ''
      };

      const openingBalance = storage.createInventoryOpeningBalance(openingBalanceData);
      
      res.status(201).json(openingBalance);
    } catch (error) {
      console.error("Error creating opening balance:", error);
      res.status(500).json({ 
        error: "Failed to create opening balance",
        message: error?.message
      });
    }
  });

  // مسارات إرسال واستقبال المخزون بين الفروع
  app.get("/api/inventory-transfers", async (req, res) => {
    try {
      const transfers = await db.select().from(inventoryTransfers);
      res.json(transfers);
    } catch (error) {
      console.error("Error fetching inventory transfers:", error);
      res.status(500).json({ error: "Failed to fetch inventory transfers" });
    }
  });

  app.post("/api/inventory-transfers/send", async (req, res) => {
    try {
      console.log('إرسال مخزون:', req.body);
      
      const { fromBranchId, toBranchId, productId, quantity, notes, sentBy } = req.body;
      
      // التحقق من البيانات
      if (!toBranchId || !productId || !quantity) {
        return res.status(400).json({ error: "المرجو ملء جميع الحقول المطلوبة" });
      }

      // التحقق من أن الفرع المستقبل مختلف عن الفرع المرسل
      if (fromBranchId && fromBranchId === toBranchId) {
        return res.status(400).json({ error: "لا يمكن إرسال المخزون لنفس الفرع" });
      }

      // الحصول على بيانات المنتج
      const product = storage.getProduct(productId);
      if (!product) {
        return res.status(404).json({ error: "المنتج غير موجود" });
      }

      // التحقق من أن المنتج ينتمي للفرع المرسل (أو مشترك)
      if (fromBranchId && product.branchId && product.branchId !== fromBranchId) {
        return res.status(403).json({ error: "لا يمكن إرسال منتج لا ينتمي لفرعك" });
      }

      // التحقق من الكمية المتاحة
      const currentQuantity = parseInt(product.quantity || '0') || 0;
      if (currentQuantity < quantity) {
        return res.status(400).json({ 
          error: `الكمية المتاحة غير كافية. المتوفر: ${currentQuantity}، المطلوب: ${quantity}`,
          available: currentQuantity,
          requested: quantity
        });
      }

      // إنشاء رقم تحويل فريد
      const transferNumber = `TR-${Date.now()}`;

      // إنشاء عملية التحويل في قاعدة البيانات
      const [transfer] = await db.insert(inventoryTransfers).values({
        transferNumber,
        fromBranchId: fromBranchId || null,
        toBranchId,
        productId,
        quantity,
        status: 'sent',
        notes: notes || null,
        sentBy: sentBy || null,
        receivedBy: null,
        sentAt: new Date(),
        receivedAt: null
      }).returning();

      // تحديث كمية المخزون (الخصم من الفرع المرسل)
      const newQuantity = currentQuantity - quantity;
      await storage.updateProduct(productId, { quantity: newQuantity });

      console.log(`✅ تم إرسال ${quantity} من المنتج ${product.name}. الكمية المتبقية: ${newQuantity}`);

      res.status(201).json(transfer);
    } catch (error) {
      console.error("خطأ في إرسال المخزون:", error);
      res.status(500).json({ error: "فشل في إرسال المخزون" });
    }
  });

  app.post("/api/inventory-transfers/:id/receive", async (req, res) => {
    try {
      const transferId = parseInt(req.params.id);
      const { receivedBy } = req.body;

      console.log(`استلام مخزون رقم ${transferId}`);

      const [transfer] = await db.select().from(inventoryTransfers).where(eq(inventoryTransfers.id, transferId));
      if (!transfer) {
        return res.status(404).json({ error: "عملية النقل غير موجودة" });
      }

      if (transfer.status === 'received') {
        return res.status(400).json({ error: "تم استلام هذه العملية مسبقاً" });
      }

      // الحصول على بيانات المنتج الأصلي
      const sourceProduct = storage.getProduct(transfer.productId);
      if (!sourceProduct) {
        return res.status(404).json({ error: "المنتج الأصلي غير موجود" });
      }

      // البحث عن المنتج في الفرع المستقبل (باستخدام الباركود أو الكود أو الاسم)
      let targetProduct;
      const branchProducts = storage.getAllProducts(transfer.toBranchId);
      
      // محاولة البحث بالباركود أولاً
      if (sourceProduct.barcode) {
        targetProduct = branchProducts.find(p => p.barcode === sourceProduct.barcode);
      }
      
      // إذا لم يُعثر عليه، محاولة البحث بالكود
      if (!targetProduct && sourceProduct.code) {
        targetProduct = branchProducts.find(p => p.code === sourceProduct.code);
      }
      
      // إذا لم يُعثر عليه، محاولة البحث بالاسم
      if (!targetProduct && sourceProduct.name) {
        targetProduct = branchProducts.find(p => p.name === sourceProduct.name);
      }

      // إذا لم يكن المنتج موجوداً في الفرع المستقبل، إنشاؤه
      if (!targetProduct) {
        console.log(`إنشاء نسخة من المنتج "${sourceProduct.name}" في الفرع المستقبل (${transfer.toBranchId})`);
        targetProduct = storage.createProduct({
          name: sourceProduct.name,
          code: sourceProduct.code,
          barcode: sourceProduct.barcode,
          description: sourceProduct.description,
          category: sourceProduct.category,
          purchasePrice: sourceProduct.purchasePrice,
          salePrice: sourceProduct.salePrice,
          quantity: 0, // سيتم إضافة الكمية لاحقاً
          minQuantity: sourceProduct.minQuantity,
          branchId: transfer.toBranchId
        });
      }

      // تحديث كمية المخزون في الفرع المستقبل
      const currentQuantity = parseInt(targetProduct.quantity || '0') || 0;
      const newQuantity = currentQuantity + transfer.quantity;
      await storage.updateProduct(targetProduct.id, { quantity: newQuantity });

      // تحديث حالة التحويل في قاعدة البيانات وتخزين receivedProductId
      const [updatedTransfer] = await db.update(inventoryTransfers)
        .set({
          status: 'received',
          receivedBy: receivedBy || null,
          receivedAt: new Date(),
          receivedProductId: targetProduct.id
        })
        .where(eq(inventoryTransfers.id, transferId))
        .returning();

      console.log(`✅ تم استلام ${transfer.quantity} من المنتج ${sourceProduct.name}. الكمية الجديدة في الفرع المستقبل: ${newQuantity}`);

      res.json(updatedTransfer);
    } catch (error) {
      console.error("خطأ في استلام المخزون:", error);
      res.status(500).json({ error: "فشل في استلام المخزون" });
    }
  });

  app.delete("/api/inventory-transfers/:id", async (req, res) => {
    try {
      const transferId = parseInt(req.params.id);
      const [transfer] = await db.select().from(inventoryTransfers).where(eq(inventoryTransfers.id, transferId));
      
      if (!transfer) {
        return res.status(404).json({ error: "Transfer not found" });
      }

      // لا يمكن حذف تحويل تم استلامه
      if (transfer.status === 'received') {
        return res.status(400).json({ error: "Cannot delete received transfer" });
      }

      // إذا كان التحويل تم إرساله، نعيد الكمية للمخزون
      if (transfer.status === 'sent') {
        const product = storage.getProduct(transfer.productId);
        if (product) {
          const currentQuantity = parseInt(product.quantity || '0') || 0;
          const newQuantity = currentQuantity + transfer.quantity;
          await storage.updateProduct(transfer.productId, { quantity: newQuantity });
          console.log(`✅ تم إرجاع ${transfer.quantity} للمخزون. الكمية الجديدة: ${newQuantity}`);
        }
      }

      await db.delete(inventoryTransfers).where(eq(inventoryTransfers.id, transferId));

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting inventory transfer:", error);
      res.status(500).json({ error: "Failed to delete inventory transfer" });
    }
  });

  // ============================================
  // نظام تحويل المخزون الجديد - New Branch Transfers System
  // ============================================

  // جلب جميع التحويلات بين الفروع
  app.get("/api/branch-transfers/all", async (req, res) => {
    try {
      
      
      const result = await safeQuery('SELECT * FROM branch_transfers ORDER BY created_at DESC');
      
      const transfers = await Promise.all(result.rows.map(async (row: any) => {
        const itemsResult = await safeQuery(
          'SELECT * FROM branch_transfer_items WHERE transfer_id = $1 ORDER BY id',
          [row.id]
        );
        
        const items = itemsResult.rows.map((item: any) => ({
          id: item.id,
          productId: item.product_id,
          productName: item.product_name,
          productCode: item.product_code,
          productBarcode: item.product_barcode,
          quantity: item.quantity,
        }));

        return {
          id: row.id,
          transferNumber: row.transfer_number,
          fromBranchId: row.from_branch_id,
          toBranchId: row.to_branch_id,
          status: row.status,
          notes: row.notes,
          sentAt: row.sent_at,
          receivedAt: row.received_at,
          createdAt: row.created_at,
          totalItems: items.length,
          items,
          productName: items[0]?.productName,
          productCode: items[0]?.productCode,
          quantity: items.reduce((sum: number, item: any) => sum + item.quantity, 0),
        };
      }));
      
      res.json(transfers);
    } catch (error: any) {
      console.error("Error fetching all branch transfers:", error);
      res.status(500).json({ error: error.message });
    }
  });
  
  // جلب جميع التحويلات أو حسب الفرع (مع المنتجات)
  app.get("/api/branch-transfers", async (req, res) => {
    try {
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      
      let query = 'SELECT * FROM branch_transfers';
      let params: any[] = [];
      
      if (branchId) {
        query += ' WHERE from_branch_id = $1 OR to_branch_id = $1';
        params.push(branchId);
      }
      
      query += ' ORDER BY created_at DESC';
      
      const result = await safeQuery(query, params);
      
      // جلب منتجات كل تحويل
      const transfers = await Promise.all(result.rows.map(async (row: any) => {
        // جلب المنتجات من جدول branch_transfer_items
        const itemsResult = await safeQuery(
          'SELECT * FROM branch_transfer_items WHERE transfer_id = $1 ORDER BY id',
          [row.id]
        );
        
        const items = itemsResult.rows.map((item: any) => ({
          id: item.id,
          productId: item.product_id,
          productName: item.product_name,
          productCode: item.product_code,
          productBarcode: item.product_barcode,
          quantity: item.quantity,
        }));
        
        return {
          id: row.id,
          transferNumber: row.transfer_number,
          fromBranchId: row.from_branch_id,
          toBranchId: row.to_branch_id,
          // للتوافق مع البيانات القديمة (تحويلات منتج واحد)
          productId: row.product_id,
          productName: row.product_name,
          productCode: row.product_code,
          productBarcode: row.product_barcode,
          quantity: row.quantity,
          status: row.status,
          notes: row.notes,
          sentBy: row.sent_by,
          receivedBy: row.received_by,
          receivedProductId: row.received_product_id,
          sentAt: row.sent_at,
          receivedAt: row.received_at,
          createdAt: row.created_at,
          totalItems: row.total_items || 0,
          items: items.length > 0 ? items : undefined, // المنتجات (إذا كانت إرسالية جديدة)
        };
      }));
      
      res.json(transfers);
    } catch (error) {
      console.error("Error fetching branch transfers:", error);
      res.status(500).json({ error: "Failed to fetch branch transfers" });
    }
  });
  
  // إرسال منتج من فرع لآخر
  app.post("/api/branch-transfers/send", async (req, res) => {
    
    
    try {
      const { fromBranchId, toBranchId, productId, quantity, notes, sentBy } = req.body;
      
      // التحقق من البيانات
      if (!fromBranchId || !toBranchId || !productId || !quantity) {
        return res.status(400).json({ error: "جميع الحقول مطلوبة" });
      }
      
      if (fromBranchId === toBranchId) {
        return res.status(400).json({ error: "لا يمكن الإرسال لنفس الفرع" });
      }
      
      // بدء Transaction
      const client = await pool.connect();
      
      try {
        await client.query('BEGIN');
        
        // جلب بيانات المنتج والتحقق من انتمائه للفرع
        const productResult = await client.query(
          'SELECT * FROM products WHERE id = $1',
          [productId]
        );
        
        if (productResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({ error: "المنتج غير موجود" });
        }
        
        const product = productResult.rows[0];
        
        // التحقق من أن المنتج ينتمي للفرع المرسل أو مشترك (null)
        // تحويل branch_id من قاعدة البيانات لـ number للمقارنة
        const productBranchId = product.branch_id ? parseInt(product.branch_id) : null;
        if (productBranchId !== null && productBranchId !== fromBranchId) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(403).json({ error: "المنتج لا ينتمي لهذا الفرع" });
        }
        
        // التحقق من الكمية المتاحة
        if (product.quantity < quantity) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(400).json({ error: `الكمية المتاحة: ${product.quantity} فقط` });
        }
        
        // خصم الكمية من المنتج الأصلي
        const newQuantity = product.quantity - quantity;
        await client.query(
          'UPDATE products SET quantity = $1 WHERE id = $2',
          [newQuantity, productId]
        );
        
        console.log(`✅ تم خصم ${quantity} من المنتج "${product.name}". الكمية الجديدة: ${newQuantity}`);
        
        // إنشاء رقم تحويل فريد
        const transferNumber = `BT-${Date.now()}`;
        
        // حفظ التحويل في قاعدة البيانات
        const result = await client.query(
          `INSERT INTO branch_transfers 
           (transfer_number, from_branch_id, to_branch_id, product_id, product_name, product_code, product_barcode, quantity, status, notes, sent_by) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'sent', $9, $10) 
           RETURNING *`,
          [transferNumber, fromBranchId, toBranchId, productId, product.name, product.code, product.barcode, quantity, notes, sentBy]
        );
        
        await client.query('COMMIT');
        client.release();
        
        // تحديث المخزون في الذاكرة بعد نجاح التحديث في قاعدة البيانات
        storage.updateProduct(productId, { quantity: newQuantity });
        
        const transfer = result.rows[0];
        
        res.status(201).json({
          id: transfer.id,
          transferNumber: transfer.transfer_number,
          fromBranchId: transfer.from_branch_id,
          toBranchId: transfer.to_branch_id,
          productId: transfer.product_id,
          productName: transfer.product_name,
          productCode: transfer.product_code,
          productBarcode: transfer.product_barcode,
          quantity: transfer.quantity,
          status: transfer.status,
          notes: transfer.notes,
          sentBy: transfer.sent_by,
          sentAt: transfer.sent_at,
          createdAt: transfer.created_at,
        });
      } catch (error) {
        await client.query('ROLLBACK');
        client.release();
        throw error;
      }
    } catch (error) {
      console.error("Error sending branch transfer:", error);
      res.status(500).json({ error: "Failed to send transfer" });
    }
  });
  
  // إرسال إرسالية واحدة بعدة منتجات (تحويل مخزون)
  app.post("/api/branch-transfers/send-multiple", async (req, res) => {
    
    
    try {
      const { fromBranchId, toBranchId, transferDate, items, notes, sentBy } = req.body;
      
      // التحقق من البيانات
      if (!fromBranchId || !toBranchId || !items || items.length === 0) {
        return res.status(400).json({ error: "جميع الحقول مطلوبة" });
      }
      
      if (fromBranchId === toBranchId) {
        return res.status(400).json({ error: "لا يمكن الإرسال لنفس الفرع" });
      }
      
      // بدء Transaction
      const client = await pool.connect();
      
      try {
        await client.query('BEGIN');
        
        const transferNumber = `BT-${Date.now()}`;
        
        // إنشاء سجل التحويل الرئيسي (إرسالية واحدة)
        const transferResult = await client.query(
          `INSERT INTO branch_transfers 
           (transfer_number, from_branch_id, to_branch_id, status, notes, sent_by, sent_at, total_items) 
           VALUES ($1, $2, $3, 'sent', $4, $5, $6, $7) 
           RETURNING *`,
          [transferNumber, fromBranchId, toBranchId, notes, sentBy, transferDate || new Date(), items.length]
        );
        
        const transfer = transferResult.rows[0];
        const transferId = transfer.id;
        
        // معالجة كل منتج وإضافته لجدول المنتجات
        const transferItems = [];
        for (const item of items) {
          const { productId, quantity } = item;
          
          // جلب بيانات المنتج
          const productResult = await client.query(
            'SELECT * FROM products WHERE id = $1',
            [productId]
          );
          
          if (productResult.rows.length === 0) {
            await client.query('ROLLBACK');
            client.release();
            return res.status(404).json({ error: `المنتج #${productId} غير موجود` });
          }
          
          const product = productResult.rows[0];
          
          // التحقق من أن المنتج ينتمي للفرع المرسل أو مشترك (null)
          const productBranchId = product.branch_id ? parseInt(product.branch_id) : null;
          if (productBranchId !== null && productBranchId !== fromBranchId) {
            await client.query('ROLLBACK');
            client.release();
            return res.status(403).json({ error: `المنتج "${product.name}" لا ينتمي لهذا الفرع` });
          }
          
          // التحقق من الكمية المتاحة
          if (product.quantity < quantity) {
            await client.query('ROLLBACK');
            client.release();
            return res.status(400).json({ error: `الكمية المتاحة للمنتج "${product.name}": ${product.quantity} فقط` });
          }
          
          // خصم الكمية من المنتج الأصلي
          const newQuantity = product.quantity - quantity;
          await client.query(
            'UPDATE products SET quantity = $1 WHERE id = $2',
            [newQuantity, productId]
          );
          
          console.log(`✅ تم خصم ${quantity} من المنتج "${product.name}". الكمية الجديدة: ${newQuantity}`);
          
          // إضافة المنتج لجدول منتجات التحويل
          const itemResult = await client.query(
            `INSERT INTO branch_transfer_items 
             (transfer_id, product_id, product_name, product_code, product_barcode, quantity) 
             VALUES ($1, $2, $3, $4, $5, $6) 
             RETURNING *`,
            [transferId, productId, product.name, product.code, product.barcode, quantity]
          );
          
          transferItems.push(itemResult.rows[0]);
          
          // تحديث المخزون في الذاكرة
          storage.updateProduct(productId, { quantity: newQuantity });
        }
        
        await client.query('COMMIT');
        client.release();
        
        console.log(`✅ تم إنشاء إرسالية رقم ${transferNumber} بـ ${items.length} منتج`);
        
        res.status(201).json({
          success: true,
          message: `تم إرسال إرسالية واحدة بـ ${items.length} منتج بنجاح`,
          transfer: {
            id: transfer.id,
            transferNumber: transfer.transfer_number,
            fromBranchId: transfer.from_branch_id,
            toBranchId: transfer.to_branch_id,
            status: transfer.status,
            notes: transfer.notes,
            sentAt: transfer.sent_at,
            totalItems: transfer.total_items,
            items: transferItems.map((ti: any) => ({
              id: ti.id,
              productId: ti.product_id,
              productName: ti.product_name,
              productCode: ti.product_code,
              productBarcode: ti.product_barcode,
              quantity: ti.quantity,
            })),
          },
        });
      } catch (error) {
        await client.query('ROLLBACK');
        client.release();
        throw error;
      }
    } catch (error) {
      console.error("Error sending transfer:", error);
      res.status(500).json({ error: "Failed to send transfer" });
    }
  });

  // استلام منتج في الفرع المستقبل
  app.post("/api/branch-transfers/:id/receive", async (req, res) => {
    
    
    try {
      const transferId = parseInt(req.params.id);
      const { receivedBy } = req.body;
      
      const client = await pool.connect();
      
      try {
        await client.query('BEGIN');
        
        // جلب بيانات التحويل
        const transferResult = await client.query(
          'SELECT * FROM branch_transfers WHERE id = $1',
          [transferId]
        );
        
        if (transferResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({ error: "التحويل غير موجود" });
        }
        
        const transfer = transferResult.rows[0];
        
        if (transfer.status === 'received') {
          await client.query('ROLLBACK');
          client.release();
          return res.status(400).json({ error: "تم استلام هذا التحويل مسبقاً" });
        }
        
        // جلب جميع المنتجات من branch_transfer_items
        const transferItemsResult = await client.query(
          'SELECT * FROM branch_transfer_items WHERE transfer_id = $1',
          [transferId]
        );
        
        if (transferItemsResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({ error: "لا توجد منتجات في هذا التحويل" });
        }
        
        const productsToUpdate = [];
        
        // معالجة كل منتج في التحويل
        for (const item of transferItemsResult.rows) {
          // البحث عن منتج مطابق في الفرع المستقبل
          let productQuery = `SELECT * FROM products WHERE branch_id = $1`;
          let params = [transfer.to_branch_id];
          
          if (item.product_barcode) {
            productQuery += ` AND barcode = $2`;
            params.push(item.product_barcode);
          } else if (item.product_code) {
            productQuery += ` AND code = $2`;
            params.push(item.product_code);
          } else if (item.product_name) {
            productQuery += ` AND name = $2`;
            params.push(item.product_name);
          }
          
          const targetProductResult = await client.query(productQuery, params);
          
          if (targetProductResult.rows.length > 0) {
            // المنتج موجود - إضافة الكمية
            const targetProduct = targetProductResult.rows[0];
            const newQuantity = targetProduct.quantity + item.quantity;
            
            await client.query(
              'UPDATE products SET quantity = $1 WHERE id = $2',
              [newQuantity, targetProduct.id]
            );
            
            productsToUpdate.push({ id: targetProduct.id, quantity: newQuantity });
            console.log(`✅ تمت إضافة ${item.quantity} إلى المنتج الموجود "${targetProduct.name}". الكمية الجديدة: ${newQuantity}`);
          } else {
            // المنتج غير موجود - إنشاء نسخة جديدة
            const sourceProductResult = await client.query(
              'SELECT * FROM products WHERE id = $1',
              [item.product_id]
            );
            
            if (sourceProductResult.rows.length === 0) {
              console.warn(`⚠️ المنتج الأصلي ${item.product_id} غير موجود، سيتم تخطي هذا المنتج`);
              continue;
            }
            
            const sourceProduct = sourceProductResult.rows[0];
            
            const newProductResult = await client.query(
              `INSERT INTO products 
               (name, code, barcode, description, category, purchase_price, sale_price, quantity, min_stock, unit, is_active, branch_id) 
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) 
               RETURNING *`,
              [
                item.product_name,
                item.product_code,
                item.product_barcode,
                sourceProduct.description,
                sourceProduct.category,
                sourceProduct.purchase_price,
                sourceProduct.sale_price,
                item.quantity,
                sourceProduct.min_stock,
                sourceProduct.unit,
                sourceProduct.is_active,
                transfer.to_branch_id
              ]
            );
            
            const newProduct = newProductResult.rows[0];
            productsToUpdate.push({ 
              id: newProduct.id, 
              quantity: newProduct.quantity,
              isNew: true,
              productData: newProduct
            });
            console.log(`✅ تم إنشاء منتج جديد "${newProduct.name}" في الفرع المستقبل بكمية ${item.quantity}`);
          }
        }
        
        // تحديث التحويل
        const updateResult = await client.query(
          `UPDATE branch_transfers 
           SET status = 'received', received_by = $1, received_at = NOW() 
           WHERE id = $2 
           RETURNING *`,
          [receivedBy, transferId]
        );
        
        await client.query('COMMIT');
        client.release();
        
        // تحديث الذاكرة بعد نجاح التحديث في قاعدة البيانات
        for (const product of productsToUpdate) {
          if (product.isNew) {
            const p = product.productData;
            storage.createProduct({
              name: p.name,
              code: p.code,
              barcode: p.barcode,
              description: p.description,
              category: p.category,
              purchasePrice: p.purchase_price,
              salePrice: p.sale_price,
              quantity: p.quantity,
              minQuantity: p.min_stock,
              branchId: p.branch_id,
            });
          } else {
            storage.updateProduct(product.id, { quantity: product.quantity });
          }
        }
        
        const updatedTransfer = updateResult.rows[0];
        
        res.json({
          id: updatedTransfer.id,
          transferNumber: updatedTransfer.transfer_number,
          fromBranchId: updatedTransfer.from_branch_id,
          toBranchId: updatedTransfer.to_branch_id,
          status: updatedTransfer.status,
          notes: updatedTransfer.notes,
          sentBy: updatedTransfer.sent_by,
          receivedBy: updatedTransfer.received_by,
          sentAt: updatedTransfer.sent_at,
          receivedAt: updatedTransfer.received_at,
          createdAt: updatedTransfer.created_at,
          totalItems: updatedTransfer.total_items,
          productsUpdated: productsToUpdate.length
        });
      } catch (error) {
        await client.query('ROLLBACK');
        client.release();
        throw error;
      }
    } catch (error) {
      console.error("Error receiving branch transfer:", error);
      res.status(500).json({ error: "Failed to receive transfer" });
    }
  });
  
  // حذف تحويل
  app.delete("/api/branch-transfers/:id", async (req, res) => {
    
    
    try {
      const transferId = parseInt(req.params.id);
      const client = await pool.connect();
      
      try {
        await client.query('BEGIN');
        
        // جلب بيانات التحويل
        const transferResult = await client.query(
          'SELECT * FROM branch_transfers WHERE id = $1',
          [transferId]
        );
        
        if (transferResult.rows.length === 0) {
          await client.query('ROLLBACK');
          client.release();
          return res.status(404).json({ error: "التحويل غير موجود" });
        }
        
        const transfer = transferResult.rows[0];
        
        if (transfer.status === 'received') {
          await client.query('ROLLBACK');
          client.release();
          return res.status(400).json({ error: "لا يمكن حذف تحويل مستلم" });
        }
        
        // إرجاع الكمية للمنتج الأصلي في قاعدة البيانات
        const productResult = await client.query(
          'SELECT * FROM products WHERE id = $1',
          [transfer.product_id]
        );
        
        let updatedProduct = null;
        
        if (productResult.rows.length > 0) {
          const product = productResult.rows[0];
          const newQuantity = product.quantity + transfer.quantity;
          
          await client.query(
            'UPDATE products SET quantity = $1 WHERE id = $2',
            [newQuantity, transfer.product_id]
          );
          
          updatedProduct = { id: transfer.product_id, quantity: newQuantity };
          console.log(`✅ تم إرجاع ${transfer.quantity} للمخزون. الكمية الجديدة: ${newQuantity}`);
        }
        
        // حذف التحويل
        await client.query('DELETE FROM branch_transfers WHERE id = $1', [transferId]);
        
        await client.query('COMMIT');
        client.release();
        
        // تحديث الذاكرة بعد نجاح التحديث في قاعدة البيانات
        if (updatedProduct) {
          storage.updateProduct(updatedProduct.id, { quantity: updatedProduct.quantity });
        }
        
        res.json({ success: true });
      } catch (error) {
        await client.query('ROLLBACK');
        client.release();
        throw error;
      }
    } catch (error) {
      console.error("Error deleting branch transfer:", error);
      res.status(500).json({ error: "Failed to delete transfer" });
    }
  });

  // مسارات المبيعات - يدعم الدخول المباشر للفروع مع التحقق من كود الفرع
  app.get("/api/sales", async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      let userId = req.session.userId;
      
      // جلب الفواتير من قاعدة البيانات PostgreSQL
      
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع أولاً
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: "كود الفرع غير صحيح أو مفقود" });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      console.log('Fetching sales from PostgreSQL, branchId:', branchId, 'userId:', userId);
      
      // جلب الفواتير من قاعدة البيانات PostgreSQL مع الفلترة حسب branchId و user_id
      let query = 'SELECT * FROM sales WHERE user_id = $1';
      const params: any[] = [userId];
      
      if (branchId !== undefined) {
        query += ' AND branch_id = $2';
        params.push(branchId);
      }
      
      query += ' ORDER BY date DESC, id DESC';
      
      const result = await safeQuery(query, params);
      const dbSales = result.rows;
      
      // تحويل أسماء الأعمدة من snake_case إلى camelCase للتوافق مع Frontend
      const formattedSales = dbSales.map((sale: any) => ({
        ...sale,
        clientId: sale.client_id,
        branchId: sale.branch_id,
        invoiceNumber: sale.invoice_number,
        sentToClientAccount: sale.sent_to_client_account,
        sentToClientAccountAt: sale.sent_to_client_account_at,
        grandTotal: sale.total,
        discount: sale.discount || '0',
        paymentMethod: sale.payment_method || 'نقداً',
        status: sale.status || 'unpaid',
        creatorName: sale.creator_name || null,
        creatorPin: sale.creator_pin || null,
        isLocked: sale.is_locked || false
      }));
      
      console.log(`Sales fetched successfully: ${formattedSales.length}${branchId ? ` for branch ${branchId}` : ''} للمستخدم ${userId}`);
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.set('Pragma', 'no-cache');
      res.json(formattedSales);
    } catch (error) {
      console.error('Error fetching sales:', error);
      res.status(500).json({ error: 'Failed to fetch sales' });
    }
  });

  app.post("/api/sales", async (req, res) => {
    try {
      console.log('محاولة إنشاء فاتورة مبيعات:', req.body);
      
      // التحقق من وجود العناصر
      if (!req.body.items || !Array.isArray(req.body.items) || req.body.items.length === 0) {
        return res.status(400).json({ error: 'لا يمكن إنشاء فاتورة بدون عناصر' });
      }

      const sale = req.body;
      console.log('تم إنشاء فاتورة المبيعات:', sale);

      // حفظ الفاتورة في قاعدة البيانات PostgreSQL
      
      let userId = req.session.userId;
      
      // 🔥 إذا لم يكن هناك userId في الجلسة، نحاول التحقق من branchCode
      if (!userId && req.body.branchId && req.body.branchCode) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(req.body.branchId, req.body.branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
          console.log(`✅ تم التحقق من الفرع ${req.body.branchId} - userId: ${userId}`);
        }
      }
      
      // 🔥 إذا لم يكن هناك userId وكان هناك branchId، نبحث عن مالك الفرع
      if (!userId && req.body.branchId) {
        const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
        if (branchResult.rows.length > 0 && branchResult.rows[0].user_id) {
          userId = branchResult.rows[0].user_id;
          console.log(`✅ تم العثور على مالك الفرع ${req.body.branchId} - userId: ${userId}`);
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized - يرجى تسجيل الدخول أولاً" });
      }
      
      let saleDate = new Date();
      if (req.body.date) {
        const rawDate = req.body.date.toString().trim();
        const arabicMonthMap: Record<string, number> = {
          'يناير': 0, 'فبراير': 1, 'مارس': 2, 'أبريل': 3, 'مايو': 4, 'يونيو': 5,
          'يوليو': 6, 'أغسطس': 7, 'سبتمبر': 8, 'أكتوبر': 9, 'نوفمبر': 10, 'ديسمبر': 11
        };
        const parts = rawDate.split(/\s+/);
        if (parts.length === 3 && arabicMonthMap[parts[1]] !== undefined) {
          const day = parseInt(parts[0]);
          const month = arabicMonthMap[parts[1]];
          const year = parseInt(parts[2]);
          if (!isNaN(day) && !isNaN(year)) {
            saleDate = new Date(Date.UTC(year, month, day));
          }
        } else {
          const parsed = new Date(rawDate);
          if (!isNaN(parsed.getTime())) {
            saleDate = parsed;
          }
        }
      }
      const creatorName = req.body.creatorName || null;
      const creatorPin = req.body.creatorPin || null;
      const isLocked = creatorPin ? true : false;
      
      let saleTotal = Number(sale.total) || 0;
      if (!saleTotal && Array.isArray(req.body.items)) {
        const itemsTotal = req.body.items.reduce((sum: number, item: any) => {
          return sum + (Number(item.price || item.unitPrice || 0) * Number(item.quantity || 0));
        }, 0);
        const discount = Number(req.body.discount) || 0;
        const tax = Number(req.body.tax) || 0;
        saleTotal = itemsTotal - discount + tax;
      }
      if (!saleTotal) saleTotal = 0;
      
      const saleDiscount = Number(req.body.discount) || 0;
      
      const result = await safeQuery(
        `INSERT INTO sales (client_id, total, discount, date, notes, branch_id, invoice_number, items, sent_to_client_account, payment_method, user_id, creator_name, creator_pin, is_locked) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9, $10, $11, $12, $13) 
         RETURNING *`,
        [sale.clientId, saleTotal, saleDiscount, saleDate, sale.notes, sale.branchId, sale.invoiceNumber, JSON.stringify(sale.items), req.body.paymentMethod || 'نقداً', userId, creatorName, creatorPin, isLocked]
      );
      const dbSale = result.rows[0];
      console.log('✅ تم حفظ الفاتورة في قاعدة البيانات:', dbSale);

      // 🔥 تحديث كميات المنتجات في PostgreSQL مباشرة (خصم الكميات المباعة)
      for (const item of req.body.items) {
        if (item.productId && item.quantity) {
          const productId = parseInt(item.productId);
          const quantity = parseFloat(item.quantity);
          
          // الحصول على الكمية الحالية
          const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
          if (productResult.rows.length > 0) {
            const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
            const newQuantity = currentQuantity - quantity;
            
            // تحديث الكمية
            await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
            console.log(`✅ تم خصم ${quantity} من المنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
          }
        }
      }

      // ملاحظة: رصيد العميل لا يُحدّث تلقائياً - يجب استخدام الزر اليدوي
      
      res.status(201).json({ ...sale, id: dbSale.id });
    } catch (error: unknown) {
      console.error("Error creating sale:", error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      res.status(500).json({ error: `فشل في إنشاء فاتورة المبيعات: ${errorMessage}` });
    }
  });

  app.put("/api/sales/:id", async (req, res) => {
    try {
      const saleId = parseInt(req.params.id);
      
      
      // تحضير البيانات للتحديث
      const { clientId, items, discount, notes, total, paymentMethod, date } = req.body;
      
      // حساب الإجمالي من المنتجات
      let calculatedTotal = 0;
      if (Array.isArray(items)) {
        calculatedTotal = items.reduce((sum: number, item: any) => {
          return sum + (Number(item.price) * Number(item.quantity));
        }, 0);
      }
      const finalTotal = total || (calculatedTotal - (Number(discount) || 0));
      
      const updateQuery = `
        UPDATE sales 
        SET client_id = $1,
            items = $2,
            total = $3,
            discount = $4,
            notes = $5,
            payment_method = $6,
            date = $7
        WHERE id = $8
        RETURNING *
      `;
      
      const result = await safeQuery(updateQuery, [
        clientId ? parseInt(clientId) : null,
        JSON.stringify(items),
        finalTotal,
        Number(discount) || 0,
        notes || '',
        paymentMethod || 'نقداً',
        date ? new Date(date) : new Date(),
        saleId
      ]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Sale not found" });
      }
      
      console.log('✅ تم تحديث الفاتورة في PostgreSQL:', saleId);
      
      // تحديث الذاكرة أيضاً
      storage.updateSale(saleId, req.body);

      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating sale:", error);
      res.status(500).json({ error: "Failed to update sale" });
    }
  });

  app.post("/api/sales/:id/send-to-client-account", async (req, res) => {
    try {
      const saleId = parseInt(req.params.id);
      
      // الحصول على الفاتورة من قاعدة البيانات
      
      const saleResult = await safeQuery('SELECT * FROM sales WHERE id = $1', [saleId]);
      const dbSale = saleResult.rows[0];
      
      if (!dbSale) {
        return res.status(404).json({ error: "الفاتورة غير موجودة" });
      }
      
      // التحقق من أن الفاتورة لها عميل
      if (!dbSale.client_id) {
        return res.status(400).json({ error: "الفاتورة لا تحتوي على عميل" });
      }
      
      // التحقق من أنه لم يتم إرسال الرصيد مسبقاً
      if (dbSale.sent_to_client_account) {
        return res.status(400).json({ error: "تم إرسال رصيد هذه الفاتورة مسبقاً إلى حساب العميل" });
      }
      
      // تحديث رصيد العميل من PostgreSQL
      const clientResult = await safeQuery('SELECT * FROM clients WHERE id = $1', [dbSale.client_id]);
      const client = clientResult.rows[0];
      
      if (!client) {
        return res.status(404).json({ error: "العميل غير موجود" });
      }
      
      // إضافة رصيد الفاتورة إلى رصيد العميل
      const saleTotal = parseFloat(dbSale.total || '0');
      const currentBalance = parseFloat(client.balance || '0');
      const newBalance = currentBalance + saleTotal;
      
      // تحديث رصيد العميل في PostgreSQL
      await safeQuery(
        'UPDATE clients SET balance = $1 WHERE id = $2',
        [newBalance, dbSale.client_id]
      );
      
      // تحديث حالة الفاتورة في قاعدة البيانات
      await safeQuery(
        'UPDATE sales SET sent_to_client_account = true, sent_to_client_account_at = NOW() WHERE id = $1',
        [saleId]
      );
      
      console.log(`✅ تم إرسال رصيد الفاتورة ${saleId} (${saleTotal} ريال) إلى حساب العميل ${client.name}`);
      
      res.json({ 
        success: true, 
        message: `تم إضافة ${saleTotal} ريال إلى حساب العميل ${client.name}`,
        newBalance: newBalance 
      });
    } catch (error) {
      console.error("Error sending sale to client account:", error);
      res.status(500).json({ error: "فشل في إرسال رصيد الفاتورة إلى حساب العميل" });
    }
  });

  app.delete("/api/sales/:id", async (req, res) => {
    try {
      const saleId = parseInt(req.params.id);
      if (isNaN(saleId)) {
        return res.status(400).json({ error: "معرف الفاتورة غير صالح" });
      }
      
      
      const userId = req.session.userId;
      if (!userId) {
        return res.status(401).json({ error: "غير مسجل دخول" });
      }
      
      const result = await safeQuery('SELECT * FROM sales WHERE id = $1 AND user_id = $2', [saleId, userId]);
      
      if (result.rows.length === 0) {
        console.log(`❌ فاتورة المبيعات ${saleId} غير موجودة أو لا تخص المستخدم ${userId}`);
        return res.status(404).json({ error: "الفاتورة غير موجودة" });
      }
      
      const sale = result.rows[0];
      console.log(`🗑️ بدء حذف فاتورة المبيعات #${saleId} للمستخدم ${userId}`);
      
      if (sale.items && Array.isArray(sale.items)) {
        for (const item of sale.items) {
          const productId = parseInt(item.productId);
          const quantity = parseFloat(item.quantity);
          
          if (productId && quantity) {
            const productResult = await safeQuery('SELECT quantity, name FROM products WHERE id = $1', [productId]);
            if (productResult.rows.length > 0) {
              const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
              const productName = productResult.rows[0].name;
              const newQuantity = currentQuantity + quantity;
              
              await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
              console.log(`✅ تمت إعادة ${quantity} من المنتج "${productName}" إلى المخزون. الكمية الجديدة: ${newQuantity}`);
            }
          }
        }
      }
      
      if (sale.sent_to_client_account && sale.client_id) {
        const saleTotal = parseFloat(sale.total || '0');
        
        const clientResult = await safeQuery('SELECT balance, name FROM clients WHERE id = $1', [sale.client_id]);
        if (clientResult.rows.length > 0) {
          const currentBalance = parseFloat(clientResult.rows[0].balance || '0');
          const clientName = clientResult.rows[0].name;
          const newBalance = currentBalance - saleTotal;
          
          await safeQuery('UPDATE clients SET balance = $1 WHERE id = $2', [newBalance, sale.client_id]);
          console.log(`✅ تم خصم ${saleTotal} ريال من رصيد العميل "${clientName}". الرصيد الجديد: ${newBalance}`);
        }
      }
      
      await safeQuery('DELETE FROM sales_returns WHERE sale_id = $1', [saleId]);
      await safeQuery('DELETE FROM goods_issue_vouchers WHERE sale_id = $1', [saleId]);
      
      const deleteResult = await safeQuery('DELETE FROM sales WHERE id = $1 AND user_id = $2 RETURNING id', [saleId, userId]);
      
      if (deleteResult.rowCount === 0) {
        console.log(`❌ فشل حذف الفاتورة #${saleId} من قاعدة البيانات`);
        return res.status(500).json({ error: "فشل في حذف الفاتورة من قاعدة البيانات" });
      }
      
      storage.deleteSale(saleId);
      
      console.log(`✅ تم حذف فاتورة المبيعات #${saleId} بنجاح من قاعدة البيانات`);
      res.set('Cache-Control', 'no-cache, no-store');
      res.json({ success: true, message: "تم حذف فاتورة المبيعات وعكس العمليات بنجاح" });
    } catch (error) {
      console.error("❌ خطأ في حذف فاتورة المبيعات:", error);
      res.status(500).json({ error: "فشل في حذف الفاتورة: " + (error as Error).message });
    }
  });

  // مسارات المشتريات
  app.get("/api/purchases", async (req, res) => {
    try {
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      let query = `
        SELECT 
          p.id, 
          p.invoice_number as "invoiceNumber",
          p.supplier_id as "supplierId",
          p.branch_id as "branchId",
          p.total,
          p.date,
          p.payment_method as "paymentMethod",
          p.sent_to_supplier_account as "sentToSupplierAccount",
          p.sent_to_supplier_account_at as "sentToSupplierAccountAt",
          p.notes,
          p.items,
          s.name as "supplierName"
        FROM purchases p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.user_id = $1
      `;
      
      const params: any[] = [userId];
      if (branchId) {
        query += ` AND p.branch_id = $2`;
        params.push(branchId);
      }
      
      query += ` ORDER BY p.date DESC`;
      
      const result = await safeQuery(query, params);
      console.log(`📦 جلب ${result.rows.length} فاتورة مشتريات${branchId ? ` للفرع ${branchId}` : ''} للمستخدم ${userId}`);
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching purchases:", error);
      res.status(500).json({ error: "Failed to fetch purchases" });
    }
  });

  app.post("/api/purchases", async (req, res) => {
    try {
      console.log('محاولة إنشاء فاتورة مشتريات:', req.body);
      
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // إنشاء رقم فاتورة تلقائي إذا لم يكن موجوداً
      const invoiceNumber = req.body.invoiceNumber || `PUR-${Date.now()}`;
      const purchaseDate = req.body.date || new Date().toISOString();
      
      // حساب الإجمالي إذا لم يكن موجوداً
      let purchaseTotal = req.body.total;
      if (!purchaseTotal && Array.isArray(req.body.items)) {
        const itemsTotal = req.body.items.reduce((sum: number, item: any) => {
          return sum + (Number(item.price || item.unitPrice || 0) * Number(item.quantity || 0));
        }, 0);
        const discount = Number(req.body.discount) || 0;
        const tax = Number(req.body.tax) || 0;
        purchaseTotal = itemsTotal - discount + tax;
      }
      if (!purchaseTotal) purchaseTotal = 0;

      // حفظ الفاتورة في PostgreSQL
      const insertResult = await safeQuery(
        `INSERT INTO purchases (
          supplier_id, branch_id, invoice_number, total, date, 
          payment_method, sent_to_supplier_account, sent_to_supplier_account_at, notes, items, user_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING *`,
        [
          req.body.supplierId || null,
          req.body.branchId || null,
          invoiceNumber,
          purchaseTotal,
          purchaseDate,
          req.body.paymentMethod || null,
          req.body.sentToSupplierAccount || false,
          req.body.sentToSupplierAccount ? new Date() : null,
          req.body.notes || null,
          JSON.stringify(req.body.items || []),
          userId
        ]
      );
      
      const savedPurchase = insertResult.rows[0];
      console.log('✅ تم حفظ فاتورة المشتريات في قاعدة البيانات:', savedPurchase);

      // 🔥 تحديث كميات المنتجات في PostgreSQL (زيادة الكميات المشتراة)
      for (const item of req.body.items || []) {
        if (item.productId && item.quantity) {
          const productId = parseInt(item.productId);
          const quantity = parseFloat(item.quantity);
          
          // الحصول على الكمية الحالية
          const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
          if (productResult.rows.length > 0) {
            const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
            const newQuantity = currentQuantity + quantity;
            
            // تحديث الكمية
            await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
            console.log(`✅ تم إضافة ${quantity} للمنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
          }
        }
      }

      // 💰 إذا كان الدفع آجل، إضافة المبلغ لحساب المورد تلقائياً
      if (req.body.sentToSupplierAccount === true && req.body.supplierId) {
        const supplier = storage.getSupplier(req.body.supplierId);
        if (supplier) {
          const purchaseTotal = parseFloat(req.body.total);
          const newBalance = parseFloat(supplier.balance || '0') + purchaseTotal;
          
          storage.updateSupplier(req.body.supplierId, {
            balance: newBalance.toString()
          });
          
          console.log(`✅ تم إضافة ${purchaseTotal} ريال لحساب المورد ${supplier.name}. الرصيد الجديد: ${newBalance}`);
        }
      }

      res.status(201).json({
        id: savedPurchase.id,
        invoiceNumber: savedPurchase.invoice_number,
        supplierId: savedPurchase.supplier_id,
        branchId: savedPurchase.branch_id,
        total: savedPurchase.total,
        date: savedPurchase.date,
        paymentMethod: savedPurchase.payment_method,
        sentToSupplierAccount: savedPurchase.sent_to_supplier_account,
        sentToSupplierAccountAt: savedPurchase.sent_to_supplier_account_at,
        notes: savedPurchase.notes,
        items: savedPurchase.items
      });
    } catch (error) {
      console.error("Error creating purchase:", error);
      res.status(500).json({ error: "Failed to create purchase" });
    }
  });

  app.put("/api/purchases/:id", async (req, res) => {
    try {
      const purchase = storage.updatePurchase(parseInt(req.params.id), req.body);
      if (!purchase) {
        return res.status(404).json({ error: "Purchase not found" });
      }
      res.json(purchase);
    } catch (error) {
      console.error("Error updating purchase:", error);
      res.status(500).json({ error: "Failed to update purchase" });
    }
  });

  // ترحيل فاتورة مشتريات إلى رصيد المورد
  app.post("/api/purchases/:id/send-to-supplier-account", async (req, res) => {
    try {
      const purchaseId = parseInt(req.params.id);
      
      // الحصول على الفاتورة من قاعدة البيانات
      
      const purchaseResult = await safeQuery('SELECT * FROM purchases WHERE id = $1', [purchaseId]);
      const dbPurchase = purchaseResult.rows[0];
      
      if (!dbPurchase) {
        return res.status(404).json({ error: "الفاتورة غير موجودة" });
      }
      
      // التحقق من أن الفاتورة لها مورد
      if (!dbPurchase.supplier_id) {
        return res.status(400).json({ error: "الفاتورة لا تحتوي على مورد" });
      }
      
      // التحقق من أنه لم يتم إرسال الرصيد مسبقاً
      if (dbPurchase.sent_to_supplier_account) {
        return res.status(400).json({ error: "تم إرسال رصيد هذه الفاتورة مسبقاً إلى حساب المورد" });
      }
      
      // تحديث رصيد المورد
      const supplier = storage.getSupplier(dbPurchase.supplier_id);
      if (!supplier) {
        return res.status(404).json({ error: "المورد غير موجود" });
      }
      
      // إضافة رصيد الفاتورة إلى رصيد المورد (دين علينا)
      const purchaseTotal = parseFloat(dbPurchase.total || '0');
      const currentBalance = parseFloat(supplier.balance || '0');
      const newBalance = currentBalance + purchaseTotal;
      
      storage.updateSupplier(dbPurchase.supplier_id, { balance: newBalance.toString() });
      
      // تحديث حالة الفاتورة في قاعدة البيانات
      await safeQuery(
        'UPDATE purchases SET sent_to_supplier_account = true, sent_to_supplier_account_at = NOW() WHERE id = $1',
        [purchaseId]
      );
      
      console.log(`✅ تم ترحيل فاتورة المشتريات #${purchaseId} إلى رصيد المورد ${supplier.name}. المبلغ: ${purchaseTotal} ريال. الرصيد الجديد: ${newBalance} ريال`);
      
      res.json({ 
        success: true, 
        message: `تم إضافة رصيد الفاتورة (${purchaseTotal} ريال) إلى حساب المورد ${supplier.name} بنجاح`,
        newBalance: newBalance
      });
    } catch (error) {
      console.error("Error sending purchase to supplier account:", error);
      res.status(500).json({ error: "حدث خطأ أثناء ترحيل الفاتورة" });
    }
  });

  app.delete("/api/purchases/:id", async (req, res) => {
    try {
      const purchaseId = parseInt(req.params.id);
      
      // الحصول على الفاتورة من قاعدة البيانات قبل الحذف لعكس العمليات
      
      const purchaseResult = await safeQuery('SELECT * FROM purchases WHERE id = $1', [purchaseId]);
      const dbPurchase = purchaseResult.rows[0];
      
      if (!dbPurchase) {
        return res.status(404).json({ error: "Purchase not found" });
      }
      
      console.log("بيانات فاتورة المشتريات المراد حذفها:", dbPurchase);
      
      // تحليل items من JSON
      const items = typeof dbPurchase.items === 'string' 
        ? JSON.parse(dbPurchase.items || '[]') 
        : (dbPurchase.items || []);
      
      // عكس العمليات على المخزون (طرح الكميات المضافة)
      for (const item of items) {
        const productId = item.productId;
        const quantity = parseFloat(item.quantity || 0);
        
        const product = storage.getProduct(productId);
        if (product) {
          const currentQuantity = parseFloat(product.quantity || '0');
          const newQuantity = currentQuantity - quantity;
          storage.updateProduct(productId, { quantity: newQuantity.toString() });
          
          // تحديث في قاعدة البيانات أيضاً
          await safeQuery(
            'UPDATE products SET quantity = $1 WHERE id = $2',
            [newQuantity, productId]
          );
          
          console.log(`✅ تم طرح ${quantity} من المنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
        }
      }
      
      // حذف الفاتورة من قاعدة البيانات
      await safeQuery('DELETE FROM purchases WHERE id = $1', [purchaseId]);
      
      console.log(`✅ تم حذف فاتورة المشتريات #${purchaseId} من قاعدة البيانات`);
      
      res.json({ success: true, message: "تم حذف فاتورة المشتريات بنجاح" });
    } catch (error) {
      console.error("Error deleting purchase:", error);
      res.status(500).json({ error: "Failed to delete purchase" });
    }
  });

  // مسارات العملاء - يدعم الدخول المباشر للفروع
  app.get("/api/clients", async (req, res) => {
    try {
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      let userId = req.session.userId;
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع أولاً
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: "كود الفرع غير صحيح أو مفقود" });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      let query = 'SELECT * FROM clients WHERE user_id = $1';
      const params: any[] = [userId];
      
      if (branchId !== undefined) {
        query += ' AND branch_id = $2';
        params.push(branchId);
      }
      
      query += ' ORDER BY id DESC';
      
      const result = await safeQuery(query, params);
      console.log(`📦 جلب ${result.rows.length} عميل${branchId ? ` للفرع ${branchId}` : ''} للمستخدم ${userId}`);
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching clients:", error);
      res.status(500).json({ error: "Failed to fetch clients" });
    }
  });

  app.post("/api/clients", async (req, res) => {
    try {
      
      let userId = req.session.userId;
      
      // 🔥 دعم الدخول المباشر للفرع بدون جلسة
      if (!userId && req.body.branchId && req.body.branchCode) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(req.body.branchId, req.body.branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        }
      }
      
      if (!userId && req.body.branchId) {
        const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
        if (branchResult.rows.length > 0) {
          userId = branchResult.rows[0].user_id;
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // حفظ العميل في قاعدة البيانات PostgreSQL مع user_id و branch_id
      const openingBalance = req.body.openingBalance || req.body.opening_balance || 0;
      const result = await safeQuery(
        `INSERT INTO clients (name, phone, email, address, opening_balance, balance, credit_limit, status, user_id, branch_id) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          req.body.name,
          req.body.phone || null,
          req.body.email || null,
          req.body.address || null,
          openingBalance,
          openingBalance, // الرصيد الحالي يبدأ بالرصيد الافتتاحي
          req.body.creditLimit || 0,
          'active',
          userId,
          req.body.branchId || null
        ]
      );
      
      const client = result.rows[0];
      
      // حفظ في الذاكرة أيضاً للتوافق
      storage.createClient({
        id: client.id,
        name: client.name,
        phone: client.phone,
        email: client.email,
        address: client.address,
        balance: client.balance,
        creditLimit: client.credit_limit,
        branchId: client.branch_id
      });
      
      console.log('✅ تم حفظ العميل في قاعدة البيانات:', client);
      res.status(201).json(client);
    } catch (error) {
      console.error("Error creating client:", error);
      res.status(500).json({ error: "Failed to create client" });
    }
  });

  app.put("/api/clients/:id", async (req, res) => {
    try {
      
      const userId = req.session.userId;
      const clientId = parseInt(req.params.id);
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // التحقق من أن العميل ينتمي للمستخدم
      const checkResult = await safeQuery(
        'SELECT id FROM clients WHERE id = $1 AND user_id = $2',
        [clientId, userId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: "Client not found or unauthorized" });
      }
      
      // تحديث العميل
      const openingBalance = req.body.openingBalance || req.body.opening_balance;
      const result = await safeQuery(
        `UPDATE clients SET 
          name = $1, phone = $2, email = $3, address = $4, 
          opening_balance = COALESCE($5, opening_balance),
          balance = $6, credit_limit = $7
         WHERE id = $8 AND user_id = $9
         RETURNING *`,
        [
          req.body.name,
          req.body.phone || null,
          req.body.email || null,
          req.body.address || null,
          openingBalance,
          req.body.balance || 0,
          req.body.creditLimit || 0,
          clientId,
          userId
        ]
      );
      
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating client:", error);
      res.status(500).json({ error: "Failed to update client" });
    }
  });

  app.delete("/api/clients/:id", async (req, res) => {
    try {
      
      const userId = req.session.userId;
      const clientId = parseInt(req.params.id);
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // حذف العميل فقط إذا كان ينتمي للمستخدم
      const result = await safeQuery(
        'DELETE FROM clients WHERE id = $1 AND user_id = $2 RETURNING id',
        [clientId, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Client not found or unauthorized" });
      }
      
      // حذف من الذاكرة أيضاً
      storage.deleteClient(clientId);
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting client:", error);
      res.status(500).json({ error: "Failed to delete client" });
    }
  });

  // مسارات الموردين - يدعم الدخول المباشر للفروع مع التحقق من كود الفرع
  app.get("/api/suppliers", async (req, res) => {
    try {
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      let userId = req.session.userId;
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع أولاً
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: "كود الفرع غير صحيح أو مفقود" });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      let query = `SELECT 
        id, name, phone, email, address, 
        opening_balance as "openingBalance",
        balance, 
        tax_number as "taxNumber", 
        credit_limit as "creditLimit",
        branch_id as "branchId"
      FROM suppliers WHERE user_id = $1`;
      
      const params: any[] = [userId];
      
      // إذا تم تحديد branchId، قم بفلترة الموردين للفرع فقط
      if (branchId) {
        query += ` AND branch_id = $2`;
        params.push(branchId);
      }
      
      query += ` ORDER BY id DESC`;
      
      const result = await safeQuery(query, params);
      console.log(`📦 جلب ${result.rows.length} مورد${branchId ? ` للفرع ${branchId}` : ' (جميع الفروع)'} للمستخدم ${userId}`);
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching suppliers:", error);
      res.status(500).json({ error: "Failed to fetch suppliers" });
    }
  });

  app.get("/api/suppliers/:id", async (req, res) => {
    try {
      
      const supplierId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const result = await safeQuery(
        'SELECT * FROM suppliers WHERE id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Supplier not found or unauthorized" });
      }
      
      const row = result.rows[0];
      const supplier = {
        id: row.id,
        name: row.name,
        phone: row.phone,
        email: row.email,
        address: row.address,
        openingBalance: row.opening_balance,
        balance: row.balance,
        taxNumber: row.tax_number,
        creditLimit: row.credit_limit,
        branchId: row.branch_id
      };
      
      res.json(supplier);
    } catch (error) {
      console.error("Error fetching supplier:", error);
      res.status(500).json({ error: "Failed to fetch supplier" });
    }
  });

  app.post("/api/suppliers", async (req, res) => {
    try {
      
      let userId = req.session.userId;
      
      // 🔥 دعم الدخول المباشر للفرع بدون جلسة
      if (!userId && req.body.branchId && req.body.branchCode) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(req.body.branchId, req.body.branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        }
      }
      
      if (!userId && req.body.branchId) {
        const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
        if (branchResult.rows.length > 0) {
          userId = branchResult.rows[0].user_id;
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const branchId = req.body.branchId ? parseInt(req.body.branchId) : null;
      const openingBalance = req.body.openingBalance || 0;
      
      // حفظ المورد في PostgreSQL مع user_id
      const result = await safeQuery(
        `INSERT INTO suppliers (name, phone, email, address, opening_balance, balance, tax_number, credit_limit, branch_id, user_id)
         VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8, $9)
         RETURNING id, name, phone, email, address, opening_balance as "openingBalance", balance, tax_number as "taxNumber", credit_limit as "creditLimit", branch_id as "branchId"`,
        [
          req.body.name,
          req.body.phone || null,
          req.body.email || null,
          req.body.address || null,
          openingBalance,
          req.body.taxNumber || null,
          req.body.creditLimit || '0',
          branchId,
          userId
        ]
      );
      
      const savedSupplier = result.rows[0];
      
      // حفظ في الذاكرة أيضاً للتوافق
      storage.createSupplier({
        id: savedSupplier.id,
        name: savedSupplier.name,
        phone: savedSupplier.phone,
        email: savedSupplier.email,
        address: savedSupplier.address,
        balance: savedSupplier.balance
      });
      
      console.log('✅ تم حفظ المورد في PostgreSQL:', savedSupplier);
      res.status(201).json(savedSupplier);
    } catch (error) {
      console.error("Error creating supplier:", error);
      res.status(500).json({ error: "Failed to create supplier" });
    }
  });

  app.put("/api/suppliers/:id", async (req, res) => {
    try {
      
      const supplierId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // التحقق من وجود المورد وأنه ينتمي للمستخدم
      const checkResult = await safeQuery(
        'SELECT id FROM suppliers WHERE id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: "Supplier not found or unauthorized" });
      }
      
      // تحديث بيانات المورد في PostgreSQL
      const result = await safeQuery(
        `UPDATE suppliers 
         SET name = $1, phone = $2, email = $3, address = $4, 
             tax_number = $5, credit_limit = $6, branch_id = $7, opening_balance = $8
         WHERE id = $9 AND user_id = $10
         RETURNING *`,
        [
          req.body.name,
          req.body.phone || null,
          req.body.email || null,
          req.body.address || null,
          req.body.taxNumber || null,
          req.body.creditLimit || '0',
          req.body.branchId || null,
          req.body.openingBalance || 0,
          supplierId,
          userId
        ]
      );
      
      const row = result.rows[0];
      const supplier = {
        id: row.id,
        name: row.name,
        phone: row.phone,
        email: row.email,
        address: row.address,
        openingBalance: row.opening_balance,
        balance: row.balance,
        taxNumber: row.tax_number,
        creditLimit: row.credit_limit,
        branchId: row.branch_id
      };
      
      console.log('✅ تم تحديث المورد في PostgreSQL:', supplier);
      res.json(supplier);
    } catch (error) {
      console.error("Error updating supplier:", error);
      res.status(500).json({ error: "Failed to update supplier" });
    }
  });

  app.patch("/api/suppliers/:id", async (req, res) => {
    try {
      
      const supplierId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // التحقق من وجود المورد وأنه ينتمي للمستخدم
      const checkResult = await safeQuery(
        'SELECT id FROM suppliers WHERE id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: "Supplier not found or unauthorized" });
      }
      
      // تحديث بيانات المورد في PostgreSQL
      const result = await safeQuery(
        `UPDATE suppliers 
         SET name = $1, phone = $2, email = $3, address = $4, opening_balance = $5
         WHERE id = $6 AND user_id = $7
         RETURNING *`,
        [
          req.body.name,
          req.body.phone,
          req.body.email || null,
          req.body.address || null,
          req.body.openingBalance || 0,
          supplierId,
          userId
        ]
      );
      
      console.log('✅ تم تحديث المورد في PostgreSQL:', result.rows[0]);
      res.json(result.rows[0]);
    } catch (error) {
      console.error("Error updating supplier:", error);
      res.status(500).json({ error: "Failed to update supplier" });
    }
  });

  app.delete("/api/suppliers/:id", async (req, res) => {
    try {
      
      const supplierId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // التحقق من وجود المورد وأنه ينتمي للمستخدم
      const checkResult = await safeQuery(
        'SELECT id, name FROM suppliers WHERE id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: "المورد غير موجود أو غير مصرح به" });
      }
      
      // التحقق من وجود مشتريات مرتبطة بالمورد
      const purchasesCheck = await safeQuery(
        'SELECT COUNT(*) as count FROM purchases WHERE supplier_id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      const purchasesCount = parseInt(purchasesCheck.rows[0].count);
      
      if (purchasesCount > 0) {
        return res.status(400).json({ 
          error: "لا يمكن حذف المورد",
          message: `هذا المورد له ${purchasesCount} فاتورة شراء مرتبطة. يجب حذف جميع الفواتير المرتبطة أولاً.`,
          hasPurchases: true,
          purchasesCount: purchasesCount
        });
      }
      
      // حذف المورد من PostgreSQL
      await safeQuery('DELETE FROM suppliers WHERE id = $1 AND user_id = $2', [supplierId, userId]);
      
      console.log('✅ تم حذف المورد من PostgreSQL:', checkResult.rows[0].name);
      res.json({ success: true, message: 'تم حذف المورد بنجاح' });
    } catch (error) {
      console.error("Error deleting supplier:", error);
      res.status(500).json({ error: "فشل في حذف المورد" });
    }
  });

  // كشف حساب المورد مع الرصيد الافتتاحي
  app.get("/api/supplier-transactions/:id", async (req, res) => {
    try {
      
      const supplierId = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // جلب بيانات المورد مع الرصيد الافتتاحي
      const supplierResult = await safeQuery(
        'SELECT id, name, opening_balance FROM suppliers WHERE id = $1 AND user_id = $2',
        [supplierId, userId]
      );
      
      if (supplierResult.rows.length === 0) {
        return res.status(404).json({ error: "المورد غير موجود" });
      }
      
      const supplier = supplierResult.rows[0];
      const openingBalance = Number(supplier.opening_balance) || 0;
      
      // جلب المشتريات
      const purchasesResult = await safeQuery(
        `SELECT id, TO_CHAR(purchase_date, 'YYYY-MM-DD') as date, invoice_number as reference, 
         'مشتريات' as description, total as debit, 0 as credit
         FROM purchases WHERE supplier_id = $1 AND user_id = $2
         ORDER BY purchase_date`,
        [supplierId, userId]
      );
      
      // جلب سندات الدفع
      const paymentsResult = await safeQuery(
        `SELECT id, TO_CHAR(payment_date, 'YYYY-MM-DD') as date, voucher_number as reference,
         'سند دفع' as description, 0 as debit, amount as credit
         FROM supplier_payment_vouchers WHERE supplier_id = $1
         ORDER BY payment_date`,
        [supplierId]
      );
      
      // بناء قائمة المعاملات مع الرصيد الافتتاحي
      const transactions = [];
      
      // إضافة الرصيد الافتتاحي كأول معاملة
      transactions.push({
        id: 0,
        date: '-',
        reference: '-',
        description: 'الرصيد الافتتاحي',
        debit: openingBalance > 0 ? openingBalance : 0,
        credit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        balance: openingBalance
      });
      
      // دمج وترتيب المعاملات حسب التاريخ
      const allTransactions = [
        ...purchasesResult.rows.map(p => ({ ...p, debit: Number(p.debit), credit: 0 })),
        ...paymentsResult.rows.map(p => ({ ...p, debit: 0, credit: Number(p.credit) }))
      ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      
      // حساب الرصيد التراكمي
      let runningBalance = openingBalance;
      for (const t of allTransactions) {
        runningBalance = runningBalance + t.debit - t.credit;
        transactions.push({
          ...t,
          balance: runningBalance
        });
      }
      
      res.json(transactions);
    } catch (error) {
      console.error("Error fetching supplier transactions:", error);
      res.status(500).json({ error: "فشل في جلب معاملات المورد" });
    }
  });

  // مسارات سندات الدفع للموردين - PostgreSQL
  app.get("/api/supplier-payment-vouchers", async (req, res) => {
    try {
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      
      let query = `
        SELECT spv.*, s.name as supplier_name
        FROM supplier_payment_vouchers spv
        LEFT JOIN suppliers s ON spv.supplier_id = s.id
      `;
      
      const params: any[] = [];
      
      if (branchId !== undefined) {
        query += ' WHERE spv.branch_id = $1';
        params.push(branchId);
      }
      
      query += ' ORDER BY spv.payment_date DESC, spv.id DESC';
      
      const result = await safeQuery(query, params);
      
      console.log(`✅ تم جلب ${result.rows.length} سندات صرف${branchId ? ` للفرع ${branchId}` : ''}`);
      res.json(result.rows);
    } catch (error) {
      console.error("Error fetching supplier payment vouchers:", error);
      res.status(500).json({ error: "Failed to fetch supplier payment vouchers" });
    }
  });

  app.post("/api/supplier-payment-vouchers", async (req, res) => {
    try {
      
      console.log('بيانات سند الصرف المستلمة:', req.body);
      
      // التحقق من وجود المورد في PostgreSQL
      const supplierResult = await safeQuery(
        'SELECT id, name, balance FROM suppliers WHERE id = $1',
        [req.body.supplierId]
      );
      
      if (supplierResult.rows.length === 0) {
        return res.status(404).json({ error: "المورد غير موجود" });
      }
      
      const supplier = supplierResult.rows[0];
      const voucherNumber = req.body.voucherNumber || `SPV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      
      // إنشاء سند الصرف في PostgreSQL
      const insertResult = await safeQuery(
        `INSERT INTO supplier_payment_vouchers 
         (supplier_id, voucher_number, amount, payment_method, payment_date, description, reference, status, notes, branch_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          req.body.supplierId,
          voucherNumber,
          req.body.amount,
          req.body.paymentMethod,
          req.body.paymentDate,
          req.body.description || null,
          req.body.reference || null,
          req.body.status || 'paid',
          req.body.notes || null,
          req.body.branchId || null
        ]
      );
      
      const newVoucher = insertResult.rows[0];
      
      // خصم المبلغ من رصيد المورد
      const newBalance = parseFloat(supplier.balance) - parseFloat(req.body.amount);
      await safeQuery(
        'UPDATE suppliers SET balance = $1 WHERE id = $2',
        [newBalance, req.body.supplierId]
      );
      
      console.log(`✅ تم إنشاء سند صرف للمورد ${supplier.name} بمبلغ ${req.body.amount} وخصم المبلغ من الرصيد`);
      res.status(201).json(newVoucher);
    } catch (error) {
      console.error("Error creating supplier payment voucher:", error);
      res.status(500).json({ error: "Failed to create supplier payment voucher" });
    }
  });

  app.put("/api/supplier-payment-vouchers/:id", async (req, res) => {
    try {
      
      const id = parseInt(req.params.id);
      
      // التحقق من وجود السند
      const checkResult = await safeQuery(
        'SELECT * FROM supplier_payment_vouchers WHERE id = $1',
        [id]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ error: "سند الصرف غير موجود" });
      }
      
      const oldVoucher = checkResult.rows[0];
      
      // إرجاع المبلغ القديم للمورد
      await safeQuery(
        'UPDATE suppliers SET balance = balance + $1 WHERE id = $2',
        [oldVoucher.amount, oldVoucher.supplier_id]
      );
      
      // تحديث السند
      const updateResult = await safeQuery(
        `UPDATE supplier_payment_vouchers 
         SET amount = $1, payment_method = $2, payment_date = $3, 
             description = $4, reference = $5, status = $6, notes = $7
         WHERE id = $8
         RETURNING *`,
        [
          req.body.amount,
          req.body.paymentMethod,
          req.body.paymentDate,
          req.body.description,
          req.body.reference,
          req.body.status,
          req.body.notes,
          id
        ]
      );
      
      // خصم المبلغ الجديد من المورد
      await safeQuery(
        'UPDATE suppliers SET balance = balance - $1 WHERE id = $2',
        [req.body.amount, oldVoucher.supplier_id]
      );
      
      console.log('✅ تم تحديث سند الصرف');
      res.json(updateResult.rows[0]);
    } catch (error) {
      console.error("Error updating supplier payment voucher:", error);
      res.status(500).json({ error: "Failed to update supplier payment voucher" });
    }
  });

  app.delete("/api/supplier-payment-vouchers/:id", async (req, res) => {
    try {
      
      const id = parseInt(req.params.id);
      
      // الحصول على بيانات السند قبل الحذف
      const voucherResult = await safeQuery(
        'SELECT * FROM supplier_payment_vouchers WHERE id = $1',
        [id]
      );
      
      if (voucherResult.rows.length === 0) {
        return res.status(404).json({ error: "سند الصرف غير موجود" });
      }
      
      const voucher = voucherResult.rows[0];
      
      // إرجاع المبلغ للمورد
      await safeQuery(
        'UPDATE suppliers SET balance = balance + $1 WHERE id = $2',
        [voucher.amount, voucher.supplier_id]
      );
      
      // حذف السند
      await safeQuery('DELETE FROM supplier_payment_vouchers WHERE id = $1', [id]);
      
      console.log('✅ تم حذف سند الصرف وإرجاع المبلغ للمورد');
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting supplier payment voucher:", error);
      res.status(500).json({ error: "Failed to delete supplier payment voucher" });
    }
  });

  // مسارات الموظفين - النظام الرئيسي فقط (بدون branchId)
  app.get("/api/employees", (req, res) => {
    const allEmployees = storage.getAllEmployees();
    // فلترة الموظفين: فقط الموظفين بدون branchId (النظام الرئيسي)
    const mainSystemEmployees = allEmployees.filter((emp: any) => !emp.branchId);
    res.json(mainSystemEmployees);
  });

  app.post("/api/employees", async (req, res) => {
    try {
      // التأكد من عدم إضافة branchId للنظام الرئيسي
      const employeeData = { ...req.body };
      delete employeeData.branchId;
      
      const employee = storage.createEmployee(employeeData);
      res.status(201).json(employee);
    } catch (error) {
      console.error("Error creating employee:", error);
      res.status(500).json({ error: "Failed to create employee" });
    }
  });

  app.put("/api/employees/:id", async (req, res) => {
    try {
      const employeeId = parseInt(req.params.id);
      console.log('🔄 تحديث الموظف رقم:', employeeId);
      console.log('📝 البيانات الجديدة:', req.body);
      
      const employee = storage.updateEmployee(employeeId, req.body);
      if (!employee) {
        console.log('❌ الموظف غير موجود:', employeeId);
        return res.status(404).json({ error: "Employee not found" });
      }
      
      console.log('✅ تم تحديث الموظف بنجاح:', employee);
      res.json(employee);
    } catch (error) {
      console.error("❌ خطأ في تحديث الموظف:", error);
      res.status(500).json({ error: "Failed to update employee" });
    }
  });

  app.delete("/api/employees/:id", async (req, res) => {
    try {
      const success = storage.deleteEmployee(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Employee not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting employee:", error);
      res.status(500).json({ error: "Failed to delete employee" });
    }
  });

  // مسارات الخصومات المتقدمة - يحفظ في قاعدة البيانات
  app.get("/api/deductions", async (req, res) => {
    try {
      const deductions = await dbStorage.getAllDeductions();
      res.json(deductions);
    } catch (error) {
      console.error("Error fetching deductions:", error);
      res.status(500).json({ error: "Failed to fetch deductions" });
    }
  });

  // إضافة خصم متقدم جديد 
  app.post("/api/advanced-deductions", async (req, res) => {
    try {
      const { employeeId, amount, type, description, date } = req.body;
      const deductionAmount = parseFloat(amount);
      const empId = parseInt(employeeId);
      
      console.log(`🔥 خصم ${type}: ${deductionAmount} ريال للموظف ${empId}`);
      
      // التحقق من وجود الموظف
      const employee = storage.getEmployee(empId);
      if (!employee) {
        return res.status(404).json({ error: "الموظف غير موجود" });
      }
      
      const currentSalary = parseFloat(employee.salary) || 0;
      let message = "";
      
      if (type === 'salary') {
        // خصم من الراتب
        if (deductionAmount > currentSalary) {
          return res.status(400).json({ 
            error: `لا يمكن خصم ${deductionAmount} ريال - راتب الموظف ${currentSalary} ريال فقط` 
          });
        }
        
        const newSalary = currentSalary - deductionAmount;
        storage.updateEmployee(empId, { salary: newSalary.toString() });
        message = `تم خصم ${deductionAmount} ريال من راتب ${employee.name}. الراتب الجديد: ${newSalary} ريال`;
        
      } else if (type === 'debt') {
        // خصم من الدين  
        const allDebts = storage.getAllDebts();
        const employeeDebts = allDebts.filter((debt: any) => 
          debt.debtorId === empId && debt.debtorType === 'employee'
        );
        
        let totalDebt = 0;
        employeeDebts.forEach((debt: any) => {
          if (debt.debtItems && Array.isArray(debt.debtItems)) {
            debt.debtItems.forEach((item: any) => {
              totalDebt += parseFloat(item.amount) || 0;
            });
          }
        });
        
        if (totalDebt === 0) {
          return res.status(400).json({ error: "لا توجد ديون للموظف" });
        }
        
        if (deductionAmount > totalDebt) {
          return res.status(400).json({ 
            error: `لا يمكن خصم ${deductionAmount} ريال - مجموع الديون ${totalDebt} ريال فقط` 
          });
        }
        
        // خصم من أول دين متاح
        let remainingDeduction = deductionAmount;
        for (const debt of employeeDebts) {
          if (remainingDeduction <= 0) break;
          
          if (debt.debtItems && Array.isArray(debt.debtItems)) {
            for (const item of debt.debtItems) {
              if (remainingDeduction <= 0) break;
              
              const itemAmount = parseFloat(item.amount) || 0;
              if (itemAmount > 0) {
                const deductFromItem = Math.min(remainingDeduction, itemAmount);
                item.amount = (itemAmount - deductFromItem).toString();
                remainingDeduction -= deductFromItem;
              }
            }
            storage.updateDebt(debt.id, debt);
          }
        }
        
        message = `تم خصم ${deductionAmount} ريال من ديون ${employee.name}`;
        
      } else if (type === 'salary_to_debt') {
        // تحويل من الراتب للدين
        if (deductionAmount > currentSalary) {
          return res.status(400).json({ 
            error: `لا يمكن تحويل ${deductionAmount} ريال - راتب الموظف ${currentSalary} ريال فقط` 
          });
        }
        
        // خصم من الراتب
        const newSalary = currentSalary - deductionAmount;
        storage.updateEmployee(empId, { salary: newSalary.toString() });
        
        // إضافة دين جديد
        storage.createDebt({
          debtorId: empId,
          debtorType: 'employee',
          description: `تحويل من الراتب - ${description}`,
          debtItems: [{
            reason: description,
            amount: deductionAmount.toString(),
            dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
          }]
        });
        
        message = `تم تحويل ${deductionAmount} ريال من راتب ${employee.name} إلى دين. الراتب الجديد: ${newSalary} ريال`;
      }
      
      // إنشاء سجل الخصم في قاعدة البيانات
      const deduction = await dbStorage.createDeduction({
        employeeId: empId,
        amount: deductionAmount.toString(),
        type,
        description,
        date: new Date(date || Date.now())
      });
      
      console.log(`✅ ${message}`);
      
      res.status(201).json({
        success: true,
        deduction,
        message
      });
      
    } catch (error) {
      console.error("❌ خطأ في الخصم:", error);
      res.status(500).json({ error: "Failed to create deduction" });
    }
  });

  app.post("/api/deductions", async (req, res) => {
    try {
      console.log('🔥 بيانات الخصم المستلمة:', req.body);
      
      const { employeeId, amount, type, source, description, date } = req.body;
      const deductionAmount = parseFloat(amount);
      const empId = parseInt(employeeId);
      
      // 1. التحقق من وجود الموظف وحصل على راتبه
      const employee = storage.getEmployee(empId);
      if (!employee) {
        return res.status(404).json({ error: "الموظف غير موجود" });
      }
      
      const currentSalary = parseFloat(employee.salary);
      console.log(`💰 راتب الموظف الحالي: ${currentSalary} ريال`);
      
      // 2. التحقق من أن الخصم لا يتجاوز الراتب
      if (deductionAmount > currentSalary) {
        return res.status(400).json({ 
          error: `لا يمكن خصم ${deductionAmount} ريال - راتب الموظف ${currentSalary} ريال فقط` 
        });
      }
      
      // 3. إنشاء الخصم (يتم الخصم التلقائي من الراتب في createDeduction) - يحفظ في قاعدة البيانات
      const deduction = await dbStorage.createDeduction({
        employeeId: empId,
        amount: deductionAmount.toString(),
        type,
        description: description + ` (خصم من راتب ${currentSalary} ريال)`,
        date: new Date(date || Date.now())
      });
      
      console.log('✅ تم إنشاء الخصم:', deduction);
      
      let salaryUpdate = null;
      let debtUpdates: any[] = [];
      let message = "";
      
      if (source === "debt") {
        // خصم من الديون
        const employeeDebts = storage.getEmployeeDebts(empId);
        console.log(`🔍 ديون الموظف ${empId}:`, employeeDebts);
        
        const activeDebts = employeeDebts.filter(debt => parseFloat(debt.remainingAmount) > 0);
        console.log(`💰 الديون النشطة:`, activeDebts);
        
        if (activeDebts.length === 0) {
          console.log(`⚠️ لا توجد ديون نشطة للموظف ${empId}`);
          return res.status(400).json({ 
            success: false, 
            error: "لا توجد ديون نشطة للموظف للخصم منها" 
          });
        }
        
        let remainingAmount = deductionAmount;
        for (const debt of activeDebts) {
          if (remainingAmount <= 0) break;
          
          const debtBalance = parseFloat(debt.remainingAmount);
          const paymentAmount = Math.min(remainingAmount, debtBalance);
          const newBalance = debtBalance - paymentAmount;
          
          // تحديث الدين
          storage.updateEmployeeDebt(debt.id, {
            ...debt,
            remainingAmount: newBalance.toString(),
            status: newBalance === 0 ? "paid" : "active"
          });
          
          debtUpdates.push({
            debtId: debt.id,
            debtDescription: debt.description,
            originalAmount: parseFloat(debt.amount),
            paidAmount: paymentAmount,
            newBalance,
            status: newBalance === 0 ? "paid" : "active"
          });
          
          remainingAmount -= paymentAmount;
        }
        
        message = `تم خصم ${deductionAmount} ريال من ديون الموظف`;
        salaryUpdate = {
          employeeName: employee.name,
          previousSalary: currentSalary,
          deductedAmount: 0,
          newSalary: currentSalary
        };
        
      } else {
        // خصم من الراتب (السلوك الافتراضي)
        const updatedEmployee = storage.getEmployee(empId);
        const newSalary = parseFloat(updatedEmployee?.salary || "0");
        
        salaryUpdate = {
          employeeName: employee.name,
          previousSalary: currentSalary,
          deductedAmount: deductionAmount,
          newSalary
        };
        
        message = `تم خصم ${deductionAmount} ريال من الراتب`;
      }
      
      console.log(`💸 ${message}`);
      
      // 5. حفظ نتائج العملية للاطلاع عليها لاحقاً
      const operationResult = storage.saveOperationResult({
        operationType: source === "debt" ? "debt_payment" : "salary_deduction",
        operationId: deduction.id,
        employeeId: empId,
        employeeName: employee.name,
        summary: {
          salaryUpdate,
          debtUpdates,
          totalDeducted: deductionAmount,
          totalDebtsPaid: debtUpdates.reduce((sum, debt) => sum + debt.paidAmount, 0),
          debtsUpdated: debtUpdates.length,
          message,
          timestamp: new Date().toISOString()
        },
        totalAmount: deductionAmount.toString()
      });
      
      // 6. إرجاع النتائج الكاملة
      res.status(201).json({
        success: true,
        deduction,
        salaryUpdate,
        debtUpdates,
        operationResult, // إضافة معرف النتيجة المحفوظة
        summary: {
          totalDeducted: deductionAmount,
          totalDebtsPaid: debtUpdates.reduce((sum, debt) => sum + debt.paidAmount, 0),
          debtsUpdated: debtUpdates.length,
          message
        }
      });
      
    } catch (error) {
      console.error("❌ خطأ في إنشاء الخصم:", error);
      res.status(500).json({ error: "فشل في إنشاء الخصم", details: error.message });
    }
  });

  app.put("/api/deductions/:id", async (req, res) => {
    try {
      const deduction = await dbStorage.updateDeduction(parseInt(req.params.id), req.body);
      if (!deduction) {
        return res.status(404).json({ error: "Deduction not found" });
      }
      res.json(deduction);
    } catch (error) {
      console.error("Error updating deduction:", error);
      res.status(500).json({ error: "Failed to update deduction" });
    }
  });

  app.delete("/api/deductions/:id", async (req, res) => {
    try {
      const success = await dbStorage.deleteDeduction(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Deduction not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting deduction:", error);
      res.status(500).json({ error: "Failed to delete deduction" });
    }
  });

  // API routes لنتائج العمليات
  app.get("/api/operation-results", (req, res) => {
    const results = storage.getOperationResults();
    res.json(results);
  });

  app.get("/api/operation-results/employee/:employeeId", (req, res) => {
    const employeeId = parseInt(req.params.employeeId);
    const results = storage.getOperationResultsByEmployee(employeeId);
    res.json(results);
  });

  app.get("/api/operation-results/:id", (req, res) => {
    const result = storage.getOperationResult(parseInt(req.params.id));
    if (!result) {
      return res.status(404).json({ error: "نتيجة العملية غير موجودة" });
    }
    res.json(result);
  });

  // مسارات البدلات
  app.get("/api/allowances", (req, res) => {
    const allowances = storage.getAllAllowances();
    res.json(allowances);
  });

  app.post("/api/allowances", async (req, res) => {
    try {
      const allowance = storage.createAllowance(req.body);
      res.status(201).json(allowance);
    } catch (error) {
      console.error("Error creating allowance:", error);
      res.status(500).json({ error: "Failed to create allowance" });
    }
  });

  app.put("/api/allowances/:id", async (req, res) => {
    try {
      const allowance = storage.updateAllowance(parseInt(req.params.id), req.body);
      if (!allowance) {
        return res.status(404).json({ error: "Allowance not found" });
      }
      res.json(allowance);
    } catch (error) {
      console.error("Error updating allowance:", error);
      res.status(500).json({ error: "Failed to update allowance" });
    }
  });

  app.delete("/api/allowances/:id", async (req, res) => {
    try {
      const success = storage.deleteAllowance(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Allowance not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting allowance:", error);
      res.status(500).json({ error: "Failed to delete allowance" });
    }
  });

  // مسارات الرواتب - النظام الرئيسي فقط (موظفين بدون branchId) - يحفظ في قاعدة البيانات
  app.get("/api/salaries", async (req, res) => {
    try {
      const allSalaries = await dbStorage.getAllSalaries();
      const employees = await dbStorage.getAllEmployees();
      
      // فلترة الرواتب للموظفين في النظام الرئيسي فقط
      const mainSystemEmployees = employees.filter((emp: any) => !emp.branchId);
      const mainSystemEmployeeIds = mainSystemEmployees.map(emp => emp.id);
      
      const mainSystemSalaries = allSalaries.filter((salary: any) => 
        mainSystemEmployeeIds.includes(salary.employeeId)
      );
      
      res.json(mainSystemSalaries);
    } catch (error) {
      console.error("Error fetching salaries:", error);
      res.status(500).json({ error: "Failed to fetch salaries" });
    }
  });

  app.post("/api/salaries", async (req, res) => {
    try {
      console.log("بيانات الراتب المُرسلة:", req.body);
      const salary = await dbStorage.createSalary(req.body);
      console.log("✅ الراتب المُنشأ في قاعدة البيانات:", salary);
      res.status(201).json(salary);
    } catch (error) {
      console.error("Error creating salary:", error);
      res.status(500).json({ error: "Failed to create salary" });
    }
  });

  app.put("/api/salaries/:id", async (req, res) => {
    try {
      const salary = await dbStorage.updateSalary(parseInt(req.params.id), req.body);
      if (!salary) {
        return res.status(404).json({ error: "Salary not found" });
      }
      res.json(salary);
    } catch (error) {
      console.error("Error updating salary:", error);
      res.status(500).json({ error: "Failed to update salary" });
    }
  });

  app.delete("/api/salaries/:id", async (req, res) => {
    try {
      const success = await dbStorage.deleteSalary(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Salary not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting salary:", error);
      res.status(500).json({ error: "Failed to delete salary" });
    }
  });

  // API routes للديون العامة
  app.get("/api/debts", (req, res) => {
    try {
      const debts = storage.getAllDebts();
      res.json(debts);
    } catch (error) {
      console.error("Error fetching debts:", error);
      res.status(500).json({ error: "Failed to fetch debts" });
    }
  });

  app.post("/api/debts", async (req, res) => {
    try {
      console.log("Creating debt with data:", req.body);
      const { debtorId, debtorType, debtType, debtItems, notes, totalAmount } = req.body;
      
      // التحقق من وجود الموظف
      const employee = storage.getEmployee(debtorId);
      if (!employee) {
        return res.status(404).json({ error: "Employee not found" });
      }

      const debtData = {
        debtorType: debtorType || 'employee',
        debtorId: debtorId,
        debtorName: employee.name,
        debtType: debtType,
        debtItems: debtItems || [],
        notes: notes || '',
        status: 'active' as const,
        currency: 'SAR'
      };

      const debt = storage.createDebt(debtData);
      res.json(debt);
      
    } catch (error) {
      console.error("Error creating debt:", error);
      res.status(500).json({ error: "Failed to create debt" });
    }
  });

  app.delete("/api/debts/:id", async (req, res) => {
    try {
      const success = storage.deleteDebt(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Debt not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting debt:", error);
      res.status(500).json({ error: "Failed to delete debt" });
    }
  });

  // مسارات ديون الموظفين - النظام الرئيسي فقط (بدون branchId)
  app.get("/api/employee-debts", (req, res) => {
    try {
      const debts = storage.getAllDebts();
      const employees = storage.getAllEmployees();
      
      // فلترة الديون للموظفين فقط (النظام الرئيسي)
      const mainSystemEmployees = employees.filter((emp: any) => !emp.branchId);
      const mainSystemEmployeeIds = mainSystemEmployees.map(emp => emp.id);
      
      const employeeDebts = debts.filter(debt => 
        debt.debtorType === 'employee' && mainSystemEmployeeIds.includes(debt.debtorId)
      );
      
      // ربط بيانات الموظفين مع الديون
      const debtsWithEmployeeNames = employeeDebts.map(debt => {
        const employee = employees.find(emp => emp.id === debt.debtorId);
        return {
          ...debt,
          employeeName: employee ? employee.name : 'موظف غير معروف'
        };
      });
      
      console.log(`Found ${employeeDebts.length} employee debts out of ${debts.length} total debts`);
      res.json(debtsWithEmployeeNames);
    } catch (error) {
      console.error("Error fetching employee debts:", error);
      res.status(500).json({ error: "Failed to fetch employee debts" });
    }
  });

  app.post("/api/employee-debts", async (req, res) => {
    try {
      console.log("Request body:", req.body);
      const { debtorId, employeeId, type, amount, debtItems, description, dueDate, notes, installments, monthlyDeduction, remainingAmount, status } = req.body;
      
      // استخدم debtorId أو employeeId أيهما متوفر
      const empId = debtorId || employeeId;
      console.log("Looking for employee with ID:", empId);
      const allEmployees = storage.getAllEmployees();
      console.log("All employees:", allEmployees.map(emp => ({ id: emp.id, name: emp.name })));
      
      const employee = storage.getEmployee(empId);
      console.log("Found employee:", employee);
      
      if (!employee) {
        return res.status(404).json({ error: "Employee not found" });
      }

      const debtData = {
        debtorType: 'employee' as const,
        debtorId: empId,
        debtorName: employee.name,
        type: type || 'قرض',
        amount: amount,
        remainingAmount: remainingAmount || amount,
        debtItems: debtItems || [],
        description: description,
        dueDate: dueDate ? new Date(dueDate) : new Date(),
        status: status || 'active' as const,
        notes: notes || '',
        installments: installments || 1,
        monthlyDeduction: monthlyDeduction || '0',
        currency: 'SAR'
      };

      const debt = storage.createDebt(debtData);
      
      // إضافة اسم الموظف للاستجابة
      const debtWithEmployeeName = {
        ...debt,
        employeeName: employee.name
      };
      
      res.status(201).json(debtWithEmployeeName);
    } catch (error) {
      console.error("Error creating employee debt:", error);
      res.status(500).json({ error: "Failed to create employee debt" });
    }
  });

  app.put("/api/employee-debts/:id", async (req, res) => {
    try {
      const debtId = parseInt(req.params.id);
      const updateData = req.body;
      
      if (updateData.employeeId) {
        const employee = storage.getEmployee(updateData.employeeId);
        if (!employee) {
          return res.status(404).json({ error: "Employee not found" });
        }
        updateData.debtorId = updateData.employeeId;
        updateData.debtorName = employee.name;
      }

      const debt = storage.updateDebt(debtId, updateData);
      if (!debt) {
        return res.status(404).json({ error: "Debt not found" });
      }

      // إضافة اسم الموظف للاستجابة
      const employee = storage.getEmployee(debt.debtorId);
      const debtWithEmployeeName = {
        ...debt,
        employeeName: employee ? employee.name : 'موظف غير معروف'
      };
      
      res.json(debtWithEmployeeName);
    } catch (error) {
      console.error("Error updating employee debt:", error);
      res.status(500).json({ error: "Failed to update employee debt" });
    }
  });

  app.delete("/api/employee-debts/:id", async (req, res) => {
    try {
      const success = storage.deleteDebt(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Debt not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting employee debt:", error);
      res.status(500).json({ error: "Failed to delete employee debt" });
    }
  });

  // مسارات مدفوعات الديون
  app.get("/api/debt-payments", (req, res) => {
    try {
      const debtPayments = storage.getAllDebtPayments();
      res.json(debtPayments);
    } catch (error) {
      console.error("Error fetching debt payments:", error);
      res.status(500).json({ error: "Failed to fetch debt payments" });
    }
  });

  app.get("/api/debt-payments/:employeeId", (req, res) => {
    try {
      const employeeId = parseInt(req.params.employeeId);
      const debtPayments = storage.getDebtPaymentsByEmployee(employeeId);
      res.json(debtPayments);
    } catch (error) {
      console.error("Error fetching debt payments:", error);
      res.status(500).json({ error: "Failed to fetch debt payments" });
    }
  });

  // Employee Deductions API Routes
  app.get("/api/employee-deductions", (req, res) => {
    try {
      const deductions = storage.getAllEmployeeDeductions();
      res.json(deductions);
    } catch (error) {
      console.error("Error fetching employee deductions:", error);
      res.status(500).json({ error: "Failed to fetch employee deductions" });
    }
  });

  app.get("/api/employee-deductions/:id", (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const deduction = storage.getEmployeeDeduction(id);
      if (!deduction) {
        return res.status(404).json({ error: "Employee deduction not found" });
      }
      res.json(deduction);
    } catch (error) {
      console.error("Error fetching employee deduction:", error);
      res.status(500).json({ error: "Failed to fetch employee deduction" });
    }
  });

  app.post("/api/employee-deductions", (req, res) => {
    try {
      const deduction = storage.createEmployeeDeduction(req.body);
      res.status(201).json(deduction);
    } catch (error) {
      console.error("Error creating employee deduction:", error);
      res.status(500).json({ error: "Failed to create employee deduction" });
    }
  });

  app.put("/api/employee-deductions/:id", (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const deduction = storage.updateEmployeeDeduction(id, req.body);
      if (!deduction) {
        return res.status(404).json({ error: "Employee deduction not found" });
      }
      res.json(deduction);
    } catch (error) {
      console.error("Error updating employee deduction:", error);
      res.status(500).json({ error: "Failed to update employee deduction" });
    }
  });

  app.delete("/api/employee-deductions/:id", (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = storage.deleteEmployeeDeduction(id);
      if (!success) {
        return res.status(404).json({ error: "Employee deduction not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting employee deduction:", error);
      res.status(500).json({ error: "Failed to delete employee deduction" });
    }
  });

  app.post("/api/debt-payments", async (req, res) => {
    try {
      const { employeeId, debtId, amount, paymentDate, notes } = req.body;
      
      const employee = storage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ error: "Employee not found" });
      }

      const debtPayment = storage.createDebtPayment({
        employeeId,
        debtId,
        amount,
        paymentDate,
        notes
      });
      
      res.status(201).json(debtPayment);
    } catch (error) {
      console.error("Error creating debt payment:", error);
      res.status(500).json({ error: "Failed to create debt payment" });
    }
  });



  // مسارات الإجازات
  app.get("/api/holidays", (req, res) => {
    const holidays = storage.getAllHolidays();
    res.json(holidays);
  });

  app.post("/api/holidays", async (req, res) => {
    try {
      const holiday = storage.createHoliday(req.body);
      res.status(201).json(holiday);
    } catch (error) {
      console.error("Error creating holiday:", error);
      res.status(500).json({ error: "Failed to create holiday" });
    }
  });

  app.put("/api/holidays/:id", async (req, res) => {
    try {
      const holiday = storage.updateHoliday(parseInt(req.params.id), req.body);
      if (!holiday) {
        return res.status(404).json({ error: "Holiday not found" });
      }
      res.json(holiday);
    } catch (error) {
      console.error("Error updating holiday:", error);
      res.status(500).json({ error: "Failed to update holiday" });
    }
  });

  app.delete("/api/holidays/:id", async (req, res) => {
    try {
      const success = storage.deleteHoliday(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Holiday not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting holiday:", error);
      res.status(500).json({ error: "Failed to delete holiday" });
    }
  });

  // إحصائيات لوحة التحكم
  app.get("/api/dashboard/stats", (req, res) => {
    try {
      const employees = storage.getAllEmployees();
      const deductions = storage.getAllDeductions();
      const allowances = storage.getAllAllowances();
      const salaries = storage.getAllSalaries();
      const products = storage.getAllProducts();
      const sales = storage.getAllSales();
      const purchases = storage.getAllPurchases();
      const clients = storage.getAllClients();
      const suppliers = storage.getAllSuppliers();
      const dailyExpenses = storage.getAllDailyExpenses();

      const totalSalesAmount = sales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      const totalPurchasesAmount = purchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      const totalDeductions = deductions.reduce((sum, deduction) => sum + parseFloat(deduction.amount || '0'), 0);
      const totalAllowances = allowances.reduce((sum, allowance) => sum + parseFloat(allowance.amount || '0'), 0);
      const totalSalaries = salaries.reduce((sum, salary) => sum + parseFloat(salary.netSalary || '0'), 0);
      const totalDailyExpenses = dailyExpenses.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0);

      res.json({
        totalEmployees: employees.length,
        totalDeductionsCount: deductions.length,
        totalAllowancesCount: allowances.length,
        totalSalaries: salaries.length,
        totalProducts: products.length,
        totalSales: sales.length,
        totalPurchases: purchases.length,
        totalClients: clients.length,
        totalSuppliers: suppliers.length,
        totalDailyExpenses: dailyExpenses.length,
        totalSalesAmount,
        totalPurchasesAmount,
        totalDeductions: totalDeductions,
        totalAllowances: totalAllowances,
        totalSalariesAmount: totalSalaries,
        totalDailyExpensesAmount: totalDailyExpenses,
        recentTransactions: mockRecentTransactions
      });
    } catch (error) {
      console.error("Error in dashboard stats:", error);
      res.json({
        totalEmployees: 0,
        totalDeductionsCount: 0,
        totalAllowancesCount: 0,
        totalSalaries: 0,
        totalProducts: 0,
        totalSales: 0,
        totalPurchases: 0,
        totalClients: 0,
        totalSuppliers: 0,
        totalDailyExpenses: 0,
        totalSalesAmount: 0,
        totalPurchasesAmount: 0,
        totalDeductions: 0,
        totalAllowances: 0,
        totalSalariesAmount: 0,
        totalDailyExpensesAmount: 0,
        recentTransactions: []
      });
    }
  });

  // تقارير الفروع الشاملة
  app.get("/api/dashboard/branch-summary", async (req, res) => {
    try {
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const dateFilter = req.query.dateFilter as string || 'month';
      
      // حساب نطاق التاريخ حسب الفلتر
      const now = new Date();
      let startDate: Date;
      
      switch (dateFilter) {
        case 'today':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
          break;
        case 'week':
          startDate = new Date(now);
          startDate.setDate(now.getDate() - 7);
          break;
        case 'month':
          startDate = new Date(now);
          startDate.setDate(now.getDate() - 30);
          break;
        case 'all':
        default:
          startDate = new Date(2000, 0, 1); // تاريخ بعيد جداً لجلب كل البيانات
          break;
      }
      
      const allBranches = await safeQuery('SELECT * FROM branches WHERE user_id = $1 ORDER BY id', [userId]);
      const branches = allBranches.rows;
      
      if (branches.length === 0) {
        return res.json({ branches: [], bestBranch: null, recentBranches: [], totals: { totalSales: 0, totalPurchases: 0, totalExpenses: 0, totalInventoryValue: 0, totalNetProfit: 0, totalBranches: 0, totalProducts: 0, totalClients: 0, totalSuppliers: 0 } });
      }
      
      const branchIds = branches.map((b: any) => b.id);
      
      const [salesAgg, purchasesAgg, expensesAgg, productsAgg, suppliersAgg] = await Promise.all([
        pool.query(
          `SELECT branch_id, COALESCE(SUM(CAST(total AS DECIMAL)), 0) as total FROM sales WHERE branch_id = ANY($1) AND date >= $2 GROUP BY branch_id`,
          [branchIds, startDate]
        ),
        pool.query(
          `SELECT branch_id, COALESCE(SUM(CAST(total AS DECIMAL)), 0) as total FROM purchases WHERE branch_id = ANY($1) AND date >= $2 GROUP BY branch_id`,
          [branchIds, startDate]
        ),
        pool.query(
          `SELECT branch_id, COALESCE(SUM(amount), 0) as total FROM daily_expenses WHERE branch_id = ANY($1) AND date >= $2 GROUP BY branch_id`,
          [branchIds, startDate]
        ).catch(() => ({ rows: [] })),
        pool.query(
          `SELECT branch_id, COUNT(*) as count FROM products WHERE branch_id = ANY($1) GROUP BY branch_id`,
          [branchIds]
        ),
        pool.query(
          `SELECT branch_id, COUNT(*) as count FROM suppliers WHERE branch_id = ANY($1) GROUP BY branch_id`,
          [branchIds]
        ),
      ]);
      
      const salesMap = Object.fromEntries(salesAgg.rows.map((r: any) => [r.branch_id, parseFloat(r.total)]));
      const purchasesMap = Object.fromEntries(purchasesAgg.rows.map((r: any) => [r.branch_id, parseFloat(r.total)]));
      const expensesMap = Object.fromEntries(expensesAgg.rows.map((r: any) => [r.branch_id, parseFloat(r.total)]));
      const productsMap = Object.fromEntries(productsAgg.rows.map((r: any) => [r.branch_id, parseInt(r.count)]));
      const suppliersMap = Object.fromEntries(suppliersAgg.rows.map((r: any) => [r.branch_id, parseInt(r.count)]));
      
      const branchSummaries = branches.map((branch: any) => {
        const totalSales = salesMap[branch.id] || 0;
        const totalPurchases = purchasesMap[branch.id] || 0;
        const totalExpenses = expensesMap[branch.id] || 0;
        const productsCount = productsMap[branch.id] || 0;
        const suppliersCount = suppliersMap[branch.id] || 0;
        const netProfit = totalSales - totalPurchases - totalExpenses;
        const profitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
        
        return {
          branchId: branch.id,
          branchName: branch.name,
          branchCode: branch.code || branch.id.toString().padStart(3, '0'),
          branchManager: branch.manager || 'غير محدد',
          totalSales,
          totalPurchases,
          totalExpenses,
          netProfit,
          profitMargin,
          productsCount,
          clientsCount: 0,
          suppliersCount,
          inventoryValue: 0,
          createdAt: branch.created_at || new Date()
        };
      });
      
      // عرض جميع الفروع (بدون فلترة)
      const allBranchesData = branchSummaries;
      
      // حساب أفضل فرع من حيث الأرباح
      const bestBranch = allBranchesData.reduce((best: any, current: any) => {
        if (!best || current.netProfit > best.netProfit) {
          return current;
        }
        return best;
      }, null);
      
      // الفروع الأحدث (آخر 5 فروع مضافة)
      const recentBranches = [...allBranchesData]
        .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5);
      
      // حساب إجمالي العملاء (مرة واحدة فقط)
      const totalClientsQuery = await safeQuery('SELECT COUNT(*) as count FROM clients');
      const totalClients = parseInt(totalClientsQuery.rows[0]?.count || '0');
      
      // إجماليات عامة
      const totals = allBranchesData.reduce((acc: any, branch: any) => ({
        totalSales: acc.totalSales + branch.totalSales,
        totalPurchases: acc.totalPurchases + branch.totalPurchases,
        totalExpenses: acc.totalExpenses + branch.totalExpenses,
        totalInventoryValue: acc.totalInventoryValue + branch.inventoryValue,
        totalNetProfit: acc.totalNetProfit + branch.netProfit,
        totalBranches: acc.totalBranches + 1,
        totalProducts: acc.totalProducts + branch.productsCount,
        totalClients: totalClients, // نستخدم العدد الإجمالي مرة واحدة
        totalSuppliers: acc.totalSuppliers + branch.suppliersCount
      }), {
        totalSales: 0,
        totalPurchases: 0,
        totalExpenses: 0,
        totalInventoryValue: 0,
        totalNetProfit: 0,
        totalBranches: 0,
        totalProducts: 0,
        totalClients: totalClients,
        totalSuppliers: 0
      });
      
      res.json({
        branches: allBranchesData,
        bestBranch,
        recentBranches,
        totals
      });
    } catch (error) {
      console.error("خطأ في تقارير الفروع:", error);
      res.status(500).json({ 
        error: "فشل في جلب تقارير الفروع",
        branches: [],
        bestBranch: null,
        recentBranches: [],
        totals: {
          totalSales: 0,
          totalPurchases: 0,
          totalExpenses: 0,
          totalInventoryValue: 0,
          totalNetProfit: 0,
          totalBranches: 0,
          totalProducts: 0,
          totalClients: 0,
          totalSuppliers: 0
        }
      });
    }
  });

  // مسارات عروض الأسعار
  app.get("/api/quotes", (req, res) => {
    try {
      const quotes = storage.getAllQuotes();
      res.json(quotes);
    } catch (error) {
      console.error("Error fetching quotes:", error);
      res.status(500).json({ error: "Failed to fetch quotes" });
    }
  });

  app.post("/api/quotes", async (req, res) => {
    try {
      console.log('بيانات عرض السعر المستلمة:', req.body);
      
      // التحقق من البيانات المطلوبة
      if (!req.body.clientId || !req.body.items || req.body.items.length === 0) {
        return res.status(400).json({ error: 'يجب تحديد العميل وإضافة عناصر للعرض' });
      }

      // إنشاء عرض السعر
      const quote = storage.createQuote({
        ...req.body,
        quoteNumber: `QT-${Date.now()}`,
        date: new Date().toISOString(),
        status: 'pending'
      });
      
      console.log('تم إنشاء عرض السعر:', quote);
      res.status(201).json(quote);
    } catch (error) {
      console.error("Error creating quote:", error);
      res.status(500).json({ error: "فشل في حفظ عرض السعر" });
    }
  });

  app.put("/api/quotes/:id", async (req, res) => {
    try {
      const quote = storage.updateQuote(parseInt(req.params.id), req.body);
      if (!quote) {
        return res.status(404).json({ error: "Quote not found" });
      }
      res.json(quote);
    } catch (error) {
      console.error("Error updating quote:", error);
      res.status(500).json({ error: "Failed to update quote" });
    }
  });

  app.delete("/api/quotes/:id", async (req, res) => {
    try {
      const success = storage.deleteQuote(parseInt(req.params.id));
      if (!success) {
        return res.status(404).json({ error: "Quote not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting quote:", error);
      res.status(500).json({ error: "Failed to delete quote" });
    }
  });

  // Branches API - REMOVED: تم نقل جميع الـ endpoints إلى PostgreSQL في نهاية الملف (السطر ~4370)

  // Comprehensive branch analytics API
  app.get('/api/branch-analytics', async (req, res) => {
    try {
      const branchId = req.query.branchId as string;
      
      // Use existing in-memory data
      const allProducts = storage.getAllProducts();
      const allSales = storage.getAllSales();
      const allClients = storage.getAllClients();
      const allEmployees = storage.getAllEmployees();
      
      // Mock branch data - In real implementation, filter by branchId
      const branchProducts = allProducts;
      const branchSales = allSales;
      const branchClients = allClients;
      const branchEmployees = allEmployees;
      
      // Calculate analytics
      const totalRevenue = branchSales.reduce((sum, sale) => sum + (sale.totalAmount || 0), 0);
      const totalOrders = branchSales.length;
      const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
      
      // Product performance
      const productPerformance = branchProducts.map(product => {
        const productSales = branchSales.filter(sale => 
          sale.items?.some(item => item.productId === product.id)
        );
        const totalSold = productSales.reduce((sum, sale) => {
          const item = sale.items?.find(item => item.productId === product.id);
          return sum + (item?.quantity || 0);
        }, 0);
        const revenue = productSales.reduce((sum, sale) => {
          const item = sale.items?.find(item => item.productId === product.id);
          return sum + ((item?.quantity || 0) * (item?.price || 0));
        }, 0);
        
        return {
          id: product.id,
          name: product.name,
          category: product.category,
          totalSold,
          revenue,
          currentStock: product.stock || 0
        };
      });
      
      // Top performing products
      const topProducts = productPerformance
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);
      
      // Low stock alerts
      const lowStockProducts = branchProducts.filter(product => (product.stock || 0) < 10);
      
      // Monthly trends (mock data)
      const monthlyTrends = Array.from({ length: 12 }, (_, i) => ({
        month: new Date(2024, i, 1).toLocaleDateString('ar-SA', { month: 'long' }),
        sales: Math.floor(Math.random() * 50000) + 10000,
        orders: Math.floor(Math.random() * 100) + 20,
        customers: Math.floor(Math.random() * 50) + 10
      }));
      
      res.json({
        branchId: branchId || 'all',
        overview: {
          totalRevenue,
          totalOrders,
          avgOrderValue,
          totalProducts: branchProducts.length,
          totalClients: branchClients.length,
          totalEmployees: branchEmployees.length
        },
        productPerformance,
        topProducts,
        lowStockProducts,
        monthlyTrends,
        recentActivity: branchSales.slice(-10).map(sale => ({
          id: sale.id,
          type: 'sale',
          amount: sale.totalAmount,
          client: branchClients.find(c => c.id === sale.clientId)?.name || 'عميل نقدي',
          date: sale.createdAt || new Date().toISOString()
        }))
      });
    } catch (error) {
      console.error('Error fetching branch analytics:', error);
      res.status(500).json({ error: 'Failed to fetch branch analytics' });
    }
  });

  // Initialize mock data
  app.post('/api/branches/init-mock-data', async (req, res) => {
    try {
      // Initialize mock branches if none exist
      const existingBranches = storage.getAllBranches();
      if (existingBranches.length === 0) {
        mockBranches.forEach(b => {
          storage.createBranch({
            ...b,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        });
      }
      
      res.json({ success: true, message: 'Mock data initialized' });
    } catch (error) {
      console.error('Error initializing mock data:', error);
      res.status(500).json({ error: 'Failed to initialize mock data' });
    }
  });

  // Client Receipt Vouchers API
  app.get('/api/client-receipt-vouchers', async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      
      if (branchId) {
        // Query PostgreSQL for branch-specific vouchers with client names
        const result = await safeQuery(
          `SELECT 
            crv.*,
            c.name as client_name
          FROM client_receipt_vouchers crv
          LEFT JOIN clients c ON crv.client_id = c.id
          WHERE crv.branch_id = $1
          ORDER BY crv.created_at DESC`,
          [branchId]
        );
        // تحويل الأسماء لتتوافق مع الواجهة
        const vouchers = result.rows.map(row => ({
          ...row,
          date: row.receipt_date,
          receiptDate: row.receipt_date,
          clientId: row.client_id,
          clientName: row.client_name,
          voucherNumber: row.voucher_number,
          paymentMethod: row.payment_method,
          createdAt: row.created_at
        }));
        return res.json(vouchers);
      }
      
      // Fallback to storage for vouchers without branch
      const vouchers = await storage.getAllClientReceiptVouchers();
      res.json(vouchers);
    } catch (error) {
      console.error('Error fetching client receipt vouchers:', error);
      res.status(500).json({ error: 'Failed to fetch client receipt vouchers' });
    }
  });

  app.post('/api/client-receipt-vouchers', async (req, res) => {
    try {
      console.log("البيانات الواردة لسند القبض:", req.body);
      
      const { branchId, ...restData } = req.body;
      
      // تنظيف وتجهيز البيانات
      const voucherData = {
        ...restData,
        amount: String(req.body.amount || 0),
        receiptDate: req.body.receiptDate || new Date().toISOString().split('T')[0],
        paymentMethod: req.body.paymentMethod || 'نقدي',
        status: req.body.status || 'مؤكد'
      };
      
      console.log("البيانات بعد المعالجة:", voucherData);
      
      if (branchId) {
        // Save to PostgreSQL with branch_id
        const result = await safeQuery(
          `INSERT INTO client_receipt_vouchers 
          (client_id, branch_id, voucher_number, amount, payment_method, receipt_date, payer, receiver, description, reference, status, notes)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          RETURNING *`,
          [
            voucherData.clientId || null,
            branchId,
            voucherData.voucherNumber,
            voucherData.amount,
            voucherData.paymentMethod,
            voucherData.receiptDate,
            voucherData.payer || null,
            voucherData.receiver || null,
            voucherData.description || null,
            voucherData.reference || null,
            voucherData.status,
            voucherData.notes || null
          ]
        );
        return res.status(201).json(result.rows[0]);
      }
      
      // Fallback to storage for vouchers without branch
      const voucher = await storage.createClientReceiptVoucher(voucherData);
      
      res.status(201).json(voucher);
    } catch (error) {
      console.error('خطأ في إنشاء سند القبض:', error);
      res.status(500).json({ 
        error: "فشل في إنشاء سند القبض",
        message: error?.message
      });
    }
  });

  app.delete('/api/client-receipt-vouchers/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      
      // Check PostgreSQL first
      const checkResult = await safeQuery(
        'SELECT * FROM client_receipt_vouchers WHERE id = $1',
        [id]
      );
      
      if (checkResult.rows.length > 0) {
        // Delete from PostgreSQL
        await safeQuery('DELETE FROM client_receipt_vouchers WHERE id = $1', [id]);
        return res.json({ message: 'Client receipt voucher deleted successfully' });
      }
      
      // Fallback to storage
      const voucher = await storage.getClientReceiptVoucher(id);
      if (!voucher) {
        return res.status(404).json({ error: 'Client receipt voucher not found' });
      }
      
      const success = await storage.deleteClientReceiptVoucher(id);
      if (!success) {
        return res.status(404).json({ error: 'Client receipt voucher not found' });
      }
      
      res.json({ message: 'Client receipt voucher deleted successfully' });
    } catch (error) {
      console.error('Error deleting client receipt voucher:', error);
      res.status(500).json({ error: 'Failed to delete client receipt voucher' });
    }
  });

  // إعادة تعيين العملاء للقائمة الأصلية
  app.post('/api/clients/reset', async (req, res) => {
    try {
      storage.resetClientsToOriginal();
      console.log("تم إعادة تعيين قائمة العملاء للحالة الأصلية");
      res.json({ success: true, message: 'تم إعادة تعيين قائمة العملاء بنجاح' });
    } catch (error) {
      console.error('خطأ في إعادة تعيين العملاء:', error);
      res.status(500).json({ error: 'فشل في إعادة تعيين العملاء' });
    }
  });

  // Product Categories API - PostgreSQL Storage - يدعم الدخول المباشر للفروع
  app.get('/api/product-categories', async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      let userId = req.session?.userId;
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: 'غير مصرح' });
      }
      const categories = await dbStorage.getAllProductCategories(branchId, userId);
      console.log('✅ Fetched product categories from PostgreSQL for user:', userId, '- Count:', categories.length);
      res.json(categories);
    } catch (error) {
      console.error('Error fetching product categories:', error);
      res.status(500).json({ error: 'Failed to fetch product categories' });
    }
  });

  app.post('/api/product-categories', async (req, res) => {
    try {
      const branchId = req.body.branchId ? parseInt(req.body.branchId) : undefined;
      const branchCode = req.body.branchCode as string | undefined;
      let userId = req.session?.userId;
      
      // إذا كان هناك branchId ولا يوجد userId، نتحقق من كود الفرع
      if (branchId && !userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }
      
      if (!userId) {
        return res.status(401).json({ error: 'غير مصرح' });
      }
      const category = await dbStorage.createProductCategory({
        ...req.body,
        userId: userId
      });
      console.log('✅ Created category with user_id:', userId, category.id);
      res.status(201).json(category);
    } catch (error) {
      console.error('Error creating product category:', error);
      res.status(500).json({ error: 'Failed to create product category' });
    }
  });

  app.put('/api/product-categories/:id', async (req, res) => {
    try {
      const categoryId = parseInt(req.params.id);
      const category = await dbStorage.updateProductCategory(categoryId, {
        ...req.body
      });
      res.json(category);
    } catch (error) {
      console.error('Error updating product category:', error);
      res.status(500).json({ error: 'Failed to update product category' });
    }
  });

  app.delete('/api/product-categories/:id', async (req, res) => {
    try {
      const categoryId = parseInt(req.params.id);
      await dbStorage.deleteProductCategory(categoryId);
      res.status(204).send();
    } catch (error) {
      console.error('Error deleting product category:', error);
      res.status(500).json({ error: 'Failed to delete product category' });
    }
  });



  // Goods Issue Vouchers API
  app.get('/api/goods-issue-vouchers', async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const startDate = req.query.startDate as string;
      const endDate = req.query.endDate as string;
      const page = req.query.page ? parseInt(req.query.page as string) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 10;
      const offset = (page - 1) * limit;
      
      let query = `SELECT * FROM goods_issue_vouchers WHERE 1=1`;
      const params: any[] = [];
      let paramIndex = 1;
      
      if (branchId) {
        query += ` AND branch_id = $${paramIndex}`;
        params.push(branchId);
        paramIndex++;
      }
      
      if (startDate) {
        query += ` AND DATE(issue_date) >= $${paramIndex}`;
        params.push(startDate);
        paramIndex++;
      }
      
      if (endDate) {
        query += ` AND DATE(issue_date) <= $${paramIndex}`;
        params.push(endDate);
        paramIndex++;
      }
      
      // Get total count
      const countResult = await safeQuery(
        query.replace('SELECT *', 'SELECT COUNT(*)'),
        params
      );
      const totalCount = parseInt(countResult.rows[0].count);
      
      // Add pagination
      query += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
      params.push(limit, offset);
      
      const result = await safeQuery(query, params);
      
      // Transform to camelCase
      const vouchers = result.rows.map((row: any) => ({
        id: row.id,
        voucherNumber: row.voucher_number,
        clientId: row.client_id,
        branchId: row.branch_id,
        saleId: row.sale_id,
        issuedBy: row.issued_by,
        issueDate: row.issue_date,
        status: row.status,
        totalItems: row.total_items,
        totalValue: row.total_value,
        totalAmount: row.total_amount,
        notes: row.notes,
        items: row.items,
        requestedBy: row.requested_by,
        approvedBy: row.approved_by,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
      
      res.json({
        vouchers,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        currentPage: page
      });
    } catch (error) {
      console.error('Error fetching goods issue vouchers:', error);
      res.status(500).json({ error: 'Failed to fetch goods issue vouchers' });
    }
  });

  app.post('/api/goods-issue-vouchers', async (req, res) => {
    try {
      console.log("بيانات سند إخراج البضاعة:", req.body);
      const { clientId, branchId, items, notes, requestedBy, approvedBy, total, totalAmount, skipInventoryDeduction, saleId, voucherDate } = req.body;
      
      // إنشاء رقم السند
      const voucherNumber = `GIV-${Date.now()}`;
      const finalTotal = total || totalAmount || 0;
      const issueDate = voucherDate ? new Date(voucherDate) : new Date();
      
      // إنشاء سند إخراج البضاعة في قاعدة البيانات
      const issuedByValue = requestedBy || 'موظف الفرع';
      const result = await safeQuery(
        `INSERT INTO goods_issue_vouchers (voucher_number, client_id, branch_id, sale_id, items, total_amount, notes, issued_by, requested_by, approved_by, status, issue_date, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'completed', $11, NOW())
         RETURNING *`,
        [voucherNumber, clientId || null, branchId || null, saleId || null, JSON.stringify(items || []), finalTotal, notes || '', issuedByValue, requestedBy || '', approvedBy || '', issueDate]
      );
      
      const voucher = result.rows[0];
      console.log("تم إنشاء سند إخراج البضاعة:", voucher);
      
      // معالجة الأصناف - خصم من المخزون فقط إذا لم يكن مرتبط بفاتورة مبيعات
      // skipInventoryDeduction = true يعني السند من فاتورة (المخزون تم خصمه مسبقاً)
      if (!skipInventoryDeduction && items && Array.isArray(items)) {
        console.log("⏬ خصم المخزون لأن السند ليس من فاتورة مبيعات");
        for (const item of items) {
          const productId = parseInt(item.productId);
          const issueQuantity = parseInt(item.quantity || '0') || 0;
          
          // خصم الكمية من المنتج في قاعدة البيانات
          await safeQuery(
            `UPDATE products SET quantity = GREATEST(0, quantity - $1) WHERE id = $2`,
            [issueQuantity, productId]
          );
          
          console.log(`✅ تم خصم ${issueQuantity} من المنتج ${productId}`);
        }
      } else if (skipInventoryDeduction) {
        console.log("⏭️ تخطي خصم المخزون - السند مرتبط بفاتورة مبيعات رقم:", saleId);
      }
      
      // إضافة المبلغ إلى رصيد العميل (زيادة الدين) - فقط إذا كان هناك عميل
      if (clientId && finalTotal) {
        const voucherAmount = parseFloat(finalTotal || '0') || 0;
        await safeQuery(
          `UPDATE clients SET balance = COALESCE(balance, 0) + $1 WHERE id = $2`,
          [voucherAmount, parseInt(clientId)]
        );
        console.log(`تم إضافة ${voucherAmount} إلى رصيد العميل ${clientId}`);
      }
      
      res.status(201).json(voucher);
    } catch (error: any) {
      console.error('خطأ في إنشاء سند إخراج البضاعة:', error);
      res.status(500).json({ 
        error: "فشل في إنشاء سند إخراج البضاعة",
        message: error?.message
      });
    }
  });

  // DELETE goods issue voucher
  app.delete('/api/goods-issue-vouchers/:id', async (req, res) => {
    try {
      const voucherId = parseInt(req.params.id);
      
      // الحصول على السند قبل الحذف لاستعادة المخزون
      const voucherResult = await safeQuery(`SELECT * FROM goods_issue_vouchers WHERE id = $1`, [voucherId]);
      if (voucherResult.rows.length === 0) {
        return res.status(404).json({ error: 'Goods issue voucher not found' });
      }
      const voucher = voucherResult.rows[0];
      
      // استعادة الكميات إلى المخزون
      const items = typeof voucher.items === 'string' ? JSON.parse(voucher.items) : voucher.items;
      if (items && Array.isArray(items)) {
        for (const item of items) {
          const returnQuantity = parseInt(item.quantity || '0') || 0;
          await safeQuery(
            `UPDATE products SET quantity = quantity + $1 WHERE id = $2`,
            [returnQuantity, parseInt(item.productId)]
          );
          console.log(`تم استعادة ${returnQuantity} من المنتج ${item.productId}`);
        }
      }
      
      // تقليل رصيد العميل (إذا كان مرتبط بعميل)
      if (voucher.client_id && voucher.total_amount) {
        const voucherAmount = parseFloat(voucher.total_amount || '0') || 0;
        await safeQuery(
          `UPDATE clients SET balance = GREATEST(0, COALESCE(balance, 0) - $1) WHERE id = $2`,
          [voucherAmount, voucher.client_id]
        );
        console.log(`تم تقليل ${voucherAmount} من رصيد العميل ${voucher.client_id}`);
      }
      
      // حذف السند
      await safeQuery(`DELETE FROM goods_issue_vouchers WHERE id = $1`, [voucherId]);
      
      res.json({ message: 'Goods issue voucher deleted successfully' });
    } catch (error) {
      console.error('Error deleting goods issue voucher:', error);
      res.status(500).json({ error: 'Failed to delete goods issue voucher' });
    }
  });

  app.put('/api/goods-issue-vouchers/:id', async (req, res) => {
    try {
      const voucherId = parseInt(req.params.id);
      const { clientId, items, notes, requestedBy, approvedBy, total } = req.body;
      
      // الحصول على السند الأصلي من قاعدة البيانات
      const originalResult = await safeQuery(`SELECT * FROM goods_issue_vouchers WHERE id = $1`, [voucherId]);
      if (originalResult.rows.length === 0) {
        return res.status(404).json({ error: 'Goods issue voucher not found' });
      }
      const originalVoucher = originalResult.rows[0];
      
      // استعادة الكميات من السند الأصلي إلى المخزون
      const oldItems = typeof originalVoucher.items === 'string' ? JSON.parse(originalVoucher.items) : originalVoucher.items;
      if (oldItems && Array.isArray(oldItems)) {
        for (const item of oldItems) {
          const returnQuantity = parseInt(item.quantity || '0') || 0;
          await safeQuery(
            `UPDATE products SET quantity = quantity + $1 WHERE id = $2`,
            [returnQuantity, parseInt(item.productId)]
          );
          console.log(`تم استعادة ${returnQuantity} من المنتج ${item.productId} للتعديل`);
        }
      }
      
      // إذا كان هناك عميل، تقليل رصيده بقيمة السند الأصلي
      if (originalVoucher.client_id && originalVoucher.total_amount) {
        const originalAmount = parseFloat(originalVoucher.total_amount || '0') || 0;
        await safeQuery(
          `UPDATE clients SET balance = GREATEST(0, COALESCE(balance, 0) - $1) WHERE id = $2`,
          [originalAmount, originalVoucher.client_id]
        );
        console.log(`تم تقليل ${originalAmount} من رصيد العميل ${originalVoucher.client_id} للتعديل`);
      }
      
      // تحديث السند بالبيانات الجديدة
      const updateResult = await safeQuery(
        `UPDATE goods_issue_vouchers 
         SET client_id = $1, items = $2, total_amount = $3, notes = $4, requested_by = $5, approved_by = $6
         WHERE id = $7 RETURNING *`,
        [clientId || null, JSON.stringify(items || []), total || 0, notes || '', requestedBy || '', approvedBy || '', voucherId]
      );
      
      // خصم الكميات الجديدة من المخزون
      if (items && Array.isArray(items)) {
        for (const item of items) {
          const issueQuantity = parseInt(item.quantity || '0') || 0;
          await safeQuery(
            `UPDATE products SET quantity = GREATEST(0, quantity - $1) WHERE id = $2`,
            [issueQuantity, parseInt(item.productId)]
          );
          console.log(`تم خصم ${issueQuantity} من المنتج ${item.productId} بعد التعديل`);
        }
      }
      
      // إضافة المبلغ الجديد إلى رصيد العميل
      if (clientId && total) {
        const voucherAmount = parseFloat(total || '0') || 0;
        await safeQuery(
          `UPDATE clients SET balance = COALESCE(balance, 0) + $1 WHERE id = $2`,
          [voucherAmount, parseInt(clientId)]
        );
        console.log(`تم إضافة ${voucherAmount} إلى رصيد العميل ${clientId} بعد التعديل`);
      }
      
      res.json(updateResult.rows[0]);
    } catch (error) {
      console.error('Error updating goods issue voucher:', error);
      res.status(500).json({ error: 'Failed to update goods issue voucher' });
    }
  });

  // Purchase Returns API
  app.get('/api/purchase-returns', async (req, res) => {
    try {
      const returns = storage.getAllPurchaseReturns();
      res.json(returns);
    } catch (error) {
      console.error('Error fetching purchase returns:', error);
      res.status(500).json({ error: 'Failed to fetch purchase returns' });
    }
  });

  app.post('/api/purchase-returns', async (req, res) => {
    try {
      console.log('بيانات مرتجع المشتريات:', req.body);
      
      // إنشاء مرتجع المشتريات في Memory (للتوافق مع الكود القديم)
      const purchaseReturn = storage.createPurchaseReturn(req.body);
      console.log('✅ تم إنشاء مرتجع المشتريات:', purchaseReturn);
      
      // 🔥 تحديث كميات المنتجات في PostgreSQL مباشرة (خصم الكميات المرتجعة للمورد)
      
      for (const item of req.body.items) {
        if (item.productId && item.quantity) {
          const productId = parseInt(item.productId);
          const quantity = parseFloat(item.quantity);
          
          // الحصول على الكمية الحالية
          const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
          if (productResult.rows.length > 0) {
            const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
            const newQuantity = currentQuantity - quantity;
            
            // تحديث الكمية (خصم لأن المنتج رجع للمورد)
            await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
            console.log(`✅ تم خصم ${quantity} من المنتج #${productId} (مرتجع مشتريات). الكمية الجديدة: ${newQuantity}`);
          }
        }
      }

      // 🔥 تحديث مبلغ الفاتورة الأصلية في PostgreSQL
      if (req.body.purchaseId) {
        const purchaseId = parseInt(req.body.purchaseId);
        const returnAmount = parseFloat(req.body.total || '0');
        
        // الحصول على مبلغ الفاتورة الحالي
        const purchaseResult = await safeQuery('SELECT total FROM purchases WHERE id = $1', [purchaseId]);
        if (purchaseResult.rows.length > 0) {
          const currentTotal = parseFloat(purchaseResult.rows[0].total || '0');
          const newTotal = Math.max(0, currentTotal - returnAmount);
          
          // تحديث مبلغ الفاتورة
          await safeQuery('UPDATE purchases SET total = $1 WHERE id = $2', [newTotal, purchaseId]);
          console.log(`✅ تم خصم ${returnAmount} من فاتورة المشتريات #${purchaseId}. المبلغ الجديد: ${newTotal}`);
        }
      }
      
      res.status(201).json(purchaseReturn);
    } catch (error) {
      console.error('خطأ في إنشاء مرتجع المشتريات:', error);
      res.status(500).json({ 
        error: "فشل في إنشاء مرتجع المشتريات",
        message: error?.message
      });
    }
  });

  app.put('/api/purchase-returns/:id', async (req, res) => {
    try {
      const returnId = parseInt(req.params.id);
      console.log('تعديل مرتجع المشتريات:', returnId, req.body);
      
      
      
      // الحصول على بيانات المرتجع القديم
      const oldReturn = storage.getPurchaseReturn(returnId);
      if (!oldReturn) {
        return res.status(404).json({ error: 'Purchase return not found' });
      }
      
      // استعادة الكميات القديمة للمخزون (عكس الخصم القديم)
      const oldItems = typeof oldReturn.items === 'string' ? JSON.parse(oldReturn.items) : oldReturn.items;
      if (oldItems && Array.isArray(oldItems)) {
        for (const item of oldItems) {
          if (item.productId && item.quantity) {
            const productId = parseInt(item.productId);
            const quantity = parseFloat(item.quantity);
            
            const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
            if (productResult.rows.length > 0) {
              const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
              const newQuantity = currentQuantity + quantity; // إضافة لأننا نعكس الخصم القديم
              
              await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
              console.log(`✅ تم استعادة ${quantity} للمنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
            }
          }
        }
      }
      
      // خصم الكميات الجديدة من المخزون
      const newItems = req.body.items;
      if (newItems && Array.isArray(newItems)) {
        for (const item of newItems) {
          if (item.productId && item.quantity) {
            const productId = parseInt(item.productId);
            const quantity = parseFloat(item.quantity);
            
            const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
            if (productResult.rows.length > 0) {
              const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
              const newQuantity = currentQuantity - quantity; // خصم الكميات الجديدة
              
              await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
              console.log(`✅ تم خصم ${quantity} من المنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
            }
          }
        }
      }
      
      // استعادة مبلغ المرتجع القديم للفاتورة ثم خصم المبلغ الجديد
      const oldPurchaseId = typeof oldReturn.purchaseId === 'string' ? parseInt(oldReturn.purchaseId) : oldReturn.purchaseId;
      const newPurchaseId = req.body.purchaseId;
      
      if (oldPurchaseId || newPurchaseId) {
        const purchaseId = newPurchaseId || oldPurchaseId;
        const oldReturnAmount = parseFloat(oldReturn.total || '0');
        const newReturnAmount = parseFloat(req.body.total || '0');
        
        const purchaseResult = await safeQuery('SELECT total FROM purchases WHERE id = $1', [purchaseId]);
        if (purchaseResult.rows.length > 0) {
          const currentTotal = parseFloat(purchaseResult.rows[0].total || '0');
          // استعادة المبلغ القديم ثم خصم المبلغ الجديد
          const newTotal = Math.max(0, currentTotal + oldReturnAmount - newReturnAmount);
          
          await safeQuery('UPDATE purchases SET total = $1 WHERE id = $2', [newTotal, purchaseId]);
          console.log(`✅ تم تحديث مبلغ فاتورة المشتريات #${purchaseId}. المبلغ الجديد: ${newTotal} (القديم: ${currentTotal}, استعادة: +${oldReturnAmount}, خصم: -${newReturnAmount})`);
        }
      }
      
      // تحديث المرتجع في Memory Storage
      const updatedReturn = storage.updatePurchaseReturn(returnId, req.body);
      
      res.json(updatedReturn);
    } catch (error) {
      console.error('خطأ في تعديل مرتجع المشتريات:', error);
      res.status(500).json({ 
        error: "فشل في تعديل مرتجع المشتريات",
        message: error?.message
      });
    }
  });

  // Sales Returns API  
  app.get('/api/sales-returns', async (req, res) => {
    try {
      const returns = storage.getAllSalesReturns();
      res.json(returns);
    } catch (error) {
      console.error('Error fetching sales returns:', error);
      res.status(500).json({ error: 'Failed to fetch sales returns' });
    }
  });

  app.post('/api/sales-returns', async (req, res) => {
    try {
      console.log('بيانات مرتجع المبيعات:', req.body);
      
      // إنشاء مرتجع المبيعات في Memory (للتوافق مع الكود القديم)
      const salesReturn = storage.createSalesReturn(req.body);
      console.log('✅ تم إنشاء مرتجع المبيعات:', salesReturn);
      
      // 🔥 تحديث كميات المنتجات في PostgreSQL مباشرة (إضافة الكميات المرتجعة للمخزون)
      
      for (const item of req.body.items) {
        if (item.productId && item.quantity) {
          const productId = parseInt(item.productId);
          const quantity = parseFloat(item.quantity);
          
          // الحصول على الكمية الحالية
          const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
          if (productResult.rows.length > 0) {
            const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
            const newQuantity = currentQuantity + quantity;
            
            // تحديث الكمية (إضافة لأن المنتج رجع للمخزون)
            await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
            console.log(`✅ تم إضافة ${quantity} للمنتج #${productId} (مرتجع مبيعات). الكمية الجديدة: ${newQuantity}`);
          }
        }
      }
      
      res.status(201).json(salesReturn);
    } catch (error) {
      console.error('خطأ في إنشاء مرتجع المبيعات:', error);
      res.status(500).json({ 
        error: "فشل في إنشاء مرتجع المبيعات",
        message: error?.message
      });
    }
  });

  // Update sales return
  app.put('/api/sales-returns/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updatedReturn = storage.updateSalesReturn(id, req.body);
      
      if (!updatedReturn) {
        return res.status(404).json({ error: 'Sales return not found' });
      }
      
      res.json(updatedReturn);
    } catch (error) {
      console.error('Error updating sales return:', error);
      res.status(500).json({ error: 'Failed to update sales return' });
    }
  });

  // Delete sales return
  app.delete('/api/sales-returns/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const success = storage.deleteSalesReturn(id);
      
      if (!success) {
        return res.status(404).json({ error: 'Sales return not found' });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error('Error deleting sales return:', error);
      res.status(500).json({ error: 'Failed to delete sales return' });
    }
  });

  // Goods Receipt Vouchers API
  app.get('/api/goods-receipt-vouchers', async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      
      console.log('Fetching goods receipt vouchers, branchId:', branchId);
      
      // جلب السندات من قاعدة البيانات PostgreSQL مع الفلترة حسب branchId
      
      
      let query = 'SELECT * FROM goods_receipt_vouchers';
      const params: any[] = [];
      
      if (branchId !== undefined) {
        query += ' WHERE branch_id = $1';
        params.push(branchId);
      }
      
      query += ' ORDER BY received_date DESC';
      
      const result = await safeQuery(query, params);
      const dbVouchers = result.rows;
      
      // تحويل أسماء الأعمدة من snake_case إلى camelCase للتوافق مع Frontend
      const formattedVouchers = dbVouchers.map((voucher: any) => ({
        ...voucher,
        voucherNumber: voucher.voucher_number,
        purchaseOrderId: voucher.purchase_order_id,
        supplierId: voucher.supplier_id,
        supplierName: voucher.supplier_name,
        branchId: voucher.branch_id,
        receivedBy: voucher.received_by,
        receivedDate: voucher.received_date,
        totalItems: voucher.total_items,
        totalValue: voucher.total_value,
        createdAt: voucher.created_at,
        updatedAt: voucher.updated_at
      }));
      
      console.log(`Goods receipt vouchers fetched: ${formattedVouchers.length}${branchId ? ` for branch ${branchId}` : ''}`);
      res.json(formattedVouchers);
    } catch (error) {
      console.error('Error fetching goods receipt vouchers:', error);
      res.status(500).json({ error: 'Failed to fetch goods receipt vouchers' });
    }
  });

  app.post('/api/goods-receipt-vouchers', async (req, res) => {
    try {
      console.log('بيانات سند إدخال البضاعة:', req.body);
      
      // إنشاء سند إدخال البضاعة في Memory (للتوافق)
      const voucher = storage.createGoodsReceiptVoucher(req.body);
      console.log('تم إنشاء سند إدخال البضاعة:', voucher);
      
      // حفظ السند في قاعدة البيانات PostgreSQL
      
      const receivedDate = req.body.receivedDate ? new Date(req.body.receivedDate) : new Date();
      
      const result = await safeQuery(
        `INSERT INTO goods_receipt_vouchers 
         (voucher_number, purchase_order_id, supplier_id, supplier_name, branch_id, 
          received_by, received_date, status, total_items, total_value, notes, items) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) 
         RETURNING *`,
        [
          voucher.voucherNumber,
          voucher.purchaseOrderId || null,
          voucher.supplierId || null,
          voucher.supplierName || null,
          req.body.branchId || null,
          voucher.receivedBy,
          receivedDate,
          voucher.status || 'completed',
          voucher.totalItems || 0,
          voucher.totalValue || 0,
          voucher.notes || null,
          JSON.stringify(voucher.items || [])
        ]
      );
      
      const dbVoucher = result.rows[0];
      console.log('✅ تم حفظ السند في قاعدة البيانات:', dbVoucher);
      
      // معالجة الأصناف - إضافة للمخزون في PostgreSQL
      if (req.body.items && Array.isArray(req.body.items)) {
        for (const item of req.body.items) {
          if (item.productId && item.receivedQuantity) {
            const productId = parseInt(item.productId);
            const receivedQuantity = parseFloat(item.receivedQuantity);
            
            // الحصول على الكمية الحالية
            const productResult = await safeQuery('SELECT quantity FROM products WHERE id = $1', [productId]);
            if (productResult.rows.length > 0) {
              const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
              const newQuantity = currentQuantity + receivedQuantity;
              
              // تحديث الكمية
              await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
              console.log(`✅ تم إضافة ${receivedQuantity} للمنتج #${productId}. الكمية الجديدة: ${newQuantity}`);
            }
          }
        }
      }
      
      // تحديث رصيد المورد في PostgreSQL (إذا كان موجود)
      if (req.body.supplierId && req.body.totalValue) {
        const supplierId = parseInt(req.body.supplierId);
        const voucherAmount = parseFloat(req.body.totalValue);
        
        const supplierResult = await safeQuery('SELECT balance FROM suppliers WHERE id = $1', [supplierId]);
        if (supplierResult.rows.length > 0) {
          const currentBalance = parseFloat(supplierResult.rows[0].balance || '0');
          const newBalance = currentBalance + voucherAmount;
          
          await safeQuery('UPDATE suppliers SET balance = $1 WHERE id = $2', [newBalance, supplierId]);
          console.log(`✅ تم إضافة ${voucherAmount} لرصيد المورد #${supplierId}. الرصيد الجديد: ${newBalance}`);
        }
      }
      
      res.status(201).json({
        ...voucher,
        branchId: dbVoucher.branch_id
      });
    } catch (error) {
      console.error('خطأ في إنشاء سند إدخال البضاعة:', error);
      res.status(500).json({ 
        error: "فشل في إنشاء سند إدخال البضاعة",
        message: error?.message
      });
    }
  });

  app.put('/api/goods-receipt-vouchers/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateData = req.body;
      
      // Validate that voucher exists
      const existingVoucher = storage.getGoodsReceiptVoucher(id);
      if (!existingVoucher) {
        return res.status(404).json({ error: 'سند إدخال البضاعة غير موجود' });
      }

      // Update the voucher
      const updatedVoucher = storage.updateGoodsReceiptVoucher(id, updateData);
      
      if (!updatedVoucher) {
        return res.status(404).json({ error: 'فشل في تحديث السند' });
      }

      res.json(updatedVoucher);
    } catch (error) {
      console.error('Error updating goods receipt voucher:', error);
      res.status(500).json({ 
        error: 'فشل في تحديث سند إدخال البضاعة',
        message: error?.message
      });
    }
  });

  app.delete('/api/goods-receipt-vouchers/:id', async (req, res) => {
    try {
      const voucherId = parseInt(req.params.id);
      
      
      // الحصول على السند من قاعدة البيانات قبل الحذف
      const voucherResult = await safeQuery(
        'SELECT * FROM goods_receipt_vouchers WHERE id = $1',
        [voucherId]
      );
      
      if (voucherResult.rows.length === 0) {
        return res.status(404).json({ error: 'Voucher not found' });
      }
      
      const voucher = voucherResult.rows[0];
      console.log("بيانات سند إدخال البضاعة المراد حذفه:", voucher);
      
      // تحليل الأصناف من JSON
      const items = typeof voucher.items === 'string' 
        ? JSON.parse(voucher.items) 
        : voucher.items;
      
      // خصم الكميات من المخزون في PostgreSQL (عكس الإضافة)
      if (items && Array.isArray(items)) {
        for (const item of items) {
          if (item.productId && item.receivedQuantity) {
            const productId = parseInt(item.productId);
            const returnQuantity = parseFloat(item.receivedQuantity);
            
            // الحصول على الكمية الحالية
            const productResult = await safeQuery('SELECT quantity, name FROM products WHERE id = $1', [productId]);
            if (productResult.rows.length > 0) {
              const currentQuantity = parseFloat(productResult.rows[0].quantity || '0');
              const newQuantity = Math.max(0, currentQuantity - returnQuantity);
              
              // تحديث الكمية
              await safeQuery('UPDATE products SET quantity = $1 WHERE id = $2', [newQuantity, productId]);
              console.log(`✅ تم خصم ${returnQuantity} من المنتج ${productResult.rows[0].name}. الكمية الجديدة: ${newQuantity}`);
            }
          }
        }
      }
      
      // تقليل رصيد المورد في PostgreSQL (خصم مبلغ السند)
      if (voucher.supplier_id && voucher.total_value) {
        const supplierId = parseInt(voucher.supplier_id);
        const voucherAmount = parseFloat(voucher.total_value);
        
        const supplierResult = await safeQuery('SELECT balance, name FROM suppliers WHERE id = $1', [supplierId]);
        if (supplierResult.rows.length > 0) {
          const currentBalance = parseFloat(supplierResult.rows[0].balance || '0');
          const newBalance = Math.max(0, currentBalance - voucherAmount);
          
          await safeQuery('UPDATE suppliers SET balance = $1 WHERE id = $2', [newBalance, supplierId]);
          console.log(`✅ تم تقليل ${voucherAmount} من رصيد المورد ${supplierResult.rows[0].name}. الرصيد الجديد: ${newBalance}`);
        }
      }
      
      // حذف السند من PostgreSQL
      await safeQuery('DELETE FROM goods_receipt_vouchers WHERE id = $1', [voucherId]);
      console.log(`✅ تم حذف سند إدخال البضاعة #${voucherId}`);
      
      // حذف من Memory Storage أيضاً (للتوافق)
      storage.deleteGoodsReceiptVoucher(voucherId);
      
      res.json({ success: true, message: "تم حذف سند إدخال البضاعة وعكس العمليات بنجاح" });
    } catch (error) {
      console.error('Error deleting goods receipt voucher:', error);
      res.status(500).json({ error: 'Failed to delete voucher', message: error?.message });
    }
  });

  // Additional endpoints can be added here

  // Settings API routes
  app.post('/api/settings', async (req, res) => {
    try {
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      const { section, data } = req.body;
      
      // حفظ إعدادات الشركة في PostgreSQL مع user_id
      if (section === 'company') {
        
        
        // التحقق من وجود سجل للمستخدم
        const existing = await safeQuery('SELECT id FROM company_info WHERE user_id = $1', [userId]);
        
        if (existing.rows.length > 0) {
          // تحديث
          await safeQuery(`
            UPDATE company_info 
            SET name = $1, arabic_name = $2, tax_number = $3, commercial_register = $4,
                address = $5, city = $6, country = $7, phone = $8, email = $9,
                website = $10, bank_account = $11, bank_name = $12, iban = $13,
                swift_code = $14, updated_at = NOW()
            WHERE user_id = $15
          `, [
            data.name, data.arabicName, data.taxNumber, data.commercialRegister,
            data.address, data.city, data.country, data.phone, data.email,
            data.website, data.bankAccount, data.bankName, data.iban,
            data.swiftCode, userId
          ]);
        } else {
          // إنشاء سجل جديد
          await safeQuery(`
            INSERT INTO company_info (name, arabic_name, tax_number, commercial_register,
              address, city, country, phone, email, website, bank_account, bank_name,
              iban, swift_code, user_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          `, [
            data.name, data.arabicName, data.taxNumber, data.commercialRegister,
            data.address, data.city, data.country, data.phone, data.email,
            data.website, data.bankAccount, data.bankName, data.iban,
            data.swiftCode, userId
          ]);
        }
        
        console.log(`✅ تم حفظ إعدادات الشركة للمستخدم ${userId}`);
      }
      
      res.json({ success: true, message: 'Settings saved successfully' });
    } catch (error) {
      console.error('Error saving settings:', error);
      res.status(500).json({ error: 'Failed to save settings' });
    }
  });

  app.get('/api/settings', async (req, res) => {
    try {
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      
      
      // جلب إعدادات الشركة الخاصة بالمستخدم
      const result = await safeQuery('SELECT * FROM company_info WHERE user_id = $1', [userId]);
      
      if (result.rows.length > 0) {
        const row = result.rows[0];
        const settings = {
          company: {
            name: row.name,
            arabicName: row.arabic_name,
            taxNumber: row.tax_number,
            commercialRegister: row.commercial_register,
            address: row.address,
            city: row.city,
            country: row.country,
            phone: row.phone,
            email: row.email,
            website: row.website,
            bankAccount: row.bank_account,
            bankName: row.bank_name,
            iban: row.iban,
            swiftCode: row.swift_code
          }
        };
        res.json(settings);
      } else {
        // إرجاع إعدادات فارغة
        res.json({ company: {} });
      }
    } catch (error) {
      console.error('Error getting settings:', error);
      res.status(500).json({ error: 'Failed to get settings' });
    }
  });

  // Backup API routes
  app.post('/api/backup/create', async (req, res) => {
    try {
      const backupId = await storage.createBackup();
      res.json({ success: true, backupId, message: 'Backup created successfully' });
    } catch (error) {
      console.error('Error creating backup:', error);
      res.status(500).json({ error: 'Failed to create backup' });
    }
  });

  app.get('/api/backup/download', async (req, res) => {
    try {
      const backupData = await storage.getLatestBackup();
      res.setHeader('Content-Type', 'application/sql');
      res.setHeader('Content-Disposition', `attachment; filename=backup-${new Date().toISOString().split('T')[0]}.sql`);
      res.send(backupData);
    } catch (error) {
      console.error('Error downloading backup:', error);
      res.status(500).json({ error: 'Failed to download backup' });
    }
  });

  app.post('/api/backup/restore', async (req, res) => {
    try {
      // Handle backup restore logic here
      res.json({ success: true, message: 'Backup restored successfully' });
    } catch (error) {
      console.error('Error restoring backup:', error);
      res.status(500).json({ error: 'Failed to restore backup' });
    }
  });

  // ==================== Google Drive Backup API Routes ====================
  
  // رفع نسخة احتياطية إلى Google Drive
  app.post('/api/backup/google-drive/upload', async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const { backupName } = req.body;
      const result = await uploadBackupToGoogleDrive(backupName, userId);
      
      if (result.success) {
        res.json({
          success: true,
          message: 'تم رفع النسخة الاحتياطية بنجاح',
          fileId: result.fileId,
          fileName: result.fileName,
          webViewLink: result.webViewLink
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error || 'فشل في رفع النسخة الاحتياطية'
        });
      }
    } catch (error: any) {
      console.error('Error uploading backup to Google Drive:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // جلب قائمة النسخ الاحتياطية من Google Drive
  app.get('/api/backup/google-drive/list', async (req, res) => {
    try {
      const result = await listBackupsFromGoogleDrive();
      
      if (result.success) {
        res.json({
          success: true,
          files: result.files
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error || 'فشل في جلب قائمة النسخ الاحتياطية'
        });
      }
    } catch (error: any) {
      console.error('Error listing backups from Google Drive:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // تنزيل نسخة احتياطية من Google Drive
  app.get('/api/backup/google-drive/download/:fileId', async (req, res) => {
    try {
      const { fileId } = req.params;
      const result = await downloadBackupFromGoogleDrive(fileId);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error || 'فشل في تنزيل النسخة الاحتياطية'
        });
      }
    } catch (error: any) {
      console.error('Error downloading backup from Google Drive:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // حذف نسخة احتياطية من Google Drive
  app.delete('/api/backup/google-drive/:fileId', async (req, res) => {
    try {
      const { fileId } = req.params;
      const result = await deleteBackupFromGoogleDrive(fileId);
      
      if (result.success) {
        res.json({
          success: true,
          message: 'تم حذف النسخة الاحتياطية بنجاح'
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error || 'فشل في حذف النسخة الاحتياطية'
        });
      }
    } catch (error: any) {
      console.error('Error deleting backup from Google Drive:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // استعادة البيانات من نسخة احتياطية Google Drive
  app.post('/api/backup/google-drive/restore/:fileId', async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const { fileId } = req.params;
      
      // تنزيل النسخة الاحتياطية أولاً
      const downloadResult = await downloadBackupFromGoogleDrive(fileId);
      
      if (!downloadResult.success) {
        return res.status(500).json({
          success: false,
          error: downloadResult.error || 'فشل في تنزيل النسخة الاحتياطية'
        });
      }
      
      // استعادة البيانات للمستخدم الحالي فقط
      const restoreResult = await restoreFromBackup(downloadResult.data, userId);
      
      if (restoreResult.success) {
        res.json({
          success: true,
          message: 'تم استعادة البيانات بنجاح',
          restoredTables: restoreResult.restoredTables
        });
      } else {
        res.status(500).json({
          success: false,
          error: restoreResult.error || 'فشل في استعادة البيانات'
        });
      }
    } catch (error: any) {
      console.error('Error restoring backup from Google Drive:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // إنشاء نسخة احتياطية محلية (بدون Google Drive)
  app.post('/api/backup/local/create', async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      const result = await createFullBackup(userId);
      
      if (result.success) {
        res.json({
          success: true,
          data: result.data,
          timestamp: result.timestamp,
          message: 'تم إنشاء النسخة الاحتياطية بنجاح'
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.error || 'فشل في إنشاء النسخة الاحتياطية'
        });
      }
    } catch (error: any) {
      console.error('Error creating local backup:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== تصدير واستيراد بيانات قاعدة البيانات ====================

  // تصدير بيانات قاعدة البيانات (مع فلترة حسب الفرع)
  app.post('/api/backup/db/export', async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'غير مسجل دخول' });
      }

      const { branchId } = req.body; // null = كل الفروع

      console.log(`📦 بدء تصدير البيانات للمستخدم ${userId}${branchId ? ` - الفرع ${branchId}` : ' - جميع الفروع'}`);

      // جداول تحتوي على user_id مباشرة
      const userTables = [
        'branches', 'clients', 'suppliers', 'employees', 'products', 'product_categories',
        'sales', 'purchases', 'quotes', 'sales_returns', 'purchase_returns',
        'purchase_orders', 'goods_receipt_vouchers', 'goods_issue_vouchers',
        'supplier_payment_vouchers', 'client_receipt_vouchers',
        'daily_expenses', 'inventory_transfers', 'branch_transfers', 'inventory_movements',
        'inventory_opening_balances', 'branch_products', 'branch_permissions',
        'branch_employees', 'salaries', 'branch_salaries', 'branch_allowances',
        'branch_deductions', 'branch_employee_attendance', 'deductions', 'debts',
        'withdrawal_vouchers', 'pos_terminals', 'pos_sales',
        'journal_entries', 'accounting_tree',
        'branch_suppliers', 'branch_clients', 'branch_product_categories',
        'branch_sales', 'company_info', 'company_settings', 'invoice_creators',
        'branch_receipt_vouchers', 'branch_daily_expenses',
        'raw_materials', 'raw_material_categories'
      ];

      // جداول تحتوي على branch_id أيضاً (للفلترة حسب الفرع)
      const branchFilterableTables = [
        'clients', 'suppliers', 'employees', 'products', 'product_categories',
        'sales', 'purchases', 'quotes', 'sales_returns', 'purchase_returns',
        'purchase_orders', 'goods_receipt_vouchers', 'goods_issue_vouchers',
        'supplier_payment_vouchers', 'client_receipt_vouchers',
        'daily_expenses', 'inventory_transfers', 'branch_transfers', 'inventory_movements',
        'inventory_opening_balances', 'branch_products', 'branch_permissions',
        'branch_employees', 'salaries', 'branch_salaries', 'branch_allowances',
        'branch_deductions', 'branch_employee_attendance',
        'branch_suppliers', 'branch_clients', 'branch_product_categories',
        'branch_sales', 'invoice_creators',
        'branch_receipt_vouchers', 'branch_daily_expenses'
      ];

      const exportData: Record<string, any[]> = {};
      let totalRecords = 0;

      for (const table of userTables) {
        try {
          let result;
          if (branchId && branchFilterableTables.includes(table)) {
            try {
              result = await safeQuery(`SELECT * FROM ${table} WHERE user_id = $1 AND branch_id = $2`, [userId, branchId]);
            } catch {
              result = await safeQuery(`SELECT * FROM ${table} WHERE user_id = $1`, [userId]);
            }
          } else {
            result = await safeQuery(`SELECT * FROM ${table} WHERE user_id = $1`, [userId]);
          }

          if (result && result.rows.length > 0) {
            exportData[table] = result.rows;
            totalRecords += result.rows.length;
          }
        } catch (e) {
          // الجدول غير موجود أو لا يحتوي على user_id - تخطي
        }
      }

      // تصدير الجداول التابعة عبر JOIN (لا تحتوي على user_id مباشرة)
      try {
        let saleItemsQuery = `SELECT si.* FROM sale_items si INNER JOIN sales s ON si.sale_id = s.id WHERE s.user_id = $1`;
        const siParams: any[] = [userId];
        if (branchId) { saleItemsQuery += ` AND s.branch_id = $2`; siParams.push(branchId); }
        const saleItemsResult = await safeQuery(saleItemsQuery, siParams);
        if (saleItemsResult.rows.length > 0) {
          exportData['sale_items'] = saleItemsResult.rows;
          totalRecords += saleItemsResult.rows.length;
        }
      } catch (e) {}

      try {
        let bsiQuery = `SELECT bsi.* FROM branch_sale_items bsi INNER JOIN branch_sales bs ON bsi.sale_id = bs.id WHERE bs.user_id = $1`;
        const bsiParams: any[] = [userId];
        if (branchId) { bsiQuery += ` AND bs.branch_id = $2`; bsiParams.push(branchId); }
        const bsiResult = await safeQuery(bsiQuery, bsiParams);
        if (bsiResult.rows.length > 0) {
          exportData['branch_sale_items'] = bsiResult.rows;
          totalRecords += bsiResult.rows.length;
        }
      } catch (e) {}

      try {
        let btiQuery = `SELECT bti.* FROM branch_transfer_items bti INNER JOIN branch_transfers bt ON bti.transfer_id = bt.id WHERE bt.user_id = $1`;
        const btiParams: any[] = [userId];
        if (branchId) { btiQuery += ` AND (bt.from_branch_id = $2 OR bt.to_branch_id = $2)`; btiParams.push(branchId); }
        const btiResult = await safeQuery(btiQuery, btiParams);
        if (btiResult.rows.length > 0) {
          exportData['branch_transfer_items'] = btiResult.rows;
          totalRecords += btiResult.rows.length;
        }
      } catch (e) {}

      try {
        const jelQuery = `SELECT jel.* FROM journal_entry_lines jel INNER JOIN journal_entries je ON jel.entry_id = je.id WHERE je.user_id = $1`;
        const jelResult = await safeQuery(jelQuery, [userId]);
        if (jelResult.rows.length > 0) {
          exportData['journal_entry_lines'] = jelResult.rows;
          totalRecords += jelResult.rows.length;
        }
      } catch (e) {}

      // جلب اسم الفرع إن وُجد
      let branchName = 'جميع الفروع';
      if (branchId) {
        try {
          const brResult = await safeQuery('SELECT name FROM branches WHERE id = $1', [branchId]);
          if (brResult.rows.length > 0) branchName = brResult.rows[0].name;
        } catch (e) {}
      }

      const timestamp = new Date().toISOString();

      res.json({
        success: true,
        data: {
          meta: {
            appName: 'المحاسب الأعظم',
            exportDate: timestamp,
            userId,
            branchId: branchId || null,
            branchName,
            totalTables: Object.keys(exportData).length,
            totalRecords
          },
          tables: exportData
        }
      });

      console.log(`✅ تم تصدير ${totalRecords} سجل من ${Object.keys(exportData).length} جدول`);

    } catch (error: any) {
      console.error('❌ خطأ في تصدير البيانات:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // استيراد بيانات إلى قاعدة البيانات
  app.post('/api/backup/db/import', async (req: any, res) => {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        return res.status(401).json({ success: false, error: 'غير مسجل دخول' });
      }

      const { data, targetBranchId } = req.body;

      if (!data || !data.tables) {
        return res.status(400).json({ success: false, error: 'بيانات غير صالحة' });
      }

      console.log(`📥 بدء استيراد البيانات للمستخدم ${userId}, حجم البيانات: ${Object.keys(data.tables).length} جدول`);

      let totalImported = 0;
      const errors: string[] = [];
      const details: Record<string, number> = {};

      // Use a single client connection for all queries (avoids Neon connection overhead)
      const client = await pool.connect();
      try {

      const tableOrder = [
        'branches', 'product_categories', 'branch_product_categories',
        'clients', 'suppliers', 'employees',
        'products', 'branch_products',
        'branch_clients', 'branch_suppliers', 'branch_employees',
        'branch_permissions',
        'sales', 'sale_items', 'branch_sales', 'branch_sale_items',
        'purchases', 'purchase_orders', 'purchase_returns', 'sales_returns',
        'goods_receipt_vouchers', 'goods_issue_vouchers',
        'supplier_payment_vouchers', 'client_receipt_vouchers',
        'branch_receipt_vouchers',
        'daily_expenses', 'branch_daily_expenses',
        'inventory_transfers', 'branch_transfers', 'branch_transfer_items',
        'inventory_movements', 'inventory_opening_balances',
        'salaries', 'branch_salaries', 'branch_allowances', 'branch_deductions',
        'branch_employee_attendance', 'deductions', 'debts',
        'quotes', 'pos_terminals', 'pos_sales',
        'journal_entries', 'journal_entry_lines', 'accounting_tree',
        'company_info', 'company_settings', 'invoice_creators',
        'withdrawal_vouchers',
        'raw_materials', 'raw_material_categories'
      ];

      const tables = data.tables;
      const sortedTableNames = [
        ...tableOrder.filter(t => tables[t]),
        ...Object.keys(tables).filter(t => !tableOrder.includes(t))
      ];

      const getTableColumns = async (tableName: string): Promise<string[]> => {
        try {
          const result = await client.query(
            `SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position`,
            [tableName]
          );
          return result.rows.map((r: any) => r.column_name);
        } catch {
          return [];
        }
      };

      // ID mapping: per table, old_id -> new_id
      const idMaps: Record<string, Record<number, number>> = {};

      // FK column -> source table mapping for remapping references
      const fkColumnToTable: Record<string, string> = {
        'branch_id': 'branches',
        'from_branch_id': 'branches',
        'to_branch_id': 'branches',
        'client_id': 'clients',
        'supplier_id': 'suppliers',
        'product_id': 'products',
        'employee_id': 'employees',
        'category_id': 'product_categories',
        'sale_id': 'sales',
        'purchase_id': 'purchases',
        'transfer_id': 'branch_transfers',
        'entry_id': 'journal_entries',
        'voucher_id': 'supplier_payment_vouchers',
        'terminal_id': 'pos_terminals',
        'parent_id': 'accounting_tree',
      };

      for (const tableName of sortedTableNames) {
        const rows = tables[tableName];
        if (!rows || !Array.isArray(rows) || rows.length === 0) continue;
        if (['session', 'sessions', 'drizzle_migrations', 'users'].includes(tableName)) continue;

        try {
          const validColumns = await getTableColumns(tableName);
          if (validColumns.length === 0) {
            console.warn(`⚠️ جدول ${tableName} غير موجود في قاعدة البيانات - تخطي`);
            errors.push(`${tableName}: جدول غير موجود`);
            continue;
          }

          idMaps[tableName] = idMaps[tableName] || {};
          let insertedCount = 0;
          let mappedCount = 0;
          let skippedCount = 0;

          // Cache unique constraint columns by constraint name for conflict resolution
          const constraintColsCache: Record<string, string[]> = {};
          const getConstraintCols = async (constraintName: string): Promise<string[]> => {
            if (constraintColsCache[constraintName]) return constraintColsCache[constraintName];
            try {
              const r = await client.query(
                `SELECT column_name FROM information_schema.key_column_usage WHERE constraint_name = $1 ORDER BY ordinal_position`,
                [constraintName]
              );
              const cols = r.rows.map((row: any) => row.column_name);
              constraintColsCache[constraintName] = cols;
              return cols;
            } catch { return []; }
          };

          for (const row of rows) {
            try {
              const originalId = row.id;

              if ('user_id' in row) {
                row.user_id = userId;
              }

              if (targetBranchId && 'branch_id' in row) {
                row.branch_id = targetBranchId;
              }

              // Remap FK references using previously built ID maps
              for (const [fkCol, srcTable] of Object.entries(fkColumnToTable)) {
                if (fkCol in row && row[fkCol] !== null && idMaps[srcTable]) {
                  const oldRef = row[fkCol];
                  if (idMaps[srcTable][oldRef] !== undefined) {
                    row[fkCol] = idMaps[srcTable][oldRef];
                  }
                }
              }

              // Remove id to let PostgreSQL generate a new one
              const rowWithoutId = { ...row };
              delete rowWithoutId.id;

              const filteredRow: Record<string, any> = {};
              for (const [key, value] of Object.entries(rowWithoutId)) {
                if (validColumns.includes(key)) {
                  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
                    filteredRow[key] = JSON.stringify(value);
                  } else {
                    filteredRow[key] = value;
                  }
                }
              }

              if (Object.keys(filteredRow).length === 0) continue;

              const columns = Object.keys(filteredRow);
              const values = Object.values(filteredRow);
              const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
              const columnNames = columns.map(c => `"${c}"`).join(', ');

              const result = await client.query(
                `INSERT INTO "${tableName}" (${columnNames}) VALUES (${placeholders}) RETURNING id`,
                values
              );

              if (result.rows.length > 0) {
                const newId = result.rows[0].id;
                if (originalId !== undefined && originalId !== null) {
                  idMaps[tableName][originalId] = newId;
                }
                insertedCount++;
              }
            } catch (rowError: any) {
              if (rowError.code === '23505' && row.id !== undefined && rowError.constraint) {
                let foundExisting = false;
                try {
                  const ucCols = await getConstraintCols(rowError.constraint);
                  if (ucCols.length > 0) {
                    const whereParts: string[] = [];
                    const whereValues: any[] = [];
                    let valid = true;
                    for (const col of ucCols) {
                      const val = row[col];
                      if (val !== undefined) {
                        whereValues.push(typeof val === 'object' && val !== null ? JSON.stringify(val) : val);
                        whereParts.push(`"${col}" = $${whereValues.length}`);
                      } else {
                        valid = false;
                        break;
                      }
                    }
                    if (valid && whereParts.length > 0) {
                      if ('user_id' in row && !ucCols.includes('user_id')) {
                        whereValues.push(userId);
                        whereParts.push(`"user_id" = $${whereValues.length}`);
                      }
                      const existing = await client.query(
                        `SELECT id FROM "${tableName}" WHERE ${whereParts.join(' AND ')} LIMIT 1`,
                        whereValues
                      );
                      if (existing.rows.length > 0) {
                        idMaps[tableName][row.id] = existing.rows[0].id;
                        mappedCount++;
                        foundExisting = true;
                      }
                    }
                  }
                } catch (lookupErr: any) {
                  console.warn(`  🔍 ${tableName} lookup error: ${lookupErr.message?.substring(0, 80)}`);
                }
                if (!foundExisting) {
                  skippedCount++;
                  if (skippedCount <= 3) {
                    console.warn(`  ⚠️ ${tableName} تعارض: ${rowError.constraint} (id=${row.id})`);
                  }
                }
              } else {
                skippedCount++;
                if (skippedCount <= 3) {
                  console.warn(`  ⚠️ ${tableName} خطأ: ${rowError.message?.substring(0, 150)}`);
                }
              }
            }
          }

          if (insertedCount > 0 || mappedCount > 0) {
            if (insertedCount > 0) {
              details[tableName] = insertedCount;
              totalImported += insertedCount;
            }
            const parts = [];
            if (insertedCount > 0) parts.push(`${insertedCount} جديد`);
            if (mappedCount > 0) parts.push(`${mappedCount} مربوط`);
            if (skippedCount > 0) parts.push(`${skippedCount} خطأ`);
            console.log(`✅ ${tableName}: ${parts.join(', ')} (من ${rows.length})`);
          } else if (rows.length > 0) {
            console.warn(`⚠️ ${tableName}: 0/${rows.length} سجل (${skippedCount} خطأ)`);
            if (skippedCount > 0) {
              errors.push(`${tableName}: ${skippedCount} سجل خطأ`);
            }
          }
        } catch (tableError: any) {
          errors.push(`${tableName}: ${tableError.message}`);
          console.warn(`⚠️ خطأ في استيراد ${tableName}:`, tableError.message);
        }
      }

      const tablesImported = Object.keys(details).length;

      res.json({
        success: true,
        message: `تم استيراد ${totalImported} سجل من ${tablesImported} جدول بنجاح`,
        totalImported,
        tablesImported,
        tables: tablesImported,
        details,
        errors: errors.length > 0 ? errors : undefined
      });

      console.log(`✅ تم استيراد ${totalImported} سجل من ${tablesImported} جدول`);
      if (errors.length > 0) {
        console.log(`⚠️ أخطاء: ${errors.join(' | ')}`);
      }

      } finally {
        client.release();
      }

    } catch (error: any) {
      console.error('❌ خطأ في استيراد البيانات:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // ==================== End تصدير واستيراد بيانات ====================

  // Branches routes
  app.get("/api/branches", async (req: any, res: Response) => {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        return res.status(401).json({ message: "غير مسجل دخول" });
      }
      
      console.log(`🔥 جلب الفروع من PostgreSQL للمستخدم ${userId}`);
      // جلب الفروع من قاعدة البيانات PostgreSQL مباشرة حسب المستخدم
      const result = await safeQuery('SELECT * FROM branches WHERE user_id = $1 OR user_id IS NULL ORDER BY created_at DESC', [userId]);
      console.log(`✅ تم جلب ${result.rows.length} فرع من قاعدة البيانات للمستخدم ${userId}`);
      const branches = result.rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        address: row.address,
        phone: row.phone,
        isActive: row.is_active ?? true,
        managerName: row.manager_name,
        openingDate: row.opening_date,
        created_at: row.created_at,
        userId: row.user_id
      }));
      res.json(branches);
    } catch (error: any) {
      console.error("❌ خطأ في جلب الفروع:", error);
      res.status(500).json({ message: "Failed to fetch branches", error: error.message });
    }
  });

  app.get("/api/branches/:id", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.id);
      const result = await safeQuery('SELECT * FROM branches WHERE id = $1', [branchId]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found" });
      }

      const row = result.rows[0];
      const branch = {
        id: row.id,
        name: row.name,
        code: row.code,
        address: row.address,
        phone: row.phone,
        isActive: row.is_active ?? true,
        managerName: row.manager_name,
        openingDate: row.opening_date,
        createdAt: row.created_at
      };
      
      res.json(branch);
    } catch (error: any) {
      console.error("Error fetching branch:", error);
      res.status(500).json({ message: "Failed to fetch branch", error: error.message });
    }
  });

  // API للتحقق من كود الفرع - للدخول المباشر
  app.post("/api/branches/verify-code", async (req, res) => {
    try {
      const { branchId, code } = req.body;
      
      if (!branchId || !code) {
        return res.status(400).json({ success: false, error: "يرجى إدخال رقم الفرع والكود" });
      }
      
      
      const result = await safeQuery(
        'SELECT id, code, name, user_id FROM branches WHERE id = $1',
        [branchId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, error: "الفرع غير موجود" });
      }
      
      const branch = result.rows[0];
      
      if (branch.code !== code.trim()) {
        return res.status(401).json({ success: false, error: "كود الفرع غير صحيح" });
      }
      
      // الكود صحيح - إرجاع النجاح
      res.json({ 
        success: true, 
        branchName: branch.name,
        verifiedCode: code.trim()
      });
    } catch (error) {
      console.error("Error verifying branch code:", error);
      res.status(500).json({ success: false, error: "فشل في التحقق من الكود" });
    }
  });

  app.post("/api/branches", async (req: any, res: Response) => {
    try {
      const userId = req.session?.userId;
      if (!userId) {
        return res.status(401).json({ message: "غير مسجل دخول" });
      }
      
      const { name, code, address, phone, isActive, managerName, openingDate } = req.body;
      
      // استخدام الكود المدخل من المستخدم أو توليد كود تلقائي
      let branchCode = code;
      if (!branchCode) {
        const countResult = await safeQuery('SELECT COUNT(*) FROM branches WHERE user_id = $1', [userId]);
        const branchCount = parseInt(countResult.rows[0].count) + 1;
        branchCode = `${branchCount}`;
      }
      
      // التحقق من أن الكود غير مستخدم
      const existingBranch = await safeQuery(
        'SELECT id FROM branches WHERE code = $1 AND user_id = $2',
        [branchCode, userId]
      );
      if (existingBranch.rows.length > 0) {
        return res.status(400).json({ message: "هذا الكود مستخدم بالفعل" });
      }
      
      const result = await safeQuery(
        `INSERT INTO branches (name, code, address, phone, is_active, manager_name, opening_date, user_id, created_at) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW()) 
         RETURNING *`,
        [name, branchCode, address || null, phone || null, isActive ?? true, managerName || null, openingDate || null, userId]
      );
      
      const branch = {
        id: result.rows[0].id,
        name: result.rows[0].name,
        code: result.rows[0].code,
        address: result.rows[0].address,
        phone: result.rows[0].phone,
        isActive: result.rows[0].is_active,
        managerName: result.rows[0].manager_name,
        openingDate: result.rows[0].opening_date,
        created_at: result.rows[0].created_at
      };
      
      res.status(201).json(branch);
    } catch (error: any) {
      console.error("Error creating branch:", error);
      res.status(500).json({ message: "Failed to create branch", error: error.message });
    }
  });

  app.put("/api/branches/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const { name, code, address, phone, isActive, managerName, openingDate } = req.body;
      
      const userId = (req as any).session?.userId;
      if (code) {
        const existingBranch = await safeQuery(
          'SELECT id FROM branches WHERE code = $1 AND id != $2 AND user_id = $3',
          [code, id, userId]
        );
        if (existingBranch.rows.length > 0) {
          return res.status(400).json({ message: "هذا الكود مستخدم بالفعل في فرع آخر" });
        }
      }
      
      const result = await safeQuery(
        `UPDATE branches 
         SET name = $1, code = $2, address = $3, phone = $4, is_active = $5, manager_name = $6, opening_date = $7
         WHERE id = $8
         RETURNING *`,
        [name, code, address || null, phone || null, isActive ?? true, managerName || null, openingDate || null, id]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found" });
      }
      
      const branch = {
        id: result.rows[0].id,
        name: result.rows[0].name,
        code: result.rows[0].code,
        address: result.rows[0].address,
        phone: result.rows[0].phone,
        isActive: result.rows[0].is_active,
        managerName: result.rows[0].manager_name,
        openingDate: result.rows[0].opening_date,
        created_at: result.rows[0].created_at
      };
      
      res.json(branch);
    } catch (error: any) {
      console.error("Error updating branch:", error);
      res.status(500).json({ message: "Failed to update branch", error: error.message });
    }
  });

  app.patch("/api/branches/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const { name, code, address, phone, isActive, managerName, openingDate } = req.body;
      
      const userId = (req as any).session?.userId;
      if (code) {
        const existingBranch = await safeQuery(
          'SELECT id FROM branches WHERE code = $1 AND id != $2 AND user_id = $3',
          [code, id, userId]
        );
        if (existingBranch.rows.length > 0) {
          return res.status(400).json({ message: "هذا الكود مستخدم بالفعل في فرع آخر" });
        }
      }
      
      const result = await safeQuery(
        `UPDATE branches 
         SET name = $1, code = $2, address = $3, phone = $4, is_active = $5, manager_name = $6, opening_date = $7
         WHERE id = $8
         RETURNING *`,
        [name, code, address || null, phone || null, isActive ?? true, managerName || null, openingDate || null, id]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found" });
      }
      
      const branch = {
        id: result.rows[0].id,
        name: result.rows[0].name,
        code: result.rows[0].code,
        address: result.rows[0].address,
        phone: result.rows[0].phone,
        isActive: result.rows[0].is_active,
        managerName: result.rows[0].manager_name,
        openingDate: result.rows[0].opening_date,
        created_at: result.rows[0].created_at
      };
      
      res.json(branch);
    } catch (error: any) {
      console.error("Error updating branch:", error);
      res.status(500).json({ message: "Failed to update branch", error: error.message });
    }
  });

  app.delete("/api/branches/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId;
      
      if (!userId) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      
      // التحقق من أن الفرع ينتمي للمستخدم
      const branchCheck = await safeQuery('SELECT id FROM branches WHERE id = $1 AND user_id = $2', [id, userId]);
      if (branchCheck.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found or unauthorized" });
      }
      
      // حذف جميع البيانات المرتبطة بالفرع أولاً
      console.log(`🗑️ حذف الفرع ${id} مع جميع البيانات المرتبطة...`);
      
      // 1. حذف تحويلات المخزون المرتبطة بالفرع (المرسلة والمستقبلة)
      const transfers = await safeQuery('DELETE FROM branch_transfers WHERE from_branch_id = $1 OR to_branch_id = $1', [id]);
      console.log(`✅ تم حذف ${transfers.rowCount} تحويل مخزون للفرع ${id}`);
      
      // 2. حذف عناصر فواتير المبيعات الفرعية
      const branchSaleItems = await safeQuery(`
        DELETE FROM branch_sale_items 
        WHERE sale_id IN (SELECT id FROM branch_sales WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${branchSaleItems.rowCount} عنصر فاتورة مبيعات فرعية للفرع ${id}`);
      
      // 2b. حذف فواتير المبيعات من جدول branch_sales
      const branchSales = await safeQuery('DELETE FROM branch_sales WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchSales.rowCount} فاتورة مبيعات فرعية للفرع ${id}`);
      
      // 2b. حذف فواتير المبيعات من جدول sales
      const sales = await safeQuery('DELETE FROM sales WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${sales.rowCount} فاتورة مبيعات رئيسية للفرع ${id}`);
      
      // 3. حذف سندات صرف الموردين المرتبطة
      const supplierPayments = await safeQuery('DELETE FROM supplier_payment_vouchers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${supplierPayments.rowCount} سند صرف مورد للفرع ${id}`);
      
      // 4. حذف أوامر الشراء
      const purchaseOrders = await safeQuery(`
        DELETE FROM purchase_orders 
        WHERE supplier_id IN (SELECT id FROM suppliers WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${purchaseOrders.rowCount} أمر شراء للفرع ${id}`);
      
      // 5. حذف سندات استلام البضائع (بناءً على supplier_id و branch_id)
      const goodsReceipts1 = await safeQuery(`
        DELETE FROM goods_receipt_vouchers 
        WHERE supplier_id IN (SELECT id FROM suppliers WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${goodsReceipts1.rowCount} سند استلام (supplier) للفرع ${id}`);
      
      const goodsReceipts2 = await safeQuery('DELETE FROM goods_receipt_vouchers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${goodsReceipts2.rowCount} سند استلام (branch) للفرع ${id}`);
      
      // 6. حذف فواتير المشتريات المرتبطة بالفرع مباشرة
      const purchases1 = await safeQuery('DELETE FROM purchases WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${purchases1.rowCount} فاتورة مشتريات مباشرة للفرع ${id}`);
      
      // 6b. حذف فواتير المشتريات المرتبطة بموردي الفرع
      const purchases2 = await safeQuery(`
        DELETE FROM purchases 
        WHERE supplier_id IN (SELECT id FROM suppliers WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${purchases2.rowCount} فاتورة مشتريات لموردي الفرع ${id}`);
      
      // 7. حذف منتجات الفروع المرتبطة بالفرع مباشرة
      const branchProducts = await safeQuery('DELETE FROM branch_products WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchProducts.rowCount} منتج فرعي للفرع ${id}`);
      
      // 8. حذف فئات المنتجات المرتبطة بالفرع
      const productCategories = await safeQuery('DELETE FROM branch_product_categories WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${productCategories.rowCount} فئة منتج للفرع ${id}`);
      
      // 9. حذف المنتجات المرتبطة
      const products = await safeQuery('DELETE FROM products WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${products.rowCount} منتج للفرع ${id}`);
      
      // 10. حذف سندات القبض للعملاء المرتبطة بالفرع
      const receiptVouchers = await safeQuery('DELETE FROM client_receipt_vouchers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${receiptVouchers.rowCount} سند قبض للفرع ${id}`);
      
      // 11. حذف العملاء المرتبطين
      const clients = await safeQuery('DELETE FROM branch_clients WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${clients.rowCount} عميل للفرع ${id}`);
      
      // 12. حذف الموردين من جدول suppliers الرئيسي
      const mainSuppliers = await safeQuery('DELETE FROM suppliers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${mainSuppliers.rowCount} مورد رئيسي للفرع ${id}`);
      
      // 13. حذف الموردين من جدول branch_suppliers
      const branchSuppliers = await safeQuery('DELETE FROM branch_suppliers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchSuppliers.rowCount} مورد فرعي للفرع ${id}`);
      
      // 14. حذف رواتب الموظفين المرتبطين بالفرع
      const employeeSalaries = await safeQuery(`
        DELETE FROM salaries 
        WHERE employee_id IN (SELECT id FROM employees WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${employeeSalaries.rowCount} راتب للموظفين للفرع ${id}`);
      
      // 15. حذف خصومات الموظفين المرتبطين بالفرع
      const employeeDeductions = await safeQuery(`
        DELETE FROM deductions 
        WHERE employee_id IN (SELECT id FROM employees WHERE branch_id = $1)
      `, [id]);
      console.log(`✅ تم حذف ${employeeDeductions.rowCount} خصم للموظفين للفرع ${id}`);
      
      // 16. حذف الموظفين المرتبطين بالفرع
      const employees = await safeQuery('DELETE FROM employees WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${employees.rowCount} موظف للفرع ${id}`);
      
      // 17. حذف صلاحيات الفرع
      const branchPermissions = await safeQuery('DELETE FROM branch_permissions WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchPermissions.rowCount} صلاحية للفرع ${id}`);
      
      // 18. حذف رواتب الفرع (branch_salaries)
      const branchSalaries = await safeQuery('DELETE FROM branch_salaries WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchSalaries.rowCount} راتب فرعي للفرع ${id}`);
      
      // 19. حذف خصومات الفرع (branch_deductions)
      const branchDeductions = await safeQuery('DELETE FROM branch_deductions WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchDeductions.rowCount} خصم فرعي للفرع ${id}`);
      
      // 20. حذف بدلات الفرع (branch_allowances)
      const branchAllowances = await safeQuery('DELETE FROM branch_allowances WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchAllowances.rowCount} بدل للفرع ${id}`);
      
      // 21. حذف حضور موظفي الفرع (branch_employee_attendance)
      const branchAttendance = await safeQuery('DELETE FROM branch_employee_attendance WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchAttendance.rowCount} سجل حضور للفرع ${id}`);
      
      // 22. حذف موظفي الفرع (branch_employees)
      const branchEmployees = await safeQuery('DELETE FROM branch_employees WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${branchEmployees.rowCount} موظف فرعي للفرع ${id}`);
      
      // 23. حذف العملاء الرئيسيين (clients)
      const mainClients = await safeQuery('DELETE FROM clients WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${mainClients.rowCount} عميل رئيسي للفرع ${id}`);
      
      // 24. حذف تحويلات المخزون (inventory_transfers)
      const inventoryTransfers = await safeQuery('DELETE FROM inventory_transfers WHERE from_branch_id = $1 OR to_branch_id = $1', [id]);
      console.log(`✅ تم حذف ${inventoryTransfers.rowCount} تحويل مخزون للفرع ${id}`);
      
      // 25. حذف مبيعات نقاط البيع (pos_sales)
      const posSales = await safeQuery('DELETE FROM pos_sales WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${posSales.rowCount} مبيعات نقطة بيع للفرع ${id}`);
      
      // 26. حذف نقاط البيع (pos_terminals)
      const posTerminals = await safeQuery('DELETE FROM pos_terminals WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${posTerminals.rowCount} نقطة بيع للفرع ${id}`);
      
      // 27. حذف سندات الصرف (withdrawal_vouchers)
      const withdrawalVouchers = await safeQuery('DELETE FROM withdrawal_vouchers WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${withdrawalVouchers.rowCount} سند صرف للفرع ${id}`);
      
      // 28. حذف فئات المنتجات الرئيسية (product_categories)
      const mainProductCategories = await safeQuery('DELETE FROM product_categories WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${mainProductCategories.rowCount} فئة منتج رئيسية للفرع ${id}`);
      
      // 29. حذف شجرة الحسابات (accounting_tree)
      const accountingTree = await safeQuery('DELETE FROM accounting_tree WHERE branch_id = $1', [id]);
      console.log(`✅ تم حذف ${accountingTree.rowCount} حساب للفرع ${id}`);
      
      // 30. حذف الفرع نفسه
      const result = await safeQuery('DELETE FROM branches WHERE id = $1 AND user_id = $2 RETURNING id, name', [id, userId]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found" });
      }
      
      console.log(`✅ تم حذف الفرع ${result.rows[0].name} بنجاح مع جميع بياناته`);
      res.json({ 
        message: "تم حذف الفرع وجميع البيانات المرتبطة بنجاح",
        deleted: {
          transfers: transfers.rowCount,
          branchSaleItems: branchSaleItems.rowCount,
          branchSales: branchSales.rowCount,
          sales: sales.rowCount,
          supplierPayments: supplierPayments.rowCount,
          purchaseOrders: purchaseOrders.rowCount,
          goodsReceipts: goodsReceipts1.rowCount + goodsReceipts2.rowCount,
          purchases: purchases1.rowCount + purchases2.rowCount,
          branchProducts: branchProducts.rowCount,
          productCategories: productCategories.rowCount,
          products: products.rowCount,
          receiptVouchers: receiptVouchers.rowCount,
          clients: clients.rowCount,
          suppliers: mainSuppliers.rowCount + branchSuppliers.rowCount,
          employees: employees.rowCount,
          salaries: employeeSalaries.rowCount,
          deductions: employeeDeductions.rowCount,
          permissions: branchPermissions.rowCount
        }
      });
    } catch (error: any) {
      console.error("Error deleting branch:", error);
      res.status(500).json({ message: "فشل حذف الفرع", error: error.message });
    }
  });

  // Branch Clients endpoint - عملاء الفرع
  app.get("/api/branches/:branchId/clients", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const result = await safeQuery(
        'SELECT * FROM clients WHERE branch_id = $1 ORDER BY name',
        [branchId]
      );
      res.json(result.rows);
    } catch (error: any) {
      console.error("Error fetching branch clients:", error);
      res.status(500).json({ message: "فشل جلب عملاء الفرع", error: error.message });
    }
  });

  // Branch Products endpoint - منتجات الفرع
  app.get("/api/branches/:branchId/products", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const result = await safeQuery(
        'SELECT * FROM products WHERE branch_id = $1 ORDER BY name',
        [branchId]
      );
      res.json(result.rows);
    } catch (error: any) {
      console.error("Error fetching branch products:", error);
      res.status(500).json({ message: "فشل جلب منتجات الفرع", error: error.message });
    }
  });

  // Branch Sales endpoint - مبيعات الفرع
  app.get("/api/branches/:branchId/sales", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const result = await safeQuery(
        'SELECT * FROM sales WHERE branch_id = $1 ORDER BY date DESC',
        [branchId]
      );
      res.json(result.rows);
    } catch (error: any) {
      console.error("Error fetching branch sales:", error);
      res.status(500).json({ message: "فشل جلب مبيعات الفرع", error: error.message });
    }
  });

  // Branch Permissions endpoints - صلاحيات الفروع
  app.get("/api/branches/:branchId/permissions", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      
      // Check if branch exists first
      const branchCheck = await safeQuery('SELECT id FROM branches WHERE id = $1', [branchId]);
      if (branchCheck.rows.length === 0) {
        // Branch doesn't exist - return empty array with all enabled by default
        return res.json([]);
      }
      
      const result = await safeQuery(
        'SELECT * FROM branch_permissions WHERE branch_id = $1 ORDER BY section_id',
        [branchId]
      );
      
      // If no permissions exist, create default ones
      if (result.rows.length === 0) {
        const sections = ['products', 'sales', 'purchases', 'inventory', 'clients', 'suppliers', 'employees', 'expenses'];
        
        for (const section of sections) {
          await safeQuery(
            'INSERT INTO branch_permissions (branch_id, section_id, is_enabled) VALUES ($1, $2, $3)',
            [branchId, section, true]
          );
        }
        
        const newResult = await safeQuery(
          'SELECT * FROM branch_permissions WHERE branch_id = $1 ORDER BY section_id',
          [branchId]
        );
        
        res.json(newResult.rows);
      } else {
        res.json(result.rows);
      }
    } catch (error: any) {
      console.error("Error fetching branch permissions:", error);
      res.status(500).json({ message: "Failed to fetch permissions", error: error.message });
    }
  });
  
  app.put("/api/branches/:branchId/permissions/:section", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const section = req.params.section;
      const { is_enabled } = req.body;
      
      // Check if branch exists first
      const branchCheck = await safeQuery('SELECT id FROM branches WHERE id = $1', [branchId]);
      if (branchCheck.rows.length === 0) {
        return res.status(404).json({ message: "Branch not found" });
      }
      
      const result = await safeQuery(
        `UPDATE branch_permissions 
         SET is_enabled = $1, updated_at = CURRENT_TIMESTAMP 
         WHERE branch_id = $2 AND section_id = $3 
         RETURNING *`,
        [is_enabled, branchId, section]
      );
      
      if (result.rows.length === 0) {
        // Create if doesn't exist
        const insertResult = await safeQuery(
          'INSERT INTO branch_permissions (branch_id, section_id, is_enabled) VALUES ($1, $2, $3) RETURNING *',
          [branchId, section, is_enabled]
        );
        return res.json(insertResult.rows[0]);
      }
      
      res.json(result.rows[0]);
    } catch (error: any) {
      console.error("Error updating branch permission:", error);
      res.status(500).json({ message: "Failed to update permission", error: error.message });
    }
  });

  // Branch Employees endpoints - موظفي الفرع فقط - محفوظ مباشرة في PostgreSQL
  app.get("/api/branches/:branchId/employees", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      // جلب الموظفين مباشرة من قاعدة البيانات
      const branchEmployees = await dbStorage.getEmployeesByBranch(branchId);
      res.json(branchEmployees);
    } catch (error: any) {
      console.error("Error fetching branch employees:", error);
      res.status(500).json({ message: "Failed to fetch employees", error: error.message });
    }
  });

  app.post("/api/branches/:branchId/employees", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      // إضافة branchId تلقائياً للموظف
      const employeeData = { ...req.body, branchId };
      
      // حفظ مباشرة في PostgreSQL
      const employee = await dbStorage.createEmployee(employeeData);
      res.status(201).json(employee);
    } catch (error: any) {
      console.error("Error creating branch employee:", error);
      res.status(500).json({ message: "Failed to create employee", error: error.message });
    }
  });

  app.put("/api/branches/:branchId/employees/:employeeId", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const employeeId = parseInt(req.params.employeeId);
      
      // التحقق من أن الموظف ينتمي للفرع - من قاعدة البيانات مباشرة
      const employee = await dbStorage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      if (employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }
      
      // تحديث الموظف مباشرة في PostgreSQL
      const updatedEmployee = await dbStorage.updateEmployee(employeeId, { ...req.body, branchId });
      res.json(updatedEmployee);
    } catch (error: any) {
      console.error("Error updating branch employee:", error);
      res.status(500).json({ message: "Failed to update employee", error: error.message });
    }
  });

  app.delete("/api/branches/:branchId/employees/:employeeId", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const employeeId = parseInt(req.params.employeeId);
      
      // التحقق من أن الموظف ينتمي للفرع - من قاعدة البيانات مباشرة
      const employee = await dbStorage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      if (employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }
      
      // حذف مباشرة من PostgreSQL
      const success = await dbStorage.deleteEmployee(employeeId);
      if (!success) {
        return res.status(404).json({ message: "Failed to delete employee" });
      }
      res.json({ message: "Employee deleted successfully" });
    } catch (error: any) {
      console.error("Error deleting branch employee:", error);
      res.status(500).json({ message: "Failed to delete employee", error: error.message });
    }
  });

  // ربط موظف بالفرع (تحديث branchId)
  app.post("/api/branches/:branchId/link-employee", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const { employeeId } = req.body;
      
      // التحقق من وجود الموظف
      const employee = await storage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "الموظف غير موجود" });
      }
      
      // التحقق من وجود الفرع
      const branch = await storage.getBranch(branchId);
      if (!branch) {
        return res.status(404).json({ message: "الفرع غير موجود" });
      }
      
      // ربط الموظف بالفرع
      const updatedEmployee = storage.updateEmployee(employeeId, { branchId });
      console.log(`✅ تم ربط الموظف ${employee.name} (ID: ${employeeId}) بالفرع ${branch.name} (ID: ${branchId})`);
      
      res.json({ 
        success: true, 
        message: `تم ربط الموظف ${employee.name} بالفرع ${branch.name}`,
        employee: updatedEmployee 
      });
    } catch (error: any) {
      console.error("Error linking employee to branch:", error);
      res.status(500).json({ message: "Failed to link employee", error: error.message });
    }
  });

  // فك ربط موظف من الفرع (جعل branchId = null)
  app.post("/api/branches/:branchId/unlink-employee", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const { employeeId } = req.body;
      
      // التحقق من وجود الموظف
      const employee = await storage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "الموظف غير موجود" });
      }
      
      // التحقق من أن الموظف ينتمي لهذا الفرع
      if (employee.branchId !== branchId) {
        return res.status(403).json({ message: "الموظف لا ينتمي لهذا الفرع" });
      }
      
      // فك ربط الموظف من الفرع
      const updatedEmployee = storage.updateEmployee(employeeId, { branchId: null });
      console.log(`✅ تم فك ربط الموظف ${employee.name} (ID: ${employeeId}) من الفرع`);
      
      res.json({ 
        success: true, 
        message: `تم فك ربط الموظف ${employee.name} من الفرع`,
        employee: updatedEmployee 
      });
    } catch (error: any) {
      console.error("Error unlinking employee from branch:", error);
      res.status(500).json({ message: "Failed to unlink employee", error: error.message });
    }
  });

  app.get("/api/branches/:branchId/employees/:employeeId", async (req: Request, res: Response) => {
    try {
      const employeeId = parseInt(req.params.employeeId);
      const employee = await storage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error: any) {
      console.error("Error fetching employee:", error);
      res.status(500).json({ message: "Failed to fetch employee", error: error.message });
    }
  });

  app.get("/api/branches/:branchId/employees/:employeeId/salaries", async (req: Request, res: Response) => {
    try {
      const employeeId = parseInt(req.params.employeeId);
      const allSalaries = await dbStorage.getAllSalaries();
      const employeeSalaries = allSalaries.filter((s: any) => s.employeeId === employeeId);
      res.json(employeeSalaries);
    } catch (error: any) {
      console.error("Error fetching employee salaries:", error);
      res.status(500).json({ message: "Failed to fetch salaries", error: error.message });
    }
  });

  app.get("/api/branches/:branchId/employees/:employeeId/allowances", async (req: Request, res: Response) => {
    try {
      const employeeId = parseInt(req.params.employeeId);
      // For now, return empty array as allowances system needs to be implemented
      res.json([]);
    } catch (error: any) {
      console.error("Error fetching employee allowances:", error);
      res.status(500).json({ message: "Failed to fetch allowances", error: error.message });
    }
  });

  app.get("/api/branches/:branchId/employees/:employeeId/deductions", async (req: Request, res: Response) => {
    try {
      const employeeId = parseInt(req.params.employeeId);
      const allDeductions = await dbStorage.getAllDeductions();
      const employeeDeductions = allDeductions.filter((d: any) => d.employeeId === employeeId);
      res.json(employeeDeductions);
    } catch (error: any) {
      console.error("Error fetching employee deductions:", error);
      res.status(500).json({ message: "Failed to fetch deductions", error: error.message });
    }
  });

  // Branch Employee Debts endpoints - ديون موظفي الفرع فقط
  app.get("/api/branches/:branchId/employee-debts", async (req: Request, res: Response) => {
    try {
      
      const branchId = parseInt(req.params.branchId);
      
      // جلب الديون من قاعدة البيانات
      const result = await safeQuery(`
        SELECT d.*, e.name as employee_name
        FROM debts d
        LEFT JOIN employees e ON d.debtor_id = e.id
        WHERE d.branch_id = $1 AND d.debtor_type = 'employee'
        ORDER BY d.created_at DESC
      `, [branchId]);
      
      const debts = result.rows.map(debt => ({
        id: debt.id,
        debtorType: debt.debtor_type,
        debtorId: debt.debtor_id,
        debtorName: debt.debtor_name,
        type: debt.type,
        amount: debt.amount,
        remainingAmount: debt.remaining_amount,
        description: debt.description,
        dueDate: debt.due_date,
        date: debt.due_date,
        status: debt.status,
        notes: debt.notes,
        installments: debt.installments,
        monthlyDeduction: debt.monthly_deduction,
        branchId: debt.branch_id,
        debtItems: debt.debt_items,
        createdAt: debt.created_at,
        updatedAt: debt.updated_at,
        employeeName: debt.employee_name || debt.debtor_name
      }));
      
      res.json(debts);
    } catch (error: any) {
      console.error("Error fetching branch employee debts:", error);
      res.status(500).json({ message: "Failed to fetch employee debts", error: error.message });
    }
  });

  app.post("/api/branches/:branchId/employee-debts", async (req: Request, res: Response) => {
    try {
      
      const branchId = parseInt(req.params.branchId);
      const userId = req.session.userId;
      const { debtorId, employeeId, type, amount, debtItems, description, dueDate, notes, installments, monthlyDeduction, remainingAmount, status } = req.body;
      
      const empId = debtorId || employeeId;
      const employee = await storage.getEmployee(empId);
      
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // التحقق من أن الموظف ينتمي للفرع
      if (employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }

      // حفظ الدين في قاعدة البيانات
      const result = await safeQuery(`
        INSERT INTO debts (
          debtor_type, debtor_id, debtor_name, type, amount, remaining_amount,
          description, due_date, status, notes, installments, monthly_deduction,
          branch_id, user_id, debt_items, currency, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, NOW(), NOW()
        ) RETURNING *
      `, [
        'employee',
        empId,
        employee.name,
        type || 'قرض',
        amount,
        remainingAmount || amount,
        description || '',
        dueDate || new Date().toISOString().split('T')[0],
        status || 'active',
        notes || '',
        installments || 1,
        monthlyDeduction || 0,
        branchId,
        userId,
        JSON.stringify(debtItems || []),
        'SAR'
      ]);

      const debt = result.rows[0];
      console.log(`✅ تم إنشاء دين جديد للموظف ${employee.name} بمبلغ ${amount}`);
      
      const debtWithEmployeeName = {
        id: debt.id,
        debtorType: debt.debtor_type,
        debtorId: debt.debtor_id,
        debtorName: debt.debtor_name,
        type: debt.type,
        amount: debt.amount,
        remainingAmount: debt.remaining_amount,
        description: debt.description,
        dueDate: debt.due_date,
        status: debt.status,
        notes: debt.notes,
        installments: debt.installments,
        monthlyDeduction: debt.monthly_deduction,
        branchId: debt.branch_id,
        debtItems: debt.debt_items,
        createdAt: debt.created_at,
        updatedAt: debt.updated_at,
        employeeName: employee.name
      };
      
      res.status(201).json(debtWithEmployeeName);
    } catch (error: any) {
      console.error("Error creating branch employee debt:", error);
      res.status(500).json({ message: "Failed to create employee debt", error: error.message });
    }
  });

  app.put("/api/branches/:branchId/employee-debts/:debtId", async (req: Request, res: Response) => {
    try {
      
      const branchId = parseInt(req.params.branchId);
      const debtId = parseInt(req.params.debtId);
      const { amount, remainingAmount, status, notes, description, installments, monthlyDeduction } = req.body;
      
      // التحقق من وجود الدين وأنه ينتمي للفرع
      const checkResult = await safeQuery(
        'SELECT * FROM debts WHERE id = $1 AND branch_id = $2',
        [debtId, branchId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ message: "Debt not found" });
      }
      
      // تحديث الدين
      const result = await safeQuery(`
        UPDATE debts SET
          amount = COALESCE($1, amount),
          remaining_amount = COALESCE($2, remaining_amount),
          status = COALESCE($3, status),
          notes = COALESCE($4, notes),
          description = COALESCE($5, description),
          installments = COALESCE($6, installments),
          monthly_deduction = COALESCE($7, monthly_deduction),
          updated_at = NOW()
        WHERE id = $8 AND branch_id = $9
        RETURNING *
      `, [amount, remainingAmount, status, notes, description, installments, monthlyDeduction, debtId, branchId]);
      
      const debt = result.rows[0];
      console.log(`✅ تم تحديث الدين ${debtId}`);
      
      res.json({
        id: debt.id,
        debtorType: debt.debtor_type,
        debtorId: debt.debtor_id,
        debtorName: debt.debtor_name,
        type: debt.type,
        amount: debt.amount,
        remainingAmount: debt.remaining_amount,
        description: debt.description,
        status: debt.status,
        notes: debt.notes,
        installments: debt.installments,
        monthlyDeduction: debt.monthly_deduction,
        createdAt: debt.created_at,
        updatedAt: debt.updated_at
      });
    } catch (error: any) {
      console.error("Error updating branch employee debt:", error);
      res.status(500).json({ message: "Failed to update employee debt", error: error.message });
    }
  });

  app.delete("/api/branches/:branchId/employee-debts/:debtId", async (req: Request, res: Response) => {
    try {
      
      const branchId = parseInt(req.params.branchId);
      const debtId = parseInt(req.params.debtId);
      
      // التحقق من وجود الدين وأنه ينتمي للفرع
      const checkResult = await safeQuery(
        'SELECT * FROM debts WHERE id = $1 AND branch_id = $2',
        [debtId, branchId]
      );
      
      if (checkResult.rows.length === 0) {
        return res.status(404).json({ message: "Debt not found" });
      }
      
      // حذف الدين
      await safeQuery('DELETE FROM debts WHERE id = $1 AND branch_id = $2', [debtId, branchId]);
      console.log(`✅ تم حذف الدين ${debtId}`);
      
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error deleting branch employee debt:", error);
      res.status(500).json({ message: "Failed to delete employee debt", error: error.message });
    }
  });

  // Branch Salaries endpoints - رواتب موظفي الفرع فقط (يحفظ في قاعدة البيانات)
  app.get("/api/branches/:branchId/salaries", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const allSalaries = await dbStorage.getAllSalaries();
      const employees = await dbStorage.getEmployeesByBranch(branchId);
      
      // فلترة الموظفين حسب الفرع
      const branchEmployeeIds = employees.map(emp => emp.id);
      
      // فلترة الرواتب للموظفين في هذا الفرع
      const branchSalaries = allSalaries.filter((salary: any) => 
        branchEmployeeIds.includes(salary.employeeId)
      );
      
      res.json(branchSalaries);
    } catch (error: any) {
      console.error("Error fetching branch salaries:", error);
      res.status(500).json({ message: "Failed to fetch salaries", error: error.message });
    }
  });

  app.post("/api/branches/:branchId/salaries", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const { employeeId, paidDate, ...restBody } = req.body;
      
      // التحقق من أن الموظف ينتمي للفرع
      const employee = await dbStorage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      if (employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }
      
      // تحويل paidDate من نص إلى تاريخ بشكل آمن
      let convertedPaidDate = null;
      if (paidDate && paidDate !== '' && paidDate !== 'null') {
        try {
          convertedPaidDate = new Date(paidDate);
          if (isNaN(convertedPaidDate.getTime())) {
            convertedPaidDate = null;
          }
        } catch (e) {
          convertedPaidDate = null;
        }
      }
      
      const salaryData = {
        ...restBody,
        employeeId,
        paidDate: convertedPaidDate
      };
      
      const salary = await dbStorage.createSalary(salaryData);
      res.status(201).json(salary);
    } catch (error: any) {
      console.error("Error creating branch salary:", error);
      res.status(500).json({ message: "Failed to create salary", error: error.message });
    }
  });

  app.put("/api/branches/:branchId/salaries/:salaryId", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const salaryId = parseInt(req.params.salaryId);
      
      // الحصول على الراتب الحالي
      const currentSalary = await dbStorage.getSalary(salaryId);
      if (!currentSalary) {
        return res.status(404).json({ message: "Salary not found" });
      }
      
      // التحقق من أن الموظف ينتمي للفرع
      const employee = await dbStorage.getEmployee(currentSalary.employeeId);
      if (!employee || employee.branchId !== branchId) {
        return res.status(403).json({ message: "Salary does not belong to this branch" });
      }
      
      // تحويل paidDate من نص إلى تاريخ بشكل آمن
      const { paidDate, ...restBody } = req.body;
      let convertedPaidDate = null;
      if (paidDate && paidDate !== '' && paidDate !== 'null') {
        try {
          convertedPaidDate = new Date(paidDate);
          if (isNaN(convertedPaidDate.getTime())) {
            convertedPaidDate = null;
          }
        } catch (e) {
          convertedPaidDate = null;
        }
      }
      
      const salaryData = {
        ...restBody,
        paidDate: convertedPaidDate
      };
      
      const salary = await dbStorage.updateSalary(salaryId, salaryData);
      if (!salary) {
        return res.status(404).json({ message: "Salary not found" });
      }
      res.json(salary);
    } catch (error: any) {
      console.error("Error updating branch salary:", error);
      res.status(500).json({ message: "Failed to update salary", error: error.message });
    }
  });

  app.delete("/api/branches/:branchId/salaries/:salaryId", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const salaryId = parseInt(req.params.salaryId);
      
      // الحصول على الراتب الحالي
      const currentSalary = await dbStorage.getSalary(salaryId);
      if (!currentSalary) {
        return res.status(404).json({ message: "Salary not found" });
      }
      
      // التحقق من أن الموظف ينتمي للفرع
      const employee = await dbStorage.getEmployee(currentSalary.employeeId);
      if (!employee || employee.branchId !== branchId) {
        return res.status(403).json({ message: "Salary does not belong to this branch" });
      }
      
      const success = await dbStorage.deleteSalary(salaryId);
      if (!success) {
        return res.status(404).json({ message: "Failed to delete salary" });
      }
      res.json({ success: true });
    } catch (error: any) {
      console.error("Error deleting branch salary:", error);
      res.status(500).json({ message: "Failed to delete salary", error: error.message });
    }
  });

  // Branch Deductions endpoints - خصومات موظفي الفرع فقط (يحفظ في قاعدة البيانات)
  app.get("/api/branches/:branchId/deductions", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const allDeductions = await dbStorage.getAllDeductions();
      const employees = await dbStorage.getEmployeesByBranch(branchId);
      
      // فلترة الموظفين حسب الفرع
      const branchEmployeeIds = employees.map(emp => emp.id);
      
      // فلترة الخصومات للموظفين في هذا الفرع
      const branchDeductions = allDeductions.filter((deduction: any) => 
        branchEmployeeIds.includes(deduction.employeeId)
      );
      
      res.json(branchDeductions);
    } catch (error: any) {
      console.error("Error fetching branch deductions:", error);
      res.status(500).json({ message: "Failed to fetch deductions", error: error.message });
    }
  });

  app.post("/api/branches/:branchId/deductions", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const { employeeId, deductionType, amount, targetDebtId, description, deductionDate, notes, status } = req.body;
      
      // التحقق من أن الموظف ينتمي للفرع
      const employee = await dbStorage.getEmployee(employeeId);
      if (!employee || employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }
      
      const deductionAmount = parseFloat(amount);
      let deductionDetails: any = {};
      
      // إذا كان النوع "تحويل من الراتب إلى دين"، قم بإنشاء دين جديد
      if (deductionType === 'salary_to_debt') {
        const newDebt = storage.createDebt({
          debtorId: employeeId,
          debtorType: 'employee',
          debtType: 'قرض',
          description: `تحويل من الراتب - ${description}`,
          amount: deductionAmount.toString(),
          remainingAmount: deductionAmount.toString(),
          status: 'active',
          debtItems: [{
            reason: description || 'تحويل من الراتب',
            amount: deductionAmount.toString(),
            dueDate: deductionDate || new Date().toISOString()
          }],
          notes: notes || '',
        });
        console.log(`✅ تم إنشاء دين جديد من تحويل الراتب:`, newDebt);
      }
      
      // إذا كان النوع "خصم من الدين"، قم بتحديث الدين
      if (deductionType === 'debt_deduction' && targetDebtId) {
        const debt = storage.getDebt(targetDebtId);
        if (debt) {
          const currentRemaining = parseFloat(debt.remainingAmount || debt.amount || '0');
          const newRemaining = Math.max(0, currentRemaining - deductionAmount);
          storage.updateDebt(targetDebtId, {
            remainingAmount: newRemaining.toString(),
            status: newRemaining === 0 ? 'paid' : 'active'
          });
          console.log(`✅ تم خصم ${deductionAmount} من الدين ${targetDebtId}`);
        }
      }
      
      // إذا كان النوع "خصم ذكي"، خصم من الدين أولاً ثم من الراتب
      if (deductionType === 'smart_deduction') {
        const allDebts = storage.getAllDebts();
        const employeeDebts = allDebts.filter((debt: any) => 
          debt.debtorId === employeeId && 
          debt.debtorType === 'employee' && 
          debt.status === 'active' &&
          parseFloat(debt.remainingAmount || debt.amount || '0') > 0
        );
        
        let remainingDeduction = deductionAmount;
        let deductedFromDebt = 0;
        let deductedFromSalary = 0;
        const affectedDebts: any[] = [];
        
        // خصم من الديون أولاً
        for (const debt of employeeDebts) {
          if (remainingDeduction <= 0) break;
          
          const debtRemaining = parseFloat(debt.remainingAmount || debt.amount || '0');
          const deductFromThisDebt = Math.min(remainingDeduction, debtRemaining);
          const newDebtRemaining = debtRemaining - deductFromThisDebt;
          
          storage.updateDebt(debt.id, {
            remainingAmount: newDebtRemaining.toString(),
            status: newDebtRemaining === 0 ? 'paid' : 'active'
          });
          
          affectedDebts.push({
            debtId: debt.id,
            debtDescription: debt.description || 'دين',
            deductedAmount: deductFromThisDebt,
            remainingAfter: newDebtRemaining
          });
          
          deductedFromDebt += deductFromThisDebt;
          remainingDeduction -= deductFromThisDebt;
          
          console.log(`✅ خصم ${deductFromThisDebt} من الدين ${debt.id}, متبقي في الدين: ${newDebtRemaining}`);
        }
        
        // إذا تبقى مبلغ، يُخصم من الراتب
        if (remainingDeduction > 0) {
          deductedFromSalary = remainingDeduction;
          console.log(`✅ خصم ${deductedFromSalary} من الراتب`);
        }
        
        deductionDetails = {
          smartDeduction: true,
          totalAmount: deductionAmount,
          deductedFromDebt,
          deductedFromSalary,
          affectedDebts
        };
        
        console.log(`✅ خصم ذكي: إجمالي ${deductionAmount} - من الديون: ${deductedFromDebt} - من الراتب: ${deductedFromSalary}`);
      }
      
      // إنشاء الخصم في قاعدة البيانات
      const deduction = await dbStorage.createDeduction({
        employeeId,
        type: deductionType || 'other',
        amount: amount.toString(),
        description: description || notes || '',
        date: deductionDate ? new Date(deductionDate) : new Date(),
        recurring: false
      });
      
      res.status(201).json(deduction);
    } catch (error: any) {
      console.error("Error creating branch deduction:", error);
      res.status(500).json({ message: "Failed to create deduction", error: error.message });
    }
  });

  app.delete("/api/branches/:branchId/deductions/:deductionId", async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const deductionId = parseInt(req.params.deductionId);
      
      // جلب الخصم للتحقق من وجوده والحصول على تفاصيله
      const deduction = await dbStorage.getDeduction(deductionId);
      
      if (!deduction) {
        return res.status(404).json({ message: "Deduction not found" });
      }
      
      // التحقق من أن الموظف ينتمي للفرع
      const employee = await dbStorage.getEmployee(deduction.employeeId);
      if (!employee || employee.branchId !== branchId) {
        return res.status(403).json({ message: "Employee does not belong to this branch" });
      }
      
      // حذف الخصم من قاعدة البيانات
      const success = await dbStorage.deleteDeduction(deductionId);
      
      if (!success) {
        return res.status(404).json({ message: "Failed to delete deduction" });
      }
      
      res.json({ success: true, message: "Deduction deleted successfully" });
    } catch (error: any) {
      console.error("Error deleting branch deduction:", error);
      res.status(500).json({ message: "Failed to delete deduction", error: error.message });
    }
  });

  // Employee Debts for Deductions
  app.get("/api/employee-debts-for-deductions", async (req: Request, res: Response) => {
    try {
      const allDebts = await storage.getAllEmployeeDebts();
      // Filter only active debts with remaining amounts > 0
      const activeDebts = allDebts.filter(debt => 
        debt.status === 'active' && 
        parseFloat(debt.remainingAmount || '0') > 0
      );
      res.json(activeDebts);
    } catch (error: any) {
      console.error("Error fetching employee debts for deductions:", error);
      res.status(500).json({ message: "Failed to fetch employee debts", error: error.message });
    }
  });

  // مسارات منفصلة لديون الموظفين
  app.get("/api/employee-debts", (req, res) => {
    const employeeDebts = storage.getAllEmployeeDebts();
    res.json(employeeDebts);
  });

  // مسارات منفصلة لخصومات الموظفين  
  app.get("/api/employee-deductions", async (req, res) => {
    const deductions = await dbStorage.getAllDeductions();
    res.json(deductions);
  });

  // مسار للحصول على راتب موظف محدد
  app.get("/api/employees/:id/salary", async (req, res) => {
    try {
      const employeeId = parseInt(req.params.id);
      const salaries = await dbStorage.getAllSalaries();
      const employeeSalary = salaries.find(salary => salary.employeeId === employeeId);
      
      if (!employeeSalary) {
        return res.status(404).json({ error: "راتب الموظف غير موجود" });
      }
      
      res.json(employeeSalary);
    } catch (error) {
      console.error("Error fetching employee salary:", error);
      res.status(500).json({ error: "Failed to fetch employee salary" });
    }
  });

  // Daily Expenses Routes
  app.get('/api/daily-expenses', async (req, res) => {
    try {
      const expenses = storage.getAllDailyExpenses();
      res.json(expenses);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب المصروفات اليومية' });
    }
  });

  app.get('/api/daily-expenses/branch/:branchId', async (req, res) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const expenses = storage.getAllDailyExpenses().filter(expense => expense.branchId === branchId);
      res.json(expenses);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب المصروفات اليومية للفرع' });
    }
  });

  app.post('/api/daily-expenses', async (req, res) => {
    try {
      let userId = req.session.userId;
      // إذا ما فيه user_id في الجلسة وفيه branchId، نجيب user_id من الفرع
      if (!userId && req.body.branchId) {
        try {
          const branchResult = await safeQuery('SELECT user_id FROM branches WHERE id = $1', [req.body.branchId]);
          if (branchResult.rows.length > 0) {
            userId = branchResult.rows[0].user_id;
          }
        } catch (e) { }
      }
      const expenseData = {
        ...req.body,
        user_id: userId
      };
      const expense = storage.createDailyExpense(expenseData);
      res.status(201).json(expense);
    } catch (error) {
      res.status(400).json({ error: 'فشل في إنشاء المصروف اليومي' });
    }
  });

  app.patch('/api/daily-expenses/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const expense = storage.updateDailyExpense(id, req.body);
      res.json(expense);
    } catch (error) {
      res.status(400).json({ error: 'فشل في تحديث المصروف اليومي' });
    }
  });

  app.delete('/api/daily-expenses/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      
      
      // 🔥 الحذف مباشرة من PostgreSQL
      const result = await safeQuery(
        'DELETE FROM daily_expenses WHERE id = $1 RETURNING *',
        [id]
      );
      
      if (result.rowCount === 0) {
        return res.status(404).json({ error: 'المصروف غير موجود' });
      }
      
      // حذف من الذاكرة أيضاً للتوافق
      try {
        storage.deleteDailyExpense(id);
      } catch (e) {
        // تجاهل إذا لم يكن موجوداً في الذاكرة
      }
      
      console.log(`✅ تم حذف المصروف اليومي ${id} من PostgreSQL`);
      res.json({ message: 'تم حذف المصروف اليومي بنجاح', deleted: result.rows[0] });
    } catch (error) {
      console.error('خطأ في حذف المصروف:', error);
      res.status(400).json({ error: 'فشل في حذف المصروف اليومي' });
    }
  });

  // Financial Reports API
  app.get('/api/financial-reports', async (req, res) => {
    try {
      const sales = storage.getAllSales();
      const purchases = storage.getAllPurchases();
      const dailyExpenses = storage.getAllDailyExpenses();
      const clients = storage.getAllClients();
      const suppliers = storage.getAllSuppliers();

      const totalSalesAmount = sales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      const totalPurchasesAmount = purchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      const totalExpensesAmount = dailyExpenses.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0);
      
      const netProfit = totalSalesAmount - totalPurchasesAmount - totalExpensesAmount;
      const profitMargin = totalSalesAmount > 0 ? ((netProfit / totalSalesAmount) * 100) : 0;

      // Monthly breakdown
      const monthlyData = Array.from({ length: 12 }, (_, i) => {
        const monthSales = sales.filter(sale => new Date(sale.date).getMonth() === i);
        const monthPurchases = purchases.filter(purchase => new Date(purchase.date).getMonth() === i);
        const monthExpenses = dailyExpenses.filter(expense => new Date(expense.date).getMonth() === i);
        
        return {
          month: new Date(2024, i).toLocaleDateString('ar-SA', { month: 'long' }),
          sales: monthSales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0),
          purchases: monthPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0),
          expenses: monthExpenses.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0)
        };
      });

      // Expenses by category
      const expensesByCategory = dailyExpenses.reduce((acc, expense) => {
        const category = expense.category || 'غير محدد';
        acc[category] = (acc[category] || 0) + parseFloat(expense.amount || '0');
        return acc;
      }, {});

      res.json({
        summary: {
          totalSales: totalSalesAmount,
          totalPurchases: totalPurchasesAmount,
          totalExpenses: totalExpensesAmount,
          netProfit,
          profitMargin,
          totalClients: clients.length,
          totalSuppliers: suppliers.length
        },
        monthlyData,
        expensesByCategory,
        recentExpenses: dailyExpenses.slice(-10).reverse()
      });
    } catch (error) {
      console.error('Error generating financial reports:', error);
      res.status(500).json({ error: 'فشل في إنشاء التقارير المالية' });
    }
  });

  // Branch Statistics Endpoint - يدعم الدخول المباشر بدون تسجيل
  app.get('/api/branches/:branchId/stats', async (req, res) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const userId = req.session?.userId;
      
      // جلب معلومات الفرع أولاً للحصول على user_id الخاص به
      const branchResult = await safeQuery('SELECT * FROM branches WHERE id = $1', [branchId]);
      if (branchResult.rows.length === 0) {
        return res.status(404).json({ error: 'الفرع غير موجود' });
      }
      
      const branchOwnerId = branchResult.rows[0].user_id;
      // استخدام userId من الجلسة إذا موجود، أو من الفرع للدخول المباشر
      const effectiveUserId = userId || branchOwnerId;
      
      if (!effectiveUserId) {
        return res.status(401).json({ error: 'غير مصرح' });
      }
      
      // Get all data from PostgreSQL - filtered by user_id for multi-tenant isolation
      const salesResult = await safeQuery(
        'SELECT * FROM sales WHERE user_id = $1 AND (branch_id = $2 OR branch_id IS NULL)', 
        [effectiveUserId, branchId]
      );
      const purchasesResult = await safeQuery(
        'SELECT * FROM purchases WHERE user_id = $1 AND (branch_id = $2 OR branch_id IS NULL)', 
        [effectiveUserId, branchId]
      );
      const productsResult = await safeQuery(
        'SELECT * FROM products WHERE user_id = $1 AND (branch_id = $2 OR branch_id IS NULL)', 
        [effectiveUserId, branchId]
      );
      // Filter clients by user_id AND branch_id for proper branch isolation
      const clientsResult = await safeQuery(
        'SELECT * FROM clients WHERE user_id = $1 AND branch_id = $2', 
        [effectiveUserId, branchId]
      );
      const suppliersResult = await safeQuery(
        'SELECT * FROM suppliers WHERE user_id = $1 AND branch_id = $2', 
        [effectiveUserId, branchId]
      );
      // Filter employees by branch_id
      const employeesResult = await safeQuery('SELECT * FROM employees WHERE branch_id = $1', [branchId]);
      const salesReturnsResult = await safeQuery(
        'SELECT * FROM sales_returns WHERE user_id = $1', 
        [effectiveUserId]
      );
      const purchaseReturnsResult = await safeQuery(
        'SELECT * FROM purchase_returns WHERE user_id = $1', 
        [effectiveUserId]
      );
      const dailyExpensesResult = { rows: [] };
      const employeeDebtsResult = { rows: [] };
      
      // Data is already filtered in SQL queries above
      const branchSales = salesResult.rows;
      const branchPurchases = purchasesResult.rows;
      const branchProducts = productsResult.rows;
      const clients = clientsResult.rows;
      const suppliers = suppliersResult.rows;
      const branchEmployees = employeesResult.rows;
      const branchSalesReturns = salesReturnsResult.rows;
      const branchPurchaseReturns = purchaseReturnsResult.rows;
      const branchExpenses = dailyExpensesResult.rows;
      const branchEmployeeDebts = employeeDebtsResult.rows;
      
      // Calculate date ranges
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      
      // Calculate totals
      const todaySales = branchSales.filter(s => {
        const saleDate = new Date(s.date);
        saleDate.setHours(0, 0, 0, 0);
        return saleDate.getTime() === today.getTime();
      });
      
      const weekSales = branchSales.filter(s => new Date(s.date) >= startOfWeek);
      const monthSales = branchSales.filter(s => new Date(s.date) >= startOfMonth);
      
      const todayPurchases = branchPurchases.filter(p => {
        const purchaseDate = new Date(p.date);
        purchaseDate.setHours(0, 0, 0, 0);
        return purchaseDate.getTime() === today.getTime();
      });
      
      const weekPurchases = branchPurchases.filter(p => new Date(p.date) >= startOfWeek);
      const monthPurchases = branchPurchases.filter(p => new Date(p.date) >= startOfMonth);
      
      // Calculate totals
      const totalSalesToday = todaySales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      const totalSalesWeek = weekSales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      const totalSalesMonth = monthSales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      const totalSalesAll = branchSales.reduce((sum, sale) => sum + parseFloat(sale.total || '0'), 0);
      
      const totalPurchasesToday = todayPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      const totalPurchasesWeek = weekPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      const totalPurchasesMonth = monthPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      const totalPurchasesAll = branchPurchases.reduce((sum, purchase) => sum + parseFloat(purchase.total || '0'), 0);
      
      const totalSalesReturns = branchSalesReturns.reduce((sum, sr) => sum + parseFloat(sr.totalAmount || '0'), 0);
      const totalPurchaseReturns = branchPurchaseReturns.reduce((sum, pr) => sum + parseFloat(pr.totalAmount || '0'), 0);
      
      const totalExpenses = branchExpenses.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0);
      
      // Inventory stats
      const lowStockProducts = branchProducts.filter(p => parseFloat(p.quantity || '0') < 10);
      const outOfStockProducts = branchProducts.filter(p => parseFloat(p.quantity || '0') <= 0);
      const totalInventoryValue = branchProducts.reduce((sum, p) => 
        sum + (parseFloat(p.quantity || '0') * parseFloat(p.salePrice || '0')), 0
      );
      
      // Employee debts
      const totalActiveDebts = branchEmployeeDebts
        .filter(debt => debt.status === 'active')
        .reduce((sum, debt) => sum + parseFloat(debt.remainingAmount || '0'), 0);
      
      // Net profit
      const netProfit = totalSalesAll - totalPurchasesAll - totalExpenses;
      const profitMargin = totalSalesAll > 0 ? ((netProfit / totalSalesAll) * 100).toFixed(2) : '0';
      
      // Top selling products (last 30 days)
      const last30Days = new Date();
      last30Days.setDate(last30Days.getDate() - 30);
      const recentSales = branchSales.filter(s => new Date(s.date) >= last30Days);
      
      const productSales: Record<string, { name: string; quantity: number; revenue: number }> = {};
      recentSales.forEach(sale => {
        if (sale.items && Array.isArray(sale.items)) {
          sale.items.forEach((item: any) => {
            if (!productSales[item.productId]) {
              productSales[item.productId] = {
                name: item.productName || 'غير معروف',
                quantity: 0,
                revenue: 0
              };
            }
            productSales[item.productId].quantity += parseFloat(item.quantity || '0');
            productSales[item.productId].revenue += parseFloat(item.total || '0');
          });
        }
      });
      
      const topProducts = Object.values(productSales)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);
      
      res.json({
        // Overview stats
        totalClients: clients.length,
        totalSuppliers: suppliers.length,
        totalProducts: branchProducts.length,
        totalEmployees: branchEmployees.length,
        
        // Sales stats
        totalSalesToday,
        totalSalesWeek,
        totalSalesMonth,
        totalSalesAll,
        salesCount: branchSales.length,
        todaySalesCount: todaySales.length,
        
        // Purchase stats
        totalPurchasesToday,
        totalPurchasesWeek,
        totalPurchasesMonth,
        totalPurchasesAll,
        purchasesCount: branchPurchases.length,
        
        // Returns
        totalSalesReturns,
        totalPurchaseReturns,
        salesReturnsCount: branchSalesReturns.length,
        purchaseReturnsCount: branchPurchaseReturns.length,
        
        // Inventory
        lowStockProducts: lowStockProducts.length,
        outOfStockProducts: outOfStockProducts.length,
        totalInventoryValue,
        
        // Financial
        totalExpenses,
        netProfit,
        profitMargin,
        
        // Employee debts
        totalActiveDebts,
        activeDebtsCount: branchEmployeeDebts.filter(d => d.status === 'active').length,
        
        // Top products
        topProducts,
        
        // Growth metrics (comparing this month to last month)
        salesGrowth: calculateGrowth(monthSales, branchSales, 30),
        purchasesGrowth: calculateGrowth(monthPurchases, branchPurchases, 30)
      });
    } catch (error) {
      console.error('Error fetching branch stats:', error);
      res.status(500).json({ error: 'فشل في جلب إحصائيات الفرع' });
    }
  });

  app.get('/api/branches/all/consolidated-report', async (req, res) => {
    try {
      const userId = req.session?.userId;
      if (!userId) return res.status(401).json({ error: 'غير مصرح' });

      const { from, to, year } = req.query;
      const fromDate = from as string || `${year || new Date().getFullYear()}-01-01`;
      const toDate = to as string || `${year || new Date().getFullYear()}-12-31`;

      const branchesResult = await safeQuery('SELECT * FROM branches WHERE user_id = $1 ORDER BY name', [userId]);
      const branches = branchesResult.rows;

      const branchData = [];

      for (const branch of branches) {
        const bid = branch.id;

        const salesResult = await safeQuery(
          "SELECT * FROM sales WHERE user_id = $1 AND branch_id = $2 AND date::date >= $3::date AND date::date <= $4::date",
          [userId, bid, fromDate, toDate]
        );
        const purchasesResult = await safeQuery(
          "SELECT * FROM purchases WHERE user_id = $1 AND branch_id = $2 AND date::date >= $3::date AND date::date <= $4::date",
          [userId, bid, fromDate, toDate]
        );
        const productsResult = await safeQuery(
          'SELECT * FROM products WHERE user_id = $1 AND branch_id = $2',
          [userId, bid]
        );
        const expensesResult = await safeQuery(
          "SELECT * FROM daily_expenses WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date",
          [bid, fromDate, toDate]
        );
        const clientsResult = await safeQuery('SELECT COUNT(*) FROM clients WHERE user_id = $1 AND branch_id = $2', [userId, bid]);
        const suppliersResult = await safeQuery('SELECT COUNT(*) FROM suppliers WHERE user_id = $1 AND branch_id = $2', [userId, bid]);

        const sales = salesResult.rows;
        const purchases = purchasesResult.rows;
        const products = productsResult.rows;
        const expenses = expensesResult.rows;

        const monthlySales: number[] = Array(12).fill(0);
        const monthlyPurchases: number[] = Array(12).fill(0);
        const monthlyExpenses: number[] = Array(12).fill(0);

        sales.forEach((s: any) => {
          const m = new Date(s.date).getMonth();
          monthlySales[m] += parseFloat(s.total || '0');
        });
        purchases.forEach((p: any) => {
          const m = new Date(p.date).getMonth();
          monthlyPurchases[m] += parseFloat(p.total || '0');
        });
        expenses.forEach((e: any) => {
          const m = new Date(e.date).getMonth();
          monthlyExpenses[m] += parseFloat(e.amount || '0');
        });

        const totalSales = monthlySales.reduce((a, b) => a + b, 0);
        const totalPurchases = monthlyPurchases.reduce((a, b) => a + b, 0);
        const totalExpenses = monthlyExpenses.reduce((a, b) => a + b, 0);
        const totalInventoryValue = products.reduce((sum: number, p: any) =>
          sum + (parseFloat(p.quantity || '0') * parseFloat(p.sale_price || p.salePrice || '0')), 0
        );
        const totalInventoryCost = products.reduce((sum: number, p: any) =>
          sum + (parseFloat(p.quantity || '0') * parseFloat(p.purchase_price || p.purchasePrice || '0')), 0
        );
        const totalProductCount = products.length;
        const totalStockUnits = products.reduce((sum: number, p: any) => sum + parseFloat(p.quantity || '0'), 0);
        const grossIncome = totalSales - totalPurchases;
        const netIncome = grossIncome - totalExpenses;
        const zakatBase = Math.max(0, totalInventoryCost + netIncome);
        const zakatAmount = zakatBase * 0.025;

        branchData.push({
          id: bid,
          name: branch.name,
          location: branch.location || '',
          totalSales,
          totalPurchases,
          totalExpenses,
          grossIncome,
          netIncome,
          totalInventoryValue,
          totalInventoryCost,
          totalProductCount,
          totalStockUnits,
          zakatBase,
          zakatAmount,
          salesCount: sales.length,
          purchasesCount: purchases.length,
          clientsCount: parseInt(clientsResult.rows[0].count),
          suppliersCount: parseInt(suppliersResult.rows[0].count),
          monthlySales,
          monthlyPurchases,
          monthlyExpenses,
        });
      }

      const grandTotals = {
        totalSales: branchData.reduce((s, b) => s + b.totalSales, 0),
        totalPurchases: branchData.reduce((s, b) => s + b.totalPurchases, 0),
        totalExpenses: branchData.reduce((s, b) => s + b.totalExpenses, 0),
        totalInventoryValue: branchData.reduce((s, b) => s + b.totalInventoryValue, 0),
        totalInventoryCost: branchData.reduce((s, b) => s + b.totalInventoryCost, 0),
        netIncome: branchData.reduce((s, b) => s + b.netIncome, 0),
        grossIncome: branchData.reduce((s, b) => s + b.grossIncome, 0),
        zakatAmount: branchData.reduce((s, b) => s + b.zakatAmount, 0),
        totalBranches: branchData.length,
      };

      res.json({ branches: branchData, grandTotals, fromDate, toDate });
    } catch (error) {
      console.error('Error fetching consolidated report:', error);
      res.status(500).json({ error: 'فشل في جلب التقرير الموحد' });
    }
  });

  // تقرير العجز المالي للفروع - Branch Deficit Analysis Report
  app.get('/api/branches/all/deficit-report', async (req, res) => {
    try {
      const userId = req.session?.userId;
      if (!userId) return res.status(401).json({ error: 'غير مصرح' });

      const { from, to } = req.query;
      const fromDate = from as string || `${new Date().getFullYear()}-01-01`;
      const toDate = to as string || `${new Date().getFullYear()}-12-31`;

      const branchesResult = await safeQuery('SELECT * FROM branches WHERE user_id = $1 ORDER BY name', [userId]);
      const branches = branchesResult.rows;

      const branchDeficits = [];

      for (const branch of branches) {
        const bid = branch.id;

        // 1. مبيعات الفرع من جدول sales (الفواتير الرئيسية)
        const mainSalesResult = await safeQuery(
          "SELECT COALESCE(SUM(CAST(total AS DECIMAL)), 0) as total_sales, COUNT(*) as sales_count FROM sales WHERE user_id = $1 AND branch_id = $2 AND date::date >= $3::date AND date::date <= $4::date",
          [userId, bid, fromDate, toDate]
        );

        // 2. مبيعات الفرع من جدول branch_sales (فواتير نقاط البيع)
        const branchSalesResult = await safeQuery(
          "SELECT COALESCE(SUM(CAST(final_total AS DECIMAL)), 0) as total_sales, COUNT(*) as sales_count FROM branch_sales WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date AND status != 'cancelled'",
          [bid, fromDate, toDate]
        );

        // 3. المصاريف اليومية (بناءً على الفرع مباشرة - بعض المصروفات قد تكون بدون user_id)
        const expensesResult = await safeQuery(
          "SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total_expenses, COUNT(*) as expenses_count FROM daily_expenses WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date",
          [bid, fromDate, toDate]
        );

        // 4. سندات القبض من branch_receipt_vouchers
        let branchReceiptsTotal = 0;
        let branchReceiptsCount = 0;
        let branchReceiptsDetails: any[] = [];
        try {
          const tableCheck = await safeQuery(
            "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'branch_receipt_vouchers')"
          );
          if (tableCheck.rows[0].exists) {
            const brResult = await safeQuery(
              "SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total_receipts, COUNT(*) as receipts_count FROM branch_receipt_vouchers WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date",
              [bid, fromDate, toDate]
            );
            branchReceiptsTotal = parseFloat(brResult.rows[0]?.total_receipts) || 0;
            branchReceiptsCount = parseInt(brResult.rows[0]?.receipts_count) || 0;
            const brDetails = await safeQuery(
              "SELECT id, receipt_number, payer_name, receiver_name, amount, payment_method, date, description, 'branch' as source FROM branch_receipt_vouchers WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date ORDER BY date DESC",
              [bid, fromDate, toDate]
            );
            branchReceiptsDetails = brDetails.rows;
          }
        } catch (e) { }

        // 5. سندات قبض المبيعات من client_receipt_vouchers (مرتبطة بالفرع)
        let clientReceiptsTotal = 0;
        let clientReceiptsCount = 0;
        let clientReceiptsDetails: any[] = [];
        try {
          const tableCheck = await safeQuery(
            "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'client_receipt_vouchers')"
          );
          if (tableCheck.rows[0].exists) {
            const crResult = await safeQuery(
              "SELECT COALESCE(SUM(CAST(amount AS DECIMAL)), 0) as total_receipts, COUNT(*) as receipts_count FROM client_receipt_vouchers WHERE branch_id = $1 AND receipt_date::date >= $2::date AND receipt_date::date <= $3::date",
              [bid, fromDate, toDate]
            );
            clientReceiptsTotal = parseFloat(crResult.rows[0]?.total_receipts) || 0;
            clientReceiptsCount = parseInt(crResult.rows[0]?.receipts_count) || 0;
            const crDetails = await safeQuery(
              "SELECT id, voucher_number as receipt_number, payer as payer_name, receiver as receiver_name, amount, payment_method, receipt_date as date, description, 'client' as source FROM client_receipt_vouchers WHERE branch_id = $1 AND receipt_date::date >= $2::date AND receipt_date::date <= $3::date ORDER BY receipt_date DESC",
              [bid, fromDate, toDate]
            );
            clientReceiptsDetails = crDetails.rows;
          }
        } catch (e) { }

        const totalReceipts = branchReceiptsTotal + clientReceiptsTotal;
        const totalReceiptsCount = branchReceiptsCount + clientReceiptsCount;
        const allReceiptsDetails = [...branchReceiptsDetails, ...clientReceiptsDetails];

        // تفاصيل المصاريف حسب الفئة
        const expensesByCategory = await safeQuery(
          "SELECT category, SUM(CAST(amount AS DECIMAL)) as total FROM daily_expenses WHERE branch_id = $1 AND date::date >= $2::date AND date::date <= $3::date GROUP BY category ORDER BY total DESC",
          [bid, fromDate, toDate]
        );

        const totalMainSales = parseFloat(mainSalesResult.rows[0]?.total_sales) || 0;
        const totalBranchSales = parseFloat(branchSalesResult.rows[0]?.total_sales) || 0;
        const totalSales = totalMainSales + totalBranchSales;
        const totalExpenses = parseFloat(expensesResult.rows[0]?.total_expenses) || 0;

        // المعادلة: العجز = المبيعات - (المصاريف اليومية + سندات القبض)
        // إذا المبيعات = المصاريف + السندات → متوازن (صفر)
        // إذا المبيعات > المصاريف + السندات → عجز (في فلوس ناقصة)
        // إذا المبيعات < المصاريف + السندات → فائض
        const totalDeducted = totalExpenses + totalReceipts;
        const deficit = totalSales - totalDeducted;

        branchDeficits.push({
          id: bid,
          name: branch.name,
          location: branch.location || '',
          totalSales,
          totalMainSales,
          totalBranchSales,
          salesCount: (parseInt(mainSalesResult.rows[0]?.sales_count) || 0) + (parseInt(branchSalesResult.rows[0]?.sales_count) || 0),
          totalExpenses,
          expensesCount: parseInt(expensesResult.rows[0]?.expenses_count) || 0,
          totalReceipts,
          branchReceiptsTotal,
          clientReceiptsTotal,
          receiptsCount: totalReceiptsCount,
          totalDeducted,
          deficit,
          deficitStatus: deficit > 0 ? 'عجز' : deficit < 0 ? 'فائض' : 'متوازن',
          expensesByCategory: expensesByCategory.rows.map((r: any) => ({
            category: r.category,
            total: parseFloat(r.total),
          })),
          receiptsDetails: allReceiptsDetails.map((r: any) => ({
            id: r.id,
            receiptNumber: r.receipt_number,
            payerName: r.payer_name,
            receiverName: r.receiver_name,
            amount: parseFloat(r.amount),
            paymentMethod: r.payment_method,
            date: r.date,
            description: r.description,
            source: r.source || 'branch',
          })),
        });
      }

      const grandTotals = {
        totalSales: branchDeficits.reduce((s, b) => s + b.totalSales, 0),
        totalExpenses: branchDeficits.reduce((s, b) => s + b.totalExpenses, 0),
        totalReceipts: branchDeficits.reduce((s, b) => s + b.totalReceipts, 0),
        totalDeducted: branchDeficits.reduce((s, b) => s + b.totalDeducted, 0),
        totalDeficit: branchDeficits.reduce((s, b) => s + b.deficit, 0),
        branchesWithDeficit: branchDeficits.filter(b => b.deficit > 0).length,
        branchesWithSurplus: branchDeficits.filter(b => b.deficit < 0).length,
        branchesBalanced: branchDeficits.filter(b => b.deficit === 0).length,
        totalBranches: branchDeficits.length,
      };

      res.json({ branches: branchDeficits, grandTotals, fromDate, toDate });
    } catch (error) {
      console.error('Error fetching deficit report:', error);
      res.status(500).json({ error: 'فشل في جلب تقرير العجز' });
    }
  });

  // Helper function to calculate growth
  function calculateGrowth(currentPeriod: any[], allData: any[], days: number) {
    const now = new Date();
    const periodStart = new Date();
    periodStart.setDate(now.getDate() - days);
    const previousPeriodStart = new Date();
    previousPeriodStart.setDate(periodStart.getDate() - days);
    
    const currentTotal = currentPeriod.reduce((sum, item) => sum + parseFloat(item.total || '0'), 0);
    const previousPeriod = allData.filter(item => {
      const itemDate = new Date(item.date);
      return itemDate >= previousPeriodStart && itemDate < periodStart;
    });
    const previousTotal = previousPeriod.reduce((sum, item) => sum + parseFloat(item.total || '0'), 0);
    
    if (previousTotal === 0) return currentTotal > 0 ? 100 : 0;
    return (((currentTotal - previousTotal) / previousTotal) * 100).toFixed(1);
  }

  // تقرير حركة المخزون للفرع - Inventory Movement Report
  app.get('/api/branches/:branchId/inventory-report', async (req: Request, res: Response) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const { from, to } = req.query;
      const userId = req.session?.userId;
      
      // جلب معلومات الفرع
      const branchResult = await safeQuery('SELECT * FROM branches WHERE id = $1', [branchId]);
      if (branchResult.rows.length === 0) {
        return res.status(404).json({ error: 'الفرع غير موجود' });
      }
      
      const branchOwnerId = branchResult.rows[0].user_id;
      const effectiveUserId = userId || branchOwnerId;
      
      if (!effectiveUserId) {
        return res.status(401).json({ error: 'غير مصرح' });
      }
      
      // جلب جميع منتجات الفرع من جدول products
      const productsResult = await safeQuery(
        'SELECT * FROM products WHERE branch_id = $1 ORDER BY name',
        [branchId]
      );
      
      // بناء شرط التاريخ للمبيعات
      let salesDateCondition = '';
      const salesParams: any[] = [branchId];
      let salesParamIndex = 2;
      
      if (from) {
        salesDateCondition += ` AND date >= $${salesParamIndex}`;
        salesParams.push(from);
        salesParamIndex++;
      }
      if (to) {
        salesDateCondition += ` AND date <= $${salesParamIndex}`;
        salesParams.push(to);
        salesParamIndex++;
      }
      
      // جلب المبيعات من جدول sales (الذي يحتوي على items كـ JSON)
      const salesResult = await safeQuery(
        `SELECT id, items, total FROM sales WHERE branch_id = $1 ${salesDateCondition}`,
        salesParams
      );
      
      // إنشاء خريطة للمبيعات من JSON items
      const salesMap = new Map<number, { quantity: number, price: number }>();
      salesResult.rows.forEach((sale: any) => {
        if (sale.items && Array.isArray(sale.items)) {
          sale.items.forEach((item: any) => {
            const productId = item.productId || item.product_id;
            const quantity = parseInt(item.quantity) || 0;
            const price = parseFloat(item.price || item.unitPrice || item.salePrice || '0');
            if (productId) {
              const existing = salesMap.get(productId) || { quantity: 0, price: 0 };
              salesMap.set(productId, { 
                quantity: existing.quantity + quantity,
                price: price || existing.price // استخدام أول سعر موجود
              });
            }
          });
        }
      });
      
      // بناء شرط التاريخ للمشتريات
      let purchaseDateCondition = '';
      const purchaseParams: any[] = [effectiveUserId, branchId];
      let purchaseParamIndex = 3;
      
      if (from) {
        purchaseDateCondition += ` AND date >= $${purchaseParamIndex}`;
        purchaseParams.push(from);
        purchaseParamIndex++;
      }
      if (to) {
        purchaseDateCondition += ` AND date <= $${purchaseParamIndex}`;
        purchaseParams.push(to);
        purchaseParamIndex++;
      }
      
      // جلب المشتريات للفرع في الفترة المحددة
      const purchasesResult = await safeQuery(
        `SELECT items FROM purchases WHERE user_id = $1 AND branch_id = $2 ${purchaseDateCondition}`,
        purchaseParams
      );
      
      // حساب الكميات المضافة من المشتريات
      const additionsMap = new Map<number, number>();
      purchasesResult.rows.forEach((purchase: any) => {
        if (purchase.items && Array.isArray(purchase.items)) {
          purchase.items.forEach((item: any) => {
            // دعم جميع أسماء الحقول المحتملة
            const productId = item.branchProductId || item.branch_product_id || item.productId || item.product_id;
            const quantity = parseInt(item.quantity) || 0;
            if (productId) {
              additionsMap.set(productId, (additionsMap.get(productId) || 0) + quantity);
            }
          });
        }
      });
      
      // جلب التحويلات الواردة للفرع
      let transferDateCondition = '';
      const transferParams: any[] = [branchId];
      let transferParamIndex = 2;
      
      if (from) {
        transferDateCondition += ` AND received_at >= $${transferParamIndex}`;
        transferParams.push(from);
        transferParamIndex++;
      }
      if (to) {
        transferDateCondition += ` AND received_at <= $${transferParamIndex}`;
        transferParams.push(to);
        transferParamIndex++;
      }
      
      // جلب التحويلات مجمعة حسب المنتج المستلم
      const transfersInResult = await safeQuery(
        `SELECT received_product_id, SUM(quantity) as total_quantity 
         FROM branch_transfers 
         WHERE to_branch_id = $1 AND status = 'completed' ${transferDateCondition}
         GROUP BY received_product_id`,
        transferParams
      );
      
      // إضافة التحويلات الواردة
      transfersInResult.rows.forEach((transfer: any) => {
        const productId = transfer.received_product_id;
        const quantity = parseInt(transfer.total_quantity) || 0;
        if (productId) {
          additionsMap.set(productId, (additionsMap.get(productId) || 0) + quantity);
        }
      });
      
      // بناء التقرير النهائي
      const report = productsResult.rows.map((product: any) => {
        const salesData = salesMap.get(product.id) || { quantity: 0, price: 0 };
        const totalSold = salesData.quantity;
        const totalAdded = additionsMap.get(product.id) || 0;
        // استخدام quantity من جدول products
        const currentStock = parseInt(product.quantity) || 0;
        
        // سعر التكلفة من purchase_price
        const costPrice = parseFloat(product.purchase_price || '0');
        // سعر البيع: من فواتير المبيعات أولاً، ثم من sale_price، ثم حساب هامش ربح
        let sellingPrice = salesData.price || parseFloat(product.sale_price || '0');
        if (sellingPrice === 0 && costPrice > 0) {
          sellingPrice = costPrice * 1.3; // هامش ربح 30% كافتراضي
        }
        
        return {
          id: product.id,
          name: product.name,
          code: product.code || '',
          barcode: product.barcode || '',
          unit: product.unit || 'قطعة',
          currentStock,
          totalSold,
          totalAdded,
          sellingPrice,
          costPrice
        };
      });
      
      // حساب الإحصائيات الإجمالية
      const totalProducts = report.length;
      const totalUnitsSold = report.reduce((sum: number, p: any) => sum + p.totalSold, 0);
      const totalUnitsAdded = report.reduce((sum: number, p: any) => sum + p.totalAdded, 0);
      const totalStock = report.reduce((sum: number, p: any) => sum + p.currentStock, 0);
      const totalSalesValue = report.reduce((sum: number, p: any) => sum + (p.totalSold * p.sellingPrice), 0);
      const totalStockValue = report.reduce((sum: number, p: any) => sum + (p.currentStock * p.costPrice), 0);
      
      res.json({
        products: report,
        summary: {
          totalProducts,
          totalUnitsSold,
          totalUnitsAdded,
          totalStock,
          totalSalesValue,
          totalStockValue
        },
        dateRange: {
          from: from || null,
          to: to || null
        }
      });
    } catch (error: any) {
      console.error('Error fetching inventory report:', error);
      res.status(500).json({ error: 'فشل في جلب تقرير المخزون', details: error.message });
    }
  });

  // Branch Receipt Vouchers - سندات القبض
  app.get('/api/branches/:branchId/receipt-vouchers', (req, res) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const vouchers = storage.getAllBranchReceiptVouchers(branchId);
      res.json(vouchers);
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب سندات القبض' });
    }
  });

  app.get('/api/branches/:branchId/receipt-vouchers/:id', (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const voucher = storage.getBranchReceiptVoucher(id);
      if (voucher) {
        res.json(voucher);
      } else {
        res.status(404).json({ error: 'سند القبض غير موجود' });
      }
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب سند القبض' });
    }
  });

  app.post('/api/branches/:branchId/receipt-vouchers', (req, res) => {
    try {
      const branchId = parseInt(req.params.branchId);
      const voucherData = { ...req.body, branchId };
      const newVoucher = storage.createBranchReceiptVoucher(voucherData);
      res.status(201).json(newVoucher);
    } catch (error) {
      res.status(500).json({ error: 'فشل في إنشاء سند القبض' });
    }
  });

  app.patch('/api/branches/:branchId/receipt-vouchers/:id', (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updated = storage.updateBranchReceiptVoucher(id, req.body);
      if (updated) {
        res.json(updated);
      } else {
        res.status(404).json({ error: 'سند القبض غير موجود' });
      }
    } catch (error) {
      res.status(500).json({ error: 'فشل في تحديث سند القبض' });
    }
  });

  app.delete('/api/branches/:branchId/receipt-vouchers/:id', (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const deleted = storage.deleteBranchReceiptVoucher(id);
      if (deleted) {
        res.json({ message: 'تم حذف سند القبض بنجاح' });
      } else {
        res.status(404).json({ error: 'سند القبض غير موجود' });
      }
    } catch (error) {
      res.status(500).json({ error: 'فشل في حذف سند القبض' });
    }
  });


  // Database Management Routes - إدارة قواعد البيانات (Protected with authentication)
  app.get('/api/database/status', requireAuth, async (req, res) => {
    try {
      const status = getDatabaseStatus();
      
      // Test current connection
      let isConnected = false;
      try {
        const client = await pool.connect();
        await client.query('SELECT 1');
        client.release();
        isConnected = true;
      } catch (e) {
        isConnected = false;
      }
      
      res.json({
        ...status,
        isConnected,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({ error: 'فشل في جلب حالة قاعدة البيانات' });
    }
  });

  app.post('/api/database/switch-to-backup', requireAuth, async (req, res) => {
    try {
      const success = await switchToBackup();
      if (success) {
        res.json({ message: 'تم التبديل إلى قاعدة البيانات الاحتياطية بنجاح', status: getDatabaseStatus() });
      } else {
        res.status(500).json({ error: 'فشل في التبديل إلى قاعدة البيانات الاحتياطية' });
      }
    } catch (error) {
      res.status(500).json({ error: 'حدث خطأ أثناء التبديل' });
    }
  });

  app.post('/api/database/switch-to-primary', requireAuth, async (req, res) => {
    try {
      const success = await switchToPrimary();
      if (success) {
        res.json({ message: 'تم التبديل إلى قاعدة البيانات الأساسية بنجاح', status: getDatabaseStatus() });
      } else {
        res.status(500).json({ error: 'فشل في التبديل إلى قاعدة البيانات الأساسية' });
      }
    } catch (error) {
      res.status(500).json({ error: 'حدث خطأ أثناء التبديل' });
    }
  });

  app.post('/api/database/test-connection', requireAuth, async (req, res) => {
    try {
      const { type } = req.body; // 'primary' or 'backup'
      const url = type === 'backup' ? process.env.BACKUP_DATABASE_URL : process.env.DATABASE_URL;
      
      if (!url) {
        res.status(400).json({ error: 'رابط قاعدة البيانات غير متوفر' });
        return;
      }

      const isConnected = await testConnection(url);
      res.json({ 
        type, 
        isConnected,
        message: isConnected ? 'الاتصال ناجح' : 'فشل الاتصال'
      });
    } catch (error) {
      res.status(500).json({ error: 'حدث خطأ أثناء اختبار الاتصال' });
    }
  });

  app.post('/api/database/sync', requireAuth, async (req, res) => {
    const { Pool } = require('pg');
    let primaryPool: any = null;
    let backupPool: any = null;
    
    try {
      const primaryUrl = process.env.DATABASE_URL;
      const backupUrl = process.env.BACKUP_DATABASE_URL;

      if (!primaryUrl || !backupUrl) {
        res.status(400).json({ error: 'يجب توفر كلتا قاعدتي البيانات للمزامنة' });
        return;
      }

      // Create temporary connections to both databases
      primaryPool = new Pool({ 
        connectionString: primaryUrl, 
        ssl: { rejectUnauthorized: false } 
      });
      backupPool = new Pool({ 
        connectionString: backupUrl, 
        ssl: { rejectUnauthorized: false } 
      });

      const tables = [
        'users', 'clients', 'suppliers', 'products', 'product_categories',
        'sales', 'sale_items', 'purchases', 'purchase_items', 'quotes', 'quote_items',
        'sales_returns', 'purchase_returns', 'receipt_vouchers', 'supplier_payment_vouchers',
        'purchase_orders', 'goods_receipts', 'employees', 'salaries', 'deductions',
        'holidays', 'allowances', 'branches', 'branch_products', 'branch_permissions',
        'inventory_transfers', 'inventory_movements', 'accounts', 'journal_entries'
      ];

      const syncResults: any[] = [];

      for (const table of tables) {
        try {
          // Get data from primary
          const primaryData = await primaryPool.query(`SELECT * FROM ${table}`);
          
          if (primaryData.rows.length > 0) {
            // Clear backup table
            await backupPool.query(`DELETE FROM ${table}`);
            
            // Insert data to backup
            const columns = Object.keys(primaryData.rows[0]);
            for (const row of primaryData.rows) {
              const values = columns.map((_: any, i: number) => `$${i + 1}`).join(', ');
              const data = columns.map(col => row[col]);
              await backupPool.query(
                `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${values}) ON CONFLICT DO NOTHING`,
                data
              );
            }
            
            syncResults.push({ table, status: 'success', rows: primaryData.rows.length });
          } else {
            syncResults.push({ table, status: 'empty', rows: 0 });
          }
        } catch (tableError: any) {
          syncResults.push({ table, status: 'error', error: tableError.message });
        }
      }

      res.json({ 
        message: 'تمت المزامنة',
        results: syncResults,
        timestamp: new Date().toISOString()
      });
    } catch (error: any) {
      res.status(500).json({ error: 'فشل في مزامنة البيانات: ' + error.message });
    } finally {
      // Always close pools to prevent connection leaks
      if (primaryPool) {
        try { await primaryPool.end(); } catch (e) { /* ignore */ }
      }
      if (backupPool) {
        try { await backupPool.end(); } catch (e) { /* ignore */ }
      }
    }
  });

  app.post('/api/database/failover-check', requireAuth, async (req, res) => {
    try {
      const success = await checkAndFailover();
      res.json({ 
        success, 
        status: getDatabaseStatus(),
        message: success ? 'قاعدة البيانات متصلة' : 'تم التبديل تلقائياً'
      });
    } catch (error) {
      res.status(500).json({ error: 'حدث خطأ أثناء فحص الاتصال' });
    }
  });

  // =============== نظام المواد الخام والتصنيع APIs ===============

  // Helper function to convert snake_case to camelCase
  const snakeToCamel = (obj: any): any => {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(snakeToCamel);
    return Object.keys(obj).reduce((acc: any, key) => {
      const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      acc[camelKey] = snakeToCamel(obj[key]);
      return acc;
    }, {});
  };

  // المواد الخام
  app.get('/api/raw-materials', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        'SELECT * FROM raw_materials WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching raw materials:', error);
      res.status(500).json({ error: 'فشل في جلب المواد الخام' });
    }
  });

  app.post('/api/raw-materials', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { name, barcode, primaryUnit, secondaryUnit, conversionFactor, notes } = req.body;
      
      const result = await safeQuery(
        `INSERT INTO raw_materials (name, barcode, primary_unit, secondary_unit, conversion_factor, notes, user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW()) RETURNING *`,
        [name, barcode || null, primaryUnit || 'ياردة', secondaryUnit || null, conversionFactor || null, notes || null, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error creating raw material:', error);
      res.status(500).json({ error: 'فشل في إضافة المادة الخام' });
    }
  });

  app.put('/api/raw-materials/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const { name, primaryUnit, secondaryUnit, conversionFactor, quantity, notes } = req.body;
      
      const result = await safeQuery(
        `UPDATE raw_materials SET name = $1, primary_unit = $2, secondary_unit = $3, 
         conversion_factor = $4, quantity = COALESCE($5, quantity), notes = $6, updated_at = NOW()
         WHERE id = $7 AND user_id = $8 RETURNING *`,
        [name, primaryUnit, secondaryUnit, conversionFactor, quantity, notes, id, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error updating raw material:', error);
      res.status(500).json({ error: 'فشل في تحديث المادة الخام' });
    }
  });

  // حذف مادة خام
  app.delete('/api/raw-materials/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // حذف من warehouse_items أولاً
      await safeQuery(
        `DELETE FROM warehouse_items WHERE item_type = 'raw_material' AND item_id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      // حذف المادة الخام
      await safeQuery(`DELETE FROM raw_materials WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف المادة الخام بنجاح' });
    } catch (error: any) {
      console.error('Error deleting raw material:', error);
      res.status(500).json({ error: 'فشل في حذف المادة الخام' });
    }
  });

  // موردي المواد الخام
  app.get('/api/raw-material-suppliers', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        'SELECT * FROM raw_material_suppliers WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching raw material suppliers:', error);
      res.status(500).json({ error: 'فشل في جلب الموردين' });
    }
  });

  app.post('/api/raw-material-suppliers', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { name, supplierType, phone, email, city, address, notes, openingBalance } = req.body;
      
      const openingBal = Number(openingBalance) || 0;
      
      const result = await safeQuery(
        `INSERT INTO raw_material_suppliers (name, supplier_type, phone, email, city, address, notes, opening_balance, balance, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, NOW()) RETURNING *`,
        [name, supplierType || 'raw_materials', phone, email, city, address, notes, openingBal, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error creating raw material supplier:', error);
      res.status(500).json({ error: 'فشل في إضافة المورد' });
    }
  });

  // تعديل مورد مواد خام
  app.put('/api/raw-material-suppliers/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const { name, supplierType, phone, email, city, address, notes, openingBalance } = req.body;
      
      const currentData = await safeQuery(
        'SELECT opening_balance, balance FROM raw_material_suppliers WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      if (currentData.rows.length === 0) {
        return res.status(404).json({ error: 'المورد غير موجود' });
      }
      
      const oldOpening = Number(currentData.rows[0].opening_balance) || 0;
      const currentBalance = Number(currentData.rows[0].balance) || 0;
      const newOpeningBal = openingBalance !== undefined ? (Number(openingBalance) || 0) : oldOpening;
      const adjustedBalance = currentBalance - oldOpening + newOpeningBal;
      
      const result = await safeQuery(
        `UPDATE raw_material_suppliers SET name = $1, supplier_type = $2, phone = $3, email = $4, city = $5, address = $6, notes = $7, balance = $8, opening_balance = $9
         WHERE id = $10 AND user_id = $11 RETURNING *`,
        [name, supplierType, phone, email, city, address, notes, adjustedBalance, newOpeningBal, id, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error updating raw material supplier:', error);
      res.status(500).json({ error: 'فشل في تحديث المورد' });
    }
  });

  // حذف مورد مواد خام (مع حذف البيانات المرتبطة)
  app.delete('/api/raw-material-suppliers/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // حذف سندات استلام المنتجات المرتبطة
      await safeQuery(`DELETE FROM supplier_receipts WHERE supplier_id = $1 AND user_id = $2`, [id, userId]);
      
      // حذف سندات صرف المواد المرتبطة
      await safeQuery(`DELETE FROM raw_material_disburse WHERE supplier_id = $1 AND user_id = $2`, [id, userId]);
      
      // حذف مدفوعات الموردين المرتبطة
      await safeQuery(`DELETE FROM raw_material_supplier_payments WHERE supplier_id = $1 AND user_id = $2`, [id, userId]);
      
      // حذف فواتير الشراء المرتبطة
      await safeQuery(`DELETE FROM raw_material_purchases WHERE supplier_id = $1 AND user_id = $2`, [id, userId]);
      
      // حذف المورد
      await safeQuery(`DELETE FROM raw_material_suppliers WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف المورد وجميع البيانات المرتبطة بنجاح' });
    } catch (error: any) {
      console.error('Error deleting raw material supplier:', error);
      res.status(500).json({ error: 'فشل في حذف المورد' });
    }
  });

  // فواتير شراء المواد الخام
  app.get('/api/raw-material-purchases', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        `SELECT p.*, s.name as supplier_name, m.name as material_name, m.primary_unit,
         TO_CHAR(p.invoice_date, 'YYYY-MM-DD') as invoice_date_formatted
         FROM raw_material_purchases p
         LEFT JOIN raw_material_suppliers s ON p.supplier_id = s.id
         LEFT JOIN raw_materials m ON p.raw_material_id = m.id
         WHERE p.user_id = $1 ORDER BY p.created_at DESC`,
        [userId]
      );
      const formattedRows = result.rows.map(row => ({
        ...snakeToCamel(row),
        invoiceDate: row.invoice_date_formatted || row.invoice_date
      }));
      res.json(formattedRows);
    } catch (error: any) {
      console.error('Error fetching raw material purchases:', error);
      res.status(500).json({ error: 'فشل في جلب فواتير الشراء' });
    }
  });

  app.post('/api/raw-material-purchases', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { 
        invoiceNumber, invoiceDate, supplierId, rawMaterialId, warehouseId,
        quantity, unitPrice, 
        shippingCost, customsCost, transportCost, otherCosts,
        totalAdditionalCosts, subtotal, totalAmount, actualUnitCost,
        paymentMethod, containerNumber, notes 
      } = req.body;
      
      // إضافة فاتورة الشراء مع المصاريف المفصلة
      const purchaseResult = await safeQuery(
        `INSERT INTO raw_material_purchases (
          invoice_number, invoice_date, supplier_id, raw_material_id, warehouse_id,
          quantity, unit_price, 
          shipping_cost, customs_cost, transport_cost, other_costs,
          total_additional_costs, subtotal, total_amount, actual_unit_cost,
          payment_method, container_number, notes, user_id, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, NOW()) 
        RETURNING *`,
        [
          invoiceNumber, invoiceDate, supplierId, rawMaterialId, warehouseId || null,
          quantity, unitPrice, 
          shippingCost || 0, customsCost || 0, transportCost || 0, otherCosts || 0,
          totalAdditionalCosts || 0, subtotal, totalAmount, actualUnitCost,
          paymentMethod || 'credit', containerNumber, notes, userId
        ]
      );
      
      // تحديث مخزون المادة الخام (زيادة الكمية والقيمة الفعلية شاملة المصاريف)
      await safeQuery(
        `UPDATE raw_materials SET 
         quantity = COALESCE(quantity, 0) + $1,
         total_value = COALESCE(total_value, 0) + $2,
         average_cost = CASE WHEN (COALESCE(quantity, 0) + $1) > 0 
           THEN (COALESCE(total_value, 0) + $2) / (COALESCE(quantity, 0) + $1) 
           ELSE 0 END,
         updated_at = NOW()
         WHERE id = $3 AND user_id = $4`,
        [quantity, totalAmount, rawMaterialId, userId]
      );
      
      // إضافة الكمية للمستودع إذا تم اختياره
      if (warehouseId) {
        // التحقق من وجود السجل أو إنشاءه
        const existingItem = await safeQuery(
          `SELECT id FROM warehouse_items WHERE warehouse_id = $1 AND item_type = 'raw_material' AND item_id = $2 AND user_id = $3`,
          [warehouseId, rawMaterialId, userId]
        );
        
        if (existingItem.rows.length > 0) {
          // تحديث الكمية الموجودة
          await safeQuery(
            `UPDATE warehouse_items SET quantity = COALESCE(quantity, 0) + $1, updated_at = NOW() WHERE id = $2`,
            [quantity, existingItem.rows[0].id]
          );
        } else {
          // إنشاء سجل جديد
          await safeQuery(
            `INSERT INTO warehouse_items (warehouse_id, item_type, item_id, quantity, user_id, created_at, updated_at) 
             VALUES ($1, 'raw_material', $2, $3, $4, NOW(), NOW())`,
            [warehouseId, rawMaterialId, quantity, userId]
          );
        }
      }
      
      // تحديث رصيد المورد (إضافة مديونية إذا كان آجل)
      if (paymentMethod === 'credit') {
        await safeQuery(
          `UPDATE raw_material_suppliers SET balance = COALESCE(balance, 0) + $1 WHERE id = $2 AND user_id = $3`,
          [totalAmount, supplierId, userId]
        );
      }
      
      res.json(snakeToCamel(purchaseResult.rows[0]));
    } catch (error: any) {
      console.error('Error creating raw material purchase:', error);
      res.status(500).json({ error: 'فشل في إضافة فاتورة الشراء' });
    }
  });

  // حذف فاتورة شراء مواد خام
  app.delete('/api/raw-material-purchases/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // جلب بيانات الفاتورة قبل الحذف لاسترجاع المخزون
      const purchaseResult = await safeQuery(
        `SELECT * FROM raw_material_purchases WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      if (purchaseResult.rows.length === 0) {
        return res.status(404).json({ error: 'الفاتورة غير موجودة' });
      }
      
      const purchase = purchaseResult.rows[0];
      
      // استرجاع كمية المادة الخام
      await safeQuery(
        `UPDATE raw_materials SET 
         quantity = COALESCE(quantity, 0) - $1,
         total_value = COALESCE(total_value, 0) - $2,
         average_cost = CASE WHEN (COALESCE(quantity, 0) - $1) > 0 
           THEN (COALESCE(total_value, 0) - $2) / (COALESCE(quantity, 0) - $1) 
           ELSE 0 END,
         updated_at = NOW()
         WHERE id = $3 AND user_id = $4`,
        [purchase.quantity, purchase.total_amount, purchase.raw_material_id, userId]
      );
      
      // استرجاع كمية المستودع إذا كان محدداً
      if (purchase.warehouse_id) {
        await safeQuery(
          `UPDATE warehouse_items SET quantity = COALESCE(quantity, 0) - $1, updated_at = NOW() 
           WHERE warehouse_id = $2 AND item_type = 'raw_material' AND item_id = $3 AND user_id = $4`,
          [purchase.quantity, purchase.warehouse_id, purchase.raw_material_id, userId]
        );
      }
      
      // استرجاع رصيد المورد إذا كان آجل
      if (purchase.payment_method === 'credit') {
        await safeQuery(
          `UPDATE raw_material_suppliers SET balance = COALESCE(balance, 0) - $1 WHERE id = $2 AND user_id = $3`,
          [purchase.total_amount, purchase.supplier_id, userId]
        );
      }
      
      // حذف الفاتورة
      await safeQuery(`DELETE FROM raw_material_purchases WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف الفاتورة بنجاح' });
    } catch (error: any) {
      console.error('Error deleting raw material purchase:', error);
      res.status(500).json({ error: 'فشل في حذف الفاتورة' });
    }
  });

  // ترحيل فاتورة شراء للمستودع
  app.post('/api/raw-material-purchases/transfer', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { purchaseId, warehouseId } = req.body;
      
      // جلب بيانات الفاتورة
      const purchaseResult = await safeQuery(
        `SELECT p.*, m.name as material_name
         FROM raw_material_purchases p
         LEFT JOIN raw_materials m ON p.raw_material_id = m.id
         WHERE p.id = $1 AND p.user_id = $2`,
        [purchaseId, userId]
      );
      
      if (purchaseResult.rows.length === 0) {
        return res.status(404).json({ error: 'الفاتورة غير موجودة' });
      }
      
      const purchase = purchaseResult.rows[0];
      
      if (purchase.is_transferred) {
        return res.status(400).json({ error: 'الفاتورة تم ترحيلها مسبقاً' });
      }
      
      // التحقق من وجود المستودع
      const warehouseResult = await safeQuery(
        `SELECT * FROM warehouses WHERE id = $1 AND user_id = $2`,
        [warehouseId, userId]
      );
      
      if (warehouseResult.rows.length === 0) {
        return res.status(404).json({ error: 'المستودع غير موجود' });
      }
      
      // إضافة أو تحديث عنصر المستودع
      const existingItem = await safeQuery(
        `SELECT * FROM warehouse_items WHERE warehouse_id = $1 AND item_type = 'raw_material' AND item_id = $2 AND user_id = $3`,
        [warehouseId, purchase.raw_material_id, userId]
      );
      
      if (existingItem.rows.length > 0) {
        // تحديث الكمية الموجودة
        await safeQuery(
          `UPDATE warehouse_items SET quantity = COALESCE(quantity, 0) + $1, updated_at = NOW() WHERE id = $2`,
          [purchase.quantity, existingItem.rows[0].id]
        );
      } else {
        // إضافة عنصر جديد
        await safeQuery(
          `INSERT INTO warehouse_items (warehouse_id, item_type, item_id, quantity, user_id, created_at, updated_at)
           VALUES ($1, 'raw_material', $2, $3, $4, NOW(), NOW())`,
          [warehouseId, purchase.raw_material_id, purchase.quantity, userId]
        );
      }
      
      // تحديث حالة الفاتورة
      await safeQuery(
        `UPDATE raw_material_purchases SET is_transferred = true, warehouse_id = $1 WHERE id = $2 AND user_id = $3`,
        [warehouseId, purchaseId, userId]
      );
      
      res.json({ message: 'تم ترحيل المواد للمستودع بنجاح' });
    } catch (error: any) {
      console.error('Error transferring purchase to warehouse:', error);
      res.status(500).json({ error: 'فشل في ترحيل الفاتورة' });
    }
  });

  // سندات صرف المواد الخام
  app.get('/api/raw-material-disburse', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        `SELECT d.*, s.name as supplier_name, m.name as material_name,
         TO_CHAR(d.voucher_date, 'YYYY-MM-DD') as voucher_date_formatted,
         COALESCE((SELECT SUM(quantity) FROM supplier_receipts WHERE disburse_id = d.id AND user_id = $1), 0) as received_pieces
         FROM raw_material_disburse d
         LEFT JOIN raw_material_suppliers s ON d.supplier_id = s.id
         LEFT JOIN raw_materials m ON d.raw_material_id = m.id
         WHERE d.user_id = $1 ORDER BY d.created_at DESC`,
        [userId]
      );
      const formattedRows = result.rows.map(row => ({
        ...snakeToCamel(row),
        voucherDate: row.voucher_date_formatted || row.voucher_date,
        receivedPieces: Number(row.received_pieces) || 0,
        remainingPieces: Number(row.expected_pieces || 0) - Number(row.received_pieces || 0)
      }));
      console.log('بيانات السندات المرجعة:', formattedRows.map(r => ({ id: r.id, quantityPerBatch: r.quantityPerBatch, piecesPerBatch: r.piecesPerBatch, expectedPieces: r.expectedPieces })));
      res.json(formattedRows);
    } catch (error: any) {
      console.error('Error fetching raw material disburse:', error);
      res.status(500).json({ error: 'فشل في جلب سندات الصرف' });
    }
  });

  app.post('/api/raw-material-disburse', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { voucherNumber, voucherDate, supplierId, rawMaterialId, quantity, purpose, notes, quantityPerBatch, piecesPerBatch, pieceRate } = req.body;
      
      // التحقق من توفر الكمية
      const materialCheck = await safeQuery(
        'SELECT quantity FROM raw_materials WHERE id = $1 AND user_id = $2',
        [rawMaterialId, userId]
      );
      
      if (materialCheck.rows.length === 0 || Number(materialCheck.rows[0].quantity) < quantity) {
        return res.status(400).json({ error: 'الكمية المطلوبة غير متوفرة في المخزون' });
      }
      
      // حساب القطع المتوقعة والمبلغ
      let expectedPieces = null;
      let expectedAmount = null;
      const pieceRateVal = Number(pieceRate) || null;
      
      if (quantityPerBatch && piecesPerBatch && Number(quantityPerBatch) > 0 && Number(piecesPerBatch) > 0) {
        const numberOfBatches = Math.floor(Number(quantity) / Number(quantityPerBatch));
        expectedPieces = numberOfBatches * Number(piecesPerBatch);
        if (pieceRateVal && pieceRateVal > 0) {
          expectedAmount = expectedPieces * pieceRateVal;
        }
      }
      
      // إضافة سند الصرف
      const disburseResult = await safeQuery(
        `INSERT INTO raw_material_disburse (voucher_number, voucher_date, supplier_id, raw_material_id, quantity, purpose, status, notes, quantity_per_batch, pieces_per_batch, expected_pieces, piece_rate, expected_amount, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8, $9, $10, $11, $12, $13, NOW()) RETURNING *`,
        [voucherNumber, voucherDate, supplierId, rawMaterialId, quantity, purpose || 'embroidery', notes, quantityPerBatch || null, piecesPerBatch || null, expectedPieces, pieceRateVal, expectedAmount, userId]
      );
      
      // خصم الكمية من مخزون المواد الخام
      const avgCostResult = await safeQuery(
        'SELECT average_cost FROM raw_materials WHERE id = $1',
        [rawMaterialId]
      );
      const avgCost = Number(avgCostResult.rows[0]?.average_cost || 0);
      const valueToDeduct = quantity * avgCost;
      
      await safeQuery(
        `UPDATE raw_materials SET 
         quantity = COALESCE(quantity, 0) - $1,
         total_value = COALESCE(total_value, 0) - $2,
         updated_at = NOW()
         WHERE id = $3 AND user_id = $4`,
        [quantity, valueToDeduct, rawMaterialId, userId]
      );
      
      // إضافة الكمية إلى عهدة المورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET materials_balance = COALESCE(materials_balance, 0) + $1 WHERE id = $2 AND user_id = $3`,
        [quantity, supplierId, userId]
      );
      
      res.json(snakeToCamel(disburseResult.rows[0]));
    } catch (error: any) {
      console.error('Error creating raw material disburse:', error);
      res.status(500).json({ error: 'فشل في إضافة سند الصرف' });
    }
  });

  // حذف سند صرف مواد خام
  app.delete('/api/raw-material-disburse/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // جلب بيانات السند قبل الحذف
      const disburseResult = await safeQuery(
        `SELECT * FROM raw_material_disburse WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      if (disburseResult.rows.length === 0) {
        return res.status(404).json({ error: 'السند غير موجود' });
      }
      
      const disburse = disburseResult.rows[0];
      
      // إرجاع الكمية للمخزون
      await safeQuery(
        `UPDATE raw_materials SET quantity = COALESCE(quantity, 0) + $1 WHERE id = $2 AND user_id = $3`,
        [disburse.quantity, disburse.raw_material_id, userId]
      );
      
      // خصم من عهدة المورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET materials_balance = GREATEST(0, COALESCE(materials_balance, 0) - $1) WHERE id = $2 AND user_id = $3`,
        [disburse.quantity, disburse.supplier_id, userId]
      );
      
      // حذف السند
      await safeQuery(`DELETE FROM raw_material_disburse WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف سند الصرف بنجاح' });
    } catch (error: any) {
      console.error('Error deleting raw material disburse:', error);
      res.status(500).json({ error: 'فشل في حذف السند' });
    }
  });

  // سندات استلام المنتجات الجاهزة
  app.get('/api/supplier-receipts', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        `SELECT r.*, s.name as supplier_name, w.name as warehouse_name, TO_CHAR(r.receipt_date, 'YYYY-MM-DD') as receipt_date_formatted
         FROM supplier_receipts r
         LEFT JOIN raw_material_suppliers s ON r.supplier_id = s.id
         LEFT JOIN warehouses w ON r.warehouse_id = w.id
         WHERE r.user_id = $1 ORDER BY r.created_at DESC`,
        [userId]
      );
      const formattedRows = result.rows.map(row => ({
        ...snakeToCamel(row),
        receiptDate: row.receipt_date_formatted || row.receipt_date
      }));
      res.json(formattedRows);
    } catch (error: any) {
      console.error('Error fetching supplier receipts:', error);
      res.status(500).json({ error: 'فشل في جلب سندات الاستلام' });
    }
  });

  app.post('/api/supplier-receipts', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { receiptNumber, receiptDate, supplierId, disburseId, productName, quantity, notes, receivedBy, warehouseId } = req.body;
      
      // إضافة سند الاستلام
      const receiptResult = await safeQuery(
        `INSERT INTO supplier_receipts (receipt_number, receipt_date, supplier_id, disburse_id, product_name, quantity, notes, received_by, warehouse_id, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW()) RETURNING *`,
        [receiptNumber, receiptDate, supplierId, disburseId, productName, quantity, notes, receivedBy, warehouseId, userId]
      );
      
      // تحديث حالة سند الصرف إلى مستلم
      if (disburseId) {
        await safeQuery(
          `UPDATE raw_material_disburse SET status = 'received' WHERE id = $1 AND user_id = $2`,
          [disburseId, userId]
        );
      }
      
      // خصم من عهدة المورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET materials_balance = GREATEST(0, COALESCE(materials_balance, 0) - $1) WHERE id = $2 AND user_id = $3`,
        [quantity, supplierId, userId]
      );
      
      // إضافة الكمية للمستودع إذا تم اختياره
      if (warehouseId) {
        const receiptId = receiptResult.rows[0].id;
        // البحث عن عنصر موجود في المستودع بنفس سند الاستلام
        const existingItem = await safeQuery(
          `SELECT id, quantity FROM warehouse_items WHERE warehouse_id = $1 AND item_type = 'receipt' AND item_id = $2 AND user_id = $3`,
          [warehouseId, receiptId, userId]
        );
        
        if (existingItem.rows.length > 0) {
          // تحديث الكمية الموجودة
          await safeQuery(
            `UPDATE warehouse_items SET quantity = COALESCE(quantity, 0) + $1, updated_at = NOW() WHERE id = $2`,
            [quantity, existingItem.rows[0].id]
          );
        } else {
          // إضافة عنصر جديد للمستودع
          await safeQuery(
            `INSERT INTO warehouse_items (warehouse_id, item_type, item_id, quantity, user_id, created_at, updated_at)
             VALUES ($1, 'receipt', $2, $3, $4, NOW(), NOW())`,
            [warehouseId, receiptId, quantity, userId]
          );
        }
      }
      
      res.json(snakeToCamel(receiptResult.rows[0]));
    } catch (error: any) {
      console.error('Error creating supplier receipt:', error);
      res.status(500).json({ error: 'فشل في إضافة سند الاستلام' });
    }
  });

  // ترحيل سند استلام للمستودع
  app.post('/api/supplier-receipts/:id/transfer', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // جلب بيانات السند
      const receiptResult = await safeQuery(
        `SELECT * FROM supplier_receipts WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      if (receiptResult.rows.length === 0) {
        return res.status(404).json({ error: 'السند غير موجود' });
      }
      
      const receipt = receiptResult.rows[0];
      
      if (!receipt.warehouse_id) {
        return res.status(400).json({ error: 'لم يتم تحديد مستودع لهذا السند' });
      }
      
      if (receipt.is_transferred) {
        return res.status(400).json({ error: 'تم ترحيل هذا السند مسبقاً' });
      }
      
      // إضافة المنتج للمستودع
      const existingItem = await safeQuery(
        `SELECT id, quantity FROM warehouse_items WHERE warehouse_id = $1 AND item_type = 'product' AND user_id = $2 
         AND item_id IN (SELECT id FROM products WHERE name = $3 AND user_id = $2)`,
        [receipt.warehouse_id, userId, receipt.product_name]
      );
      
      if (existingItem.rows.length > 0) {
        // تحديث الكمية الموجودة
        await safeQuery(
          `UPDATE warehouse_items SET quantity = COALESCE(quantity, 0) + $1, updated_at = NOW() WHERE id = $2`,
          [receipt.quantity, existingItem.rows[0].id]
        );
      } else {
        // إنشاء منتج جديد أو استخدام منتج موجود
        let productId;
        const existingProduct = await safeQuery(
          `SELECT id FROM products WHERE name = $1 AND user_id = $2 LIMIT 1`,
          [receipt.product_name, userId]
        );
        
        if (existingProduct.rows.length > 0) {
          productId = existingProduct.rows[0].id;
        } else {
          // إنشاء منتج جديد مع كود تلقائي
          const productCode = `PRD-${Date.now()}`;
          const newProduct = await safeQuery(
            `INSERT INTO products (name, code, quantity, user_id, created_at) VALUES ($1, $2, 0, $3, NOW()) RETURNING id`,
            [receipt.product_name, productCode, userId]
          );
          productId = newProduct.rows[0].id;
        }
        
        // إضافة عنصر جديد للمستودع
        await safeQuery(
          `INSERT INTO warehouse_items (warehouse_id, item_type, item_id, quantity, user_id, created_at, updated_at)
           VALUES ($1, 'product', $2, $3, $4, NOW(), NOW())`,
          [receipt.warehouse_id, productId, receipt.quantity, userId]
        );
      }
      
      // تحديث حالة السند إلى مرحّل
      await safeQuery(
        `UPDATE supplier_receipts SET is_transferred = TRUE WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      res.json({ message: 'تم ترحيل البضاعة للمستودع بنجاح' });
    } catch (error: any) {
      console.error('Error transferring receipt:', error);
      res.status(500).json({ error: 'فشل في ترحيل البضاعة' });
    }
  });

  // حذف سند استلام
  app.delete('/api/supplier-receipts/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // جلب بيانات السند قبل الحذف
      const receiptResult = await safeQuery(
        `SELECT * FROM supplier_receipts WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      if (receiptResult.rows.length === 0) {
        return res.status(404).json({ error: 'السند غير موجود' });
      }
      
      const receipt = receiptResult.rows[0];
      
      // إرجاع الكمية لعهدة المورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET materials_balance = COALESCE(materials_balance, 0) + $1 WHERE id = $2 AND user_id = $3`,
        [receipt.quantity, receipt.supplier_id, userId]
      );
      
      // إعادة حالة سند الصرف إذا كان مرتبطاً
      if (receipt.disburse_id) {
        await safeQuery(
          `UPDATE raw_material_disburse SET status = 'pending' WHERE id = $1 AND user_id = $2`,
          [receipt.disburse_id, userId]
        );
      }
      
      // حذف السند
      await safeQuery(`DELETE FROM supplier_receipts WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف سند الاستلام بنجاح' });
    } catch (error: any) {
      console.error('Error deleting supplier receipt:', error);
      res.status(500).json({ error: 'فشل في حذف السند' });
    }
  });

  // فواتير خدمات الموردين
  app.get('/api/supplier-services', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        `SELECT s.*, sup.name as supplier_name 
         FROM supplier_services s
         LEFT JOIN raw_material_suppliers sup ON s.supplier_id = sup.id
         WHERE s.user_id = $1 ORDER BY s.created_at DESC`,
        [userId]
      );
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching supplier services:', error);
      res.status(500).json({ error: 'فشل في جلب فواتير الخدمات' });
    }
  });

  app.post('/api/supplier-services', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { invoiceNumber, invoiceDate, supplierId, serviceType, quantity, unitPrice, totalAmount, relatedProductId, notes } = req.body;
      
      // إضافة فاتورة الخدمة
      const serviceResult = await safeQuery(
        `INSERT INTO supplier_services (invoice_number, invoice_date, supplier_id, service_type, quantity, unit_price, total_amount, related_product_id, notes, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW()) RETURNING *`,
        [invoiceNumber, invoiceDate, supplierId, serviceType, quantity, unitPrice, totalAmount, relatedProductId, notes, userId]
      );
      
      // إضافة مديونية للمورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET balance = COALESCE(balance, 0) + $1 WHERE id = $2 AND user_id = $3`,
        [totalAmount, supplierId, userId]
      );
      
      res.json(snakeToCamel(serviceResult.rows[0]));
    } catch (error: any) {
      console.error('Error creating supplier service:', error);
      res.status(500).json({ error: 'فشل في إضافة فاتورة الخدمة' });
    }
  });

  // ==================== سندات صرف للموردين ====================
  
  // جلب سندات الصرف للموردين
  app.get('/api/raw-material-supplier-payments', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        `SELECT p.*, s.name as supplier_name, TO_CHAR(p.payment_date, 'YYYY-MM-DD') as payment_date_formatted
         FROM raw_material_supplier_payments p
         LEFT JOIN raw_material_suppliers s ON p.supplier_id = s.id
         WHERE p.user_id = $1 ORDER BY p.created_at DESC`,
        [userId]
      );
      const formattedRows = result.rows.map(row => ({
        ...snakeToCamel(row),
        paymentDate: row.payment_date_formatted || row.payment_date
      }));
      res.json(formattedRows);
    } catch (error: any) {
      console.error('Error fetching supplier payments:', error);
      res.status(500).json({ error: 'فشل في جلب سندات الصرف' });
    }
  });
  
  // إضافة سند صرف جديد
  app.post('/api/raw-material-supplier-payments', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { voucherNumber, paymentDate, supplierId, amount, paymentMethod, reference, notes } = req.body;
      
      // إضافة سند الصرف
      const result = await safeQuery(
        `INSERT INTO raw_material_supplier_payments (voucher_number, payment_date, supplier_id, amount, payment_method, reference, notes, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW()) RETURNING *`,
        [voucherNumber, paymentDate, supplierId, amount, paymentMethod || 'cash', reference, notes, userId]
      );
      
      // خصم المبلغ من رصيد المورد (تسديد الدين)
      await safeQuery(
        `UPDATE raw_material_suppliers SET balance = COALESCE(balance, 0) - $1 WHERE id = $2 AND user_id = $3`,
        [amount, supplierId, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error creating supplier payment:', error);
      res.status(500).json({ error: 'فشل في إضافة سند الصرف' });
    }
  });

  // حذف سند صرف للمورد
  app.delete('/api/raw-material-supplier-payments/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      // جلب بيانات السند قبل الحذف
      const paymentResult = await safeQuery(
        `SELECT * FROM raw_material_supplier_payments WHERE id = $1 AND user_id = $2`,
        [id, userId]
      );
      
      if (paymentResult.rows.length === 0) {
        return res.status(404).json({ error: 'السند غير موجود' });
      }
      
      const payment = paymentResult.rows[0];
      
      // إرجاع المبلغ لرصيد المورد
      await safeQuery(
        `UPDATE raw_material_suppliers SET balance = COALESCE(balance, 0) + $1 WHERE id = $2 AND user_id = $3`,
        [payment.amount, payment.supplier_id, userId]
      );
      
      // حذف السند
      await safeQuery(`DELETE FROM raw_material_supplier_payments WHERE id = $1 AND user_id = $2`, [id, userId]);
      
      res.json({ message: 'تم حذف سند الصرف بنجاح' });
    } catch (error: any) {
      console.error('Error deleting supplier payment:', error);
      res.status(500).json({ error: 'فشل في حذف السند' });
    }
  });

  // ==================== المستودعات ====================
  
  // جلب مستودع واحد
  app.get('/api/warehouses/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const result = await safeQuery(
        'SELECT * FROM warehouses WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'المستودع غير موجود' });
      }
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error fetching warehouse:', error);
      res.status(500).json({ error: 'فشل في جلب المستودع' });
    }
  });

  // جلب منتجات المستودع (من جدول warehouse_items)
  app.get('/api/warehouse-products/:warehouseId', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { warehouseId } = req.params;
      
      // جلب المنتجات من جدول warehouse_items مع بيانات المادة/المنتج أو المباشرة
      const result = await safeQuery(
        `SELECT 
          wi.id, 
          wi.item_type, 
          wi.item_id, 
          wi.quantity,
          COALESCE(wi.name, CASE 
            WHEN wi.item_type = 'raw_material' THEN rm.name 
            ELSE p.name 
          END) as name,
          COALESCE(wi.code, CASE 
            WHEN wi.item_type = 'raw_material' THEN rm.primary_unit 
            ELSE p.code 
          END) as code,
          COALESCE(wi.unit_price, CASE 
            WHEN wi.item_type = 'raw_material' THEN COALESCE(rm.average_cost, 0) 
            ELSE COALESCE(p.sale_price, 0) 
          END, 0) as unit_price
        FROM warehouse_items wi
        LEFT JOIN raw_materials rm ON wi.item_type = 'raw_material' AND wi.item_id = rm.id
        LEFT JOIN products p ON wi.item_type = 'product' AND wi.item_id = p.id
        WHERE wi.warehouse_id = $1 AND wi.user_id = $2
        ORDER BY wi.created_at DESC`,
        [warehouseId, userId]
      );
      
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching warehouse products:', error);
      res.status(500).json({ error: 'فشل في جلب منتجات المستودع' });
    }
  });

  // إضافة عنصر جديد للمستودع
  app.post('/api/warehouse-items', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { warehouseId, itemType, name, code, quantity, unitPrice, itemId } = req.body;
      
      if (!warehouseId || !name) {
        return res.status(400).json({ error: 'warehouseId وname مطلوبين' });
      }

      const result = await safeQuery(
        `INSERT INTO warehouse_items (warehouse_id, item_type, item_id, name, code, quantity, unit_price, user_id, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW()) RETURNING *`,
        [warehouseId, itemType || 'product', itemId || null, name, code || `PRD-${Date.now()}`, quantity || 0, unitPrice || 0, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error adding warehouse item:', error);
      res.status(500).json({ error: 'فشل في إضافة العنصر' });
    }
  });

  // تعديل كمية وسعر عنصر في المستودع
  app.put('/api/warehouse-items/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const { quantity, unitPrice } = req.body;
      
      const result = await safeQuery(
        `UPDATE warehouse_items SET quantity = $1, unit_price = $2, updated_at = NOW() WHERE id = $3 AND user_id = $4 RETURNING *`,
        [quantity, unitPrice || 0, id, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'العنصر غير موجود' });
      }
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error updating warehouse item:', error);
      res.status(500).json({ error: 'فشل في تحديث العنصر' });
    }
  });

  // حذف عنصر من المستودع
  app.delete('/api/warehouse-items/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      const result = await safeQuery(
        `DELETE FROM warehouse_items WHERE id = $1 AND user_id = $2 RETURNING *`,
        [id, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'العنصر غير موجود' });
      }
      
      res.json({ message: 'تم حذف العنصر بنجاح' });
    } catch (error: any) {
      console.error('Error deleting warehouse item:', error);
      res.status(500).json({ error: 'فشل في حذف العنصر' });
    }
  });

  // جلب المستودعات
  app.get('/api/warehouses', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const result = await safeQuery(
        'SELECT * FROM warehouses WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching warehouses:', error);
      res.status(500).json({ error: 'فشل في جلب المستودعات' });
    }
  });
  
  // إضافة مستودع
  app.post('/api/warehouses', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { name, type, location, description } = req.body;
      
      const result = await safeQuery(
        `INSERT INTO warehouses (name, type, location, description, is_active, user_id, created_at)
         VALUES ($1, $2, $3, $4, true, $5, NOW()) RETURNING *`,
        [name, type || 'raw_materials', location, description, userId]
      );
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error creating warehouse:', error);
      res.status(500).json({ error: 'فشل في إضافة المستودع' });
    }
  });
  
  // تحديث مستودع
  app.put('/api/warehouses/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const { name, type, location, description, isActive } = req.body;
      
      const result = await safeQuery(
        `UPDATE warehouses SET name = $1, type = $2, location = $3, description = $4, is_active = $5
         WHERE id = $6 AND user_id = $7 RETURNING *`,
        [name, type, location, description, isActive ?? true, id, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'المستودع غير موجود' });
      }
      
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error updating warehouse:', error);
      res.status(500).json({ error: 'فشل في تحديث المستودع' });
    }
  });
  
  // حذف مستودع
  app.delete('/api/warehouses/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      
      await safeQuery(
        'DELETE FROM warehouses WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      
      res.json({ success: true });
    } catch (error: any) {
      console.error('Error deleting warehouse:', error);
      res.status(500).json({ error: 'فشل في حذف المستودع' });
    }
  });

  // جلب تحويلات المخزون
  app.get('/api/warehouse-transfers', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { toBranchId } = req.query;
      
      let query = `SELECT wt.id, wt.from_warehouse_id, wt.to_branch_id, wt.items, wt.notes, wt.status,
                    wt.transfer_date::text as transfer_date, wt.created_at::text as created_at,
                    w.name as warehouse_name, b.name as branch_name 
         FROM warehouse_transfers wt
         LEFT JOIN warehouses w ON wt.from_warehouse_id = w.id
         LEFT JOIN branches b ON wt.to_branch_id = b.id
         WHERE wt.user_id = $1`;
      const params: any[] = [userId];
      let paramIndex = 2;
      
      if (toBranchId) {
        query += ` AND wt.to_branch_id = $${paramIndex}`;
        params.push(Number(toBranchId));
        paramIndex++;
      }
      
      const { fromDate, toDate } = req.query;
      if (fromDate) {
        query += ` AND wt.transfer_date >= $${paramIndex}`;
        params.push(fromDate);
        paramIndex++;
      }
      if (toDate) {
        query += ` AND wt.transfer_date <= $${paramIndex}`;
        params.push(toDate);
        paramIndex++;
      }
      
      query += ` ORDER BY wt.transfer_date DESC, wt.created_at DESC`;
      
      const result = await safeQuery(query, params);
      res.json(result.rows.map(snakeToCamel));
    } catch (error: any) {
      console.error('Error fetching transfers:', error);
      res.status(500).json({ error: 'فشل في جلب التحويلات' });
    }
  });

  // جلب تحويل واحد
  app.get('/api/warehouse-transfers/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { id } = req.params;
      const result = await safeQuery(
        `SELECT wt.*, w.name as warehouse_name, b.name as branch_name 
         FROM warehouse_transfers wt
         LEFT JOIN warehouses w ON wt.from_warehouse_id = w.id
         LEFT JOIN branches b ON wt.to_branch_id = b.id
         WHERE wt.id = $1 AND wt.user_id = $2`,
        [id, userId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'التحويل غير موجود' });
      }
      res.json(snakeToCamel(result.rows[0]));
    } catch (error: any) {
      console.error('Error fetching transfer:', error);
      res.status(500).json({ error: 'فشل في جلب التحويل' });
    }
  });

  // تحويل المخزون من المستودع إلى الفرع (لا يخصم الكمية حتى يتم تأكيد الاستلام)
  app.post('/api/warehouse-to-branch-transfer', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { warehouseId, branchId, items, notes, transferDate } = req.body;
      
      console.log('Transfer request:', { userId, warehouseId, branchId, itemsCount: items?.length, transferDate });
      
      // التحقق من البيانات
      if (!warehouseId || !branchId || !items || items.length === 0) {
        return res.status(400).json({ error: 'بيانات غير مكتملة' });
      }

      // بدء معاملة
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // التحقق فقط من توفر الكمية دون خصمها
        for (const item of items) {
          console.log('Checking item availability:', { productId: item.productId, quantity: item.quantity, userId });
          
          const checkItem = await client.query(
            `SELECT id, name, quantity FROM warehouse_items WHERE id = $1 AND user_id = $2`,
            [item.productId, userId]
          );

          if (checkItem.rows.length === 0) {
            throw new Error(`المنتج غير موجود: ${item.productName || item.productId}`);
          }

          if (checkItem.rows[0].quantity < item.quantity) {
            throw new Error(`الكمية غير متوفرة للمنتج ${checkItem.rows[0].name}. المتوفر: ${checkItem.rows[0].quantity}`);
          }
        }

        // سجل التحويل بحالة معلق (لا يتم خصم الكمية حتى الاستلام)
        await client.query(
          `INSERT INTO warehouse_transfers (from_warehouse_id, to_branch_id, items, notes, user_id, transfer_date, status, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW())`,
          [warehouseId, branchId, JSON.stringify(items), notes || '', userId, transferDate || new Date().toISOString().split('T')[0]]
        );

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم إنشاء التحويل بنجاح - سيتم خصم الكمية عند تأكيد الاستلام' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error('Error transferring to branch:', error);
      res.status(500).json({ error: error.message || 'فشل في تحويل المخزون' });
    }
  });

  // إضافة كميات من تحويل المستودع إلى منتجات الفرع يدوياً
  app.post('/api/branch-products/add-from-warehouse', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { branchId, mappings } = req.body;
      
      if (!branchId || !mappings || !Array.isArray(mappings) || mappings.length === 0) {
        return res.status(400).json({ error: 'بيانات غير صالحة' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        for (const mapping of mappings) {
          const { targetProductId, quantity } = mapping;
          
          if (!targetProductId || !quantity || quantity <= 0) continue;
          
          // التحقق أولاً من branch_products
          let productCheck = await client.query(
            `SELECT bp.id, bp.stock, 'branch_products' as table_name
             FROM branch_products bp 
             WHERE bp.id = $1 AND bp.branch_id = $2`,
            [targetProductId, branchId]
          );
          
          if (productCheck.rows.length > 0) {
            // تحديث في branch_products
            await client.query(
              `UPDATE branch_products 
               SET stock = COALESCE(stock, 0) + $1, updated_at = NOW() 
               WHERE id = $2`,
              [quantity, targetProductId]
            );
          } else {
            // التحقق من جدول products
            productCheck = await client.query(
              `SELECT p.id, p.quantity, 'products' as table_name
               FROM products p 
               WHERE p.id = $1 AND p.branch_id = $2`,
              [targetProductId, branchId]
            );
            
            if (productCheck.rows.length > 0) {
              // تحديث في products
              await client.query(
                `UPDATE products 
                 SET quantity = COALESCE(quantity, 0) + $1
                 WHERE id = $2`,
                [quantity, targetProductId]
              );
            } else {
              throw new Error(`المنتج ${targetProductId} غير موجود في هذا الفرع`);
            }
          }
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم تسجيل المنتجات بنجاح' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error('Error adding products from warehouse:', error);
      res.status(500).json({ error: error.message || 'فشل في تسجيل المنتجات' });
    }
  });

  // تعديل تحويل المستودع
  app.put('/api/warehouse-transfers/:id', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const transferId = parseInt(req.params.id);
      const { notes, transferDate, toBranchId } = req.body;
      
      const result = await safeQuery(
        `UPDATE warehouse_transfers 
         SET notes = COALESCE($1, notes), 
             transfer_date = COALESCE($2, transfer_date),
             to_branch_id = COALESCE($3, to_branch_id)
         WHERE id = $4 AND user_id = $5 AND status != 'received'
         RETURNING *`,
        [notes, transferDate, toBranchId, transferId, userId]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'التحويل غير موجود أو تم استلامه بالفعل' });
      }
      
      res.json({ success: true, transfer: snakeToCamel(result.rows[0]) });
    } catch (error: any) {
      console.error('Error updating warehouse transfer:', error);
      res.status(500).json({ error: error.message || 'فشل في تعديل التحويل' });
    }
  });

  // تأكيد استلام تحويل من المستودع (يخصم الكمية من المستودع عند الاستلام)
  app.put('/api/warehouse-transfers/:id/receive', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const transferId = parseInt(req.params.id);
      
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        
        // جلب بيانات التحويل
        const transferResult = await client.query(
          `SELECT * FROM warehouse_transfers WHERE id = $1 AND user_id = $2`,
          [transferId, userId]
        );
        
        if (transferResult.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: 'التحويل غير موجود' });
        }
        
        const transfer = transferResult.rows[0];
        
        // التحقق من أن التحويل لم يتم استلامه مسبقاً
        if (transfer.status === 'received') {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'تم استلام هذا التحويل مسبقاً' });
        }
        
        // خصم الكميات من المستودع
        const items = typeof transfer.items === 'string' ? JSON.parse(transfer.items) : transfer.items;
        
        for (const item of items) {
          const deductResult = await client.query(
            `UPDATE warehouse_items 
             SET quantity = quantity - $1, updated_at = NOW() 
             WHERE id = $2 AND user_id = $3 AND quantity >= $1
             RETURNING *`,
            [item.quantity, item.productId, userId]
          );
          
          if (deductResult.rows.length === 0) {
            // التحقق من سبب الفشل
            const checkItem = await client.query(
              `SELECT name, quantity FROM warehouse_items WHERE id = $1 AND user_id = $2`,
              [item.productId, userId]
            );
            
            if (checkItem.rows.length === 0) {
              throw new Error(`المنتج ${item.productName || item.productId} غير موجود في المستودع`);
            } else {
              throw new Error(`الكمية غير كافية للمنتج ${checkItem.rows[0].name}. المتوفر: ${checkItem.rows[0].quantity}، المطلوب: ${item.quantity}`);
            }
          }
        }
        
        // تحديث حالة التحويل
        const result = await client.query(
          `UPDATE warehouse_transfers 
           SET status = 'received', received_at = NOW()
           WHERE id = $1 AND user_id = $2
           RETURNING *`,
          [transferId, userId]
        );
        
        await client.query('COMMIT');
        res.json({ success: true, transfer: result.rows[0], message: 'تم تأكيد الاستلام وخصم الكمية من المستودع' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error('Error receiving warehouse transfer:', error);
      res.status(500).json({ error: error.message || 'فشل في تأكيد الاستلام' });
    }
  });

  // إضافة كميات من تحويل بين الفروع إلى منتجات الفرع المستهدف يدوياً
  app.post('/api/branch-products/add-from-branch-transfer', requireAuth, async (req, res) => {
    try {
      const userId = req.session.userId;
      const { branchId, transferId, mappings } = req.body;
      
      if (!branchId || !transferId || !mappings || !Array.isArray(mappings) || mappings.length === 0) {
        return res.status(400).json({ error: 'بيانات غير صالحة' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        for (const mapping of mappings) {
          const { targetProductId, quantity } = mapping;
          
          if (!targetProductId || !quantity || quantity <= 0) continue;
          
          // التحقق أولاً من branch_products
          let productCheck = await client.query(
            `SELECT bp.id, bp.stock, 'branch_products' as table_name
             FROM branch_products bp 
             WHERE bp.id = $1 AND bp.branch_id = $2`,
            [targetProductId, branchId]
          );
          
          if (productCheck.rows.length > 0) {
            // تحديث في branch_products
            await client.query(
              `UPDATE branch_products 
               SET stock = COALESCE(stock, 0) + $1, updated_at = NOW() 
               WHERE id = $2`,
              [quantity, targetProductId]
            );
          } else {
            // التحقق من جدول products
            productCheck = await client.query(
              `SELECT p.id, p.quantity, 'products' as table_name
               FROM products p 
               WHERE p.id = $1 AND p.branch_id = $2`,
              [targetProductId, branchId]
            );
            
            if (productCheck.rows.length > 0) {
              // تحديث في products
              await client.query(
                `UPDATE products 
                 SET quantity = COALESCE(quantity, 0) + $1
                 WHERE id = $2`,
                [quantity, targetProductId]
              );
            } else {
              throw new Error(`المنتج ${targetProductId} غير موجود في هذا الفرع`);
            }
          }
        }

        // تحديث حالة التحويل إلى "مستلم"
        await client.query(
          `UPDATE branch_transfers 
           SET status = 'received', received_at = NOW() 
           WHERE id = $1`,
          [transferId]
        );

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم تسجيل المنتجات بنجاح' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (error: any) {
      console.error('Error adding products from branch transfer:', error);
      res.status(500).json({ error: error.message || 'فشل في تسجيل المنتجات' });
    }
  });

  // ================================
  // منشئي الفواتير في الفروع
  // ================================

  // جلب منشئي الفواتير
  app.get('/api/branch-invoice-creators', async (req, res) => {
    try {
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;
      
      if (!branchId) {
        return res.status(400).json({ error: 'branchId مطلوب' });
      }

      // التحقق من كود الفرع
      let userId = req.session?.userId;
      if (!userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }

      const result = await safeQuery(
        `SELECT * FROM branch_invoice_creators 
         WHERE branch_id = $1 AND is_active = true 
         ORDER BY name`,
        [branchId]
      );
      
      res.json(result.rows);
    } catch (error) {
      console.error('Error fetching branch invoice creators:', error);
      res.status(500).json({ error: 'فشل في جلب منشئي الفواتير' });
    }
  });

  // إضافة منشئ فاتورة
  app.post('/api/branch-invoice-creators', async (req, res) => {
    try {
      const { branchId, name, pin, branchCode } = req.body;
      
      if (!branchId || !name || !pin) {
        return res.status(400).json({ error: 'جميع الحقول مطلوبة' });
      }

      // التحقق من كود الفرع
      let userId = req.session?.userId;
      if (!userId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }

      // التحقق من عدم تكرار الاسم في نفس الفرع
      const existingName = await safeQuery(
        'SELECT id FROM branch_invoice_creators WHERE branch_id = $1 AND name = $2',
        [branchId, name]
      );
      if (existingName.rows.length > 0) {
        return res.status(400).json({ error: 'اسم المنشئ موجود مسبقاً في هذا الفرع' });
      }

      // التحقق من عدم تكرار الرمز في نفس الفرع
      const existingPin = await safeQuery(
        'SELECT id FROM branch_invoice_creators WHERE branch_id = $1 AND pin = $2',
        [branchId, pin]
      );
      if (existingPin.rows.length > 0) {
        return res.status(400).json({ error: 'الرمز السري مستخدم مسبقاً في هذا الفرع' });
      }

      const result = await safeQuery(
        `INSERT INTO branch_invoice_creators (branch_id, name, pin, is_active)
         VALUES ($1, $2, $3, true) RETURNING *`,
        [branchId, name, pin]
      );
      
      res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('Error creating branch invoice creator:', error);
      res.status(500).json({ error: 'فشل في إضافة منشئ الفاتورة' });
    }
  });

  // تعديل منشئ فاتورة
  app.put('/api/branch-invoice-creators/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { name, pin, isActive, branchCode } = req.body;
      const branchId = req.body.branchId ? parseInt(req.body.branchId) : undefined;

      // التحقق من كود الفرع
      let userId = req.session?.userId;
      if (!userId && branchId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }

      const result = await safeQuery(
        `UPDATE branch_invoice_creators 
         SET name = COALESCE($1, name), 
             pin = COALESCE($2, pin), 
             is_active = COALESCE($3, is_active)
         WHERE id = $4 RETURNING *`,
        [name, pin, isActive, id]
      );
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'منشئ الفاتورة غير موجود' });
      }
      
      res.json(result.rows[0]);
    } catch (error) {
      console.error('Error updating branch invoice creator:', error);
      res.status(500).json({ error: 'فشل في تعديل منشئ الفاتورة' });
    }
  });

  // حذف منشئ فاتورة
  app.delete('/api/branch-invoice-creators/:id', async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const branchId = req.query.branchId ? parseInt(req.query.branchId as string) : undefined;
      const branchCode = req.query.branchCode as string | undefined;

      // التحقق من كود الفرع
      let userId = req.session?.userId;
      if (!userId && branchId) {
        const verifiedUserId = await verifyBranchCodeAndGetUserId(branchId, branchCode);
        if (verifiedUserId) {
          userId = verifiedUserId;
        } else {
          return res.status(401).json({ error: 'كود الفرع غير صحيح أو مفقود' });
        }
      }

      await safeQuery('DELETE FROM branch_invoice_creators WHERE id = $1', [id]);
      res.json({ success: true, message: 'تم حذف منشئ الفاتورة بنجاح' });
    } catch (error) {
      console.error('Error deleting branch invoice creator:', error);
      res.status(500).json({ error: 'فشل في حذف منشئ الفاتورة' });
    }
  });

  // ==================== Super Admin API Routes ====================

  const requireSuperAdmin = async (req: Request, res: Response, next: any) => {
    if (!req.session?.userId) {
      return res.status(401).json({ message: 'غير مسجل دخول' });
    }
    try {
      const result = await safeQuery('SELECT role FROM users WHERE id = $1', [req.session.userId]);
      if (result.rows.length === 0 || result.rows[0].role !== 'superadmin') {
        return res.status(403).json({ message: 'صلاحيات غير كافية - مدير النظام فقط' });
      }
      next();
    } catch {
      return res.status(500).json({ message: 'خطأ في التحقق من الصلاحيات' });
    }
  };

  // ==================== System Customizations API ====================

  app.get("/api/admin/customizations", requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await safeQuery('SELECT * FROM system_customizations ORDER BY category, id');
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/customizations/:category", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const result = await safeQuery('SELECT * FROM system_customizations WHERE category = $1 ORDER BY id', [req.params.category]);
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/customizations", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { category, key, value, isActive } = req.body;
      if (!category || !key || value === undefined) return res.status(400).json({ error: 'category و key و value مطلوبين' });
      const validCategories = ['custom_fields', 'sections', 'theme', 'buttons', 'live_editor'];
      if (!validCategories.includes(category)) return res.status(400).json({ error: 'تصنيف غير صالح' });
      const existing = await safeQuery('SELECT id FROM system_customizations WHERE category = $1 AND key = $2', [category, key]);
      if (existing.rows.length > 0) {
        const result = await safeQuery('UPDATE system_customizations SET value = $1, is_active = $2, updated_at = NOW() WHERE category = $3 AND key = $4 RETURNING *',
          [JSON.stringify(value), isActive !== false, category, key]);
        return res.json(result.rows[0]);
      }
      const result = await safeQuery('INSERT INTO system_customizations (category, key, value, is_active, user_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [category, key, JSON.stringify(value), isActive !== false, req.session?.userId]);
      res.status(201).json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/admin/customizations/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { value, isActive } = req.body;
      const result = await safeQuery('UPDATE system_customizations SET value = $1, is_active = $2, updated_at = NOW() WHERE id = $3 RETURNING *',
        [JSON.stringify(value), isActive !== false, req.params.id]);
      if (result.rows.length === 0) return res.status(404).json({ error: 'التخصيص غير موجود' });
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/admin/customizations/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const result = await safeQuery('DELETE FROM system_customizations WHERE id = $1 RETURNING id', [req.params.id]);
      if (result.rows.length === 0) return res.status(404).json({ error: 'التخصيص غير موجود' });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Public endpoint for loading active customizations (for all users)
  app.get("/api/customizations/active", async (_req: Request, res: Response) => {
    try {
      const result = await safeQuery('SELECT category, key, value FROM system_customizations WHERE is_active = true ORDER BY category, id');
      const grouped: Record<string, Record<string, any>> = {};
      for (const row of result.rows) {
        if (!grouped[row.category]) grouped[row.category] = {};
        grouped[row.category][row.key] = row.value;
      }
      res.json(grouped);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Database statistics
  app.get("/api/admin/db-stats", requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const tables = await safeQuery(`
        SELECT schemaname, tablename, 
               pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size,
               (SELECT count(*) FROM information_schema.columns WHERE table_name = t.tablename) as columns
        FROM pg_tables t WHERE schemaname = 'public' ORDER BY tablename
      `);
      const counts: Record<string, number> = {};
      for (const t of tables.rows) {
        try {
          const c = await safeQuery(`SELECT count(*) FROM "${t.tablename}"`);
          counts[t.tablename] = parseInt(c.rows[0].count);
        } catch { counts[t.tablename] = 0; }
      }
      const dbSize = await safeQuery(`SELECT pg_size_pretty(pg_database_size(current_database())) as size`);
      res.json({
        databaseSize: dbSize.rows[0]?.size || '0',
        tables: tables.rows.map((t: any) => ({
          name: t.tablename,
          rows: counts[t.tablename] || 0,
          size: t.size,
          columns: parseInt(t.columns)
        }))
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Database table details (with table name validation)
  app.get("/api/admin/db-table/:tableName", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { tableName } = req.params;
      const validTables = await safeQuery(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
      const tableNames = validTables.rows.map((r: any) => r.tablename);
      if (!tableNames.includes(tableName)) {
        return res.status(400).json({ error: 'اسم الجدول غير صالح' });
      }
      const columns = await safeQuery(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position
      `, [tableName]);
      const sample = await safeQuery(`SELECT * FROM "${tableName}" LIMIT 20`);
      const count = await safeQuery(`SELECT count(*) FROM "${tableName}"`);
      res.json({
        tableName,
        totalRows: parseInt(count.rows[0].count),
        columns: columns.rows,
        sampleData: sample.rows
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Execute SQL (read-only, single statement only, strict validation)
  app.post("/api/admin/db-query", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { query } = req.body;
      if (!query || typeof query !== 'string' || query.length > 5000) {
        return res.status(400).json({ error: 'الاستعلام غير صالح أو طويل جداً' });
      }
      const stripped = query.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/;+$/, '').trim();
      if (stripped.includes(';')) {
        return res.status(400).json({ error: 'استعلام واحد فقط مسموح به' });
      }
      if (!/^(SELECT|EXPLAIN)\s/i.test(stripped)) {
        return res.status(400).json({ error: 'فقط استعلامات SELECT / EXPLAIN مسموح بها' });
      }
      const forbidden = /\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|COPY|EXECUTE|CALL)\b/i;
      if (forbidden.test(stripped)) {
        return res.status(400).json({ error: 'هذا الاستعلام يحتوي على أوامر غير مسموح بها' });
      }
      const result = await safeQuery(stripped);
      res.json({ rows: result.rows, rowCount: result.rowCount, fields: result.fields?.map((f: any) => f.name) });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  const writeAudit = (userId: number, username: string, action: string, entityType: string, entityId: number, details: string, ip?: string) => {
    safeQuery('INSERT INTO audit_log (user_id, username, action, entity_type, entity_id, details, ip) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [userId, username, action, entityType, entityId, details, ip]).catch(() => {});
    trackActivity(userId, username, action, details, ip);
  };

  app.get("/api/admin/users", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { q, role, status, filter, sort, dir } = req.query;
      let conditions: string[] = [];
      let params: any[] = [];
      let paramIdx = 1;

      if (q && String(q).trim()) {
        const search = `%${String(q).trim()}%`;
        conditions.push(`(username ILIKE $${paramIdx} OR email ILIKE $${paramIdx} OR full_name ILIKE $${paramIdx} OR phone ILIKE $${paramIdx})`);
        params.push(search);
        paramIdx++;
      }
      if (role && String(role) !== 'all') {
        conditions.push(`role = $${paramIdx}`);
        params.push(String(role));
        paramIdx++;
      }
      if (status && String(status) !== 'all') {
        conditions.push(`COALESCE(status, 'active') = $${paramIdx}`);
        params.push(String(status));
        paramIdx++;
      }
      if (filter === 'incomplete') {
        conditions.push(`(full_name IS NULL OR full_name = '' OR phone IS NULL OR phone = '' OR email IS NULL OR email = '')`);
      }
      if (filter === 'newest') {
        // will be handled by sort
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const allowedSorts: Record<string, string> = { id: 'id', username: 'username', email: 'email', role: 'role', status: 'COALESCE(status, \'active\')', createdAt: 'created_at', lastLogin: 'last_login', fullName: 'full_name' };
      let orderBy = 'ORDER BY id';
      if (filter === 'newest') {
        orderBy = 'ORDER BY created_at DESC';
      } else if (sort && allowedSorts[String(sort)]) {
        orderBy = `ORDER BY ${allowedSorts[String(sort)]} ${dir === 'desc' ? 'DESC' : 'ASC'} NULLS LAST`;
      }

      const result = await safeQuery(`
        SELECT id, username, email, full_name as "fullName", role, phone, address, 
               created_at as "createdAt", profession, bio, password,
               COALESCE(status, 'active') as status, last_login as "lastLogin"
        FROM users ${whereClause} ${orderBy}
      `, params);
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/users/stats", requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const total = await safeQuery('SELECT count(*) as count FROM users');
      const admins = await safeQuery("SELECT count(*) as count FROM users WHERE role IN ('admin', 'superadmin')");
      const regular = await safeQuery("SELECT count(*) as count FROM users WHERE role = 'user'");
      const incomplete = await safeQuery("SELECT count(*) as count FROM users WHERE full_name IS NULL OR full_name = '' OR phone IS NULL OR phone = ''");
      const active = await safeQuery("SELECT count(*) as count FROM users WHERE COALESCE(status, 'active') = 'active'");
      const suspended = await safeQuery("SELECT count(*) as count FROM users WHERE status = 'suspended'");
      const banned = await safeQuery("SELECT count(*) as count FROM users WHERE status = 'banned'");
      res.json({
        total: parseInt(total.rows[0].count),
        admins: parseInt(admins.rows[0].count),
        regular: parseInt(regular.rows[0].count),
        incomplete: parseInt(incomplete.rows[0].count),
        active: parseInt(active.rows[0].count),
        suspended: parseInt(suspended.rows[0].count),
        banned: parseInt(banned.rows[0].count)
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/users/:id/audit", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.id);
      const result = await safeQuery(`
        SELECT id, user_id as "userId", username, action, entity_type as "entityType", 
               entity_id as "entityId", details, ip, created_at as "createdAt"
        FROM audit_log WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100
      `, [userId]);
      res.json(result.rows);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/users", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const { username, email, password, fullName, role, phone, status } = req.body;
      const existing = await safeQuery('SELECT id FROM users WHERE username = $1', [username]);
      if (existing.rows.length > 0) {
        return res.status(400).json({ error: 'اسم المستخدم موجود مسبقاً' });
      }
      const result = await safeQuery(`
        INSERT INTO users (username, email, password, full_name, role, phone, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW()) RETURNING id, username, email, full_name as "fullName", role
      `, [username, email, password, fullName, role || 'user', phone || '', status || 'active']);
      const adminUser = (req.session?.tempUser as any);
      writeAudit(req.session?.userId || 0, adminUser?.username || 'admin', 'create', 'user', result.rows[0].id, `تم إنشاء المستخدم: ${username} (${role || 'user'})`, req.ip);
      res.status(201).json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put("/api/admin/users/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.id);
      const { username, email, password, fullName, role, phone, status } = req.body;
      let query = `UPDATE users SET username=$1, email=$2, full_name=$3, role=$4, phone=$5, status=$6`;
      let params: any[] = [username, email, fullName, role, phone || '', status || 'active'];
      if (password && password.trim() !== '') {
        query += `, password=$7 WHERE id=$8 RETURNING id, username, email, full_name as "fullName", role, COALESCE(status,'active') as status`;
        params.push(password, userId);
      } else {
        query += ` WHERE id=$7 RETURNING id, username, email, full_name as "fullName", role, COALESCE(status,'active') as status`;
        params.push(userId);
      }
      const result = await safeQuery(query, params);
      if (result.rows.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const adminUser = (req.session?.tempUser as any);
      const changes = password && password.trim() !== '' ? 'تم تغيير كلمة المرور + البيانات' : 'تم تعديل البيانات';
      writeAudit(req.session?.userId || 0, adminUser?.username || 'admin', 'update', 'user', userId, `${changes} للمستخدم: ${username}`, req.ip);
      res.json(result.rows[0]);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/admin/users/:id", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.id);
      const user = await safeQuery('SELECT role, username FROM users WHERE id = $1', [userId]);
      if (user.rows.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });
      if (user.rows[0].role === 'superadmin') return res.status(400).json({ error: 'لا يمكن حذف مدير النظام' });
      await safeQuery('DELETE FROM users WHERE id = $1', [userId]);
      const adminUser = (req.session?.tempUser as any);
      writeAudit(req.session?.userId || 0, adminUser?.username || 'admin', 'delete', 'user', userId, `تم حذف المستخدم: ${user.rows[0].username}`, req.ip);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/activity-logs", requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const connections = await safeQuery(`
        SELECT pid, usename, application_name, 
               COALESCE(client_addr::text, 'local') as client_addr, 
               COALESCE(state, 'unknown') as state, 
               COALESCE(LEFT(query, 500), '') as query, 
               query_start, state_change, backend_start,
               CASE WHEN state = 'active' THEN EXTRACT(EPOCH FROM (NOW() - query_start))::int ELSE NULL END as duration_seconds
        FROM pg_stat_activity 
        WHERE datname = current_database() 
        ORDER BY 
          CASE WHEN state = 'active' THEN 0 ELSE 1 END,
          backend_start DESC NULLS LAST 
        LIMIT 50
      `);
      res.json({ userActivities: activityLogs, dbConnections: connections.rows });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // System health
  app.get("/api/admin/system-health", requireSuperAdmin, async (_req: Request, res: Response) => {
    try {
      const dbSize = await safeQuery(`SELECT pg_size_pretty(pg_database_size(current_database())) as size`);
      const connCount = await safeQuery(`SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()`);
      const uptime = process.uptime();
      const memUsage = process.memoryUsage();
      const tableCount = await safeQuery(`SELECT count(*) FROM pg_tables WHERE schemaname = 'public'`);
      res.json({
        database: { size: dbSize.rows[0]?.size, connections: parseInt(connCount.rows[0]?.count || '0'), tables: parseInt(tableCount.rows[0]?.count || '0') },
        server: { uptime: Math.floor(uptime), memory: { heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024), heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024), rss: Math.round(memUsage.rss / 1024 / 1024) }, nodeVersion: process.version, platform: process.platform },
        timestamp: new Date().toISOString()
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Error logs - get all
  app.get("/api/admin/error-logs", requireSuperAdmin, async (_req: Request, res: Response) => {
    res.json(errorLogs);
  });

  // Client-side error reporting (requires session to prevent abuse)
  const errorReportLimits = new Map<string, number>();
  app.post("/api/admin/report-error", async (req: Request, res: Response) => {
    try {
      if (!req.session?.userId) {
        return res.status(401).json({ error: 'Authentication required' });
      }
      const key = `${req.session.userId}`;
      const now = Date.now();
      const last = errorReportLimits.get(key) || 0;
      if (now - last < 1000) {
        return res.status(429).json({ error: 'Rate limited' });
      }
      errorReportLimits.set(key, now);
      const { message, stack, url } = req.body;
      addErrorLog('error', message || 'Unknown frontend error', 'frontend', stack, url, req.session.userId);
      res.json({ success: true });
    } catch { res.status(500).json({ error: 'Failed to log error' }); }
  });

  // Clear error logs
  app.delete("/api/admin/error-logs", requireSuperAdmin, async (_req: Request, res: Response) => {
    errorLogs.length = 0;
    res.json({ success: true });
  });

  // User full details (including password for superadmin)
  app.get("/api/admin/user-data/:userId", requireSuperAdmin, async (req: Request, res: Response) => {
    try {
      const uid = parseInt(req.params.userId);
      const userResult = await safeQuery(`
        SELECT id, username, email, password, full_name as "fullName", role, phone, address, 
               bio, avatar, profession, created_at as "createdAt",
               COALESCE(status, 'active') as status, last_login as "lastLogin"
        FROM users WHERE id = $1
      `, [uid]);
      if (userResult.rows.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });
      const userInfo = userResult.rows[0];
      const tables = ['products', 'clients', 'suppliers', 'sales', 'purchases', 'employees', 'branches', 'daily_expenses'];
      const counts: Record<string, number> = {};
      for (const table of tables) {
        try {
          const r = await safeQuery(`SELECT count(*) FROM "${table}" WHERE user_id = $1`, [uid]);
          counts[table] = parseInt(r.rows[0].count);
        } catch { counts[table] = 0; }
      }
      res.json({ user: userInfo, dataCounts: counts });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Global error handler - captures unhandled errors
  app.use((err: any, req: any, res: any, next: any) => {
    errorLogs.unshift({
      id: ++errorLogId, timestamp: new Date().toISOString(), level: 'error',
      message: err.message || 'Unhandled server error',
      source: 'server', url: req.originalUrl, userId: req.session?.userId,
      stack: err.stack?.substring(0, 1500),
      method: req.method, statusCode: 500,
      details: {
        الرابط: req.originalUrl,
        الطريقة: req.method,
        الملف: err.stack?.split('\n')[1]?.trim() || 'غير معروف',
        نوع_الخطأ: err.name || err.code || 'Error',
        الكود: err.code,
        التفاصيل: err.message
      }
    });
    if (errorLogs.length > MAX_ERROR_LOGS) errorLogs.length = MAX_ERROR_LOGS;
    if (!res.headersSent) {
      res.status(500).json({ error: 'خطأ في الخادم' });
    }
  });

  // Capture unhandled promise rejections
  process.on('unhandledRejection', (reason: any) => {
    addErrorLog('error', reason?.message || String(reason), 'unhandledRejection', reason?.stack);
  });

  const httpServer = createServer(app);
  return httpServer;
}