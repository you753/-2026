// نظام النسخ الاحتياطي على Google Drive
// Google Drive Integration for Database Backup

import { google } from 'googleapis';
import { pool } from './db';
import { Readable } from 'stream';

let connectionSettings: any;

async function getAccessToken() {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=google-drive',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('Google Drive not connected');
  }
  return accessToken;
}

async function getUncachableGoogleDriveClient() {
  const accessToken = await getAccessToken();

  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({
    access_token: accessToken
  });

  return google.drive({ version: 'v3', auth: oauth2Client });
}

// قائمة شاملة للجداول التي تحتوي على user_id (أسماء الجداول الفعلية في قاعدة البيانات)
const USER_TABLES = [
  'clients', 'suppliers', 'employees', 'products', 'product_categories',
  'branches', 'sales', 'purchases', 'quotes', 'sales_returns', 'purchase_returns',
  'purchase_orders', 'goods_receipt_vouchers', 'goods_issue_vouchers', 
  'supplier_payment_vouchers', 'client_receipt_vouchers',
  'daily_expenses', 'inventory_transfers', 'branch_transfers', 'inventory_movements',
  'inventory_opening_balances',
  'branch_products', 'branch_permissions', 'branch_employees',
  'salaries', 'branch_salaries', 'branch_allowances', 'branch_deductions',
  'branch_employee_attendance',
  'deductions', 'debts',
  'withdrawal_vouchers', 'pos_terminals', 'pos_sales',
  'journal_entries', 'journal_entry_lines', 'accounting_tree',
  'branch_suppliers', 'branch_clients', 'branch_product_categories',
  'branch_sales', 'branch_sale_items',
  'branch_transfer_items',
  'company_info', 'company_settings',
  'accounts', 'account_categories',
  'invoice_templates', 'report_templates'
];

// الجداول التي تعتمد على جداول أخرى (ليس لديها user_id مباشرة)
const DEPENDENT_TABLES: Record<string, { parent: string; parentKey: string; childKey: string }> = {
  'sale_items': { parent: 'sales', parentKey: 'id', childKey: 'sale_id' },
  'branch_sale_items': { parent: 'branch_sales', parentKey: 'id', childKey: 'sale_id' },
  'branch_transfer_items': { parent: 'branch_transfers', parentKey: 'id', childKey: 'transfer_id' },
  'journal_entry_lines': { parent: 'journal_entries', parentKey: 'id', childKey: 'entry_id' }
};

// تصدير بيانات جدول معين مع فلترة حسب المستخدم
async function exportTableData(tableName: string, userId?: number): Promise<any[]> {
  try {
    // تصدير المستخدم الحالي فقط
    if (tableName === 'users' && userId) {
      const result = await pool.query(`SELECT * FROM users WHERE id = $1`, [userId]);
      return result.rows;
    }
    
    // الجداول التي تحتوي على user_id مباشرة
    if (userId && USER_TABLES.includes(tableName)) {
      try {
        const result = await pool.query(`SELECT * FROM ${tableName} WHERE user_id = $1`, [userId]);
        return result.rows;
      } catch (e) {
        // الجدول قد لا يحتوي على user_id، جرب بدون فلتر
        const result = await pool.query(`SELECT * FROM ${tableName}`);
        return result.rows;
      }
    }
    
    // الجداول التابعة (تعتمد على جدول آخر)
    if (userId && DEPENDENT_TABLES[tableName]) {
      const dep = DEPENDENT_TABLES[tableName];
      try {
        const result = await pool.query(`
          SELECT t.* FROM ${tableName} t
          INNER JOIN ${dep.parent} p ON t.${dep.childKey} = p.${dep.parentKey}
          WHERE p.user_id = $1
        `, [userId]);
        return result.rows;
      } catch (e) {
        console.warn(`تحذير: فشل في تصدير ${tableName} مع JOIN`);
        return [];
      }
    }
    
    // تخطي جداول الجلسات والنظام
    if (['session', 'sessions', 'drizzle_migrations'].includes(tableName)) {
      return [];
    }
    
    // للجداول الأخرى - تصدير الكل
    const result = await pool.query(`SELECT * FROM ${tableName}`);
    return result.rows;
  } catch (error) {
    console.warn(`تحذير في تصدير ${tableName}:`, error);
    return [];
  }
}

