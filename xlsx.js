/* Penulis .xlsx kecil tanpa pustaka luar. lembar: [{nama, baris: [[sel,...]], lebar: [n,...]}] */
function buatXlsx(lembar) {
  const enc = new TextEncoder();
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const kol = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const K = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const berkas = {
    '[Content_Types].xml': `${K}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${K}<Relationships xmlns="${P}relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${K}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${lembar.map((l, i) => `<sheet name="${esc(l.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${K}<Relationships xmlns="${P}relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${K}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0" xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  lembar.forEach((l, i) => {
    berkas[`xl/worksheets/sheet${i + 1}.xml`] = `${K}<worksheet xmlns="${M}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${l.lebar.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${l.baris.map((b, r) => `<row r="${r + 1}">${b.map((v, c) => {
      const a = `r="${kol(c)}${r + 1}"${r ? '' : ' s="1"'}`;
      return v === '' || v == null ? '' : typeof v === 'number' ? `<c ${a}><v>${v}</v></c>` : `<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('')}</row>`).join('')}</sheetData></worksheet>`;
  });

  const crc = b => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const bagian = [], pusat = []; let pos = 0, besarPusat = 0;
  const isi = Object.entries(berkas);
  for (const [nama, teks] of isi) {
    const n = enc.encode(nama), d = enc.encode(teks), umum = new DataView(new ArrayBuffer(26));
    // versi 20, nama UTF-8, tanpa kompresi, tanggal 1-1-2026
    umum.setUint16(0, 20, true); umum.setUint16(2, 0x800, true); umum.setUint16(8, 0x5c21, true);
    umum.setUint32(10, crc(d), true); umum.setUint32(14, d.length, true); umum.setUint32(18, d.length, true); umum.setUint16(22, n.length, true);
    const u = new Uint8Array(umum.buffer);
    bagian.push(new Uint8Array([0x50, 0x4b, 3, 4]), u, n, d);
    const ekor = new DataView(new ArrayBuffer(14)); ekor.setUint32(10, pos, true);
    pusat.push(new Uint8Array([0x50, 0x4b, 1, 2, 20, 0]), u, new Uint8Array(ekor.buffer), n);
    besarPusat += 6 + 26 + 14 + n.length;
    pos += 30 + n.length + d.length;
  }
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, isi.length, true); akhir.setUint16(10, isi.length, true);
  akhir.setUint32(12, besarPusat, true); akhir.setUint32(16, pos, true);
  return new Blob([...bagian, ...pusat, akhir.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
