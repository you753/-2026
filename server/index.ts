import express, { type Request, Response, NextFunction } from "express";
import session from "express-session";
import compression from "compression";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { pool } from "./db";

async function ensureDatabaseSchema() {
  console.log('🔧 جاري التحقق من هيكل قاعدة البيانات وإصلاح الأعمدة المفقودة...');
  
  const tableColumns: Record<string, { name: string; definition: string }[]> = {
    users: [
      { name: 'username', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'email', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'password', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'full_name', definition: 'TEXT' },
      { name: 'profession', definition: 'TEXT' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'bio', definition: 'TEXT' },
      { name: 'avatar', definition: 'TEXT' },
      { name: 'role', definition: "TEXT NOT NULL DEFAULT 'user'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branches: [
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'code', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'address', definition: 'TEXT' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'manager_name', definition: 'TEXT' },
      { name: 'manager_phone', definition: 'TEXT' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'opening_date', definition: 'DATE' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'health_score', definition: 'DECIMAL(5,2) DEFAULT 0' },
      { name: 'sales_performance', definition: 'DECIMAL(5,2) DEFAULT 0' },
      { name: 'inventory_health', definition: 'DECIMAL(5,2) DEFAULT 0' },
      { name: 'customer_satisfaction', definition: 'DECIMAL(5,2) DEFAULT 0' },
      { name: 'last_health_update', definition: 'TIMESTAMP DEFAULT NOW()' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    clients: [
      { name: 'name', definition: 'TEXT' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'opening_balance', definition: "DECIMAL(10,2) DEFAULT '0.00'" },
      { name: 'current_balance', definition: "DECIMAL(10,2) DEFAULT '0.00'" },
      { name: 'credit_limit', definition: "DECIMAL(10,2) DEFAULT '0.00'" },
      { name: 'account_type', definition: "TEXT DEFAULT 'cash'" },
      { name: 'status', definition: "TEXT DEFAULT 'active'" },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: '"group"', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    suppliers: [
      { name: 'name', definition: 'TEXT' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'tax_number', definition: 'TEXT' },
      { name: 'credit_limit', definition: 'DECIMAL(10,2)' },
      { name: 'opening_balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    products: [
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'code', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'barcode', definition: "TEXT DEFAULT ''" },
      { name: 'description', definition: "TEXT DEFAULT ''" },
      { name: 'category', definition: "TEXT DEFAULT ''" },
      { name: 'purchase_price', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'sale_price', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'quantity', definition: 'INTEGER NOT NULL DEFAULT 0' },
      { name: 'min_quantity', definition: 'INTEGER NOT NULL DEFAULT 0' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    sales: [
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'discount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'invoice_number', definition: 'TEXT' },
      { name: 'sent_to_client_account', definition: 'BOOLEAN DEFAULT false' },
      { name: 'sent_to_client_account_at', definition: 'TIMESTAMP' },
      { name: 'items', definition: 'JSON' },
      { name: 'payment_method', definition: "TEXT DEFAULT 'نقداً'" },
      { name: 'creator_name', definition: 'TEXT' },
      { name: 'creator_pin', definition: 'TEXT' },
      { name: 'is_locked', definition: 'BOOLEAN DEFAULT false' },
    ],
    purchases: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'supplier_id', definition: 'INTEGER' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'invoice_number', definition: 'VARCHAR(100)' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'payment_method', definition: 'VARCHAR(50)' },
      { name: 'sent_to_supplier_account', definition: 'BOOLEAN DEFAULT false' },
      { name: 'sent_to_supplier_account_at', definition: 'TIMESTAMP' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
    ],
    employees: [
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'employee_id', definition: 'TEXT' },
      { name: 'position', definition: 'TEXT' },
      { name: 'department', definition: 'TEXT' },
      { name: 'hire_date', definition: 'TIMESTAMP NOT NULL DEFAULT NOW()' },
      { name: 'salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'emergency_contact', definition: 'TEXT' },
      { name: 'emergency_contact_name', definition: 'TEXT' },
      { name: 'emergency_contact_relation', definition: 'TEXT' },
      { name: 'emergency_contact_2', definition: 'TEXT' },
      { name: 'emergency_contact_2_name', definition: 'TEXT' },
      { name: 'emergency_contact_2_relation', definition: 'TEXT' },
      { name: 'nationality', definition: 'TEXT' },
      { name: 'national_id', definition: 'TEXT' },
      { name: 'previous_address', definition: 'TEXT' },
      { name: 'previous_experience', definition: 'TEXT' },
      { name: 'qualifications', definition: 'TEXT' },
      { name: 'birth_date', definition: 'TEXT' },
      { name: 'marital_status', definition: 'TEXT' },
      { name: 'number_of_dependents', definition: 'INTEGER' },
      { name: 'bank_name', definition: 'TEXT' },
      { name: 'bank_account_number', definition: 'TEXT' },
      { name: 'iban', definition: 'TEXT' },
      { name: 'contract_type', definition: 'TEXT' },
      { name: 'contract_end_date', definition: 'TEXT' },
      { name: 'home_country_address', definition: 'TEXT' },
      { name: 'home_country_phone', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'active'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    daily_expenses: [
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'date', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'category', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'نقداً'" },
      { name: 'receipt', definition: 'TEXT' },
      { name: 'approved_by', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'status', definition: "TEXT DEFAULT 'معتمد'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW()' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW()' },
    ],
    client_receipt_vouchers: [
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'voucher_number', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'receipt_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'payer', definition: 'TEXT' },
      { name: 'receiver', definition: 'TEXT' },
      { name: 'description', definition: 'TEXT' },
      { name: 'reference', definition: 'TEXT' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'deduct_from', definition: "TEXT NOT NULL DEFAULT 'balance'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    quotes: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'quote_number', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'tax', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'discount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'valid_until', definition: 'TIMESTAMP NOT NULL DEFAULT NOW()' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    sales_returns: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'sale_id', definition: 'INTEGER' },
      { name: 'return_number', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'reason', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    supplier_payment_vouchers: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'supplier_id', definition: 'INTEGER NOT NULL' },
      { name: 'voucher_number', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'payment_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'description', definition: 'TEXT' },
      { name: 'reference', definition: 'TEXT' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_sales: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'sale_number', definition: 'TEXT' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'discount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'tax', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'final_total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'status', definition: "TEXT DEFAULT 'completed'" },
      { name: 'date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'creator_name', definition: 'TEXT' },
      { name: 'creator_pin', definition: 'TEXT' },
      { name: 'is_locked', definition: 'BOOLEAN DEFAULT false' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_clients: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: '"group"', definition: "TEXT DEFAULT 'عام'" },
      { name: 'balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'opening_balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_sales', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'last_sale_date', definition: 'DATE' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'rating', definition: 'INTEGER DEFAULT 0' },
      { name: 'payment_terms', definition: "TEXT DEFAULT 'فوري'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_suppliers: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'tax_number', definition: 'TEXT' },
      { name: 'credit_limit', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'opening_balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_purchases', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'last_purchase_date', definition: 'DATE' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'rating', definition: 'INTEGER DEFAULT 0' },
      { name: 'payment_terms', definition: "TEXT DEFAULT '30 يوم'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_products: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'name_en', definition: 'TEXT' },
      { name: 'code', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'barcode', definition: 'TEXT' },
      { name: 'category_id', definition: 'INTEGER' },
      { name: 'description', definition: 'TEXT' },
      { name: 'price', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'cost_price', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'selling_price', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'wholesale_price', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'stock', definition: 'INTEGER DEFAULT 0' },
      { name: 'min_stock', definition: 'INTEGER DEFAULT 0' },
      { name: 'max_stock', definition: 'INTEGER DEFAULT 0' },
      { name: 'total_sold', definition: 'INTEGER DEFAULT 0' },
      { name: 'unit', definition: "TEXT DEFAULT 'قطعة'" },
      { name: 'brand', definition: 'TEXT' },
      { name: 'supplier', definition: 'TEXT' },
      { name: 'location', definition: 'TEXT' },
      { name: 'image', definition: 'TEXT' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'is_service', definition: 'BOOLEAN DEFAULT false' },
      { name: 'has_tax', definition: 'BOOLEAN DEFAULT true' },
      { name: 'tax_rate', definition: "DECIMAL(5,2) DEFAULT '15'" },
      { name: 'tags', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_invoice_creators: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'pin', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    debts: [
      { name: 'debtor_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'debtor_id', definition: 'INTEGER' },
      { name: 'debtor_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'remaining_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'currency', definition: "TEXT DEFAULT 'SAR' NOT NULL" },
      { name: 'type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'debt_items', definition: 'JSON' },
      { name: 'due_date', definition: 'DATE' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'active'" },
      { name: 'priority', definition: "TEXT DEFAULT 'medium'" },
      { name: 'payment_terms', definition: 'TEXT' },
      { name: 'interest_rate', definition: "DECIMAL(5,2) DEFAULT '0'" },
      { name: 'collateral', definition: 'TEXT' },
      { name: 'guarantor', definition: 'TEXT' },
      { name: 'contract_number', definition: 'TEXT' },
      { name: 'source_document', definition: 'TEXT' },
      { name: 'source_document_id', definition: 'INTEGER' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'attachments', definition: 'JSON' },
      { name: 'created_by', definition: 'INTEGER' },
      { name: 'updated_by', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    debt_payments: [
      { name: 'debt_id', definition: 'INTEGER NOT NULL' },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'payment_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'reference', definition: 'TEXT' },
      { name: 'description', definition: 'TEXT' },
      { name: 'receipt_number', definition: 'TEXT' },
      { name: 'exchange_rate', definition: "DECIMAL(10,4) DEFAULT '1'" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'completed'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_by', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    inventory_movements: [
      { name: 'product_id', definition: 'INTEGER NOT NULL' },
      { name: 'movement_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'quantity', definition: "DECIMAL(10,3) NOT NULL DEFAULT '0'" },
      { name: 'reference_type', definition: 'TEXT' },
      { name: 'reference_id', definition: 'INTEGER' },
      { name: 'reference_number', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'created_by', definition: 'INTEGER' },
      { name: 'movement_date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    holidays: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'start_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'end_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'reason', definition: 'TEXT' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    deductions: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'description', definition: 'TEXT' },
      { name: 'date', definition: 'TIMESTAMP NOT NULL DEFAULT NOW()' },
      { name: 'recurring', definition: 'BOOLEAN DEFAULT false' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    salaries: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'month', definition: 'INTEGER NOT NULL DEFAULT 1' },
      { name: 'year', definition: 'INTEGER NOT NULL DEFAULT 2024' },
      { name: 'base_salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'overtime', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'bonuses', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_deductions', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'net_salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'paid_date', definition: 'TIMESTAMP' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    purchase_returns: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'purchase_id', definition: 'INTEGER' },
      { name: 'return_number', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'reason', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'status', definition: "VARCHAR(20) DEFAULT 'pending' NOT NULL" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    purchase_orders: [
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'order_number', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
      { name: 'supplier_id', definition: 'INTEGER' },
      { name: 'supplier_name', definition: 'VARCHAR(255)' },
      { name: 'total', definition: "DECIMAL(10,2) DEFAULT '0.00' NOT NULL" },
      { name: 'status', definition: "VARCHAR(20) DEFAULT 'pending' NOT NULL" },
      { name: 'requested_by', definition: 'VARCHAR(255)' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    goods_receipt_vouchers: [
      { name: 'voucher_number', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
      { name: 'purchase_order_id', definition: 'INTEGER' },
      { name: 'supplier_id', definition: 'INTEGER' },
      { name: 'supplier_name', definition: 'VARCHAR(255)' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'received_by', definition: "VARCHAR(255) NOT NULL DEFAULT ''" },
      { name: 'received_date', definition: 'TIMESTAMP NOT NULL DEFAULT NOW()' },
      { name: 'status', definition: "VARCHAR(20) DEFAULT 'pending' NOT NULL" },
      { name: 'total_items', definition: 'INTEGER DEFAULT 0' },
      { name: 'total_value', definition: "DECIMAL(10,2) DEFAULT '0.00'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    goods_issue_vouchers: [
      { name: 'voucher_number', definition: "VARCHAR(50) NOT NULL DEFAULT ''" },
      { name: 'sale_id', definition: 'INTEGER' },
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'issued_by', definition: "VARCHAR(255) NOT NULL DEFAULT ''" },
      { name: 'issue_date', definition: 'TIMESTAMP NOT NULL DEFAULT NOW()' },
      { name: 'status', definition: "VARCHAR(20) DEFAULT 'pending' NOT NULL" },
      { name: 'total_items', definition: 'INTEGER DEFAULT 0' },
      { name: 'total_value', definition: "DECIMAL(10,2) DEFAULT '0.00'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    withdrawal_vouchers: [
      { name: 'voucher_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'approved_by', definition: 'INTEGER' },
      { name: 'approved_at', definition: 'TIMESTAMP' },
      { name: 'created_by', definition: 'INTEGER' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    company_info: [
      { name: 'name', definition: 'TEXT NOT NULL DEFAULT \'\'' },
      { name: 'arabic_name', definition: 'TEXT' },
      { name: 'tax_number', definition: 'TEXT' },
      { name: 'commercial_register', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'city', definition: 'TEXT' },
      { name: 'country', definition: "TEXT DEFAULT 'المملكة العربية السعودية'" },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'website', definition: 'TEXT' },
      { name: 'logo', definition: 'TEXT' },
      { name: 'bank_account', definition: 'TEXT' },
      { name: 'bank_name', definition: 'TEXT' },
      { name: 'iban', definition: 'TEXT' },
      { name: 'swift_code', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_sale_items: [
      { name: 'sale_id', definition: 'INTEGER NOT NULL' },
      { name: 'product_id', definition: 'INTEGER NOT NULL' },
      { name: 'quantity', definition: 'INTEGER NOT NULL DEFAULT 0' },
      { name: 'price', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    accounting_tree: [
      { name: 'code', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'name_en', definition: 'TEXT' },
      { name: 'parent_id', definition: 'INTEGER' },
      { name: 'level', definition: 'INTEGER NOT NULL DEFAULT 1' },
      { name: 'account_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'is_main', definition: 'BOOLEAN DEFAULT false' },
      { name: 'debit_balance', definition: "DECIMAL(15,2) DEFAULT '0'" },
      { name: 'credit_balance', definition: "DECIMAL(15,2) DEFAULT '0'" },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'consolidation_account_id', definition: 'INTEGER' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    journal_entries: [
      { name: 'entry_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'reference', definition: 'TEXT' },
      { name: 'reference_type', definition: 'TEXT' },
      { name: 'reference_id', definition: 'INTEGER' },
      { name: 'total_debit', definition: "DECIMAL(15,2) NOT NULL DEFAULT '0'" },
      { name: 'total_credit', definition: "DECIMAL(15,2) NOT NULL DEFAULT '0'" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'created_by', definition: 'INTEGER NOT NULL' },
      { name: 'approved_by', definition: 'INTEGER' },
      { name: 'approved_at', definition: 'TIMESTAMP' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_employees: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'employee_code', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'full_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'position', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'department', definition: 'TEXT' },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'national_id', definition: 'TEXT' },
      { name: 'hire_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'base_salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'contract_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'status', definition: "TEXT DEFAULT 'active'" },
      { name: 'bank_account', definition: 'TEXT' },
      { name: 'emergency_contact', definition: 'TEXT' },
      { name: 'emergency_phone', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_salaries: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'month', definition: 'INTEGER NOT NULL DEFAULT 1' },
      { name: 'year', definition: 'INTEGER NOT NULL DEFAULT 2024' },
      { name: 'base_salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'allowances', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'overtime', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'deductions', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_salary', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'status', definition: "TEXT DEFAULT 'pending'" },
      { name: 'pay_date', definition: 'DATE' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    employee_deductions: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'deduction_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'target_debt_id', definition: 'INTEGER' },
      { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'deduction_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'status', definition: "TEXT DEFAULT 'active'" },
      { name: 'processed_by', definition: 'INTEGER' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_receipt_vouchers: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'receipt_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'payer_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'receiver_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(15,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'date', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'description', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_transfers: [
      { name: 'transfer_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'from_branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'to_branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'product_id', definition: 'INTEGER' },
      { name: 'product_name', definition: 'TEXT' },
      { name: 'product_code', definition: 'TEXT' },
      { name: 'product_barcode', definition: 'TEXT' },
      { name: 'quantity', definition: 'INTEGER' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'sent'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'sent_by', definition: 'INTEGER' },
      { name: 'received_by', definition: 'INTEGER' },
      { name: 'received_product_id', definition: 'INTEGER' },
      { name: 'sent_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'received_at', definition: 'TIMESTAMP' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'total_items', definition: 'INTEGER DEFAULT 0' },
    ],
    branch_transfer_items: [
      { name: 'transfer_id', definition: 'INTEGER NOT NULL' },
      { name: 'product_id', definition: 'INTEGER NOT NULL' },
      { name: 'product_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'product_code', definition: 'TEXT' },
      { name: 'product_barcode', definition: 'TEXT' },
      { name: 'quantity', definition: 'INTEGER NOT NULL DEFAULT 0' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_permissions: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'section_id', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'subsection_id', definition: 'TEXT' },
      { name: 'is_enabled', definition: 'BOOLEAN DEFAULT true NOT NULL' },
      { name: 'can_view', definition: 'BOOLEAN DEFAULT true NOT NULL' },
      { name: 'can_add', definition: 'BOOLEAN DEFAULT true NOT NULL' },
      { name: 'can_edit', definition: 'BOOLEAN DEFAULT true NOT NULL' },
      { name: 'can_delete', definition: 'BOOLEAN DEFAULT true NOT NULL' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    product_categories: [
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'code', definition: 'TEXT' },
      { name: 'description', definition: 'TEXT' },
      { name: 'branch_id', definition: 'INTEGER' },
      { name: 'is_active', definition: 'BOOLEAN NOT NULL DEFAULT true' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_product_categories: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'name_en', definition: 'TEXT' },
      { name: 'description', definition: 'TEXT' },
      { name: 'parent_id', definition: 'INTEGER' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'sort_order', definition: 'INTEGER DEFAULT 0' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    client_opening_balances: [
      { name: 'client_id', definition: 'INTEGER NOT NULL' },
      { name: 'client_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'debit_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'credit_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'balance', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    inventory_opening_balances: [
      { name: 'product_id', definition: 'INTEGER NOT NULL' },
      { name: 'opening_quantity', definition: "DECIMAL(10,3) NOT NULL DEFAULT '0'" },
      { name: 'opening_value', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'unit_cost', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'location', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'date_recorded', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    inventory_transfers: [
      { name: 'transfer_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'from_branch_id', definition: 'INTEGER' },
      { name: 'to_branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'product_id', definition: 'INTEGER NOT NULL' },
      { name: 'received_product_id', definition: 'INTEGER' },
      { name: 'quantity', definition: 'INTEGER NOT NULL DEFAULT 0' },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'sent_by', definition: 'INTEGER' },
      { name: 'received_by', definition: 'INTEGER' },
      { name: 'sent_at', definition: 'TIMESTAMP' },
      { name: 'received_at', definition: 'TIMESTAMP' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    raw_materials: [
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'barcode', definition: 'TEXT' },
      { name: 'primary_unit', definition: "TEXT NOT NULL DEFAULT 'ياردة'" },
      { name: 'secondary_unit', definition: 'TEXT' },
      { name: 'conversion_factor', definition: 'DECIMAL(10,2)' },
      { name: 'quantity', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_value', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'average_cost', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    raw_material_suppliers: [
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'supplier_type', definition: "TEXT NOT NULL DEFAULT 'raw_materials'" },
      { name: 'phone', definition: 'TEXT' },
      { name: 'email', definition: 'TEXT' },
      { name: 'city', definition: 'TEXT' },
      { name: 'address', definition: 'TEXT' },
      { name: 'opening_balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'materials_balance', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    warehouses: [
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'type', definition: "TEXT NOT NULL DEFAULT 'raw_materials'" },
      { name: 'location', definition: 'TEXT' },
      { name: 'description', definition: 'TEXT' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    pos_terminals: [
      { name: 'name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'code', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'cash_drawer_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'opened_by', definition: 'INTEGER' },
      { name: 'opened_at', definition: 'TIMESTAMP' },
      { name: 'closed_by', definition: 'INTEGER' },
      { name: 'closed_at', definition: 'TIMESTAMP' },
      { name: 'day_start_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'day_end_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_sales', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_transactions', definition: 'INTEGER DEFAULT 0' },
      { name: 'settings', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    pos_sales: [
      { name: 'pos_terminal_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'receipt_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'client_id', definition: 'INTEGER' },
      { name: 'cashier_id', definition: 'INTEGER NOT NULL' },
      { name: 'subtotal', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'tax_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'discount_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'paid_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'change_amount', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT NOT NULL DEFAULT 'cash'" },
      { name: 'status', definition: "TEXT NOT NULL DEFAULT 'completed'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'items', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_templates: [
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'template_id', definition: 'INTEGER NOT NULL' },
      { name: 'template_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'custom_settings', definition: 'JSON' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'updated_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    journal_entry_details: [
      { name: 'journal_entry_id', definition: 'INTEGER NOT NULL' },
      { name: 'account_id', definition: 'INTEGER NOT NULL' },
      { name: 'description', definition: 'TEXT' },
      { name: 'debit_amount', definition: "DECIMAL(15,2) DEFAULT '0'" },
      { name: 'credit_amount', definition: "DECIMAL(15,2) DEFAULT '0'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_users: [
      { name: 'user_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'role', definition: "TEXT NOT NULL DEFAULT 'user'" },
      { name: 'permissions', definition: "JSON DEFAULT '{}'" },
      { name: 'is_active', definition: 'BOOLEAN DEFAULT true' },
      { name: 'assigned_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
      { name: 'assigned_by', definition: 'INTEGER' },
    ],
    branch_allowances: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'allowance_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'is_recurring', definition: 'BOOLEAN DEFAULT false' },
      { name: 'start_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'end_date', definition: 'DATE' },
      { name: 'description', definition: 'TEXT' },
      { name: 'status', definition: "TEXT DEFAULT 'active'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_deductions: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'deduction_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'is_recurring', definition: 'BOOLEAN DEFAULT false' },
      { name: 'start_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'end_date', definition: 'DATE' },
      { name: 'description', definition: 'TEXT' },
      { name: 'status', definition: "TEXT DEFAULT 'active'" },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    branch_employee_attendance: [
      { name: 'employee_id', definition: 'INTEGER NOT NULL' },
      { name: 'branch_id', definition: 'INTEGER NOT NULL' },
      { name: 'attendance_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'clock_in', definition: 'TEXT' },
      { name: 'clock_out', definition: 'TEXT' },
      { name: 'working_hours', definition: 'DECIMAL(4,2)' },
      { name: 'overtime_hours', definition: "DECIMAL(4,2) DEFAULT '0'" },
      { name: 'status', definition: "TEXT DEFAULT 'present'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    raw_material_purchases: [
      { name: 'invoice_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'invoice_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'supplier_id', definition: 'INTEGER NOT NULL' },
      { name: 'raw_material_id', definition: 'INTEGER NOT NULL' },
      { name: 'quantity', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'unit_price', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'shipping_cost', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'customs_cost', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'transport_cost', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'other_costs', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'total_additional_costs', definition: "DECIMAL(10,2) DEFAULT '0'" },
      { name: 'subtotal', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'total_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'actual_unit_cost', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'payment_method', definition: "TEXT DEFAULT 'credit'" },
      { name: 'container_number', definition: 'TEXT' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'warehouse_id', definition: 'INTEGER' },
      { name: 'is_transferred', definition: 'BOOLEAN DEFAULT false' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    raw_material_disburse: [
      { name: 'voucher_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'voucher_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'supplier_id', definition: 'INTEGER NOT NULL' },
      { name: 'raw_material_id', definition: 'INTEGER NOT NULL' },
      { name: 'quantity', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'purpose', definition: "TEXT DEFAULT 'embroidery'" },
      { name: 'notes', definition: 'TEXT' },
      { name: 'status', definition: "TEXT DEFAULT 'pending'" },
      { name: 'quantity_per_batch', definition: 'DECIMAL(10,2)' },
      { name: 'pieces_per_batch', definition: 'DECIMAL(10,2)' },
      { name: 'expected_pieces', definition: 'DECIMAL(10,2)' },
      { name: 'piece_rate', definition: 'DECIMAL(10,2)' },
      { name: 'expected_amount', definition: 'DECIMAL(10,2)' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    supplier_receipts: [
      { name: 'receipt_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'receipt_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'supplier_id', definition: 'INTEGER NOT NULL' },
      { name: 'disburse_id', definition: 'INTEGER' },
      { name: 'product_name', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'quantity', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'received_by', definition: 'TEXT' },
      { name: 'warehouse_id', definition: 'INTEGER' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
    supplier_services: [
      { name: 'invoice_number', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'invoice_date', definition: 'DATE NOT NULL DEFAULT CURRENT_DATE' },
      { name: 'supplier_id', definition: 'INTEGER NOT NULL' },
      { name: 'service_type', definition: "TEXT NOT NULL DEFAULT ''" },
      { name: 'quantity', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'unit_price', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'total_amount', definition: "DECIMAL(10,2) NOT NULL DEFAULT '0'" },
      { name: 'related_product_id', definition: 'INTEGER' },
      { name: 'notes', definition: 'TEXT' },
      { name: 'user_id', definition: 'INTEGER' },
      { name: 'created_at', definition: 'TIMESTAMP DEFAULT NOW() NOT NULL' },
    ],
  };

  let totalFixed = 0;
  
  for (const [tableName, columns] of Object.entries(tableColumns)) {
    try {
      const tableCheck = await pool.query(
        "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1)",
        [tableName]
      );
      
      if (!tableCheck.rows[0].exists) {
        try {
          const colDefs = columns.map(c => `${c.name} ${c.definition}`).join(', ');
          await pool.query(`CREATE TABLE ${tableName} (id SERIAL PRIMARY KEY, ${colDefs})`);
          console.log(`  ✅ تم إنشاء جدول ${tableName} مع ${columns.length} عمود`);
          totalFixed += columns.length;
        } catch (createErr: any) {
          console.log(`  ⚠️ فشل إنشاء جدول ${tableName}: ${createErr.message?.substring(0, 100)}`);
        }
        continue;
      }
      
      const colCheck = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = $1",
        [tableName]
      );
      const existingCols = colCheck.rows.map((r: any) => r.column_name);
      
      for (const col of columns) {
        const colName = col.name.replace(/"/g, '');
        if (!existingCols.includes(colName)) {
          try {
            await pool.query(`ALTER TABLE ${tableName} ADD COLUMN IF NOT EXISTS ${col.name} ${col.definition}`);
            console.log(`  ✅ ${tableName}.${colName} تمت الإضافة`);
            totalFixed++;
          } catch (colErr: any) {
            console.log(`  ⚠️ ${tableName}.${colName}: ${colErr.message?.substring(0, 80)}`);
          }
        }
      }
    } catch (tableErr: any) {
      console.log(`⚠️ خطأ في جدول ${tableName}: ${tableErr.message?.substring(0, 80)}`);
    }
  }
  
  if (totalFixed > 0) {
    console.log(`🔧 تم إصلاح ${totalFixed} عمود مفقود في قاعدة البيانات`);
  } else {
    console.log('✅ جميع أعمدة قاعدة البيانات موجودة ومتوافقة');
  }
}

async function fixEmptyBarcodes() {
  try {
    const result = await pool.query(
      `UPDATE products SET barcode = 'BR-' || id || '-' || SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 5) WHERE barcode IS NULL OR barcode = ''`
    );
    if (result.rowCount && result.rowCount > 0) {
      console.log(`🔧 تم إصلاح ${result.rowCount} باركود فارغ`);
    }
  } catch (e) {}
}

async function seedEssentialUsers() {
  try {
    const essentialUsers = [
      { username: 'BMG1', email: 'bmg@bedouinmarket.com', password: 'B1M2G3', fullName: 'بوابة سوق البدو', role: 'admin' },
      { username: 'user1', email: 'user1@system.com', password: 'Kh@9mPz2', fullName: 'مستخدم 1', role: 'user' },
      { username: 'admin', email: 'admin@system.com', password: 'Admin@123', fullName: 'المدير', role: 'admin' },
      { username: 'يونس', email: 'younis@system.com', password: '567537599', fullName: 'يونس - مدير النظام', role: 'superadmin' },
    ];

    for (const user of essentialUsers) {
      const checkResult = await pool.query('SELECT id FROM users WHERE username = $1', [user.username]);
      
      if (checkResult.rows.length === 0) {
        await pool.query(`
          INSERT INTO users (username, email, password, full_name, role, created_at)
          VALUES ($1, $2, $3, $4, $5, NOW())
        `, [user.username, user.email, user.password, user.fullName, user.role]);
        console.log(`✅ تم إنشاء المستخدم: ${user.username}`);
      }
    }
    
    const result = await pool.query('SELECT COUNT(*) FROM users');
    console.log(`📊 عدد المستخدمين في قاعدة البيانات: ${result.rows[0].count}`);
  } catch (error) {
    console.error('خطأ في إنشاء المستخدمين:', error);
  }
}

const app = express();

app.set('trust proxy', 1);

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction) {
  app.use(compression());
}

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: false, limit: '100mb' }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'accounting-app-secret-key-2024',
  resave: false,
  saveUninitialized: false,
  proxy: true,
  cookie: {
    secure: isProduction,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  try {
    await ensureDatabaseSchema();
    await fixEmptyBarcodes();
    await seedEssentialUsers();
    const server = await registerRoutes(app);

    app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status || err.statusCode || 500;
      const message = err.message || "Internal Server Error";

      console.error('Server error:', err);
      res.status(status).json({ message });
    });

    if (app.get("env") === "development") {
      await setupVite(app, server);
    } else {
      app.use((req, res, next) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        if (req.path.startsWith("/assets/")) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else if (req.path.endsWith(".html") || req.path === "/" || !req.path.includes(".")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        }
        next();
      });
      serveStatic(app);
    }

    const port = parseInt(process.env.PORT || '5000', 10);
    server.listen({
      port,
      host: "0.0.0.0",
    }, () => {
      log(`serving on port ${port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
})();