// الحصول على قائمة الجداول
async function getAllTables(): Promise<string[]> {
  try {
    const result = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
    `);
    return result.rows.map(row => row.table_name);
  } catch (error) {
    console.error('Error getting tables:', error);
    return [];
  }
}

// إنشاء نسخة احتياطية كاملة للمستخدم الحالي فقط
export async function createFullBackup(userId?: number): Promise<{
  success: boolean;
  data?: any;
  error?: string;
  timestamp?: string;
  userId?: number;
}> {
  try {
    const tables = await getAllTables();
    const backupData: Record<string, any[]> = {};
    
    console.log(`📦 بدء إنشاء نسخة احتياطية للمستخدم: ${userId}`);
    console.log(`📋 الجداول المتوفرة: ${tables.length}`);
    
    for (const table of tables) {
      const data = await exportTableData(table, userId);
      if (data.length > 0) {
        backupData[table] = data;
        console.log(`✅ تصدير ${table}: ${data.length} سجلات`);
      }
    }
    
    // تسجيل ملخص للفواتير
    console.log(`📊 ملخص النسخة الاحتياطية:`);
    console.log(`   - المبيعات (sales): ${backupData.sales?.length || 0}`);
    console.log(`   - المشتريات (purchases): ${backupData.purchases?.length || 0}`);
    console.log(`   - المصروفات اليومية (daily_expenses): ${backupData.daily_expenses?.length || 0}`);
    console.log(`   - فئات الأصناف (product_categories): ${backupData.product_categories?.length || 0}`);
    
    const timestamp = new Date().toISOString();
    
    return {
      success: true,
      data: backupData,
      timestamp,
      userId
    };
  } catch (error: any) {
    console.error('Error creating backup:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// رفع النسخة الاحتياطية إلى Google Drive
export async function uploadBackupToGoogleDrive(backupName?: string, userId?: number): Promise<{
  success: boolean;
  fileId?: string;
  fileName?: string;
  webViewLink?: string;
  error?: string;
}> {
  try {
    const drive = await getUncachableGoogleDriveClient();
    
    // إنشاء النسخة الاحتياطية للمستخدم الحالي فقط
    const backup = await createFullBackup(userId);
    if (!backup.success || !backup.data) {
      throw new Error(backup.error || 'فشل في إنشاء النسخة الاحتياطية');
    }
    
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = backupName || `accounting_backup_${timestamp}.json`;
    
    // تحويل البيانات إلى JSON مع تضمين معرف المستخدم
    const backupContent = JSON.stringify({
      timestamp: backup.timestamp,
      appName: 'نظام المحاسبة التجارية',
      userId: userId,
      data: backup.data
    }, null, 2);
    
    // إنشاء stream من البيانات
    const bufferStream = new Readable();
    bufferStream.push(backupContent);
    bufferStream.push(null);
    
    // رفع الملف
    const fileMetadata = {
      name: fileName,
      description: 'نسخة احتياطية من نظام المحاسبة التجارية',
      mimeType: 'application/json'
    };
    
    const media = {
      mimeType: 'application/json',
      body: bufferStream
    };
    
    const response = await drive.files.create({
      requestBody: fileMetadata,
      media: media,
      fields: 'id, name, webViewLink, createdTime, size'
    });
    
    console.log(`✅ تم رفع النسخة الاحتياطية: ${response.data.name}`);
    
    return {
      success: true,
      fileId: response.data.id || undefined,
      fileName: response.data.name || undefined,
      webViewLink: response.data.webViewLink || undefined
    };
  } catch (error: any) {
    console.error('❌ خطأ في رفع النسخة الاحتياطية:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// قائمة النسخ الاحتياطية من Google Drive
export async function listBackupsFromGoogleDrive(): Promise<{
  success: boolean;
  files?: Array<{
    id: string;
    name: string;
    createdTime: string;
    size: string;
    webViewLink: string;
  }>;
  error?: string;
}> {
  try {
    const drive = await getUncachableGoogleDriveClient();
    
    const response = await drive.files.list({
      q: "name contains 'accounting_backup' and mimeType='application/json' and trashed=false",
      fields: 'files(id, name, createdTime, size, webViewLink)',
      orderBy: 'createdTime desc',
      pageSize: 50
    });
    
    const files = response.data.files?.map(file => ({
      id: file.id || '',
      name: file.name || '',
      createdTime: file.createdTime || '',
      size: file.size || '0',
      webViewLink: file.webViewLink || ''
    })) || [];
    
    return {
      success: true,
      files
    };
  } catch (error: any) {
    console.error('❌ خطأ في جلب قائمة النسخ الاحتياطية:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// تنزيل نسخة احتياطية من Google Drive
export async function downloadBackupFromGoogleDrive(fileId: string): Promise<{
  success: boolean;
  data?: any;
  error?: string;
}> {
  try {
    const drive = await getUncachableGoogleDriveClient();
    
    const response = await drive.files.get({
      fileId: fileId,
      alt: 'media'
    });
    
    return {
      success: true,
      data: response.data
    };
  } catch (error: any) {
    console.error('❌ خطأ في تنزيل النسخة الاحتياطية:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// حذف نسخة احتياطية من Google Drive
export async function deleteBackupFromGoogleDrive(fileId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const drive = await getUncachableGoogleDriveClient();
    
    await drive.files.delete({
      fileId: fileId
    });
    
    console.log(`✅ تم حذف النسخة الاحتياطية: ${fileId}`);
    
    return {
      success: true
    };
  } catch (error: any) {
    console.error('❌ خطأ في حذف النسخة الاحتياطية:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

// استعادة البيانات من نسخة احتياطية للمستخدم الحالي
export async function restoreFromBackup(backupData: any, userId?: number): Promise<{
  success: boolean;
  restoredTables?: string[];
  error?: string;
}> {
  try {
    const data = backupData.data || backupData;
    const restoredTables: string[] = [];
    const backupUserId = backupData.userId;
    
    // السماح باستعادة البيانات من أي مستخدم وتحويلها للمستخدم الحالي
    console.log(`📋 النسخة الاحتياطية من المستخدم: ${backupUserId}, سيتم استعادتها للمستخدم: ${userId}`);
    
    // الحصول على فروع المستخدم الحالي لإنشاء تعيين
    let branchMapping: Record<number, number> = {};
    if (userId && data.branches && Array.isArray(data.branches)) {
      try {
        const currentBranches = await pool.query(`SELECT id, name FROM branches WHERE user_id = $1`, [userId]);
        const backupBranches = data.branches;
        
        console.log(`🏢 تعيين الفروع - فروع المستخدم الحالي: ${currentBranches.rows.length}, فروع النسخة: ${backupBranches.length}`);
        
        // تعيين الفروع بناءً على الاسم أو الترتيب
        for (const backupBranch of backupBranches) {
          // البحث عن فرع بنفس الاسم
          const matchingBranch = currentBranches.rows.find((b: any) => 
            b.name === backupBranch.name || 
            b.name?.includes(backupBranch.name?.split(' ')[0]) ||
            backupBranch.name?.includes(b.name?.split(' ')[0])
          );
          
          if (matchingBranch) {
            branchMapping[backupBranch.id] = matchingBranch.id;
            console.log(`   🔗 تعيين الفرع: ${backupBranch.id} (${backupBranch.name}) → ${matchingBranch.id} (${matchingBranch.name})`);
          }
        }
      } catch (e: any) {
        console.warn(`⚠️ فشل في تعيين الفروع: ${e.message}`);
      }
    }
    
    // تحديث user_id و branch_id في جميع البيانات
    if (userId) {
      for (const tableName of Object.keys(data)) {
        if (Array.isArray(data[tableName])) {
          data[tableName] = data[tableName].map((row: any) => {
            const updated: any = { ...row };
            
            // تحديث user_id
            if (updated.user_id !== undefined) {
              updated.user_id = userId;
            }
            
            // تحديث branch_id إذا كان هناك تعيين
            if (updated.branch_id !== undefined && branchMapping[updated.branch_id]) {
              updated.branch_id = branchMapping[updated.branch_id];
            }
            
            return updated;
          });
        }
      }
    }
    
    console.log(`🔄 بدء استعادة البيانات للمستخدم: ${userId}`);
    console.log(`📦 الجداول المتوفرة في النسخة:`, Object.keys(data));
    console.log(`📊 محتوى النسخة:`);
    console.log(`   - المبيعات (sales): ${data.sales?.length || 0}`);
    console.log(`   - المشتريات (purchases): ${data.purchases?.length || 0}`);
    console.log(`   - المصروفات اليومية (daily_expenses): ${data.daily_expenses?.length || 0}`);
    console.log(`   - فئات الأصناف (product_categories): ${data.product_categories?.length || 0}`);
    
    // ترتيب الجداول للحذف - الجداول التابعة أولاً ثم الأصلية (أسماء الجداول الفعلية)
    const deleteOrder = [
      // عناصر الفواتير والمبيعات
      'sale_items', 'branch_sale_items', 'branch_transfer_items',
      // المرتجعات
      'sales_returns', 'purchase_returns',
      // قيود المحاسبة
      'journal_entry_lines', 'journal_entries',
      // المبيعات والمشتريات
      'branch_sales', 'pos_sales', 'sales',
      'goods_receipt_vouchers', 'goods_issue_vouchers', 'purchase_orders', 'purchases',
      // سندات الدفع والقبض
      'debts',
      'client_receipt_vouchers', 'supplier_payment_vouchers', 'withdrawal_vouchers',
      // المخزون والتحويلات
      'inventory_transfers', 'branch_transfers', 'inventory_movements', 
      'inventory_opening_balances',
      // الموظفين والرواتب
      'branch_employee_attendance', 'branch_deductions', 'branch_allowances', 'branch_salaries',
      'salaries', 'deductions',
      // العروض والمصروفات
      'quotes', 'daily_expenses',
      // الفروع والمنتجات
      'branch_permissions', 'branch_products', 'branch_product_categories',
      'branch_clients', 'branch_suppliers', 'branch_employees',
      'pos_terminals',
      // المنتجات والفئات والحسابات
      'products', 'product_categories', 'accounting_tree',
      'accounts', 'account_categories',
      // العملاء والموردين والموظفين
      'clients', 'suppliers', 'employees',
      // الفروع
      'branches',
      // القوالب والإعدادات
      'invoice_templates', 'report_templates',
      'company_info', 'company_settings'
    ];
    
    // حذف بيانات المستخدم الحالي بالترتيب الصحيح
    for (const tableName of deleteOrder) {
      try {
        // تجاهل الجداول غير الموجودة
        const tableExists = await pool.query(`
          SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = $1)
        `, [tableName]);
        
        if (!tableExists.rows[0].exists) continue;
        
        // التحقق إذا الجدول يحتوي على user_id
        const hasUserId = await pool.query(`
          SELECT EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_name = $1 AND column_name = 'user_id'
          )
        `, [tableName]);
        
        if (userId && hasUserId.rows[0].exists) {
          const deleteResult = await pool.query(`DELETE FROM ${tableName} WHERE user_id = $1 RETURNING id`, [userId]);
          console.log(`✓ حذف ${tableName} (user_id) - تم حذف ${deleteResult.rowCount} سجل`);
        } else if (userId && DEPENDENT_TABLES[tableName]) {
          const dep = DEPENDENT_TABLES[tableName];
          await pool.query(`
            DELETE FROM ${tableName} WHERE ${dep.childKey} IN (
              SELECT ${dep.parentKey} FROM ${dep.parent} WHERE user_id = $1
            )
          `, [userId]);
          console.log(`✓ حذف ${tableName} (dependent)`);
        }
      } catch (deleteError: any) {
        console.warn(`⚠️ ${tableName}: ${deleteError.message}`);
      }
    }
    
    // ترتيب الجداول للإدراج - الجداول الأصلية أولاً ثم التابعة (أسماء الجداول الفعلية)
    const insertOrder = [
      // معلومات الشركة والإعدادات
      'company_info', 'company_settings',
      // القوالب
      'invoice_templates', 'report_templates',
      // الفروع الأساسية
      'branches',
      // الكيانات الأساسية
      'employees', 'suppliers', 'clients',
      // الحسابات والفئات
      'account_categories', 'accounts',
      'product_categories', 'accounting_tree', 'products',
      // بيانات الفروع
      'branch_employees', 'branch_suppliers', 'branch_clients',
      'branch_product_categories', 'branch_products', 'branch_permissions',
      'pos_terminals',
      // المصروفات والعروض (مهم جداً!)
      'daily_expenses', 'quotes',
      // الديون والسندات
      'debts',
      'supplier_payment_vouchers', 'client_receipt_vouchers', 'withdrawal_vouchers',
      // الموظفين والرواتب
      'deductions', 'salaries',
      'branch_salaries', 'branch_allowances', 'branch_deductions', 'branch_employee_attendance',
      // المخزون
      'inventory_opening_balances',
      'inventory_movements', 'branch_transfers', 'branch_transfer_items', 'inventory_transfers',
      // المشتريات (مهم جداً!)
      'purchases', 'purchase_orders', 'goods_receipt_vouchers', 'goods_issue_vouchers', 'purchase_returns',
      // المبيعات (مهم جداً!)
      'sales', 'sale_items', 'pos_sales', 'branch_sales', 'branch_sale_items', 'sales_returns',
      // المحاسبة
      'journal_entries', 'journal_entry_lines'
    ];
    
    // إدراج البيانات بالترتيب الصحيح
    for (const tableName of insertOrder) {
      const rows = data[tableName];
      if (Array.isArray(rows) && rows.length > 0) {
        let successCount = 0;
        let errorCount = 0;
        
        // تسجيل خاص للجداول المهمة
        if (['sales', 'purchases', 'daily_expenses', 'product_categories'].includes(tableName)) {
          console.log(`🔄 محاولة إدراج ${rows.length} سجل في ${tableName}...`);
          if (tableName === 'daily_expenses') {
            console.log(`📋 بيانات daily_expenses للإدراج:`, rows.map((r: any) => ({ id: r.id, description: r.description, user_id: r.user_id })));
          }
        }
        
        // الجداول التي لديها جداول تابعة تحتاج للحفاظ على الـ ID الأصلي
        const tablesWithDependents = [
          'sales', 'purchases', 'products', 'branches', 'clients', 'suppliers', 
          'employees', 'accounts', 'accounting_tree', 'account_categories',
          'branch_sales', 'branch_transfers', 'branch_products', 'branch_clients',
          'branch_employees', 'branch_product_categories', 'journal_entries',
          'purchase_orders', 'pos_terminals', 'users'
        ];
        
        for (const row of rows) {
          let columns: string[];
          let values: any[];
          
          // للجداول التي ليس لديها تابعين - استبعاد ID آمن
          if (!tablesWithDependents.includes(tableName)) {
            columns = Object.keys(row).filter(col => col !== 'id');
            values = columns.map(col => {
              const val = row[col];
              if (val !== null && typeof val === 'object') {
                return JSON.stringify(val);
              }
              return val;
            });
          } else {
            // للجداول الأساسية - الحفاظ على الـ ID الأصلي مع ON CONFLICT
            columns = Object.keys(row);
            values = columns.map(col => {
              const val = row[col];
              if (val !== null && typeof val === 'object') {
                return JSON.stringify(val);
              }
              return val;
            });
          }
          
          const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
          const quotedColumns = columns.map(c => `"${c}"`).join(', ');
          
          try {
            if (!tablesWithDependents.includes(tableName)) {
              // الجداول بدون تابعين - إدراج بسيط
              await pool.query(
                `INSERT INTO ${tableName} (${quotedColumns}) VALUES (${placeholders})`,
                values
              );
            } else {
              // الجداول الأساسية - إدراج أو تحديث
              await pool.query(
                `INSERT INTO ${tableName} (${quotedColumns}) VALUES (${placeholders}) ON CONFLICT (id) DO NOTHING`,
                values
              );
            }
            successCount++;
          } catch (insertError: any) {
            errorCount++;
            // تسجيل تفصيلي للأخطاء في الجداول المهمة
            if (['sales', 'purchases', 'daily_expenses'].includes(tableName)) {
              console.error(`❌ خطأ إدراج ${tableName}: ${insertError.message}`);
            }
          }
        }
        if (successCount > 0) {
          restoredTables.push(tableName);
          console.log(`✅ استعادة ${successCount}/${rows.length} في ${tableName}${errorCount > 0 ? ` (أخطاء: ${errorCount})` : ''}`);
          // تحقق إضافي للمصروفات اليومية
          if (tableName === 'daily_expenses') {
            const checkResult = await pool.query(`SELECT COUNT(*) as count FROM daily_expenses WHERE user_id = $1`, [userId]);
            console.log(`📊 عدد المصروفات اليومية في قاعدة البيانات بعد الاستعادة: ${checkResult.rows[0].count}`);
          }
        } else if (errorCount > 0) {
          console.warn(`⚠️ فشل استعادة ${tableName}: ${errorCount} أخطاء`);
        }
      }
    }
    
    // استعادة أي جداول أخرى غير موجودة في القائمة
    for (const [tableName, rows] of Object.entries(data)) {
      if (!insertOrder.includes(tableName) && tableName !== 'users' && tableName !== 'session' && Array.isArray(rows) && rows.length > 0) {
        let successCount = 0;
        for (const row of rows) {
          // استبعاد الـ id - قاعدة البيانات ستولد IDs جديدة
          const columnsWithoutId = Object.keys(row).filter(col => col !== 'id');
          const valuesWithoutId = columnsWithoutId.map(col => {
            const val = row[col];
            if (val !== null && typeof val === 'object') {
              return JSON.stringify(val);
            }
            return val;
          });
          const placeholders = columnsWithoutId.map((_, i) => `$${i + 1}`).join(', ');
          const quotedColumns = columnsWithoutId.map(c => `"${c}"`).join(', ');
          
          try {
            await pool.query(
              `INSERT INTO ${tableName} (${quotedColumns}) VALUES (${placeholders})`,
              valuesWithoutId
            );
            successCount++;
          } catch (insertError) {
            // تجاهل الأخطاء الصامتة
          }
        }
        if (successCount > 0 && !restoredTables.includes(tableName)) {
          restoredTables.push(tableName);
          console.log(`✅ استعادة ${successCount} في ${tableName} (إضافي)`);
        }
      }
    }
    
    console.log(`🎉 تم استعادة ${restoredTables.length} جدول بنجاح`);
    
    return {
      success: true,
      restoredTables
    };
  } catch (error: any) {
    console.error('❌ خطأ في استعادة البيانات:', error);
    return {
      success: false,
      error: error.message
    };
  }
}
