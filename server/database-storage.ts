import { db } from './db';
import { eq, desc, and, sql } from 'drizzle-orm';
import {
  users, products, clients, suppliers, sales, purchases, employees,
  dailyExpenses, branches, inventoryMovements, clientReceiptVouchers,
  supplierPaymentVouchers, quotes, salesReturns, purchaseReturns,
  deductions, salaries, holidays, inventoryTransfers
} from '@shared/schema';
import type {
  User, InsertUser,
  Product, InsertProduct,
  Client, InsertClient,
  Supplier, InsertSupplier,
  Sale, InsertSale,
  Purchase, InsertPurchase,
  Employee, InsertEmployee,
  DailyExpense, InsertDailyExpense,
  Branch, InsertBranch,
  Quote, InsertQuote,
  SalesReturn, InsertSalesReturn,
  PurchaseReturn, InsertPurchaseReturn,
  ClientReceiptVoucher, InsertClientReceiptVoucher,
  SupplierPaymentVoucher, InsertSupplierPaymentVoucher,
  Deduction, InsertDeduction,
  Salary, InsertSalary,
  Holiday, InsertHoliday,
  InventoryMovement
} from '@shared/schema';

export class DatabaseStorage {
  getUser(id: number): User | undefined {
    const result = db.select().from(users).where(eq(users.id, id)).limit(1);
    return (result as any)[0];
  }

  getUserByUsername(username: string): User | undefined {
    const results = db.select().from(users).where(eq(users.username, username)).limit(1);
    return (results as any)[0];
  }

