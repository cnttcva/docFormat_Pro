import { validateDecisionBodyEvidence } from './docxDecisionContentGuard';
import { SIGNATURE_TABLE_CAPTION } from '../signerFormatting';
import { DocxOptions, HeaderType } from '../../types';
import {
  applyPreservedParagraphLayout, createPortraitSectionBreakBeforePreservedAttachment,
  findPreservedAttachmentStartAfterMainDecision, isSingleTopBorderDecorationTableForAttachment
} from './schoolDocumentService';
import {
  W_NS, getNodes, getOrCreate, setAttr, forceBoldNode, forceParagraphBold,
  getParagraphVisibleText, insertBeforeSectPrOrAppendToBody
} from './docxXmlUtils';

const key = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
  .replace(/Đ/g, 'D').replace(/[^A-Z0-9]+/g, ' ').trim();
const orgKey = (s: string) => key(s).replace(/\bTRUNG HOC CO SO\b/g, 'THCS')
  .replace(/\bTRUNG HOC PHO THONG\b/g, 'THPT').replace(/\bTIEU HOC\b/g, 'TH')
  .replace(/\bUY BAN NHAN DAN\b/g, 'UBND').replace(/\bVA\b/g, ' ').replace(/\s+/g, ' ').trim();

const attr = (el: Element | undefined, name: string) => el?.getAttributeNS(W_NS, name);
const direct = (body: Element) => Array.from(body.children);
const text = (el: Element) => getParagraphVisibleText(el);
const legal = /^(?:CAN CU|XET|THEO DE NGHI|THUC HIEN|QUYET DINH|CHUONG|DIEU \d+)\b/;
const partyOffice = /^(?:BAN THUONG VU|BAN CHAP HANH|CAP UY|CHI UY|CHI BO|DANG UY|DANG BO)(?: |$)/;
const stateOffice = /^(?:(?:PHO )?(?:HIEU TRUONG|GIAM DOC|CHU TICH|BO TRUONG|CUC TRUONG|VIEN TRUONG|TONG GIAM DOC|TRUONG (?:PHONG|BAN)|THU TRUONG)|CHANH (?:VAN PHONG|THANH TRA|AN)|UY BAN NHAN DAN|UBND|HOI DONG)(?: |$)/;
const decisionSummary = /^(?:VE VIEC|V V|VE|BAN HANH|THANH LAP|PHE DUYET|BO NHIEM|DIEU DONG|CONG NHAN)\b/;
const authorityBoundary = /^(?:CAN THEO|THEO|TREN CO SO|QUYET NGHI|KHOAN|MUC|PHAN|NOI DUNG|NOI NHAN|LUU|PHU LUC|DANH SACH|CONG HOA XA HOI CHU NGHIA VIET NAM|DANG CONG SAN VIET NAM|DOC LAP TU DO HANH PHUC)\b/;
const bodyAction = /\b(?:YEU CAU|DE NGHI|TIEN HANH|TRIEN KHAI|TO CHUC THUC HIEN|CO TRACH NHIEM|CHIU TRACH NHIEM|CHIU THI HANH|GIAO NHIEM VU|THONG BAO|PHOI HOP|BAT DAU|BAN GIAO)\b/;
const institution = /^(?:(?:VA|THUOC) )?(?:TRUONG|NHA TRUONG|DAI HOC|TIEU HOC|TRUNG HOC|THCS|THPT|TRUNG TAM|HOC VIEN|VIEN|SO GIAO DUC|SO NOI VU|CONG TY|DON VI|PHAN HIEU|DIEM TRUONG)\b/;
const nameConnectors = /^(?:và|của|thuộc|tại|về|với|theo|vì|trực)$/iu;

const looksLikeName = (value: string) => {
  const words = value.match(/[\p{L}\p{N}]+/gu) || [];
  return words.length > 0 && words.length <= 16 && /\p{Lu}/u.test(value) &&
    words.every(word => /^\p{Lu}|^\p{N}/u.test(word) || nameConnectors.test(word));
};

export function isDecisionBodyBoundary(value: string): boolean {
  const label = key(value);
  return legal.test(label) || authorityBoundary.test(label) ||
    (!decisionSummary.test(label) && bodyAction.test(label)) ||
    /^(?:\d+[.)]|số\s*:)/iu.test(value);
}

