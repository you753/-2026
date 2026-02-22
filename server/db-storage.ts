import { db } from './db';
import { 
  branches,
  sales,
  purchases,
  products,
  clients,
  suppliers,
  employees,
  productCategories,
  salaries,
  deductions,
  type Branch,
  type InsertBranch,
  type Employee,
  type InsertEmployee,
  type ProductCategory,
  type InsertProductCategory,
  type Salary,
  type InsertSalary,
  type Deduction,
  type InsertDeduction
} from '@shared/schema';
import { eq, sql, desc, and, isNull } from 'drizzle-orm';

// Database Storage Implementation for Branches
export class DatabaseStorage {
  // Branch Functions
  async getAllBranches(): Promise<Branch[]> {
    return await db.select().from(branches).orderBy(desc(branches.createdAt));
  }

  async getBranch(id: number): Promise<Branch | undefined> {
    const result = await db.select().from(branches).where(eq(branches.id, id));
    return result[0];
  }

  async createBranch(branchData: InsertBranch): Promise<Branch> {
    const result = await db.insert(branches).values({
      ...branchData,
      status: branchData.status || 'active',
      isActive: branchData.isActive ?? true
    }).returning();
    return result[0];
  }

  async updateBranch(id: number, branchData: Partial<InsertBranch>): Promise<Branch | undefined> {
    const result = await db.update(branches)
      .set(branchData)
      .where(eq(branches.id, id))
      .returning();
    return result[0];
  }

  async deleteBranch(id: number): Promise<boolean> {
    const result = await db.delete(branches).where(eq(branches.id, id));
    return true;
  }

  // Employee Functions - CRUD مباشر في قاعدة البيانات
  async getEmployee(id: number): Promise<Employee | undefined> {
    const result = await db.select().from(employees).where(eq(employees.id, id));
    return result[0];
  }

  async getAllEmployees(): Promise<Employee[]> {
    return await db.select().from(employees).orderBy(desc(employees.createdAt));
  }

  async getEmployeesByBranch(branchId: number): Promise<Employee[]> {
    return await db.select().from(employees).where(eq(employees.branchId, branchId)).orderBy(desc(employees.createdAt));
  }

  async createEmployee(employeeData: InsertEmployee): Promise<Employee> {
    const processedData: any = { ...employeeData };
    if (processedData.hireDate && processedData.hireDate !== '') {
      processedData.hireDate = processedData.hireDate instanceof Date 
        ? processedData.hireDate 
        : new Date(processedData.hireDate);
    } else {
      processedData.hireDate = new Date();
    }
    
    const result = await db.insert(employees).values(processedData).returning();
    console.log('✅ Employee created in PostgreSQL:', result[0].id, result[0].name);
    return result[0];
  }

  async updateEmployee(id: number, employeeData: Partial<InsertEmployee>): Promise<Employee | undefined> {
    // تحويل hireDate من string إلى Date إذا لزم الأمر
    const processedData = {
      ...employeeData,
      ...(employeeData.hireDate && {
        hireDate: employeeData.hireDate instanceof Date 
          ? employeeData.hireDate 
          : new Date(employeeData.hireDate)
      })
    };
    
    const result = await db.update(employees)
      .set(processedData)
      .where(eq(employees.id, id))
      .returning();
    console.log('✅ Employee updated in PostgreSQL:', id);
    return result[0];
  }

  async deleteEmployee(id: number): Promise<boolean> {
    await db.delete(employees).where(eq(employees.id, id));
    console.log('✅ Employee deleted from PostgreSQL:', id);
    return true;
  }

  // Branch Financial Summary
  async getBranchFinancialSummary(branchId?: number): Promise<any> {
    const allBranches = branchId
      ? await db.select().from(branches).where(eq(branches.id, branchId))
      : await db.select().from(branches);

    const summaries = await Promise.all(allBranches.map(async (branch) => {
      // Get sales for branch
      const branchSales = await db.select().from(sales).where(eq(sales.branchId, branch.id));
      const totalSales = branchSales.reduce((sum, sale) => {
        const saleTotal = sale.items.reduce((itemSum: number, item: any) => 
          itemSum + (item.quantity * item.price), 0);
        return sum + saleTotal;
      }, 0);

      // Get purchases for branch
      const branchPurchases = await db.select().from(purchases).where(eq(purchases.branchId, branch.id));
      const totalPurchases = branchPurchases.reduce((sum, purchase) => {
        const purchaseTotal = purchase.items.reduce((itemSum: number, item: any) => 
          itemSum + (item.quantity * item.price), 0);
        return sum + purchaseTotal;
      }, 0);

      // Get expenses for branch (table doesn't exist yet in current schema)
      const totalExpenses = 0;

      // Get products for branch
      const branchProducts = await db.select().from(products).where(eq(products.branchId, branch.id));
      const inventoryValue = branchProducts.reduce((sum, product) => 
        sum + (product.quantity * (product.purchasePrice || 0)), 0);

      // Get clients for branch (clients table doesn't have branch_id in current schema)
      const branchClients: any[] = [];
      const totalClientDebt = 0;

      // Get suppliers for branch (suppliers table doesn't have branch_id in current schema)
      const branchSuppliers: any[] = [];
      const totalSupplierDebt = 0;

      // Get employees for branch
      const branchEmployees = await db.select().from(employees).where(eq(employees.branchId, branch.id));

      // Calculate metrics
      const grossProfit = totalSales - totalPurchases;
      const netProfit = grossProfit - totalExpenses;
      const profitMargin = totalSales > 0 ? (netProfit / totalSales) * 100 : 0;
      const averageSale = branchSales.length > 0 ? totalSales / branchSales.length : 0;

      return {
        branchId: branch.id,
        branchName: branch.name,
        branchCode: branch.code,
        branchManager: branch.manager,
        branchStatus: branch.status,
        branchOpeningDate: branch.openingDate,
        
        // Financial metrics
        totalSales,
        totalPurchases,
        totalExpenses,
        inventoryValue,
        grossProfit,
        netProfit,
        profitMargin,
        averageSale,
        
        // Counts
        salesCount: branchSales.length,
        purchasesCount: branchPurchases.length,
        productsCount: branchProducts.length,
        clientsCount: branchClients.length,
        suppliersCount: branchSuppliers.length,
        employeesCount: branchEmployees.length,
        
        // Balances
        totalClientDebt,
        totalSupplierDebt,
        
        // Growth indicators
        createdAt: branch.createdAt,
        updatedAt: branch.updatedAt
      };
    }));

    return summaries;
  }

