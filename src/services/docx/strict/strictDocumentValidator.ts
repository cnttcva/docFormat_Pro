import { DocxOptions, HeaderType } from '../../../types';
import { StructureEvidence, validateDocumentStructure } from '../docxDocumentStructure';
import { getPartySignatureAuthorityLabelForKind, resolvePartyOrganizationKind } from '../../partyOrganizationService';
import { resolvePartyDocumentDefinition } from '../../compliance/legalCompliancePolicy';
import { cleanSignerName, cleanSignerTitle, partySignerTitleLines, SIGNATURE_TABLE_CAPTION } from '../../signerFormatting';
import { formatArchiveLine } from '../docxReceiverProcessor';
import {
  W_NS,
  getNodes,
  getXmlNodeLocalName,
  getXmlNodeText,
  getParagraphVisibleText,
  getDirectChildElements
} from '../docxXmlUtils';
import { cmToTwips } from '../docSection';

type StrictDocumentFinding = {
  code: string;
  message: string;
  expected?: string;
  actual?: string;
};

const REL_NS =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const getWordAttr = (
  element: Element | null | undefined,
  localName: string
): string => {
  if (!element) return '';
  return (
    element.getAttributeNS(W_NS, localName) ||
    element.getAttribute(`w:${localName}`) ||
    element.getAttribute(localName) ||
    ''
  );
};

const getRelId = (
  element: Element | null | undefined
): string => {
  if (!element) return '';
  return (
    element.getAttributeNS(REL_NS, 'id') ||
    element.getAttribute('r:id') ||
    element.getAttribute('id') ||
    ''
  );
};

const directByName = (
  parent: Element,
  localName: string
): Element[] =>
  getDirectChildElements(parent).filter(
    child => getXmlNodeLocalName(child) === localName
  );