// Called after the normal OOXML soft-break splitter, before summary/body formatting.
export function findDecisionAuthority(body: Element, options: DocxOptions): Element[] {
  if (!options.isDecision) return [];
  const blocks = direct(body);
  const start = blocks.findIndex(p => p.localName === 'p' && key(text(p)) === 'QUYET DINH');
  if (start < 0) return [];
  const party = options.headerType === HeaderType.PARTY;
  const office = party ? partyOffice : stateOffice;
  const names = [options.orgInfo?.orgName, options.orgInfo?.governingBody,
  ...(party ? [options.orgInfo?.partyCell, options.orgInfo?.partyOrganizationName,
  options.orgInfo?.partyUpper, options.partySuperiorName] : [])]
    .filter((v): v is string => !!v).map(orgKey).filter(Boolean);
  const isKnownName = (value: string) => {
    const name = orgKey(value);
    return name.length > 3 && names.some(known => known === name || known.startsWith(name + ' ') || known.endsWith(' ' + name));
  };
  const result: Element[] = [];
  let sawSummary = false;
  let summaryContinuationCount = 0;
  for (const paragraph of blocks.slice(start + 1)) {
    if (!result.length && isSingleTopBorderDecorationTableForAttachment(paragraph) &&
      getNodes(paragraph, 'tr').length === 1 && getNodes(paragraph, 'tc').length === 1 &&
      !['drawing', 'pict', 'object'].some(tag => getNodes(paragraph, tag).length)) continue;
    if (paragraph.localName !== 'p' || isBreak(paragraph) ||
      ['drawing', 'pict', 'object'].some(tag => getNodes(paragraph, tag).length)) break;
    const value = text(paragraph).trim();
    if (!value) continue;
    if (!result.length && party && value === '-----') continue;
    const label = key(value);
    if (!result.length && !sawSummary && decisionSummary.test(label)) {
      sawSummary = true;
      continue;
    }
    if (!label || isDecisionBodyBoundary(value) || /[;.!?:]$/.test(value)) break;

    const role = office.test(label);
    const knownName = isKnownName(value);
    if (!result.length && !role) {
      // A multi-paragraph summary may contain prose and a separate date range.
      // Look ahead only inside the bounded preamble; never classify its prose
      // as authority merely because a registered organization is mentioned.
      if (sawSummary && summaryContinuationCount < 7 &&
          !knownName && !institution.test(label)) {
        summaryContinuationCount++;
        continue;
      }
      if (!knownName && !institution.test(label)) break;
    }
    if (!role && !knownName && !institution.test(label) && !looksLikeName(value)) break;
    result.push(paragraph);
  }
  return result;
}

const attachmentTitle = /^(?:DANH SACH|PHU LUC|DANH MUC|BANG (?:BIEU|TONG HOP)|BIEU MAU|MAU (?:SO|\d+)|QUY CHE|QUY DINH|NOI QUY|THE LE|KE HOACH)\b/;
const reference = /^(?:(?:BAN HANH|DINH|GUI) )?KEM THEO\b/;
const header = /CONG HOA XA HOI CHU NGHIA VIET NAM|DANG CONG SAN VIET NAM/;
const documentType = /^(?:THONG BAO|QUYET DINH|KE HOACH|BAO CAO|CONG VAN|NGHI QUYET|CHI THI|HUONG DAN|CHUONG TRINH|TO TRINH|BIEN BAN|QUY CHE|QUY DINH)$/;
const ending = /\b(?:CO HIEU LUC|CHIU TRACH NHIEM|THI HANH|KE TU NGAY KY)\b/;
const isBreak = (p: Element) => getNodes(p, 'sectPr').length > 0 ||
  getNodes(p, 'br').some(b => attr(b, 'type') === 'page') ||
  getNodes(p, 'pageBreakBefore').some(b => !['0', 'false', 'off'].includes(attr(b, 'val') || ''));

