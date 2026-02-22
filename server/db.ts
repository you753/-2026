import { Pool, PoolClient } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

const primaryDatabaseUrl = process.env.DATABASE_URL;
const backupDatabaseUrl = process.env.BACKUP_DATABASE_URL;

function isExternalDatabase(url: string): boolean {
  return url.includes('render.com') || 
         url.includes('neon.tech') || 
         url.includes('supabase') ||
         url.includes('elephantsql') ||
         url.includes('amazonaws');
}

function getDatabaseName(url: string): string {
  if (url.includes('render.com')) return 'Render';
  if (url.includes('neon.tech')) return 'Neon';
  if (url.includes('supabase')) return 'Supabase';
  return 'PostgreSQL';
}

let currentDatabaseUrl = primaryDatabaseUrl;
let isUsingBackup = false;

function createPool(connectionUrl: string): Pool {
  const isExternal = isExternalDatabase(connectionUrl);
  const newPool = new Pool({ 
    connectionString: connectionUrl,
    max: 5,
    min: 0,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
    ssl: isExternal ? { rejectUnauthorized: false } : undefined
  });

  newPool.on('error', (err) => {
    if (err.message.includes('terminating connection') || 
        err.message.includes('Connection terminated') ||
        err.message.includes('connection reset')) {
      console.log('🔄 اتصال قاعدة البيانات انقطع - سيتم إعادة الاتصال تلقائياً');
    } else {
      console.error('❌ Database pool error:', err.message);
    }
  });

  return newPool;
}

export let pool = createPool(primaryDatabaseUrl);
export let db = drizzle(pool, { schema });

let connectLogCount = 0;
pool.on('connect', () => {
  connectLogCount++;
  if (connectLogCount <= 1) {
    const dbName = getDatabaseName(currentDatabaseUrl);
    if (isUsingBackup) {
      console.log(`⚠️ Connected to BACKUP database (${dbName})`);
    } else {
      console.log(`✅ Connected to PRIMARY database (${dbName})`);
    }
  }
});

export async function safeQuery(queryText: string, params?: any[]): Promise<any> {
  const isReadOnly = queryText.trimStart().toUpperCase().startsWith('SELECT') || 
                     queryText.trimStart().toUpperCase().startsWith('SHOW') ||
                     queryText.trimStart().toUpperCase().startsWith('WITH');
  const maxRetries = isReadOnly ? 3 : 2;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await pool.query(queryText, params);
      return result;
    } catch (error: any) {
      const isConnectionError = 
        error.message?.includes('terminating connection') ||
        error.message?.includes('Connection terminated') ||
        error.message?.includes('connection reset') ||
        error.message?.includes('Client has encountered a connection error') ||
        error.code === '57P01' ||
        error.code === '57P03' ||
        error.code === 'ECONNRESET';

      if (isConnectionError && attempt < maxRetries) {
        console.log(`🔄 إعادة محاولة الاستعلام (${attempt}/${maxRetries})...`);
        await new Promise(resolve => setTimeout(resolve, 500 * attempt));
        continue;
      }
      throw error;
    }
  }
}

export async function testConnection(connectionUrl: string): Promise<boolean> {
  const testPool = createPool(connectionUrl);
  try {
    const client = await testPool.connect();
    await client.query('SELECT 1');
    client.release();
    await testPool.end();
    return true;
  } catch (error) {
    try { await testPool.end(); } catch(e) {}
    return false;
  }
}

export async function switchToBackup(): Promise<boolean> {
  if (!backupDatabaseUrl) {
    console.error('❌ No backup database configured');
    return false;
  }

  console.log('🔄 Attempting to switch to backup database...');
  
  const backupAvailable = await testConnection(backupDatabaseUrl);
  if (!backupAvailable) {
    console.error('❌ Backup database is not available');
    return false;
  }

  try {
    await pool.end();
  } catch (e) {
  }

  currentDatabaseUrl = backupDatabaseUrl;
  isUsingBackup = true;
  pool = createPool(backupDatabaseUrl);
  db = drizzle(pool, { schema });
  
  console.log('✅ Successfully switched to backup database');
  return true;
}

export async function switchToPrimary(): Promise<boolean> {
  console.log('🔄 Attempting to switch to primary database...');
  
  const primaryAvailable = await testConnection(primaryDatabaseUrl);
  if (!primaryAvailable) {
    console.error('❌ Primary database is not available');
    return false;
  }

  try {
    await pool.end();
  } catch (e) {
  }

  currentDatabaseUrl = primaryDatabaseUrl;
  isUsingBackup = false;
  pool = createPool(primaryDatabaseUrl);
  db = drizzle(pool, { schema });
  
  console.log('✅ Successfully switched to primary database');
  return true;
}

export function getDatabaseStatus() {
  return {
    currentDatabase: isUsingBackup ? 'backup' : 'primary',
    databaseName: getDatabaseName(currentDatabaseUrl),
    primaryUrl: primaryDatabaseUrl ? getDatabaseName(primaryDatabaseUrl) : null,
    backupUrl: backupDatabaseUrl ? getDatabaseName(backupDatabaseUrl) : null,
    hasBackup: !!backupDatabaseUrl
  };
}

export async function checkAndFailover(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    return true;
  } catch (error) {
    console.error('❌ Current database connection failed:', error);
    
    if (!isUsingBackup && backupDatabaseUrl) {
      return await switchToBackup();
    } else if (isUsingBackup) {
      return await switchToPrimary();
    }
    
    return false;
  }
}

export { isUsingBackup, currentDatabaseUrl };
