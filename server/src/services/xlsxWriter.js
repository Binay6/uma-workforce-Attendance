/** Minimal native XLSX export: one worksheet, typed values, header formatting and filters.
 * Uses only Node's built-in ZIP compression, avoiding a new npm dependency.
 * Strings are inline text cells, never formulas, including values beginning with = or +.
 */
import { deflateRawSync } from 'node:zlib';

const xml = value => String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[c]);
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
const types = 'http://schemas.openxmlformats.org/package/2006/content-types';
const crcTable = Uint32Array.from({length:256}, (_, i) => {
  let c = i;
  for (let j=0;j<8;j++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const b of buffer) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** Standard ZIP local records, central directory, and end marker; no Zip64 needed for bounded reports. */
function zip(entries) {
  const local = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [path, content] of entries) {
    const name = Buffer.from(path), raw = Buffer.from(content), data = deflateRawSync(raw), crc = crc32(raw);
    const h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50,0); h.writeUInt16LE(20,4); h.writeUInt16LE(8,8);
    h.writeUInt16LE(33,12); h.writeUInt32LE(crc,14); h.writeUInt32LE(data.length,18);
    h.writeUInt32LE(raw.length,22); h.writeUInt16LE(name.length,26);
    d.writeUInt32LE(0x02014b50,0); d.writeUInt16LE(20,4); d.writeUInt16LE(20,6);
    d.writeUInt16LE(8,10); d.writeUInt16LE(33,14); d.writeUInt32LE(crc,16);
    d.writeUInt32LE(data.length,20); d.writeUInt32LE(raw.length,24); d.writeUInt16LE(name.length,28); d.writeUInt32LE(offset,42);
    local.push(h,name,data); directory.push(d,name);
    offset += h.length+name.length+data.length; directorySize += d.length+name.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0); end.writeUInt16LE(entries.length,8); end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(directorySize,12); end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,...directory,end]);
}
function column(i) {
  let name = '';
  for (let n=i+1;n>0;n=Math.floor((n-1)/26)) name = String.fromCharCode(65+(n-1)%26)+name;
  return name;
}
const styles = declaration + `<styleSheet xmlns="${spreadsheet}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF23435B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
export function workbook(headers, rows, sheetName='Attendance') {
  if (!headers.length || headers.length>100 || rows.length>50000) throw Error('Workbook size limit exceeded.');
  const all = [headers,...rows];
  const end = `${column(headers.length-1)}${all.length}`;
  const widths = headers.map((h,i) => `<col min="${i+1}" max="${i+1}" width="${Math.min(35,Math.max(14,String(h).length+4))}" customWidth="1"/>`).join('');
  const cells = all.map((row,index) => `<row r="${index+1}">${headers.map((_,i) => {
    const value = row[i], ref = `${column(i)}${index+1}`, style = index===0 ? ' s="1"' : '';
    if (typeof value==='number' && Number.isFinite(value)) return `<c r="${ref}"${style}><v>${value}</v></c>`;
    if (value===null || value===undefined || value==='') return `<c r="${ref}"${style}/>`;
    return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const sheet = declaration + `<worksheet xmlns="${spreadsheet}"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths}</cols><sheetData>${cells}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`;
  return zip([
    ['[Content_Types].xml',declaration+`<Types xmlns="${types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels',declaration+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',declaration+`<workbook xmlns="${spreadsheet}" xmlns:r="${rel}"><sheets><sheet name="${xml(sheetName.slice(0,31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',declaration+`<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml',styles], ['xl/worksheets/sheet1.xml',sheet],
  ]);
}