function findSupplement(body: Element, options: DocxOptions, logs: string[]) {
  const blocks = direct(body).filter(b => b.localName !== 'sectPr');
  const labels = blocks.map(el => key(text(el)));
  let afterEnding = false;
  let signed = false;
  let lastEnding = -1;
  let articleSeen = false;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], label = labels[i];
    if (b.localName === 'p' && /^DIEU \d+\b/.test(label)) {
      articleSeen = true;
      afterEnding = ending.test(label);
      lastEnding = i;
      continue;
    }
    const signedTable = b.localName === 'tbl' && getNodes(b, 'p').some(p => {
      const value = key(text(p));
      return value === 'NOI NHAN' || (!!value && value === key(options.signerName || ''));
    });
    if (label === 'NOI NHAN' || (i > 1 && label && label === key(options.signerName || '')) || signedTable) {
      afterEnding = true;
      signed = true;
      lastEnding = i;
      continue;
    }
    const isTitle = b.localName === 'p' && attachmentTitle.test(label);
    const isHeader = header.test(label);
    const tableAfterEnding = afterEnding && b.localName === 'tbl' && getNodes(b, 'tr').length > 1;
    if (!isTitle && !isHeader && !reference.test(label) && !tableAfterEnding) continue;
    const next = labels.slice(i + 1, i + 10);
    const hasRef = reference.test(label) || next.some(s => reference.test(s));
    const citedAttachment = hasRef && (options.isDecision ? articleSeen :
      i > 2 && isTitle && !documentType.test(label));
    const independent = isHeader && !hasRef && next.some(s => documentType.test(s));
    const preceding = blocks.slice(Math.max(lastEnding + 1, i - 8), i + 1);
    if (!afterEnding && !citedAttachment && !(independent && lastEnding >= 0 && preceding.some(isBreak))) continue;
    if (!signed && !hasRef && !isHeader && next.some(line => /^DIEU \d+\b/.test(line))) continue;
    const ambiguous = !hasRef && !independent && !tableAfterEnding &&
      !blocks.slice(i + 1, i + 8).some(el => el.localName === 'tbl');
    if (isHeader && ambiguous) {
      logs.push('[STRUCTURE][WARNING] Phần đầu tiếp theo chưa xác định được loại văn bản. Đã giữ lại để kiểm tra.');
    }
    if (isTitle && ambiguous) {
      logs.push('[STRUCTURE][WARNING] Chưa đủ căn cứ xác định phần kèm theo. Giữ nguyên cấu trúc nguồn để kiểm tra.');
    }
    let start = i;
    if (isHeader) {
      for (let j = i - 1; j > lastEnding && i - j <= 8; j--) {
        if (blocks[j].localName !== 'p' || labels[j] === 'NOI NHAN' || legal.test(labels[j])) break;
        if (isBreak(blocks[j])) {
          start = j;
          break;
        }
      }
    }
    if (reference.test(label) || isHeader) {
      while (start > 0 && blocks[start - 1].localName === 'p' && labels[start - 1] &&
        text(blocks[start - 1]) === text(blocks[start - 1]).toLocaleUpperCase('vi') &&
        !legal.test(labels[start - 1]) && labels[start - 1] !== 'NOI NHAN' && labels[start - 1] !== key(options.signerTitle || '') &&
        labels[start - 1] !== key(options.signerName || '')) start--;
    }
    while (start > 0 && blocks[start - 1].localName === 'p' && !labels[start - 1] &&
      !getNodes(blocks[start - 1], 'drawing').length) start--;
    return { blocks: blocks.slice(start), kind: ambiguous ? 'uncertain' : independent ? 'independent' : 'attachment' };
  }
  const legacy = options.headerType === HeaderType.SCHOOL
    ? findPreservedAttachmentStartAfterMainDecision(body, options) : null;
  return { blocks: legacy ? blocks.slice(blocks.indexOf(legacy.start)) : [], kind: 'attachment' };
}

// Capture a semantic projection before modifying the package. Formatting and namespace
// prefixes may change; text order, table topology, list IDs and media references may not.
function contentSnapshot(blocks: Element[]) {
  const keep = new Set(['tbl', 'tr', 'tc', 'gridCol', 'gridSpan', 'vMerge', 'hMerge', 'numId', 'ilvl', 'p', 't', 'tab', 'br', 'cr',
    'drawing', 'blip', 'imagedata', 'object', 'instrText', 'fldChar', 'sectPr', 'hyperlink', 'bookmarkStart', 'bookmarkEnd',
    'type', 'pageBreakBefore', 'pgNumType', 'footnoteReference', 'endnoteReference', 'commentReference', 'sdt', 'ins', 'del', 'delText']);
  const visit = (el: Element): unknown[] => {
    const children = direct(el).flatMap(visit);
    if (!keep.has(el.localName)) return children;
    const attrs = Array.from(el.attributes).filter(a => ['val', 'type', 'id', 'embed', 'link', 'fldCharType', 'name', 'anchor', 'start', 'fmt'].includes(a.localName))
      .map(a => [a.namespaceURI, a.localName, a.value]).sort();
    return [[el.namespaceURI, el.localName, attrs, ['t', 'instrText', 'delText'].includes(el.localName) ? el.textContent : '', children]];
  };
  return JSON.stringify(blocks.flatMap(visit));
}
export function detachSupplement(body: Element, options: DocxOptions, logs: string[]) {
  const { blocks, kind } = findSupplement(body, options, logs);
  const source = contentSnapshot(blocks);
  const headers = blocks.filter(b => header.test(key(text(b)))).length;
  const firstContent = blocks.findIndex(b => !!text(b));
  const leading = firstContent < 0 ? blocks : blocks.slice(0, firstContent + 1);
  const needsBreak = kind !== 'uncertain' && blocks.length > 0 && !leading.some(isBreak);
  for (const b of blocks) b.remove();
  return { blocks, source, headers, needsBreak, kind };
}

