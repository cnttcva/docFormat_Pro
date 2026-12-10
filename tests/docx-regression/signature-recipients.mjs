// Run from the project root with Node and Playwright Chromium. An optional directory receives the evidence DOCXs.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import JSZip from 'jszip';
import { chromium } from 'playwright';

const outputDir = process.argv[2];
const sourceRoot = resolve(process.env.DOCFORMAT_TEST_ROOT || '.');
const org = {
  governingBody: 'UBND XÃ EA KAR', orgName: 'TRƯỜNG THCS NGUYỄN BỈNH KHIÊM',
  partyUpper: 'ĐẢNG BỘ XÃ EA KAR', partyCell: 'CHI BỘ TRƯỜNG THCS NGUYỄN BỈNH KHIÊM',
  location: 'Ea Kar', departmentName: 'BỘ PHẬN Y TẾ',
};
const department = {
  headerType: 'DEPARTMENT', docSymbol: 'KH', departmentName: org.departmentName,
  documentDate: '2026-10-01', orgInfo: org, signerName: 'Nguyễn Thị Ngọc Ánh',
  signerTitle: 'NHÂN VIÊN', approverName: 'Lại Cao Đằng', approverTitle: 'HIỆU TRƯỞNG',
  additionalReceivers: ['Test 1'], archiveReceiver: 'Lưu: YTHĐ', keepOriginalReceivers: false,
};
const school = { ...department, headerType: 'SCHOOL', signerTitle: 'HIỆU TRƯỞNG', approverName: '', approverTitle: '' };
const party = {
  ...school, headerType: 'PARTY', docTypeKey: 'PARTY_KE_HOACH', signerTitle: 'BÍ THƯ',
  partyOrganizationKind: 'PARTY_CELL', docSuffix: 'CB', archiveReceiver: 'Lưu: HSTCM',
};
const cases = [
  { id: 'dual', options: department, archive: 'YTHĐ', save: true },
  { id: 'team', options: { ...department, signerTitle: 'TỔ TRƯỞNG', archiveReceiver: 'Lưu: VT' }, archive: 'VT' },
  { id: 'single', options: { ...school, signerName: 'ĐẶNG Bảo Châu', archiveReceiver: 'Lưu: VT.' }, archive: 'VT', save: true },
  { id: 'multiline', options: { ...department, approverTitle: 'PHÓ HIỆU TRƯỞNG', signerTitle: 'KT. TỔ TRƯỞNG\nPHÓ TỔ TRƯỞNG', archiveReceiver: 'Lưu: VT, HSTCM' }, archive: 'VT, HSTCM', save: true },
  { id: 'party-cell', options: party, archive: 'HSTCM', authority: 'T/M CHI BỘ', save: true },
  { id: 'party-vt', options: { ...party, archiveReceiver: 'Lưu: VT' }, archive: 'VT', authority: 'T/M CHI BỘ' },
  { id: 'party-combined', options: { ...party, signerTitle: 'T/M. CHI BỘ PHÓ BÍ THƯ' }, archive: 'HSTCM', titleLines: ['T/M. CHI BỘ', 'PHÓ BÍ THƯ'] },
  { id: 'party-committee', options: { ...party, partyOrganizationKind: 'SCHOOL_PARTY_COMMITTEE', docSuffix: 'ĐU', archiveReceiver: 'Lưu: VPĐU' }, archive: 'VPĐU', authority: 'T/M ĐẢNG ỦY', save: true },
  { id: 'prefix', options: { ...department, signerTitle: 'T/M. BAN ĐẠI DIỆN', archiveReceiver: 'Lưu: vT, HsCb...' }, archive: 'vT, HsCb' },
  { id: 'delegation', options: { ...school, signerTitle: 'TL. HIỆU TRƯỞNG', archiveReceiver: 'Lưu: tPt' }, archive: 'tPt' },
  { id: 'authorization', options: { ...school, signerTitle: 'TUQ. HIỆU TRƯỞNG', archiveReceiver: 'Lưu: BT, bt' }, archive: 'BT, bt' },
  { id: 'school-decision', options: { ...school, docSymbol: 'QĐ', isDecision: true, signerName: 'ĐẶNG Bảo Châu', signerTitle: 'TL. HIỆU TRƯỞNG', archiveReceiver: 'Lưu: TổYT' }, archive: 'TổYT' },
  { id: 'party-decision', options: { ...party, docSymbol: 'QĐ', docTypeKey: 'PARTY_QUYET_DINH', isDecision: true, signerName: 'Hà THỊ An', archiveReceiver: 'Lưu: vT' }, archive: 'vT', authority: 'T/M CHI BỘ' },
  { id: 'minutes', options: { ...school, docSymbol: 'BB', isMinutes: true, minutesRecipientMode: 'ARCHIVE_ONLY', additionalReceivers: [], secretaryName: 'Lê HỒNG Hà', presiderName: 'Đoàn Minh Thư', archiveReceiver: 'Lưu: VT' }, archive: 'VT', save: true },
];

