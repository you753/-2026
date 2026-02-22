/**
 * Branch API Utilities
 * دوال مساعدة لبناء روابط API مع كود الفرع
 */

/**
 * بناء URL مع معرف وكود الفرع
 * @param baseUrl - الرابط الأساسي مثل '/api/clients'
 * @param branchId - معرف الفرع
 * @returns الرابط كاملاً مع branchId و branchCode
 */
export function buildBranchApiUrl(baseUrl: string, branchId: number): string {
  const branchCode = localStorage.getItem(`branchCode_${branchId}`);
  const separator = baseUrl.includes('?') ? '&' : '?';
  let url = `${baseUrl}${separator}branchId=${branchId}`;
  if (branchCode) {
    url += `&branchCode=${encodeURIComponent(branchCode)}`;
  }
  return url;
}

/**
 * جلب بيانات من API الفرع مع معالجة الأخطاء
 * @param baseUrl - الرابط الأساسي
 * @param branchId - معرف الفرع
 * @returns مصفوفة البيانات أو مصفوفة فارغة في حالة الخطأ
 */
export async function fetchBranchData<T = any>(baseUrl: string, branchId: number): Promise<T[]> {
  if (!branchId) return [];
  
  try {
    const url = buildBranchApiUrl(baseUrl, branchId);
    const response = await fetch(url);
    
    if (!response.ok) {
      console.warn(`Branch API error for ${baseUrl}:`, response.status);
      return [];
    }
    
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error(`Failed to fetch ${baseUrl}:`, error);
    return [];
  }
}

/**
 * جلب بيان واحد من API الفرع
 * @param baseUrl - الرابط الأساسي
 * @param branchId - معرف الفرع
 * @returns الكائن أو null في حالة الخطأ
 */
export async function fetchBranchItem<T = any>(baseUrl: string, branchId: number): Promise<T | null> {
  if (!branchId) return null;
  
  try {
    const url = buildBranchApiUrl(baseUrl, branchId);
    const response = await fetch(url);
    
    if (!response.ok) {
      console.warn(`Branch API error for ${baseUrl}:`, response.status);
      return null;
    }
    
    return await response.json();
  } catch (error) {
    console.error(`Failed to fetch ${baseUrl}:`, error);
    return null;
  }
}
