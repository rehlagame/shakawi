const ExcelJS = require('exceljs');
const { getKuwaitDateTime } = require('./storage');

async function buildComplaintsWorkbook(complaints, { scope = 'all' } = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'مركز طوارئ مياه الدوحة - نظام الشكاوى';
  workbook.created = new Date();

  const sheetName = scope === 'today' ? 'شكاوى اليوم' : 'سجل الشكاوى';
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 3 }]
  });

  const kwNow = getKuwaitDateTime();
  const scopeLabel = scope === 'today' ? `شكاوى نوبة اليوم (${kwNow.date})` : 'جميع الشكاوى المسجلة';

  // Title Row
  sheet.mergeCells('A1:Q1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'وزارة الكهرباء والماء والطاقة المتجددة — مركز طوارئ مياه الدوحة — سجل الشكاوى';
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F3D5E' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 30;

  // Subtitle Row
  sheet.mergeCells('A2:Q2');
  const subCell = sheet.getCell('A2');
  subCell.value = `${scopeLabel}   |   تاريخ التصدير (توقيت الكويت): ${kwNow.day} ${kwNow.date} - ${kwNow.time}   |   إجمالي الشكاوى: ${complaints.length}`;
  subCell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EEF7' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(2).height = 22;

  const columns = [
    { header: 'م', key: 'index', width: 6 },
    { header: 'رقم الشكوى', key: 'complaintNumber', width: 16 },
    { header: 'الرقم الآلي للعنوان', key: 'paciNumber', width: 18 },
    { header: 'اليوم', key: 'day', width: 12 },
    { header: 'التاريخ', key: 'date', width: 14 },
    { header: 'الساعة', key: 'time', width: 13 },
    { header: 'المنطقة', key: 'area', width: 20 },
    { header: 'القطعة', key: 'block', width: 10 },
    { header: 'الشارع', key: 'street', width: 16 },
    { header: 'الجادة', key: 'avenue', width: 10 },
    { header: 'منزل / قسيمة', key: 'houseParcel', width: 22 },
    { header: 'رقم الهاتف', key: 'phone', width: 15 },
    { header: 'مأمور البدالة', key: 'operator', width: 18 },
    { header: 'النوبة', key: 'shift', width: 10 },
    { header: 'المحافظة', key: 'governorate', width: 18 },
    { header: 'العنوان الكامل (كويت فايندر)', key: 'detailsArabic', width: 42 },
    { header: 'رابط الموقع', key: 'kuwaitFinderUrl', width: 32 }
  ];

  // Header Row (Row 3)
  const headerRow = sheet.getRow(3);
  columns.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width;
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D5B8A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0F3D5E' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
    };
  });
  headerRow.height = 26;

  // Data Rows
  complaints.forEach((item, idx) => {
    const row = sheet.addRow([
      idx + 1,
      item.complaintNumber || '',
      item.paciNumber || '',
      item.day || '',
      item.date || '',
      item.time || '',
      item.area || '',
      item.block || '',
      item.street || '',
      item.avenue || '',
      item.houseParcel || '',
      item.phone || '',
      item.operator || '',
      item.shift || '',
      item.governorate || '',
      item.detailsArabic || '',
      item.kuwaitFinderUrl || ''
    ]);
    row.height = 22;

    const isEven = idx % 2 === 1;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNumber === 16 || colNumber === 17 ? 'right' : 'center',
        wrapText: colNumber === 16
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      if (colNumber === 17 && item.kuwaitFinderUrl) {
        cell.value = { text: 'فتح في كويت فايندر', hyperlink: item.kuwaitFinderUrl };
        cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0369A1' }, underline: true };
      }
    });
  });

  sheet.autoFilter = {
    from: 'A3',
    to: 'Q3'
  };

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  buildComplaintsWorkbook
};
