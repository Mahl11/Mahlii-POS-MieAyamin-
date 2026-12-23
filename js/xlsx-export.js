/* ==========================================================================
   Mie Ayam Bojoloro POS - Offline Native Excel (.xlsx) Builder
   Zero external dependencies / CDN: Pure-JS OOXML + Stored ZIP + CRC32
   Opens natively in Microsoft Excel, Google Sheets, & LibreOffice Calc
   without Indonesian locale CSV comma separator issues.
   ========================================================================== */

(function (global) {
  "use strict";

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function utf8Bytes(str) {
    const s = String(str ?? "");
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let code = s.charCodeAt(i);
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        const next = s.charCodeAt(++i);
        code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
        out.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      } else {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function escXml(val) {
    return String(val ?? "")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetters(colIdx0) {
    let n = colIdx0 + 1;
    let s = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function safeSheetName(name, index) {
    const clean = String(name || `Sheet${index + 1}`)
      .replace(/[\\/?*\[\]:]/g, " ")
      .trim()
      .slice(0, 31);
    return clean || `Sheet${index + 1}`;
  }

  function buildStylesXml() {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;Rp &quot;#,##0"/></numFmts>' +
      '<fonts count="4">' +
      '<font><sz val="11"/><color rgb="FF1F2937"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFF8E7"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF2C1608"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="14"/><color rgb="FF2C1608"/><name val="Calibri"/></font>' +
      "</fonts>" +
      '<fills count="4">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FF2C1608"/></patternFill></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF3D1"/></patternFill></fill>' +
      "</fills>" +
      '<borders count="2">' +
      "<border><left/><right/><top/><bottom/><diagonal/></border>" +
      '<border>' +
      '<left style="thin"><color rgb="FFD8CFC2"/></left>' +
      '<right style="thin"><color rgb="FFD8CFC2"/></right>' +
      '<top style="thin"><color rgb="FFD8CFC2"/></top>' +
      '<bottom style="thin"><color rgb="FFD8CFC2"/></bottom>' +
      "<diagonal/>" +
      "</border>" +
      "</borders>" +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="8">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>' +
      '<xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      "</cellXfs>" +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>"
    );
  }

  function buildWorksheetXml(sheet) {
    const colWidths = Array.isArray(sheet.colWidths) ? sheet.colWidths : [];
    const colsXml = colWidths.length
      ? "<cols>" +
        colWidths
          .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${Math.max(8, Number(w) || 14)}" customWidth="1"/>`)
          .join("") +
        "</cols>"
      : "";

    const rows = Array.isArray(sheet.rows) ? sheet.rows : [];
    const rowsXml = rows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        const cells = Array.isArray(row) ? row : [];
        const cellsXml = cells
          .map((cell, cIdx) => {
            if (cell === null || cell === undefined) return "";
            const ref = `${colLetters(cIdx)}${rowNum}`;
            let val = cell;
            let styleId = 2;
            let isNum = typeof cell === "number" && Number.isFinite(cell);

            if (typeof cell === "object" && !Array.isArray(cell)) {
              val = cell.v !== undefined ? cell.v : cell.value;
              if (cell.s !== undefined) styleId = cell.s;
              else if (cell.style === "title") styleId = 7;
              else if (cell.style === "header") styleId = 1;
              else if (cell.style === "currency") styleId = 3;
              else if (cell.style === "int") styleId = 4;
              else if (cell.style === "totalCurrency") styleId = 5;
              else if (cell.style === "totalText") styleId = 6;
              else if (cell.style === "plain") styleId = 0;

              isNum = cell.t === "n" || (typeof val === "number" && Number.isFinite(val));
            }

            if (isNum) {
              return `<c r="${ref}" s="${styleId}" t="n"><v>${val}</v></c>`;
            }
            return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escXml(val)}</t></is></c>`;
          })
          .join("");
        return `<row r="${rowNum}">${cellsXml}</row>`;
      })
      .join("");

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      colsXml +
      `<sheetData>${rowsXml}</sheetData>` +
      "</worksheet>"
    );
  }

  function createZipUint8(entries) {
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = utf8Bytes(entry.name);
      const dataBytes = typeof entry.data === "string" ? utf8Bytes(entry.data) : entry.data;
      const sum = crc32(dataBytes);
      const len = dataBytes.length;

      // Local File Header (30 bytes + name + data)
      const lfh = new Uint8Array(30 + nameBytes.length);
      const ldv = new DataView(lfh.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true);
      ldv.setUint16(6, 0x0800, true); // UTF-8 flag
      ldv.setUint16(8, 0, true); // STORE (no compression)
      ldv.setUint16(10, dosTime, true);
      ldv.setUint16(12, dosDate, true);
      ldv.setUint32(14, sum, true);
      ldv.setUint32(18, len, true);
      ldv.setUint32(22, len, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);

      localParts.push(lfh, dataBytes);

      // Central Directory Header (46 bytes + name)
      const cdh = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(cdh.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, dosTime, true);
      cdv.setUint16(14, dosDate, true);
      cdv.setUint32(16, sum, true);
      cdv.setUint32(20, len, true);
      cdv.setUint32(24, len, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      cdh.set(nameBytes, 46);

      centralParts.push(cdh);
      offset += lfh.length + len;
    });

    const cdSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, entries.length, true);
    edv.setUint16(10, entries.length, true);
    edv.setUint32(12, cdSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    const totalLen = offset + cdSize + eocd.length;
    const result = new Uint8Array(totalLen);
    let ptr = 0;
    localParts.forEach((p) => {
      result.set(p, ptr);
      ptr += p.length;
    });
    centralParts.forEach((p) => {
      result.set(p, ptr);
      ptr += p.length;
    });
    result.set(eocd, ptr);
    return result;
  }

  function buildWorkbookXlsx(sheets) {
    const cleanSheets = (sheets || []).map((sh, i) => ({
      name: safeSheetName(sh.name, i),
      colWidths: sh.colWidths || [],
      rows: sh.rows || [],
    }));

    if (cleanSheets.length === 0) {
      cleanSheets.push({ name: "Sheet1", colWidths: [20], rows: [[""]] });
    }

    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      cleanSheets
        .map(
          (_, idx) =>
            `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join("") +
      "</Types>";

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>";

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      "<sheets>" +
      cleanSheets
        .map((sh, idx) => `<sheet name="${escXml(sh.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`)
        .join("") +
      "</sheets></workbook>";

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      cleanSheets
        .map(
          (_, idx) =>
            `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
        )
        .join("") +
      `<Relationship Id="rId${cleanSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      "</Relationships>";

    const zipEntries = [
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "xl/workbook.xml", data: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", data: workbookRelsXml },
      { name: "xl/styles.xml", data: buildStylesXml() },
    ];

    cleanSheets.forEach((sh, idx) => {
      zipEntries.push({
        name: `xl/worksheets/sheet${idx + 1}.xml`,
        data: buildWorksheetXml(sh),
      });
    });

    return createZipUint8(zipEntries);
  }

  function downloadWorkbookXlsx(filename, sheets) {
    const bytes = buildWorkbookXlsx(sheets);
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return bytes;
  }

  global.POSXlsx = {
    buildWorkbookXlsx,
    downloadWorkbookXlsx,
    crc32,
  };
})(typeof window !== "undefined" ? window : globalThis);