  // Product Categories Functions - CRUD مباشر في قاعدة البيانات
  async getAllProductCategories(branchId?: number, userId?: number): Promise<ProductCategory[]> {
    if (branchId) {
      return await db.select().from(productCategories).where(eq(productCategories.branchId, branchId)).orderBy(desc(productCategories.createdAt));
    }
    if (userId) {
      // تصفية حسب user_id للفئات الرئيسية (بدون فرع)
      return await db.select().from(productCategories)
        .where(and(
          eq(productCategories.userId, userId),
          isNull(productCategories.branchId)
        ))
        .orderBy(desc(productCategories.createdAt));
    }
    return await db.select().from(productCategories).orderBy(desc(productCategories.createdAt));
  }

  async getProductCategory(id: number): Promise<ProductCategory | undefined> {
    const result = await db.select().from(productCategories).where(eq(productCategories.id, id));
    return result[0];
  }

  async createProductCategory(categoryData: InsertProductCategory): Promise<ProductCategory> {
    const result = await db.insert(productCategories).values(categoryData).returning();
    console.log('✅ Product category created in PostgreSQL:', result[0].id, result[0].name);
    return result[0];
  }

  async updateProductCategory(id: number, categoryData: Partial<InsertProductCategory>): Promise<ProductCategory | undefined> {
    const result = await db.update(productCategories)
      .set(categoryData)
      .where(eq(productCategories.id, id))
      .returning();
    console.log('✅ Product category updated in PostgreSQL:', id);
    return result[0];
  }

  async deleteProductCategory(id: number): Promise<boolean> {
    await db.delete(productCategories).where(eq(productCategories.id, id));
    console.log('✅ Product category deleted from PostgreSQL:', id);
    return true;
  }

  // Salary Functions - CRUD مباشر في قاعدة البيانات
  async getAllSalaries(): Promise<Salary[]> {
    return await db.select().from(salaries).orderBy(desc(salaries.createdAt));
  }

  async getSalary(id: number): Promise<Salary | undefined> {
    const result = await db.select().from(salaries).where(eq(salaries.id, id));
    return result[0];
  }

  async getSalariesByEmployee(employeeId: number): Promise<Salary[]> {
    return await db.select().from(salaries).where(eq(salaries.employeeId, employeeId)).orderBy(desc(salaries.createdAt));
  }

  async createSalary(salaryData: InsertSalary): Promise<Salary> {
    const result = await db.insert(salaries).values(salaryData).returning();
    console.log('✅ Salary created in PostgreSQL:', result[0].id);
    return result[0];
  }

  async updateSalary(id: number, salaryData: Partial<InsertSalary>): Promise<Salary | undefined> {
    const result = await db.update(salaries)
      .set(salaryData)
      .where(eq(salaries.id, id))
      .returning();
    console.log('✅ Salary updated in PostgreSQL:', id);
    return result[0];
  }

  async deleteSalary(id: number): Promise<boolean> {
    await db.delete(salaries).where(eq(salaries.id, id));
    console.log('✅ Salary deleted from PostgreSQL:', id);
    return true;
  }

  // Deduction Functions - CRUD مباشر في قاعدة البيانات
  async getAllDeductions(): Promise<Deduction[]> {
    return await db.select().from(deductions).orderBy(desc(deductions.createdAt));
  }

  async getDeduction(id: number): Promise<Deduction | undefined> {
    const result = await db.select().from(deductions).where(eq(deductions.id, id));
    return result[0];
  }

  async getDeductionsByEmployee(employeeId: number): Promise<Deduction[]> {
    return await db.select().from(deductions).where(eq(deductions.employeeId, employeeId)).orderBy(desc(deductions.createdAt));
  }

  async createDeduction(deductionData: InsertDeduction): Promise<Deduction> {
    const result = await db.insert(deductions).values(deductionData).returning();
    console.log('✅ Deduction created in PostgreSQL:', result[0].id);
    return result[0];
  }

  async updateDeduction(id: number, deductionData: Partial<InsertDeduction>): Promise<Deduction | undefined> {
    const result = await db.update(deductions)
      .set(deductionData)
      .where(eq(deductions.id, id))
      .returning();
    console.log('✅ Deduction updated in PostgreSQL:', id);
    return result[0];
  }

  async deleteDeduction(id: number): Promise<boolean> {
    await db.delete(deductions).where(eq(deductions.id, id));
    console.log('✅ Deduction deleted from PostgreSQL:', id);
    return true;
  }
}

export const dbStorage = new DatabaseStorage();