function formatSupplementHeadings(blocks: Element[], options: DocxOptions) {
  let titleContinues = false;
  let ownHeader = false;
  let partyHeader = false;
  let afterIndependentTitle = false;
  for (const [index, block] of blocks.entries()) {
    const value = text(block);
    const label = key(value);
    if (header.test(label)) {
      ownHeader = true;
      partyHeader = label.includes('DANG CONG SAN VIET NAM');
    }
    if (block.localName !== 'p' || !label) {
      titleContinues = false;
      continue;
    }
    const isReference = reference.test(label);
    const independentTitle = ownHeader && documentType.test(label);
    const summary = afterIndependentTitle && /^(?:VE VIEC|VE|V V)\b/.test(label);
    const headerLine = ownHeader && (header.test(label) || label === 'DOC LAP TU DO HANH PHUC');
    const nearbyReference = blocks.slice(index + 1, index + 6).some(b => reference.test(key(text(b))));
    const title = independentTitle || (attachmentTitle.test(label) &&
      (nearbyReference || index === 0 || isBreak(block) || !text(blocks[index - 1]) || blocks[index - 1].localName === 'tbl'));
    const continuation = titleContinues && value === value.toLocaleUpperCase('vi') && !legal.test(label);
    if (title || continuation || isReference || headerLine || summary) {
      applyPreservedParagraphLayout(block, options, {
        align: 'center', before: '0', after: isReference ? '120' : '0', line: '240', firstLine: '0',
        fontSizeHalfPoints: independentTitle ? (partyHeader ? 30 : 28) : options.font.sizeNormal * 2,
        bold: !isReference, italic: isReference
      });
    }
    if (title || isReference) ownHeader = false;
    titleContinues = (title || continuation) && !isReference;
    afterIndependentTitle = independentTitle;
  }
}

export function restoreSupplement(body: Element, supplement: ReturnType<typeof detachSupplement>, options: DocxOptions) {
  if (!supplement.blocks.length) return;
  if (supplement.kind !== 'uncertain') formatSupplementHeadings(supplement.blocks, options);
  if (supplement.needsBreak) {
    const doc = body.ownerDocument;
    const page = options.headerType === HeaderType.SCHOOL && options.isDecision
      ? createPortraitSectionBreakBeforePreservedAttachment(doc, options) : doc.createElementNS(W_NS, 'w:p');
    if (!getNodes(page, 'sectPr').length) setAttr(getOrCreate(getOrCreate(page, 'w:r'), 'w:br'), 'type', 'page');
    insertBeforeSectPrOrAppendToBody(body, page);
  }
  for (const b of supplement.blocks) insertBeforeSectPrOrAppendToBody(body, b);
}

