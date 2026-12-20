import ExcelJS from 'exceljs';

function sanitizeCellValue(value: unknown): string | number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  const str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function buildExcelBuffer(
  sheetName: string,
  headers: string[],
  rows: Array<Array<unknown>>,
  currencyColumns: number[] = []
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SpendMate';
  workbook.created = new Date();

  const safeSheetName = sheetName.replace(/[\\/*?:[\]]/g, '').slice(0, 31) || 'Report';
  const sheet = workbook.addWorksheet(safeSheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FF065F46' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFECFDF5' },
  };
  headerRow.alignment = { vertical: 'middle' };
  headerRow.height = 24;

  headerRow.eachCell((cell) => {
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF10B981' } },
    };
  });

  const currencySet = new Set(currencyColumns);
  for (const rawRow of rows) {
    const row = sheet.addRow(rawRow.map(sanitizeCellValue));
    row.eachCell((cell, colNumber) => {
      if (currencySet.has(colNumber - 1) && typeof cell.value === 'number') {
        cell.numFmt = '₹#,##0.00';
      }
    });
  }

  // Auto-size columns based on header and data length
  headers.forEach((header, idx) => {
    let maxLen = header.length;
    for (const row of rows) {
      const val = row[idx];
      const len = val === null || val === undefined ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    sheet.getColumn(idx + 1).width = Math.min(40, Math.max(12, maxLen + 4));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