const normalize = (value: unknown): string =>
  String(value ?? '')
    .normalize('NFC')
    .replace(/[‐‑‒–—―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleUpperCase('vi-VN');

const normalizeSymbol = (value: unknown): string =>
  normalize(value).replace(/\s+/g, '');

const TITLE_BY_SYMBOL: Record<string, string> = {
  NQ: 'NGHỊ QUYẾT', 'QĐ': 'QUYẾT ĐỊNH', QD: 'QUYẾT ĐỊNH',
  QC: 'QUY CHẾ', 'QYĐ': 'QUY ĐỊNH', TB: 'THÔNG BÁO', HD: 'HƯỚNG DẪN',
  CTR: 'CHƯƠNG TRÌNH', KH: 'KẾ HOẠCH', PA: 'PHƯƠNG ÁN', 'ĐA': 'ĐỀ ÁN',
  DA: 'DỰ ÁN', BC: 'BÁO CÁO', BB: 'BIÊN BẢN', TTR: 'TỜ TRÌNH',
  'HĐ': 'HỢP ĐỒNG', BTT: 'BẢN THỎA THUẬN', GUQ: 'GIẤY ỦY QUYỀN',
  GM: 'GIẤY MỜI', GGT: 'GIẤY GIỚI THIỆU', GNP: 'GIẤY NGHỈ PHÉP',
  CV: 'CÔNG VĂN', CT: 'CHỈ THỊ', KL: 'KẾT LUẬN', TT: 'THÔNG TRI', QH: 'QUY HOẠCH'
};

const add = (
  findings: StrictDocumentFinding[],
  code: string,
  message: string,
  expected?: string,
  actual?: string
): void => {
  findings.push({ code, message, expected, actual });
};

const validateSections = (
  doc: Document,
  options: DocxOptions,
  findings: StrictDocumentFinding[]
): void => {
  const sections = getNodes(doc, 'sectPr');
  if (sections.length === 0) {
    add(findings, 'SF-PAGE-001', 'Tài liệu không có w:sectPr.');
    return;
  }

  const expectedMargins: Record<string, string> = {
    top: cmToTwips(options.margins.top),
    bottom: cmToTwips(options.margins.bottom),
    left: cmToTwips(options.margins.left),
    right: cmToTwips(options.margins.right),
    header: '567', footer: '708', gutter: '0'
  };

  sections.forEach((sectPr, index) => {
    const pgSz = directByName(sectPr, 'pgSz')[0];
    const pgMar = directByName(sectPr, 'pgMar')[0];

    if (!pgSz) {
      add(findings, 'SF-PAGE-001', `Section ${index + 1} thiếu w:pgSz.`);
    } else {
      const w = getWordAttr(pgSz, 'w');
      const h = getWordAttr(pgSz, 'h');
      const o = getWordAttr(pgSz, 'orient');
      const portrait = w === '11906' && h === '16838' && o === 'portrait';
      const landscape = w === '16838' && h === '11906' && o === 'landscape';
      if (!portrait && !landscape) {
        add(findings, 'SF-PAGE-001', `Section ${index + 1} không đúng A4.`,
          '11906x16838 portrait OR 16838x11906 landscape', `${w}x${h} ${o}`);
      }
    }

    if (!pgMar) {
      add(findings, 'SF-PAGE-002', `Section ${index + 1} thiếu w:pgMar.`);
    } else {
      Object.entries(expectedMargins).forEach(([key, expected]) => {
        const actual = getWordAttr(pgMar, key);
        if (actual !== expected) {
          add(findings,
            ['header','footer','gutter'].includes(key) ? 'SF-PAGE-003' : 'SF-PAGE-002',
            `Section ${index + 1} sai ${key}.`, expected, actual || '<missing>');
        }
      });
    }

    const refs = directByName(sectPr, 'headerReference');
    const validRefs = refs.filter(ref =>
      getWordAttr(ref, 'type') === 'default' && getRelId(ref) === 'rIdCustomHdr'
    );
    if (refs.length !== 1 || validRefs.length !== 1) {
      add(findings, 'SF-PAGE-005',
        `Section ${index + 1} phải có đúng một default headerReference rIdCustomHdr.`,
        '1', String(validRefs.length));
    }

    const titlePages = directByName(sectPr, 'titlePg');
    const expectedCount = index === 0 ? 1 : 0;
    if (titlePages.length !== expectedCount) {
      add(findings, 'SF-PAGE-004', `Section ${index + 1} sai titlePg.`,
        String(expectedCount), String(titlePages.length));
    }
  });
};

const validateHeader = (
  body: Element,
  options: DocxOptions,
  findings: StrictDocumentFinding[]
): void => {
  const blocks = getDirectChildElements(body).filter(
    block => getXmlNodeLocalName(block) !== 'sectPr'
  );
  const first = blocks[0];
  if (!first || getXmlNodeLocalName(first) !== 'tbl') {
    add(findings, 'SF-HDR-004', 'Khối đầu văn bản không phải bảng Header.');
    return;
  }

  const text = normalize(getXmlNodeText(first));
  const national = text.includes('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM');
  const motto = text.includes('ĐỘC LẬP - TỰ DO - HẠNH PHÚC');
  const party = text.includes('ĐẢNG CỘNG SẢN VIỆT NAM');
  const stateNumber = text.includes('SỐ:');
  // OOXML text extraction can concatenate the decorative '*' and 'Số' without whitespace.
  // The first block is already the generated header table, so requiring a leading word boundary
  // incorrectly rejects valid Party headers such as '*Số ...-KH/ĐU'.
  const partyNumber = /SỐ\s+[^:]/.test(text) && !stateNumber;

  if (options.headerType === HeaderType.SCHOOL &&
      (!national || !motto || party || !stateNumber)) {
    add(findings, 'SF-HDR-001', 'Header SCHOOL sai marker thể thức.');
  }
  if (options.headerType === HeaderType.DEPARTMENT &&
      (!national || !motto || party || stateNumber || partyNumber)) {
    add(findings, 'SF-HDR-003', 'Header DEPARTMENT sai marker thể thức.');
  }
  if (options.headerType === HeaderType.PARTY) {
    const kind = resolvePartyOrganizationKind(
      options.partyOrganizationKind,
      options.orgInfo?.partyCell || ''
    );
    const expectedIssuer = kind === 'SCHOOL_PARTY_COMMITTEE'
      ? 'ĐẢNG ỦY'
      : 'CHI BỘ';

    if (!party || national || motto || !partyNumber || !text.includes(expectedIssuer)) {
      add(
        findings,
        'SF-HDR-002',
        'Header PARTY sai marker thể thức hoặc sai tổ chức Đảng ban hành.',
        `ĐẢNG CỘNG SẢN VIỆT NAM + ${expectedIssuer} + Số <số>-<ký hiệu>/<CB|ĐU>`,
        text
      );
    }
  }
  if (options.isCongVan === true && !text.includes('V/V')) {
    add(findings, 'SF-CV-001', 'Công văn thiếu dòng V/v trong Header.');
  }
};

const validateTitleSignatureAndReceiver = (
  body: Element,
  options: DocxOptions,
  findings: StrictDocumentFinding[]
): void => {
  const text = normalize(getXmlNodeText(body));
  const symbol = normalizeSymbol(options.docSymbol);
  const partyDefinition = options.headerType === HeaderType.PARTY
    ? resolvePartyDocumentDefinition(options)
    : undefined;
  const title = partyDefinition
    ? normalize(partyDefinition.name)
    : TITLE_BY_SYMBOL[symbol];

  if (options.isCongVan !== true && title && !text.includes(title)) {
    add(findings, 'SF-TITLE-001', 'Thiếu tên loại văn bản sau định dạng.', title, symbol);
  }
  // In ordinary templates the signature is last. A decision can have an annex
  // after its main signature. Read each column separately and keep paragraph boundaries.
  const tables = directByName(body, 'tbl');
  if (!options.isDecision) tables.reverse();
  const table = tables.find(table => getWordAttr(
    directByName(table, 'tblPr')[0]?.getElementsByTagNameNS(W_NS, 'tblCaption')[0], 'val'
  ) === SIGNATURE_TABLE_CAPTION);
  const signature = table && directByName(table, 'tr').map(row =>
    directByName(row, 'tc').map(cell => directByName(cell, 'p').map(getParagraphVisibleText))
  );
  const receivers = signature?.find(row => row[0]?.[0] === 'Nơi nhận:')?.[0];
  if (!receivers) {
    add(findings, 'SF-REC-001', 'Thiếu khối Nơi nhận sau định dạng.');
  } else if (options.archiveReceiver) {
    const expected = formatArchiveLine(options.archiveReceiver);
    if (expected && receivers[receivers.length - 1] !== expected) {
      add(findings, 'SF-REC-001', 'Dòng lưu khác dữ liệu khai báo.', expected, receivers[receivers.length - 1]);
    }
  }

  const requireLine = (lines: string[], expected: string, code: string, label: string) => {
    if (expected && !lines.includes(expected)) {
      add(findings, code, `Sai ${label} sau định dạng.`, expected, '<missing>');
    }
  };
  const signerLines = signature?.flatMap(row => row[1] || []).filter(Boolean) || [];
  const approverLines = signature?.filter(row => row[0] !== receivers).flatMap(row => row[0]) || [];
  if (options.isMinutes === true) {
    requireLine(signerLines, 'CHỦ TỌA', 'SF-SIG-001', 'chức danh Chủ tọa');
    requireLine(approverLines, 'THƯ KÝ', 'SF-SIG-001', 'chức danh Thư ký');
    requireLine(signerLines, cleanSignerName(options.presiderName), 'SF-SIG-001', 'họ tên Chủ tọa');
    requireLine(approverLines, cleanSignerName(options.secretaryName), 'SF-SIG-001', 'họ tên Thư ký');
  } else {
    requireLine(signerLines, cleanSignerName(options.signerName), 'SF-SIG-001', 'họ tên người ký');
    const title = cleanSignerTitle(options.signerTitle);
    const lines = options.headerType === HeaderType.PARTY
      ? partySignerTitleLines(getPartySignatureAuthorityLabelForKind(
          resolvePartyOrganizationKind(options.partyOrganizationKind, options.orgInfo?.partyCell || '')
        ), title)
      : title.split('\n');
    for (const line of lines) {
      requireLine(signerLines, line, 'SF-SIG-002', 'chức vụ người ký');
    }
  }

  if (options.headerType === HeaderType.DEPARTMENT && options.isMinutes !== true) {
    requireLine(approverLines, cleanSignerName(options.approverName), 'SF-SIG-001', 'họ tên người duyệt');
    const title = cleanSignerTitle(options.approverTitle);
    for (const line of title.split('\n')) {
      const expected = title === 'HIỆU TRƯỞNG' ? 'DUYỆT CỦA HIỆU TRƯỞNG' : line;
      requireLine(approverLines, expected, 'SF-SIG-002', 'chức vụ người duyệt');
    }
  }

  if (options.isDecision === true) {
    if (!text.includes('QUYẾT ĐỊNH')) {
      add(findings, 'SF-QD-001', 'Quyết định thiếu vùng QUYẾT ĐỊNH.');
    }
    if (!text.includes('ĐIỀU 1')) {
      add(findings, 'SF-QD-002', 'Quyết định thiếu Điều 1.');
    }
  }
};

const validateFonts = (
  doc: Document,
  options: DocxOptions,
  findings: StrictDocumentFinding[]
): void => {
  const expected = String(options.font.family || '').trim();
  if (!expected) return;
  let mismatch = 0;
  for (const run of getNodes(doc, 'r')) {
    if (!normalize(getXmlNodeText(run))) continue;
    const rPr = directByName(run, 'rPr')[0];
    const rFonts = rPr ? directByName(rPr, 'rFonts')[0] : undefined;
    const values = ['ascii','hAnsi','cs','eastAsia'].map(k => getWordAttr(rFonts, k));
    if (!rFonts || values.some(v => v !== expected)) mismatch++;
  }
  if (mismatch > 0) {
    add(findings, 'SF-BODY-001', 'Có run chưa được khóa đúng font.', '0', String(mismatch));
  }
};

const validateTableCells = (
  doc: Document,
  findings: StrictDocumentFinding[]
): void => {
  let invalid = 0;
  getNodes(doc, 'tc').forEach(cell => {
    const children = getDirectChildElements(cell);
    const last = children[children.length - 1];
    if (!last || getXmlNodeLocalName(last) !== 'p') invalid++;
  });
  if (invalid > 0) {
    add(findings, 'SF-TBL-003', 'Có ô bảng không kết thúc bằng paragraph.', '0', String(invalid));
  }
};

export const runStrictDocumentValidator = (
  doc: Document,
  options: DocxOptions,
  logs: string[],
  structure?: StructureEvidence
): void => {
  const findings: StrictDocumentFinding[] = [];
  const body = getNodes(doc, 'body')[0];

  if (!body) {
    add(findings, 'SF-PKG-001', 'word/document.xml không có w:body.');
  } else {
    validateSections(doc, options, findings);
    validateHeader(body, options, findings);
    validateTitleSignatureAndReceiver(body, options, findings);
    validateFonts(doc, options, findings);
    validateTableCells(doc, findings);
    if (structure) findings.push(...validateDocumentStructure(body, options, structure));
  }

  findings.forEach(f => {
    logs.push(
      `[STRICT_FORMAT][BLOCKER][${f.code}] ${f.message}` +
      (f.expected ? ` expected=${f.expected}` : '') +
      (f.actual ? ` actual=${f.actual}` : '')
    );
  });

  if (findings.length > 0) {
    logs.push(`[STRICT_FORMAT] DOCUMENT=FAIL BLOCKERS=${findings.length}`);
    throw new Error(`STRICT_FORMAT_DOCUMENT_FAILED (${findings.length} blocker(s))`);
  }

  logs.push('[STRICT_FORMAT] DOCUMENT=PASS');
};