const bodySentences = [
  'Nhân viên y tế trường học chịu trách nhiệm tham mưu, triển khai, theo dõi và ghi chép kết quả thực hiện các hoạt động theo kế hoạch. Các bộ phận liên quan phối hợp thực hiện nhiệm vụ được phân công. Khi phát hiện trường hợp nghi mắc bệnh truyền nhiễm hoặc nguy cơ ảnh hưởng đến sức khỏe học sinh, cần báo cáo Ban giám hiệu và phối hợp với cơ sở y tế để xử lý theo hướng dẫn chuyên môn.',
  'Cuối tháng, nhân viên y tế tổng hợp kết quả, báo cáo Ban giám hiệu và đề xuất nhiệm vụ trọng tâm tháng 10.',
];
const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg = 'http://schemas.openxmlformats.org/package/2006';
async function inputDocx(options) {
  const zip = new JSZip();
  const paragraphs = options.isDecision ? [
    'QUYẾT ĐỊNH', 'Về việc tổ chức công tác y tế trường học',
    'Căn cứ kế hoạch công tác năm học;', 'QUYẾT ĐỊNH:',
    'Điều 1. Tổ chức thực hiện công tác y tế tại trường học.',
    'Điều 2. Quyết định này có hiệu lực kể từ ngày ký./.',
  ] : [
    options.isMinutes ? 'BIÊN BẢN' : 'KẾ HOẠCH', 'Công tác y tế trường học tháng 10',
    'I. NỘI DUNG THỰC HIỆN', ...bodySentences, 'Nơi nhận:', '- Địa chỉ từ bản gốc;', '- Lưu: OLD.',
  ];
  zip.file('[Content_Types].xml', `<Types xmlns="${pkg}/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  </Types>`);
  zip.file('_rels/.rels', `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/styles.xml', `<w:styles xmlns:w="${word}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`);
  zip.file('word/_rels/document.xml.rels', `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rIdStyles" Type="${office}/styles" Target="styles.xml"/></Relationships>`);
  zip.file('word/document.xml', `<w:document xmlns:w="${word}" xmlns:r="${office}"><w:body>
    ${paragraphs.map(t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`).join('')}
    <w:sectPr/></w:body></w:document>`);
  return zip.generateAsync({ type: 'base64' });
}

const bundle = await build({
  stdin: { resolveDir: sourceRoot, contents: `
    export { processDocx } from './src/services/docxService';
    export { runStrictDocumentValidator } from './src/services/docx/strict/strictDocumentValidator';
    export { formatDeclaredReceiverLines } from './src/services/docx/docxReceiverProcessor';
    export { DEFAULT_OPTIONS } from './src/services/docUtils';
    export { SettingsPanel } from './src/components/SettingsPanel';
    export { createElement } from 'react';
    export { createRoot } from 'react-dom/client';
  ` },
  write: false, bundle: true, platform: 'browser', format: 'iife', globalName: 'app',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch({
  channel: process.env.DOCFORMAT_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  headless: true,
});

async function processCase(page, sample) {
  const source = await inputDocx(sample.options);
  const output = await page.evaluate(async ({ source, options }) => {
    const bytes = Uint8Array.from(atob(source), c => c.charCodeAt(0));
    const file = new File([bytes], 'source.docx');
    const result = await app.processDocx(file, { ...app.DEFAULT_OPTIONS, ...options }, []);
    if (!result.success) throw new Error(result.logs.join('\n'));
    const data = await result.blob.arrayBuffer();
    const base64 = await new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(new Blob([data]));
    });
    return { base64, logs: result.logs, fileName: result.fileName };
  }, { source, options: sample.options });
  assert.equal(output.fileName, 'formatted_source.docx');
  for (const gate of ['PRECHECK', 'DOCUMENT', 'PACKAGE']) {
    assert.ok(output.logs.includes(`[STRICT_FORMAT] ${gate}=PASS`), gate);
  }
  const bytes = Buffer.from(output.base64, 'base64');
  if (outputDir && sample.save) {
    await mkdir(outputDir, { recursive: true });
    await writeFile(resolve(outputDir, sample.id + '.docx'), bytes);
  }
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const xml = await zip.file('word/document.xml').async('string');
  if (sample.id === 'dual') {
    const rejected = await page.evaluate(({ xml, options, word }) => {
      return [
        ['NHÂN VIÊN', 'Nhân viên;', 'SF-SIG-002'],
        ['Nguyễn Thị Ngọc Ánh', 'Nguyễn thị ngọc ánh;', 'SF-SIG-001'],
        ['- Lưu: YTHĐ.', '- Lưu: ythđ.', 'SF-REC-001'],
      ].map(([original, corrupted, code]) => {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const node = Array.from(doc.getElementsByTagNameNS(word, 't')).find(t => t.textContent === original);
        if (!node) return false;
        node.textContent = corrupted;
        const logs = [];
        try { app.runStrictDocumentValidator(doc, { ...app.DEFAULT_OPTIONS, ...options }, logs); }
        catch { return logs.some(line => line.includes('[BLOCKER][' + code + ']')); }
        return false;
      });
    }, { xml, options: sample.options, word });
    assert.deepEqual(rejected, [true, true, true], 'Strict rejects the three H2 text defects');
  }
  return page.evaluate(({ xml, word }) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('Invalid word/document.xml');
    const nodes = (root, tag) => Array.from(root.getElementsByTagNameNS(word, tag));
    const children = (root, name) => Array.from(root.children).filter(el => el.localName === name);
    const attr = (e, name) => e?.getAttributeNS(word, name);
    const text = (p) => nodes(p, 't').map(t => t.textContent).join('');
    const body = nodes(doc, 'body')[0];
    const table = children(body, 'tbl').find(tbl => nodes(tbl, 'p').some(p => /^Nơi nhận:?$/iu.test(text(p))));
    if (!table) throw new Error('Missing signature and recipient table');
    return {
      body: children(body, 'p').map(text),
      rows: children(table, 'tr').map(row => children(row, 'tc').map(cell =>
        children(cell, 'p').map(p => ({
          text: text(p), align: attr(nodes(p, 'jc')[0], 'val'),
          bold: nodes(p, 'r').filter(r => text(r)).every(r => {
            const bold = nodes(r, 'b')[0];
            return !!bold && !['false', '0', 'off'].includes(attr(bold, 'val'));
          }),
        }))
      )),
    };
  }, { xml, word });
}

function verify(sample, { body, rows }) {
  const { options } = sample;
  assert.ok(body.some(p => options.isDecision ? /Điều 1/iu.test(p) : p.includes('trường học chịu trách nhiệm')), 'body text');
  const paras = rows.flat(2);
  const recipient = paras.filter(p => /^-\s*Lưu\b/iu.test(p.text));
  assert.deepEqual(recipient.map(p => p.text), ['- Lưu: ' + sample.archive + '.']);
  assert.ok(![...body, ...paras.map(p => p.text)].some(text => /OLD|Địa chỉ từ bản gốc/iu.test(text)), 'stale source recipient');
  if (!options.isMinutes) assert.ok(paras.some(p => p.text === '- Test 1;'), 'recipient punctuation');
  const strongCentered = (cell, expected) => {
    const matches = cell.filter(p => p.text === expected);
    assert.equal(matches.length, 1, `${expected} in ${JSON.stringify(cell.map(p => p.text))}`);
    assert.ok(matches[0].bold, expected + ' bold');
    assert.equal(matches[0].align, 'center', expected);
  };
  if (options.headerType === 'DEPARTMENT' || options.isMinutes) {
    const [leftTitle, rightTitle] = options.isMinutes ? ['THƯ KÝ', 'CHỦ TỌA'] : ['DUYỆT CỦA HIỆU TRƯỞNG', options.signerTitle];
    const [leftName, rightName] = options.isMinutes ? [options.secretaryName, options.presiderName] : [options.approverName, options.signerName];
    strongCentered(rows[0][0], leftTitle);
    for (const line of rightTitle.split('\n')) strongCentered(rows[0][1], line);
    if (options.approverTitle === 'PHÓ HIỆU TRƯỞNG') {
      strongCentered(rows[0][0], 'KT. HIỆU TRƯỞNG');
      strongCentered(rows[0][0], 'PHÓ HIỆU TRƯỞNG');
    }
    const nameRow = rows.find(row => row[0]?.some(p => p.text === leftName));
    assert.ok(nameRow && nameRow !== rows[0], 'separate shared row for printed names');
    strongCentered(nameRow[0], leftName);
    strongCentered(nameRow[1], rightName);
    assert.ok(rows.indexOf(nameRow) < rows.findIndex(row => row[0].some(p => /^Nơi nhận/iu.test(p.text))), 'recipient block after names');
  } else {
    assert.equal(rows.length, 1, 'single signer beside recipients');
    for (const line of sample.titleLines || [options.signerTitle]) strongCentered(rows[0][1], line);
    strongCentered(rows[0][1], options.signerName);
    if (sample.authority) strongCentered(rows[0][1], sample.authority);
    assert.ok(rows[0][0].some(p => p.text === recipient[0].text));
  }
}

try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const withoutArchive = await page.evaluate(
    options => app.formatDeclaredReceiverLines({ ...options, archiveReceiver: '' }), department
  );
  assert.deepEqual(withoutArchive, ['- Test 1;'], 'missing archive is never invented');
  const problems = [];
  for (const sample of cases) {
    try {
      verify(sample, await processCase(page, sample));
      console.log('PASS', sample.id);
    } catch (error) {
      problems.push(sample.id + ': ' + error.message);
      console.error('FAIL', sample.id, error.message);
    }
  }
  await page.evaluate(options => {
    app.createRoot(document.body.appendChild(document.createElement('div'))).render(
      app.createElement(app.SettingsPanel, {
        options: { ...app.DEFAULT_OPTIONS, ...options }, orgInfo: options.orgInfo,
        suggestions: [], setOptions() {}, dropdownRef: { current: null },
      })
    );
  }, department);
  await page.getByText(/^Thông tin người ký$/iu).waitFor({ timeout: 5000 });
  await page.getByText(/^Chức danh người ký$/iu).waitFor({ timeout: 5000 });
  assert.equal(await page.getByPlaceholder('TỔ TRƯỞNG', { exact: true }).inputValue(), 'NHÂN VIÊN');
  console.log('PASS department settings labels');
  assert.deepEqual(problems, [], 'DOCX regressions');
} finally {
  await browser.close();
}