export function formatAuthority(lines: Element[], size: number) {
  lines.forEach((p, i) => {
    const pr = getOrCreate(p, 'w:pPr');
    setAttr(getOrCreate(pr, 'w:jc'), 'val', 'center');
    const ind = getOrCreate(pr, 'w:ind');
    for (const a of Array.from(ind.attributes)) ind.removeAttributeNode(a);
    for (const name of ['left', 'right', 'firstLine']) setAttr(ind, name, '0');
    const spacing = getOrCreate(pr, 'w:spacing');
    for (const a of Array.from(spacing.attributes)) spacing.removeAttributeNode(a);
    setAttr(spacing, 'before', '0');
    setAttr(spacing, 'after', i === lines.length - 1 ? '360' : '0');
    setAttr(spacing, 'line', '240');
    setAttr(spacing, 'lineRule', 'auto');
    if (i < lines.length - 1) setAttr(getOrCreate(pr, 'w:keepNext'), 'val', '1');
    setAttr(getOrCreate(pr, 'w:keepLines'), 'val', '1');
    forceParagraphBold(pr);
    for (const r of getNodes(p, 'r')) {
      const rp = getOrCreate(r, 'w:rPr');
      forceBoldNode(rp);
      for (const tag of ['w:i', 'w:iCs']) setAttr(getOrCreate(rp, tag), 'val', '0');
      for (const tag of ['w:sz', 'w:szCs']) setAttr(getOrCreate(rp, tag), 'val', String(size * 2));
    }
  });
}
export interface StructureEvidence {
  authority: string[];
  mainBody?: string;
  supplement: ReturnType<typeof detachSupplement>;
}
export function validateDocumentStructure(body: Element, options: DocxOptions, evidence: StructureEvidence) {
  const issues: { code: string; message: string }[] = [];
  const authority = findDecisionAuthority(body, options);
  if (!validateDecisionBodyEvidence(body, options, evidence.mainBody)) {
    issues.push({ code: 'SF-DECISION-CONTENT-002', message: 'Nội dung thân quyết định bị mất hoặc thay đổi sau định dạng. Cần đối chiếu bản gốc trước khi xuất.' });
  }
  if (JSON.stringify(authority.map(text)) !== JSON.stringify(evidence.authority)) {
    issues.push({ code: 'SF-STRUCT-AUTHORITY-001', message: 'Nội dung hoặc ranh giới khối thẩm quyền đã thay đổi.' });
  }
  if (authority.some((p, index) => {
    const ind = getNodes(p, 'ind')[0], spacing = getNodes(p, 'spacing')[0];
    const enabled = (node: Element | undefined) => !!node && !['0', 'false', 'off'].includes(attr(node, 'val') || '');
    return attr(getNodes(p, 'jc')[0], 'val') !== 'center' ||
      ['left', 'right', 'firstLine'].some(a => attr(ind, a) !== '0') ||
      ['hanging', 'hangingChars', 'firstLineChars', 'start', 'end', 'leftChars', 'rightChars'].some(a => Number(attr(ind, a)) !== 0) ||
      attr(spacing, 'before') !== '0' || attr(spacing, 'after') !== (index === authority.length - 1 ? '360' : '0') ||
      attr(spacing, 'line') !== '240' || attr(spacing, 'lineRule') !== 'auto' ||
      !enabled(getNodes(p, 'keepLines')[0]) || (index < authority.length - 1 && !enabled(getNodes(p, 'keepNext')[0])) ||
      getNodes(p, 'r').some(r => !enabled(getNodes(r, 'b')[0]) || enabled(getNodes(r, 'i')[0]) ||
        attr(getNodes(r, 'sz')[0], 'val') !== String((options.headerType === HeaderType.PARTY ? 14 : options.font.sizeNormal) * 2));
  })) issues.push({ code: 'SF-STRUCT-AUTHORITY-002', message: 'Khối thẩm quyền chưa đúng căn lề, cỡ chữ hoặc dãn dòng.' });
  const saved = evidence.supplement;
  if (saved.blocks.length) {
    const blocks = direct(body);
    const sign = blocks.findIndex(b => b.localName === 'tbl' && getNodes(b, 'tblCaption').some(c => attr(c, 'val') === SIGNATURE_TABLE_CAPTION));
    const tail = blocks.slice(sign + 1).filter(b => b.localName !== 'sectPr');
    if (tail.filter(b => header.test(key(text(b)))).length > saved.headers) {
      issues.push({ code: options.headerType === HeaderType.PARTY ? 'SF-STRUCT-ATTACHMENT-002' : 'SF-STRUCT-ATTACHMENT-001', message: 'Có thêm phần đầu văn bản trong tài liệu kèm theo.' });
    }
    const boundaryPresent = !saved.needsBreak || (tail.length === saved.blocks.length + 1 && !text(tail[0]) && isBreak(tail[0]));
    if (saved.needsBreak && boundaryPresent) tail.shift();
    if (sign < 0 || !boundaryPresent || contentSnapshot(tail) !== saved.source)
      issues.push({ code: 'SF-STRUCT-ATTACHMENT-003', message: 'Nội dung, ngắt trang hoặc cấu trúc bảng trong phần kèm theo đã thay đổi.' });
  }
  return issues;
}

