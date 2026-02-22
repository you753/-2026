import ExcelJS from 'exceljs';

export async function exportToExcel(data: any[], fileName: string, sheetName: string = 'البيانات') {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(sheetName);
  
  if (data.length === 0) {
    console.warn('No data to export');
    return;
  }
  
  const headers = Object.keys(data[0]);
  worksheet.addRow(headers);
  
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' }
  };
  
  data.forEach(item => {
    const row = headers.map(header => item[header]);
    worksheet.addRow(row);
  });
  
  worksheet.columns.forEach(column => {
    column.width = 20;
  });
  
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function parseExcelFile(file: File): Promise<any[]> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = await file.arrayBuffer();
  await workbook.xlsx.load(arrayBuffer);
  
  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('No worksheet found in the file');
  }
  
  const data: any[] = [];
  const headers: string[] = [];
  
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell((cell, colNumber) => {
        headers[colNumber - 1] = String(cell.value || '');
      });
    } else {
      const rowData: any = {};
      row.eachCell((cell, colNumber) => {
        const header = headers[colNumber - 1];
        if (header) {
          rowData[header] = cell.value;
        }
      });
      if (Object.keys(rowData).length > 0) {
        data.push(rowData);
      }
    }
  });
  
  return data;
}

export async function downloadTemplate(templateData: any[], templateName: string, sheetName: string = 'البيانات') {
  await exportToExcel(templateData, templateName, sheetName);
}

export const XLSX = {
  utils: {
    json_to_sheet: (data: any[]) => ({ data }),
    book_new: () => ({ sheets: [] as any[] }),
    book_append_sheet: (wb: any, ws: any, name: string) => {
      wb.sheets.push({ ...ws, name });
    }
  },
  writeFile: async (wb: any, fileName: string) => {
    const sheet = wb.sheets[0];
    if (sheet && sheet.data) {
      await exportToExcel(sheet.data, fileName, sheet.name || 'البيانات');
    }
  }
};
