/* =========================================================
   100% Client-Side Local .xlsx Generator (Zero Network!)
   - Builds a valid, styled RTL Arabic OpenXML (.xlsx) workbook
     completely inside the browser's RAM.
   - Zero data ever leaves the user's device.
   ========================================================= */
(function (root) {
  'use strict';

  // ---- Standard CRC-32 for ZIP ----
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(str);
  }

  function buildZip(files) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encodeUtf8(file.name);
      const dataBytes = typeof file.content === 'string' ? encodeUtf8(file.content) : file.content;
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local File Header (30 bytes + name)
      const localHdr = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHdr.buffer);
      lv.setUint32(0, 0x04034b50, true); // signature
      lv.setUint16(4, 20, true);         // version needed
      lv.setUint16(6, 0x0800, true);     // UTF-8 flag
      lv.setUint16(8, 0, true);          // method: STORE
      lv.setUint16(10, 0, true);         // time
      lv.setUint16(12, 0x5421, true);    // date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHdr.set(nameBytes, 30);

      localParts.push(localHdr, dataBytes);

      // Central Directory Header (46 bytes + name)
      const cdHdr = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cdHdr.buffer);
      cv.setUint32(0, 0x02014b50, true); // signature
      cv.setUint16(4, 20, true);         // version made by
      cv.setUint16(6, 20, true);         // version needed
      cv.setUint16(8, 0x0800, true);     // UTF-8 flag
      cv.setUint16(10, 0, true);         // method: STORE
      cv.setUint16(12, 0, true);         // time
      cv.setUint16(14, 0x5421, true);    // date
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdHdr.set(nameBytes, 46);

      centralParts.push(cdHdr);
      offset += localHdr.length + dataBytes.length;
    }

    const cdSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + cdSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) {
      out.set(p, pos);
      pos += p.length;
    }
    for (const p of centralParts) {
      out.set(p, pos);
      pos += p.length;
    }
    out.set(eocd, pos);
    return out;
  }

  function xmlEsc(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function colLetter(idx) {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function inlineStrCell(ref, text, styleIdx) {
    return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${xmlEsc(text)}</t></is></c>`;
  }

  function numCell(ref, num, styleIdx) {
    return `<c r="${ref}" s="${styleIdx}"><v>${num}</v></c>`;
  }

  function buildXlsxBytes(complaints, { scope = 'today', kuwaitNow } = {}) {
    const sheetName = scope === 'today' ? 'شكاوى اليوم' : 'سجل الشكاوى';
    const kw = kuwaitNow || { day: '', date: '', time: '', dateIso: '' };
    const scopeLabel =
      scope === 'today' ? `شكاوى نوبة اليوم (${kw.date})` : 'جميع الشكاوى المسجلة';

    const headers = [
      { title: 'م', width: 6 },
      { title: 'رقم الشكوى', width: 16 },
      { title: 'الرقم الآلي للعنوان', width: 18 },
      { title: 'اليوم', width: 12 },
      { title: 'التاريخ', width: 14 },
      { title: 'الساعة', width: 13 },
      { title: 'المنطقة', width: 20 },
      { title: 'القطعة', width: 10 },
      { title: 'الشارع', width: 16 },
      { title: 'الجادة', width: 10 },
      { title: 'منزل / قسيمة', width: 22 },
      { title: 'رقم الهاتف', width: 15 },
      { title: 'مأمور البدالة', width: 18 },
      { title: 'النوبة', width: 10 },
      { title: 'المحافظة', width: 18 },
      { title: 'العنوان الكامل (كويت فايندر)', width: 42 },
      { title: 'رابط الموقع', width: 34 }
    ];

    const lastCol = colLetter(headers.length - 1); // Q

    const colsXml = headers
      .map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${h.width}" customWidth="1"/>`)
      .join('');

    const rowsXml = [];

    // Row 1: Title Banner
    const titleText = 'وزارة الكهرباء والماء والطاقة المتجددة — مركز طوارئ مياه الدوحة — سجل الشكاوى';
    let r1Cells = inlineStrCell('A1', titleText, 1);
    for (let c = 1; c < headers.length; c++) {
      r1Cells += `<c r="${colLetter(c)}1" s="1"/>`;
    }
    rowsXml.push(`<row r="1" ht="30" customHeight="1">${r1Cells}</row>`);

    // Row 2: Subtitle
    const subText = `${scopeLabel}   |   تاريخ التصدير (توقيت الكويت): ${kw.day} ${kw.date} - ${kw.time}   |   إجمالي الشكاوى: ${complaints.length}`;
    let r2Cells = inlineStrCell('A2', subText, 2);
    for (let c = 1; c < headers.length; c++) {
      r2Cells += `<c r="${colLetter(c)}2" s="2"/>`;
    }
    rowsXml.push(`<row r="2" ht="22" customHeight="1">${r2Cells}</row>`);

    // Row 3: Column Headers
    const r3Cells = headers
      .map((h, i) => inlineStrCell(`${colLetter(i)}3`, h.title, 3))
      .join('');
    rowsXml.push(`<row r="3" ht="26" customHeight="1">${r3Cells}</row>`);

    // Data Rows (Row 4+)
    complaints.forEach((item, idx) => {
      const rNum = idx + 4;
      const isAlt = idx % 2 === 1;
      const centerStyle = isAlt ? 5 : 4;
      const rightStyle = isAlt ? 7 : 6;

      const values = [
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
      ];

      const cells = values
        .map((v, colIdx) => {
          const ref = `${colLetter(colIdx)}${rNum}`;
          if (colIdx === 0) return numCell(ref, v, centerStyle);
          const style = colIdx >= 15 ? rightStyle : centerStyle;
          return inlineStrCell(ref, v, style);
        })
        .join('');

      rowsXml.push(`<row r="${rNum}" ht="22" customHeight="1">${cells}</row>`);
    });

    const sheetXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetViews>` +
      `<sheetView rightToLeft="1" tabSelected="1" workbookViewId="0">` +
      `<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>` +
      `</sheetView>` +
      `</sheetViews>` +
      `<sheetFormatPr defaultRowHeight="20"/>` +
      `<cols>${colsXml}</cols>` +
      `<sheetData>${rowsXml.join('')}</sheetData>` +
      `<autoFilter ref="A3:${lastCol}3"/>` +
      `<mergeCells count="2">` +
      `<mergeCell ref="A1:${lastCol}1"/>` +
      `<mergeCell ref="A2:${lastCol}2"/>` +
      `</mergeCells>` +
      `</worksheet>`;

    const stylesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="4">` +
      `<font><sz val="10"/><color rgb="FF0F172A"/><name val="Arial"/></font>` +
      `<font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>` +
      `<font><b/><sz val="10"/><color rgb="FF1E293B"/><name val="Arial"/></font>` +
      `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>` +
      `</fonts>` +
      `<fills count="6">` +
      `<fill><patternFill patternType="none"/></fill>` +
      `<fill><patternFill patternType="gray125"/></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FF0F3D5E"/><bgColor indexed="64"/></patternFill></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FFE2EEF7"/><bgColor indexed="64"/></patternFill></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FF1D5B8A"/><bgColor indexed="64"/></patternFill></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>` +
      `</fills>` +
      `<borders count="3">` +
      `<border><left/><right/><top/><bottom/><diagonal/></border>` +
      `<border>` +
      `<left style="thin"><color rgb="FFCBD5E1"/></left>` +
      `<right style="thin"><color rgb="FFCBD5E1"/></right>` +
      `<top style="thin"><color rgb="FFCBD5E1"/></top>` +
      `<bottom style="medium"><color rgb="FF0F3D5E"/></bottom>` +
      `</border>` +
      `<border>` +
      `<left style="thin"><color rgb="FFE2E8F0"/></left>` +
      `<right style="thin"><color rgb="FFE2E8F0"/></right>` +
      `<top style="thin"><color rgb="FFE2E8F0"/></top>` +
      `<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>` +
      `</border>` +
      `</borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="8">` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>` +
      `<xf numFmtId="0" fontId="0" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>` +
      `</cellXfs>` +
      `</styleSheet>`;

    const workbookXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets><sheet name="${xmlEsc(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
      `</workbook>`;

    const workbookRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`;

    const rootRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`;

    const contentTypesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`;

    return buildZip([
      { name: '[Content_Types].xml', content: contentTypesXml },
      { name: '_rels/.rels', content: rootRelsXml },
      { name: 'xl/workbook.xml', content: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
      { name: 'xl/styles.xml', content: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', content: sheetXml }
    ]);
  }

  function downloadComplaintsXlsx(complaints, { scope = 'today', kuwaitNow } = {}) {
    const bytes = buildXlsxBytes(complaints, { scope, kuwaitNow });
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const dateIso = (kuwaitNow && kuwaitNow.dateIso) || new Date().toISOString().slice(0, 10);
    const filename =
      scope === 'today'
        ? `سجل_شكاوى_النوبة_${dateIso}.xlsx`
        : `سجل_الشكاوى_الكامل_${dateIso}.xlsx`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const exported = { buildXlsxBytes, downloadComplaintsXlsx };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.LocalExcel = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