  async getUserAsync(id: number): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return result[0];
  }

  async getUserByUsernameAsync(username: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.username, username)).limit(1);
    return result[0];
  }

  async createUserAsync(userData: InsertUser): Promise<User> {
    const result = await db.insert(users).values(userData).returning();
    return result[0];
  }

  createUser(userData: InsertUser): User {
    const result = db.insert(users).values(userData).returning();
    return (result as any)[0];
  }

  async updateUserAsync(id: number, userData: Partial<InsertUser>): Promise<User | undefined> {
    const result = await db.update(users).set(userData).where(eq(users.id, id)).returning();
    return result[0];
  }

  updateUser(id: number, userData: Partial<InsertUser>): User | undefined {
    const result = db.update(users).set(userData).where(eq(users.id, id)).returning();
    return (result as any)[0];
  }

  deleteUser(id: number): boolean {
    db.delete(users).where(eq(users.id, id));
    return true;
  }

  async getAllProductsAsync(branchId?: number): Promise<Product[]> {
    if (branchId) {
      return await db.select().from(products).where(eq(products.branchId, branchId)).orderBy(desc(products.createdAt));
    }
    return await db.select().from(products).orderBy(desc(products.createdAt));
  }

  getAllProducts(branchId?: number): Product[] {
    if (branchId) {
      const result = db.select().from(products).where(eq(products.branchId, branchId)).orderBy(desc(products.createdAt));
      return result as any;
    }
    const result = db.select().from(products).orderBy(desc(products.createdAt));
    return result as any;
  }

  getProduct(id: number): Product | undefined {
    const result = db.select().from(products).where(eq(products.id, id)).limit(1);
    return (result as any)[0];
  }

  async getProductAsync(id: number): Promise<Product | undefined> {
    const result = await db.select().from(products).where(eq(products.id, id)).limit(1);
    return result[0];
  }

  async createProductAsync(productData: InsertProduct): Promise<Product> {
    const result = await db.insert(products).values(productData).returning();
    return result[0];
  }

  createProduct(productData: InsertProduct): Product {
    const result = db.insert(products).values(productData).returning();
    return (result as any)[0];
  }

  async updateProductAsync(id: number, productData: Partial<InsertProduct>): Promise<Product | undefined> {
    const result = await db.update(products).set(productData).where(eq(products.id, id)).returning();
    return result[0];
  }

  updateProduct(id: number, productData: Partial<InsertProduct>): Product | undefined {
    const result = db.update(products).set(productData).where(eq(products.id, id)).returning();
    return (result as any)[0];
  }

  async deleteProductAsync(id: number): Promise<boolean> {
    await db.delete(products).where(eq(products.id, id));
    return true;
  }

  deleteProduct(id: number): boolean {
    db.delete(products).where(eq(products.id, id));
    return true;
  }

  async getAllClientsAsync(branchId?: number): Promise<Client[]> {
    if (branchId) {
      return await db.select().from(clients).where(eq(clients.branchId, branchId)).orderBy(desc(clients.createdAt));
    }
    return await db.select().from(clients).orderBy(desc(clients.createdAt));
  }

  getAllClients(branchId?: number): Client[] {
    if (branchId) {
      const result = db.select().from(clients).where(eq(clients.branchId, branchId)).orderBy(desc(clients.createdAt));
      return result as any;
    }
    const result = db.select().from(clients).orderBy(desc(clients.createdAt));
    return result as any;
  }

  getClient(id: number): Client | undefined {
    const result = db.select().from(clients).where(eq(clients.id, id)).limit(1);
    return (result as any)[0];
  }

  async getClientAsync(id: number): Promise<Client | undefined> {
    const result = await db.select().from(clients).where(eq(clients.id, id)).limit(1);
    return result[0];
  }

  async createClientAsync(clientData: InsertClient): Promise<Client> {
    const result = await db.insert(clients).values(clientData).returning();
    return result[0];
  }

  createClient(clientData: InsertClient): Client {
    const result = db.insert(clients).values(clientData).returning();
    return (result as any)[0];
  }

  async updateClientAsync(id: number, clientData: Partial<InsertClient>): Promise<Client | undefined> {
    const result = await db.update(clients).set(clientData).where(eq(clients.id, id)).returning();
    return result[0];
  }

  updateClient(id: number, clientData: Partial<InsertClient>): Client | undefined {
    const result = db.update(clients).set(clientData).where(eq(clients.id, id)).returning();
    return (result as any)[0];
  }

  updateClientBalance(clientId: number, amount: number): Client | undefined {
    const client = this.getClient(clientId);
    if (!client) return undefined;
    const newBalance = Number(client.balance || 0) + amount;
    return this.updateClient(clientId, { balance: newBalance.toString() });
  }

  async deleteClientAsync(id: number): Promise<boolean> {
    await db.delete(clients).where(eq(clients.id, id));
    return true;
  }

  deleteClient(id: number): boolean {
    db.delete(clients).where(eq(clients.id, id));
    return true;
  }

  async getAllSuppliersAsync(branchId?: number): Promise<Supplier[]> {
    if (branchId) {
      return await db.select().from(suppliers).where(eq(suppliers.branchId, branchId)).orderBy(desc(suppliers.createdAt));
    }
    return await db.select().from(suppliers).orderBy(desc(suppliers.createdAt));
  }

  getAllSuppliers(branchId?: number): Supplier[] {
    if (branchId) {
      const result = db.select().from(suppliers).where(eq(suppliers.branchId, branchId)).orderBy(desc(suppliers.createdAt));
      return result as any;
    }
    const result = db.select().from(suppliers).orderBy(desc(suppliers.createdAt));
    return result as any;
  }

  getSupplier(id: number): Supplier | undefined {
    const result = db.select().from(suppliers).where(eq(suppliers.id, id)).limit(1);
    return (result as any)[0];
  }

  async createSupplierAsync(supplierData: InsertSupplier): Promise<Supplier> {
    const result = await db.insert(suppliers).values(supplierData).returning();
    return result[0];
  }

  createSupplier(supplierData: InsertSupplier): Supplier {
    const result = db.insert(suppliers).values(supplierData).returning();
    return (result as any)[0];
  }

  async updateSupplierAsync(id: number, supplierData: Partial<InsertSupplier>): Promise<Supplier | undefined> {
    const result = await db.update(suppliers).set(supplierData).where(eq(suppliers.id, id)).returning();
    return result[0];
  }

  updateSupplier(id: number, supplierData: Partial<InsertSupplier>): Supplier | undefined {
    const result = db.update(suppliers).set(supplierData).where(eq(suppliers.id, id)).returning();
    return (result as any)[0];
  }

  updateSupplierBalance(supplierId: number, amount: number): Supplier | undefined {
    const supplier = this.getSupplier(supplierId);
    if (!supplier) return undefined;
    const newBalance = Number(supplier.balance || 0) + amount;
    return this.updateSupplier(supplierId, { balance: newBalance.toString() });
  }

  async deleteSupplierAsync(id: number): Promise<boolean> {
    await db.delete(suppliers).where(eq(suppliers.id, id));
    return true;
  }

  deleteSupplier(id: number): boolean {
    db.delete(suppliers).where(eq(suppliers.id, id));
    return true;
  }

  async getAllSalesAsync(): Promise<Sale[]> {
    return await db.select().from(sales).orderBy(desc(sales.date));
  }

  getAllSales(): Sale[] {
    const result = db.select().from(sales).orderBy(desc(sales.date));
    return result as any;
  }

  getSale(id: number): Sale | undefined {
    const result = db.select().from(sales).where(eq(sales.id, id)).limit(1);
    return (result as any)[0];
  }

  async createSaleAsync(saleData: InsertSale): Promise<Sale> {
    const result = await db.insert(sales).values(saleData).returning();
    return result[0];
  }

  createSale(saleData: InsertSale): Sale {
    const result = db.insert(sales).values(saleData).returning();
    return (result as any)[0];
  }

  async updateSaleAsync(id: number, saleData: Partial<InsertSale>): Promise<Sale | undefined> {
    const result = await db.update(sales).set(saleData).where(eq(sales.id, id)).returning();
    return result[0];
  }

  updateSale(id: number, saleData: Partial<InsertSale>): Sale | undefined {
    const result = db.update(sales).set(saleData).where(eq(sales.id, id)).returning();
    return (result as any)[0];
  }

  async deleteSaleAsync(id: number): Promise<boolean> {
    await db.delete(sales).where(eq(sales.id, id));
    return true;
  }

  deleteSale(id: number): boolean {
    db.delete(sales).where(eq(sales.id, id));
    return true;
  }

  async getAllPurchasesAsync(): Promise<Purchase[]> {
    return await db.select().from(purchases).orderBy(desc(purchases.date));
  }

  getAllPurchases(): Purchase[] {
    const result = db.select().from(purchases).orderBy(desc(purchases.date));
    return result as any;
  }

  getPurchase(id: number): Purchase | undefined {
    const result = db.select().from(purchases).where(eq(purchases.id, id)).limit(1);
    return (result as any)[0];
  }

  async createPurchaseAsync(purchaseData: InsertPurchase): Promise<Purchase> {
    const result = await db.insert(purchases).values(purchaseData).returning();
    return result[0];
  }

  createPurchase(purchaseData: InsertPurchase): Purchase {
    const result = db.insert(purchases).values(purchaseData).returning();
    return (result as any)[0];
  }

  async updatePurchaseAsync(id: number, purchaseData: Partial<InsertPurchase>): Promise<Purchase | undefined> {
    const result = await db.update(purchases).set(purchaseData).where(eq(purchases.id, id)).returning();
    return result[0];
  }

  updatePurchase(id: number, purchaseData: Partial<InsertPurchase>): Purchase | undefined {
    const result = db.update(purchases).set(purchaseData).where(eq(purchases.id, id)).returning();
    return (result as any)[0];
  }

  async deletePurchaseAsync(id: number): Promise<boolean> {
    await db.delete(purchases).where(eq(purchases.id, id));
    return true;
  }

  deletePurchase(id: number): boolean {
    db.delete(purchases).where(eq(purchases.id, id));
    return true;
  }

  async getAllEmployeesAsync(): Promise<Employee[]> {
    return await db.select().from(employees).orderBy(desc(employees.createdAt));
  }

  getAllEmployees(): Employee[] {
    const result = db.select().from(employees).orderBy(desc(employees.createdAt));
    return result as any;
  }

  getEmployee(id: number): Employee | undefined {
    const result = db.select().from(employees).where(eq(employees.id, id)).limit(1);
    return (result as any)[0];
  }

  async createEmployeeAsync(employeeData: InsertEmployee): Promise<Employee> {
    const result = await db.insert(employees).values(employeeData).returning();
    return result[0];
  }

  createEmployee(employeeData: InsertEmployee): Employee {
    const result = db.insert(employees).values(employeeData).returning();
    return (result as any)[0];
  }

  async updateEmployeeAsync(id: number, employeeData: Partial<InsertEmployee>): Promise<Employee | undefined> {
    const result = await db.update(employees).set(employeeData).where(eq(employees.id, id)).returning();
    return result[0];
  }

  updateEmployee(id: number, employeeData: Partial<InsertEmployee>): Employee | undefined {
    const result = db.update(employees).set(employeeData).where(eq(employees.id, id)).returning();
    return (result as any)[0];
  }

  async deleteEmployeeAsync(id: number): Promise<boolean> {
    await db.delete(employees).where(eq(employees.id, id));
    return true;
  }

  deleteEmployee(id: number): boolean {
    db.delete(employees).where(eq(employees.id, id));
    return true;
  }

  async getAllDailyExpensesAsync(): Promise<DailyExpense[]> {
    return await db.select().from(dailyExpenses).orderBy(desc(dailyExpenses.date));
  }

  getAllDailyExpenses(): DailyExpense[] {
    const result = db.select().from(dailyExpenses).orderBy(desc(dailyExpenses.date));
    return result as any;
  }

  getDailyExpense(id: number): DailyExpense | undefined {
    const result = db.select().from(dailyExpenses).where(eq(dailyExpenses.id, id)).limit(1);
    return (result as any)[0];
  }

  async createDailyExpenseAsync(expenseData: InsertDailyExpense): Promise<DailyExpense> {
    const result = await db.insert(dailyExpenses).values(expenseData).returning();
    return result[0];
  }

  createDailyExpense(expenseData: InsertDailyExpense): DailyExpense {
    const result = db.insert(dailyExpenses).values(expenseData).returning();
    return (result as any)[0];
  }

  async updateDailyExpenseAsync(id: number, expenseData: Partial<InsertDailyExpense>): Promise<DailyExpense | undefined> {
    const result = await db.update(dailyExpenses).set(expenseData).where(eq(dailyExpenses.id, id)).returning();
    return result[0];
  }

  updateDailyExpense(id: number, expenseData: Partial<InsertDailyExpense>): DailyExpense | undefined {
    const result = db.update(dailyExpenses).set(expenseData).where(eq(dailyExpenses.id, id)).returning();
    return (result as any)[0];
  }

  async deleteDailyExpenseAsync(id: number): Promise<boolean> {
    await db.delete(dailyExpenses).where(eq(dailyExpenses.id, id));
    return true;
  }

  deleteDailyExpense(id: number): boolean {
    db.delete(dailyExpenses).where(eq(dailyExpenses.id, id));
    return true;
  }

  getDailyExpensesByBranch(branchId: number): DailyExpense[] {
    const result = db.select().from(dailyExpenses).where(eq(dailyExpenses.branchId, branchId)).orderBy(desc(dailyExpenses.date));
    return result as any;
  }

  async getAllBranchesAsync(): Promise<Branch[]> {
    return await db.select().from(branches).orderBy(desc(branches.createdAt));
  }

  getAllBranches(): Branch[] {
    const result = db.select().from(branches).orderBy(desc(branches.createdAt));
    return result as any;
  }

  getBranch(id: number): Branch | undefined {
    const result = db.select().from(branches).where(eq(branches.id, id)).limit(1);
    return (result as any)[0];
  }

  async createBranchAsync(branchData: InsertBranch): Promise<Branch> {
    const result = await db.insert(branches).values(branchData).returning();
    return result[0];
  }

  createBranch(branchData: InsertBranch): Branch {
    const result = db.insert(branches).values(branchData).returning();
    return (result as any)[0];
  }

  async updateBranchAsync(id: number, branchData: Partial<InsertBranch>): Promise<Branch | undefined> {
    const result = await db.update(branches).set(branchData).where(eq(branches.id, id)).returning();
    return result[0];
  }

  updateBranch(id: number, branchData: Partial<InsertBranch>): Branch | undefined {
    const result = db.update(branches).set(branchData).where(eq(branches.id, id)).returning();
    return (result as any)[0];
  }

  async deleteBranchAsync(id: number): Promise<boolean> {
    await db.delete(branches).where(eq(branches.id, id));
    return true;
  }

  deleteBranch(id: number): boolean {
    db.delete(branches).where(eq(branches.id, id));
    return true;
  }

  getAllQuotes(): Quote[] {
    const result = db.select().from(quotes).orderBy(desc(quotes.date));
    return result as any;
  }

  getQuote(id: number): Quote | undefined {
    const result = db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    return (result as any)[0];
  }

  createQuote(quoteData: InsertQuote): Quote {
    const result = db.insert(quotes).values(quoteData).returning();
    return (result as any)[0];
  }

  updateQuote(id: number, quoteData: Partial<InsertQuote>): Quote | undefined {
    const result = db.update(quotes).set(quoteData).where(eq(quotes.id, id)).returning();
    return (result as any)[0];
  }

  deleteQuote(id: number): boolean {
    db.delete(quotes).where(eq(quotes.id, id));
    return true;
  }

  getAllSalesReturns(): SalesReturn[] {
    const result = db.select().from(salesReturns).orderBy(desc(salesReturns.date));
    return result as any;
  }

  getSalesReturn(id: number): SalesReturn | undefined {
    const result = db.select().from(salesReturns).where(eq(salesReturns.id, id)).limit(1);
    return (result as any)[0];
  }

  createSalesReturn(returnData: InsertSalesReturn): SalesReturn {
    const result = db.insert(salesReturns).values(returnData).returning();
    return (result as any)[0];
  }

  updateSalesReturn(id: number, returnData: Partial<InsertSalesReturn>): SalesReturn | undefined {
    const result = db.update(salesReturns).set(returnData).where(eq(salesReturns.id, id)).returning();
    return (result as any)[0];
  }

  deleteSalesReturn(id: number): boolean {
    db.delete(salesReturns).where(eq(salesReturns.id, id));
    return true;
  }

  getAllPurchaseReturns(): PurchaseReturn[] {
    const result = db.select().from(purchaseReturns).orderBy(desc(purchaseReturns.date));
    return result as any;
  }

  getPurchaseReturn(id: number): PurchaseReturn | undefined {
    const result = db.select().from(purchaseReturns).where(eq(purchaseReturns.id, id)).limit(1);
    return (result as any)[0];
  }

  createPurchaseReturn(returnData: InsertPurchaseReturn): PurchaseReturn {
    const result = db.insert(purchaseReturns).values(returnData).returning();
    return (result as any)[0];
  }

  updatePurchaseReturn(id: number, returnData: Partial<InsertPurchaseReturn>): PurchaseReturn | undefined {
    const result = db.update(purchaseReturns).set(returnData).where(eq(purchaseReturns.id, id)).returning();
    return (result as any)[0];
  }

  deletePurchaseReturn(id: number): boolean {
    db.delete(purchaseReturns).where(eq(purchaseReturns.id, id));
    return true;
  }

  getAllClientReceiptVouchers(): ClientReceiptVoucher[] {
    const result = db.select().from(clientReceiptVouchers).orderBy(desc(clientReceiptVouchers.date));
    return result as any;
  }

  getClientReceiptVoucher(id: number): ClientReceiptVoucher | undefined {
    const result = db.select().from(clientReceiptVouchers).where(eq(clientReceiptVouchers.id, id)).limit(1);
    return (result as any)[0];
  }

  createClientReceiptVoucher(voucherData: InsertClientReceiptVoucher): ClientReceiptVoucher {
    const result = db.insert(clientReceiptVouchers).values(voucherData).returning();
    return (result as any)[0];
  }

  updateClientReceiptVoucher(id: number, voucherData: Partial<InsertClientReceiptVoucher>): ClientReceiptVoucher | undefined {
    const result = db.update(clientReceiptVouchers).set(voucherData).where(eq(clientReceiptVouchers.id, id)).returning();
    return (result as any)[0];
  }

  deleteClientReceiptVoucher(id: number): boolean {
    db.delete(clientReceiptVouchers).where(eq(clientReceiptVouchers.id, id));
    return true;
  }

  getAllSupplierPaymentVouchers(): SupplierPaymentVoucher[] {
    const result = db.select().from(supplierPaymentVouchers).orderBy(desc(supplierPaymentVouchers.date));
    return result as any;
  }

  getSupplierPaymentVoucher(id: number): SupplierPaymentVoucher | undefined {
    const result = db.select().from(supplierPaymentVouchers).where(eq(supplierPaymentVouchers.id, id)).limit(1);
    return (result as any)[0];
  }

  createSupplierPaymentVoucher(voucherData: InsertSupplierPaymentVoucher): SupplierPaymentVoucher {
    const result = db.insert(supplierPaymentVouchers).values(voucherData).returning();
    return (result as any)[0];
  }

  updateSupplierPaymentVoucher(id: number, voucherData: Partial<InsertSupplierPaymentVoucher>): SupplierPaymentVoucher | undefined {
    const result = db.update(supplierPaymentVouchers).set(voucherData).where(eq(supplierPaymentVouchers.id, id)).returning();
    return (result as any)[0];
  }

  deleteSupplierPaymentVoucher(id: number): boolean {
    db.delete(supplierPaymentVouchers).where(eq(supplierPaymentVouchers.id, id));
    return true;
  }

  getAllDeductions(): Deduction[] {
    const result = db.select().from(deductions).orderBy(desc(deductions.createdAt));
    return result as any;
  }

  getDeduction(id: number): Deduction | undefined {
    const result = db.select().from(deductions).where(eq(deductions.id, id)).limit(1);
    return (result as any)[0];
  }

  createDeduction(deductionData: InsertDeduction): Deduction {
    const result = db.insert(deductions).values(deductionData).returning();
    return (result as any)[0];
  }

  updateDeduction(id: number, deductionData: Partial<InsertDeduction>): Deduction | undefined {
    const result = db.update(deductions).set(deductionData).where(eq(deductions.id, id)).returning();
    return (result as any)[0];
  }

  deleteDeduction(id: number): boolean {
    db.delete(deductions).where(eq(deductions.id, id));
    return true;
  }

  getAllSalaries(): Salary[] {
    const result = db.select().from(salaries).orderBy(desc(salaries.createdAt));
    return result as any;
  }

  getSalary(id: number): Salary | undefined {
    const result = db.select().from(salaries).where(eq(salaries.id, id)).limit(1);
    return (result as any)[0];
  }

  createSalary(salaryData: InsertSalary): Salary {
    const result = db.insert(salaries).values(salaryData).returning();
    return (result as any)[0];
  }

  updateSalary(id: number, salaryData: Partial<InsertSalary>): Salary | undefined {
    const result = db.update(salaries).set(salaryData).where(eq(salaries.id, id)).returning();
    return (result as any)[0];
  }

  deleteSalary(id: number): boolean {
    db.delete(salaries).where(eq(salaries.id, id));
    return true;
  }

  getAllHolidays(): Holiday[] {
    const result = db.select().from(holidays).orderBy(desc(holidays.startDate));
    return result as any;
  }

  getHoliday(id: number): Holiday | undefined {
    const result = db.select().from(holidays).where(eq(holidays.id, id)).limit(1);
    return (result as any)[0];
  }

  createHoliday(holidayData: InsertHoliday): Holiday {
    const result = db.insert(holidays).values(holidayData).returning();
    return (result as any)[0];
  }

  updateHoliday(id: number, holidayData: Partial<InsertHoliday>): Holiday | undefined {
    const result = db.update(holidays).set(holidayData).where(eq(holidays.id, id)).returning();
    return (result as any)[0];
  }

  updateHolidayStatus(id: number, status: string): Holiday | undefined {
    return this.updateHoliday(id, { status });
  }

  deleteHoliday(id: number): boolean {
    db.delete(holidays).where(eq(holidays.id, id));
    return true;
  }

  getAllInventoryMovements(): InventoryMovement[] {
    const result = db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.createdAt));
    return result as any;
  }

  addInventoryMovement(movementData: any): InventoryMovement {
    const result = db.insert(inventoryMovements).values(movementData).returning();
    return (result as any)[0];
  }

  processInventoryTransaction(productId: number, quantity: number, type: 'in' | 'out', reference: string, referenceType: string): void {
    const product = this.getProduct(productId);
    if (!product) return;
    
    const currentQty = product.quantity || 0;
    const newQty = type === 'in' ? currentQty + quantity : currentQty - quantity;
    
    this.updateProduct(productId, { quantity: newQty });
  }

  reverseInventoryTransaction(productId: number, quantity: number, type: 'in' | 'out', reference: string): void {
    const reverseType = type === 'in' ? 'out' : 'in';
    this.processInventoryTransaction(productId, quantity, reverseType, reference, 'reversal');
  }

  getAllInventoryTransfers(): any[] {
    const result = db.select().from(inventoryTransfers).orderBy(desc(inventoryTransfers.createdAt));
    return result as any;
  }

  getInventoryTransfer(id: number): any {
    const result = db.select().from(inventoryTransfers).where(eq(inventoryTransfers.id, id)).limit(1);
    return (result as any)[0];
  }

  createInventoryTransfer(transferData: any): any {
    const result = db.insert(inventoryTransfers).values(transferData).returning();
    return (result as any)[0];
  }

  updateInventoryTransfer(id: number, transferData: any): any {
    const result = db.update(inventoryTransfers).set(transferData).where(eq(inventoryTransfers.id, id)).returning();
    return (result as any)[0];
  }

  deleteInventoryTransfer(id: number): boolean {
    db.delete(inventoryTransfers).where(eq(inventoryTransfers.id, id));
    return true;
  }

  getInventoryTransfersByBranch(branchId: number): any[] {
    const result = db.select().from(inventoryTransfers).where(
      sql`${inventoryTransfers.fromBranchId} = ${branchId} OR ${inventoryTransfers.toBranchId} = ${branchId}`
    ).orderBy(desc(inventoryTransfers.createdAt));
    return result as any;
  }

  getAllInventoryOpeningBalances(): any[] {
    return [];
  }

  createInventoryOpeningBalance(data: any): any {
    return data;
  }

  getAllGoodsIssueVouchers(): any[] {
    return [];
  }

  createGoodsIssueVoucher(voucher: any): any {
    return voucher;
  }

  getGoodsIssueVoucher(id: number): any {
    return null;
  }

  deleteGoodsIssueVoucher(id: number): boolean {
    return true;
  }

  getAllProductCategories(): any[] {
    return [];
  }

  getProductCategory(id: number): any {
    return null;
  }

  createProductCategory(category: any): any {
    return category;
  }

  updateProductCategory(id: number, category: any): any {
    return category;
  }

  deleteProductCategory(id: number): boolean {
    return true;
  }

  async saveSettings(section: string, data: any): Promise<void> {
  }

  async getSettings(): Promise<any> {
    return {};
  }

  async createBackup(): Promise<string> {
    return 'backup-' + Date.now();
  }

  async getLatestBackup(): Promise<string> {
    return '';
  }

  getAllDebtPayments(): any[] {
    return [];
  }

  getDebtPaymentsByEmployee(employeeId: number): any[] {
    return [];
  }

  createDebtPayment(payment: any): any {
    return payment;
  }

  getDebt(id: number): any {
    return null;
  }

  getAllDebts(): any[] {
    return [];
  }

  createDebt(debt: any): any {
    return debt;
  }

  updateDebt(id: number, debt: any): any {
    return debt;
  }

  deleteDebt(id: number): boolean {
    return true;
  }

  getDebtPayment(id: number): any {
    return null;
  }

  updateDebtPayment(id: number, payment: any): any {
    return payment;
  }

  deleteDebtPayment(id: number): boolean {
    return true;
  }

  getAllAllowances(): any[] {
    return [];
  }

  createAllowance(allowance: any): any {
    return allowance;
  }

  updateAllowance(id: number, allowance: any): any {
    return allowance;
  }

  deleteAllowance(id: number): boolean {
    return true;
  }

  getEmployeeDeduction(id: number): any {
    return null;
  }

  getAllEmployeeDeductions(): any[] {
    return [];
  }

  createEmployeeDeduction(deduction: any): any {
    return deduction;
  }

  updateEmployeeDeduction(id: number, deduction: any): any {
    return deduction;
  }

  deleteEmployeeDeduction(id: number): boolean {
    return true;
  }

  getAllEmployeeDebts(): any[] {
    return [];
  }

  getEmployeeDebts(employeeId: number): any[] {
    return [];
  }

  getBranchReceiptVoucher(id: number): any {
    return null;
  }

  getAllBranchReceiptVouchers(branchId?: number): any[] {
    return [];
  }

  createBranchReceiptVoucher(voucher: any): any {
    return voucher;
  }

  updateBranchReceiptVoucher(id: number, voucher: any): any {
    return voucher;
  }

  deleteBranchReceiptVoucher(id: number): boolean {
    return true;
  }

  updateClientCreditLimit(clientId: number, amount: number): Client | undefined {
    return this.updateClient(clientId, { creditLimit: amount.toString() });
  }

  getBranchFinancialSummary(branchId?: number): any[] {
    return [];
  }
}

export const dbStorage = new DatabaseStorage();
