/**
 * Dịch vụ dành riêng cho văn bản hành chính nhà trường
 * và văn bản hành chính nội bộ (Tổ chuyên môn).
 *
 * Module này không được chứa logic của:
 * - HeaderType.PARTY
 *
 * Giai đoạn đầu chỉ thiết lập điểm vào riêng cho phần đầu văn bản SCHOOL.
 * Nhánh HeaderType.DEPARTMENT sẽ được chuyển vào module này
 * trong giai đoạn phân tách tiếp theo.
 *
 * Logic hiện tại vẫn được ủy quyền cho docSignature
 * để bảo toàn hoàn toàn hành vi đang hoạt động.
 */

import {
  W_NS,
  TWIPS_PER_PT,
  TWIPS_PER_CM,
  getOrCreate,
  setAttr,
  getNodes,
  getXmlNodeLocalName,
  getXmlNodeText,
  getDirectChildElements,
   forceBoldNode,
  forceParagraphBold,
  removeBoldNode,
  getParagraphTextsForSpecialDecision,
  insertBeforeSectPrOrAppendToBody,
  removeInsertedLineShapesFromElement,
  hasExplicitPageBreak,
} from './docxXmlUtils';
import {
  cmToTwips,
  getMarginCm,
  ensureDefaultHeaderReferenceFirst,
  ensureFinalBodySectPr,
} from './docSection';
import { HeaderType } from '../../types';
import {
  createHeaderTemplate,
  createSignatureBlock
} from '../docSignature';

const normalizeForSpecialDecisionDetect = (
  value: string
): string => {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
};

const isEmptyOrNonContentBlockForSpecialDecision = (
  block: Element
): boolean => {
  const localName = getXmlNodeLocalName(block);

  if (localName === "sectPr") return true;

  const text = getXmlNodeText(block);

  if (!text) return true;

  const normalized = normalizeForSpecialDecisionDetect(text);

  if (/^[0-9]{1,3}$/.test(normalized)) return true;

  if (/^[\s*_.\-]+$/.test(text)) return true;

  return false;
};

const isMainDecisionCommandForSpecialDecision = (
  text: string
): boolean => {
  const normalizedText = normalizeForSpecialDecisionDetect(text);

  return (
    normalizedText === "QUYET DINH:" ||
    normalizedText === "QUYET DINH"
  );
};

const isArticleLineForSpecialDecision = (
  text: string
): boolean => {
  const normalizedText = normalizeForSpecialDecisionDetect(text);

  return (
    /^DIEU\s+\d+[\.:]/.test(normalizedText) ||
    /^DIEU\s+\d+\s+/.test(normalizedText)
  );
};

const isMainDecisionEndingTextForSpecialDecision = (
  text: string
): boolean => {
  const normalizedText = normalizeForSpecialDecisionDetect(text);

  return (
    normalizedText.includes("CAN CU QUYET DINH THI HANH") ||
    normalizedText.includes("CAN CU QUYET DINH NAY THI HANH") ||
    normalizedText.includes("QUYET DINH NAY CO HIEU LUC") ||
    normalizedText.includes("CO HIEU LUC KE TU NGAY KY") ||
    normalizedText.includes("KE TU NGAY KY") ||
    normalizedText.includes(
      "CHIU TRACH NHIEM THI HANH QUYET DINH NAY"
    ) ||
    normalizedText.includes("CHIU TRACH NHIEM THI HANH") ||
    normalizedText.includes("QUYET DINH THI HANH") ||
    normalizedText.includes("THI HANH QUYET DINH NAY") ||
    normalizedText.includes("CAN CU QUYET DINH THI HANH")
  );
};

const isSchoolDecisionOptions = (
  options: any
): boolean => {
  return (
    options?.isDecision === true &&
    isSchoolDocumentOptions(options)
  );
};

export const getSchoolDecisionBasisItalicIfApplicable = (
  options: any
): boolean | null => {
  if (!isSchoolDecisionOptions(options)) {
    return null;
  }

  return true;
};

export const shouldSkipAutoFormatNoiNhanForSchool = (
  options: any
): boolean => {
  return options?.headerType === HeaderType.SCHOOL;
};

export const getSchoolDecisionSpecialLineText = (
  upperText: string,
  options: any
): string | null => {
  if (!isSchoolDecisionOptions(options)) {
    return null;
  }

  if (upperText.startsWith("HIỆU TRƯỞNG")) {
    return upperText;
  }

  if (
    upperText === "QUYẾT ĐỊNH" ||
    upperText === "QUYẾT ĐỊNH:"
  ) {
    return "QUYẾT ĐỊNH:";
  }

  return null;
};

const isSchoolDecisionForPreserveAttachment = (
  body: Element | null | undefined,
  options: any
): boolean => {
  if (options?.headerType !== HeaderType.SCHOOL) return false;

  const allText = getXmlNodeText(body);
  const normalized = normalizeForSpecialDecisionDetect(allText);

  return (
    options?.isDecision === true ||
    normalized.includes("QUYET DINH")
  );
};

const isAttachmentNoteForSpecialDecision = (text: string): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);
  return t.includes("BAN HANH KEM THEO") && t.includes("QUYET DINH");
};

const isNoiNhanLineForSpecialDecision = (text: string): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);
  return t === "NOI NHAN" || t === "NOI NHAN:" || t.startsWith("NOI NHAN:");
};

const isSignerLineForSpecialDecision = (text: string): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);
  return (
    t === "HIEU TRUONG" ||
    t === "PHO HIEU TRUONG" ||
    t.startsWith("KT.") ||
    t.startsWith("TM.") ||
    t.startsWith("T/M ")
  );
};

const isDateLineForSpecialDecision = (text: string): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);
  return t.length < 160 && t.includes("NGAY") && t.includes("THANG") && t.includes("NAM");
};

const isLikelyAttachmentTitleForSpecialDecision = (
  text: string
): boolean => {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  const t = normalizeForSpecialDecisionDetect(text);

  if (!t) return false;
  if (t.length > 220) return false;
  if (isArticleLineForSpecialDecision(text)) return false;
  if (isMainDecisionCommandForSpecialDecision(text)) return false;
  if (isMainDecisionEndingTextForSpecialDecision(text)) return false;
  if (isNoiNhanLineForSpecialDecision(text)) return false;
  if (isSignerLineForSpecialDecision(text)) return false;
  if (isDateLineForSpecialDecision(text)) return false;
  if (t.startsWith("V/V") || t.startsWith("VE VIEC")) return false;

  const keywordHit =
    t.startsWith("QUY CHE") ||
    t.startsWith("QUY DINH") ||
    t.startsWith("NOI QUY") ||
    t.startsWith("DANH SACH") ||
    t.startsWith("PHU LUC") ||
    t.startsWith("KE HOACH") ||
    t.startsWith("THE LE") ||
    t.startsWith("DANH MUC") ||
    t.includes("BANG PHAN CONG") ||
    t.includes("PHAN CONG") ||
    t.includes("HOI DONG") ||
    t.includes("LICH") ||
    t.includes("CHUONG TRINH") ||
    t.includes("HOC SINH") ||
    t.includes("CBGVNV");

  if (keywordHit) return true;

  const letters = String(raw || text).replace(/[^A-Za-zÀ-ỹĐđ]/g, "");
  const isMostlyUppercase =
    letters.length >= 8 && letters === letters.toUpperCase();

  return isMostlyUppercase;
};

const isAdministrativeHeaderBlockForSpecialDecision = (
  block: Element
): boolean => {
  const t = normalizeForSpecialDecisionDetect(getXmlNodeText(block));
  if (!t) return false;

  return (
    t.includes("CONG HOA XA HOI CHU NGHIA VIET NAM") ||
    (t.includes("DOC LAP") &&
      t.includes("TU DO") &&
      t.includes("HANH PHUC")) ||
    t.startsWith("UBND ") ||
    t.includes("UY BAN NHAN DAN") ||
    t.startsWith("TRUONG ") ||
    t.includes("PHONG GIAO DUC") ||
    t.includes("SO GIAO DUC")
  );
};

const isLikelyDataTableForSpecialDecision = (
  block: Element
): boolean => {
  if (getXmlNodeLocalName(block) !== "tbl") return false;

  const t = normalizeForSpecialDecisionDetect(getXmlNodeText(block));

  return (
    t.includes("HO VA TEN") ||
    t.includes("CHUC VU") ||
    t.includes("NHIEM VU") ||
    t.includes("GHI CHU") ||
    t.includes("THOI GIAN") ||
    t.includes("DIA DIEM") ||
    t.includes("NOI DUNG") ||
    t.length > 120
  );
};

type PreservedAttachmentBoundaryForSpecialDecision = {
  ending: Element;
  start: Element;
};

const findHeadingStartBeforeAttachmentNoteForSpecialDecision = (
  blocks: Element[],
  noteIndex: number,
  endingIndex: number
): Element | null => {
  let candidate: Element | null = null;
  let skippedSubTitleLines = 0;

  for (let i = noteIndex - 1; i > endingIndex; i--) {
    const block = blocks[i];
    const text = getXmlNodeText(block);

    if (isEmptyOrNonContentBlockForSpecialDecision(block)) continue;

    if (
      isNoiNhanLineForSpecialDecision(text) ||
      isSignerLineForSpecialDecision(text)
    ) {
      break;
    }

    if (isAdministrativeHeaderBlockForSpecialDecision(block)) break;
    if (isArticleLineForSpecialDecision(text)) break;

    if (isLikelyAttachmentTitleForSpecialDecision(text)) {
      candidate = block;
      continue;
    }

    if (text.length <= 180 && skippedSubTitleLines < 4) {
      skippedSubTitleLines += 1;
      continue;
    }

    break;
  }

  return candidate;
};

const hasAttachmentEvidenceNearbyForSpecialDecision = (
  blocks: Element[],
  startIndex: number,
  endingIndex: number
): boolean => {
  const to = Math.min(blocks.length, startIndex + 14);

  for (let i = startIndex; i < to; i++) {
    const block = blocks[i];
    const text = getXmlNodeText(block);

    if (isAttachmentNoteForSpecialDecision(text)) return true;
    if (isLikelyDataTableForSpecialDecision(block)) return true;

    if (
      i > startIndex &&
      isArticleLineForSpecialDecision(text)
    ) {
      return true;
    }

    if (
      i > startIndex &&
      isNoiNhanLineForSpecialDecision(text)
    ) {
      return false;
    }

    if (
      i > startIndex &&
      isSignerLineForSpecialDecision(text)
    ) {
      return false;
    }

    if (
      i > startIndex &&
      isMainDecisionEndingTextForSpecialDecision(text)
    ) {
      return false;
    }
  }

  return startIndex > endingIndex;
};

const findPreservedAttachmentStartAfterMainDecision = (
  targetBody: Element,
  options: any
): PreservedAttachmentBoundaryForSpecialDecision | null => {
  if (!isSchoolDecisionForPreserveAttachment(targetBody, options)) {
    return null;
  }

  const blocks = getDirectChildElements(targetBody);

  let decisionCommandIndex = -1;
  let endingArticleIndex = -1;

  for (let i = 0; i < blocks.length; i++) {
    const text = getXmlNodeText(blocks[i]);

    if (!text) continue;

    if (
      decisionCommandIndex < 0 &&
      isMainDecisionCommandForSpecialDecision(text)
    ) {
      decisionCommandIndex = i;
      continue;
    }

    if (
      decisionCommandIndex >= 0 &&
      isArticleLineForSpecialDecision(text) &&
      isMainDecisionEndingTextForSpecialDecision(text)
    ) {
      endingArticleIndex = i;
    }
  }

  if (endingArticleIndex < 0) return null;

  for (let i = endingArticleIndex + 1; i < blocks.length; i++) {
    const block = blocks[i];

    if (getXmlNodeLocalName(block) === "sectPr") break;

    const text = getXmlNodeText(block);

    if (isAttachmentNoteForSpecialDecision(text)) {
      const headingStart =
        findHeadingStartBeforeAttachmentNoteForSpecialDecision(
          blocks,
          i,
          endingArticleIndex
        );

      return {
        ending: blocks[endingArticleIndex],
        start: headingStart || block
      };
    }
  }

  for (let i = endingArticleIndex + 1; i < blocks.length; i++) {
    const block = blocks[i];

    if (getXmlNodeLocalName(block) === "sectPr") break;

    const text = getXmlNodeText(block);

    if (isEmptyOrNonContentBlockForSpecialDecision(block)) continue;

    if (
      isNoiNhanLineForSpecialDecision(text) ||
      isSignerLineForSpecialDecision(text)
    ) {
      continue;
    }

    if (isAdministrativeHeaderBlockForSpecialDecision(block)) continue;
    if (isDateLineForSpecialDecision(text)) continue;

    if (
      isLikelyAttachmentTitleForSpecialDecision(text) &&
      hasAttachmentEvidenceNearbyForSpecialDecision(
        blocks,
        i,
        endingArticleIndex
      )
    ) {
      return {
        ending: blocks[endingArticleIndex],
        start: block
      };
    }

    if (isLikelyDataTableForSpecialDecision(block)) {
      return {
        ending: blocks[endingArticleIndex],
        start: block
      };
    }
  }

  return null;
};
const removeBlocksBetweenMainEndingAndAttachment = (
  targetBody: Element,
  endingBlock: Element,
  attachmentStart: Element
): void => {
  let current = endingBlock.nextSibling;

  while (current && current !== attachmentStart) {
    const next = current.nextSibling;
    targetBody.removeChild(current);
    current = next;
  }
};

const prepareSchoolPreservedAttachmentBoundary = (
  targetBody: Element | null | undefined,
  options: any
): PreservedAttachmentBoundaryForSpecialDecision | null => {
  if (!targetBody) {
    return null;
  }

  const boundary =
    findPreservedAttachmentStartAfterMainDecision(
      targetBody,
      options
    );

  if (!boundary) {
    return null;
  }

  removeBlocksBetweenMainEndingAndAttachment(
    targetBody,
    boundary.ending,
    boundary.start
  );

  return boundary;
};

const extractPreservedBlocksFrom = (
  docRef: Document,
  targetBody: Element,
  startBlock: Element
): DocumentFragment => {
  const fragment = docRef.createDocumentFragment();
  let current: ChildNode | null = startBlock;

  while (current) {
    const next = current.nextSibling;
    const isElement = current.nodeType === 1;
    const localName = isElement ? getXmlNodeLocalName(current) : "";

    if (localName === "sectPr") break;

    fragment.appendChild(current);
    current = next;
  }

  return fragment;
};

const createPortraitSectionBreakBeforePreservedAttachment = (
  docRef: Document,
  opts: any
): Element => {
  const p = docRef.createElementNS(W_NS, "w:p");
  const pPr = getOrCreate(p, "w:pPr");

  const spacing = getOrCreate(pPr, "w:spacing");
  setAttr(spacing, "before", "0");
  setAttr(spacing, "after", "0");
  setAttr(spacing, "line", "240");
  setAttr(spacing, "lineRule", "auto");

  const sectPr = getOrCreate(pPr, "w:sectPr");

  const type = getOrCreate(sectPr, "w:type");
  setAttr(type, "val", "nextPage");

  const pgSz = getOrCreate(sectPr, "w:pgSz");
  setAttr(pgSz, "w", "11906");
  setAttr(pgSz, "h", "16838");
  setAttr(pgSz, "orient", "portrait");

  const pgMar = getOrCreate(sectPr, "w:pgMar");
  setAttr(pgMar, "top", cmToTwips(getMarginCm(opts, "top", 2)));
  setAttr(pgMar, "bottom", cmToTwips(getMarginCm(opts, "bottom", 2)));
  setAttr(pgMar, "left", cmToTwips(getMarginCm(opts, "left", 3)));
  setAttr(pgMar, "right", cmToTwips(getMarginCm(opts, "right", 1.5)));
  setAttr(pgMar, "header", "708");
  setAttr(pgMar, "footer", "708");
  setAttr(pgMar, "gutter", "0");

  const cols = getOrCreate(sectPr, "w:cols");
  setAttr(cols, "space", "708");

  const docGrid = getOrCreate(sectPr, "w:docGrid");
  setAttr(docGrid, "linePitch", "360");

  return p;
};

const sectionPropertiesIsLandscape = (
  sectPr: Element | null
): boolean => {
  if (!sectPr) return false;

  const pgSz = Array.from(
    sectPr.getElementsByTagNameNS(W_NS, "pgSz")
  )[0];

  if (!pgSz) return false;

  const orient =
    pgSz.getAttributeNS(W_NS, "orient") ||
    pgSz.getAttribute("w:orient") ||
    pgSz.getAttribute("orient") ||
    "";

  const width = Number(
    pgSz.getAttributeNS(W_NS, "w") ||
    pgSz.getAttribute("w:w") ||
    pgSz.getAttribute("w") ||
    "0"
  );

  const height = Number(
    pgSz.getAttributeNS(W_NS, "h") ||
    pgSz.getAttribute("w:h") ||
    pgSz.getAttribute("h") ||
    "0"
  );

  return (
    orient === "landscape" ||
    (width > 0 && height > 0 && width > height)
  );
};

const extractAndRemoveLastSectionPropertiesFromFragment = (
  fragment: DocumentFragment
): Element | null => {
  const children = Array.from(fragment.childNodes).filter(
    node => node.nodeType === 1
  ) as Element[];

  let lastSectPr: Element | null = null;

  for (const child of children) {
    const sectPrs = Array.from(
      child.getElementsByTagNameNS(W_NS, "sectPr")
    ) as Element[];

    if (sectPrs.length > 0) {
      lastSectPr = sectPrs[sectPrs.length - 1];
    }
  }

  if (!lastSectPr) return null;

  const clone = lastSectPr.cloneNode(true) as Element;
  const parent = lastSectPr.parentNode;

  if (parent) {
    parent.removeChild(lastSectPr);
  }

  return clone;
};

type SchoolPreservedAttachmentContext = {
  fragment: DocumentFragment | null;
  finalSectPr: Element | null;
};
  export const hasSchoolPreservedAttachmentContent = (
  context: SchoolPreservedAttachmentContext
): boolean => {
  return context.fragment !== null;
};

const extractSchoolPreservedAttachment = (
  docRef: Document,
  targetBody: Element | null | undefined,
  boundary:
    | PreservedAttachmentBoundaryForSpecialDecision
    | null
): SchoolPreservedAttachmentContext => {
  if (!targetBody || !boundary) {
    return {
      fragment: null,
      finalSectPr: null
    };
  }

  const fragment = extractPreservedBlocksFrom(
    docRef,
    targetBody,
    boundary.start
  );

  const finalSectPr =
    extractAndRemoveLastSectionPropertiesFromFragment(
      fragment
    );

  return {
    fragment,
    finalSectPr
  };
};

const prepareAndExtractSchoolPreservedAttachment = (
  docRef: Document,
  targetBody: Element | null | undefined,
  options: any
): SchoolPreservedAttachmentContext => {
  const boundary =
    prepareSchoolPreservedAttachmentBoundary(
      targetBody,
      options
    );

  return extractSchoolPreservedAttachment(
    docRef,
    targetBody,
    boundary
  );
};

export const prepareSchoolPreservedAttachmentContext = (
  docRef: Document,
  targetBody: Element | null | undefined,
  options: any
): SchoolPreservedAttachmentContext => {
  return prepareAndExtractSchoolPreservedAttachment(
    docRef,
    targetBody,
    options
  );
};

const isAttachmentNoteStartLineForPreservedDecision = (
  text: string
): boolean => {
  const raw = String(text || "").trim();
  const t = normalizeForSpecialDecisionDetect(raw);

  return (
    raw.includes("(") &&
    t.includes("BAN HANH KEM THEO") &&
    t.includes("QUYET DINH")
  );
};

const isAttachmentNoteContinuationLineForPreservedDecision = (
  text: string
): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);

  return (
    t.includes("QUYET DINH SO") ||
    t.includes("NGAY") ||
    t.includes("THANG") ||
    t.includes("NAM") ||
    t.includes("CUA HIEU TRUONG") ||
    t.includes("CUA NHA TRUONG") ||
    t.includes("TRUONG THCS") ||
    t.includes("TRUONG")
  );
};

const isSingleTopBorderDecorationTableForAttachment = (
  node: Node | null
): boolean => {
  if (!node || node.nodeType !== 1) return false;

  const el = node as Element;
  const local = (el.localName || el.nodeName || "")
    .replace(/^w:/, "")
    .toLowerCase();

  if (local !== "tbl") return false;

  const text = (el.textContent || "").trim();
  if (text.length > 0) return false;

  const tcBorders = Array.from(
    el.getElementsByTagNameNS(W_NS, "tcBorders")
  );

  return tcBorders.some(tcBorder => {
    const top = tcBorder.getElementsByTagNameNS(W_NS, "top")[0];

    return (
      !!top &&
      (
        top.getAttribute("w:val") === "single" ||
        top.getAttributeNS(W_NS, "val") === "single"
      )
    );
  });
};

const isPreservedAttachmentHeadingText = (
  text: string
): boolean => {
  const raw = String(text || "").trim();
  if (!raw) return false;

  const rawUpper = raw.toUpperCase().replace(/\s+/g, " ");
  const t = normalizeForSpecialDecisionDetect(raw)
    .replace(/\s+/g, " ")
    .trim();

  // Nhận diện chắc chắn các tiêu đề mục kiểu I., II., III., 1., 2., A., B.
  if (/^(?:[IVXLCDM]+|\d+|[A-Z])\s*[\.\)]\s+/.test(rawUpper)) {
    return true;
  }

  if (/^(?:[IVXLCDM]+|\d+|[A-Z])\s*[\.\)]\s+/.test(t)) {
    return true;
  }

  if (/^PHỤ\s*LỤC\s*\d*/i.test(raw)) return true;
  if (/^PHU LUC\s*\d*/.test(t)) return true;

  if (
    t === "QUY CHE" ||
    t === "NOI QUY" ||
    t === "QUY DINH" ||
    t === "DANH SACH"
  ) {
    return true;
  }

  const letters = raw.replace(/[^A-Za-zÀ-ỹĐđ]/g, "");

  return (
    letters.length > 8 &&
    letters === letters.toUpperCase() &&
    raw.length <= 180
  );
};

const isIndentedContentHeadingForSpecialDecision = (
  text: string
): boolean => {
  const raw = String(text || "").trim();
  if (!raw) return false;

  const rawUpper = raw.toUpperCase().replace(/\s+/g, " ");
  const t = normalizeForSpecialDecisionDetect(raw)
    .replace(/\s+/g, " ")
    .trim();

  return (
    /^(?:[IVXLCDM]+|\d+(?:\.\d+)*|[A-Z])\s*(?:\.{1,2}|\))\s+/.test(
      rawUpper
    ) ||
    /^\d+(?:\.\d+)+\s+/.test(rawUpper) ||
    /^(?:[IVXLCDM]+|\d+(?:\.\d+)*|[A-Z])\s*(?:\.{1,2}|\))\s+/.test(t) ||
    /^\d+(?:\.\d+)+\s+/.test(t)
  );
};

export const isSchoolAdministrativeAuthoritySummaryBoundary = (
  upperText: string,
  options: any
): boolean => {
  if (!isSchoolDocumentOptions(options)) {
    return false;
  }

  return (
    upperText.startsWith("HIỆU TRƯỞNG") ||
    upperText.startsWith("GIÁM ĐỐC") ||
    upperText.startsWith("CHỦ TỊCH")
  );
};
const containsSchoolAdministrativeAuthorityText = (
  upperText: string
): boolean => {
  return (
    upperText.includes("HIỆU TRƯỞNG") ||
    upperText.includes("GIÁM ĐỐC") ||
    upperText.includes("CHỦ TỊCH")
  );
};

export const containsSchoolAdministrativeAuthorityTextIfApplicable = (
  upperText: string,
  options: any
): boolean => {
  if (!isSchoolDocumentOptions(options)) {
    return false;
  }

  return containsSchoolAdministrativeAuthorityText(
    upperText
  );
};

export const isSchoolTopHeaderAuthorityBeforeDecisionCommand = (
  isDecisionBeforeCommand: boolean,
  upperText: string,
  options: any
): boolean => {
  return (
    isDecisionBeforeCommand &&
    containsSchoolAdministrativeAuthorityTextIfApplicable(
      upperText,
      options
    )
  );
};

export const containsSchoolSignatureTableAuthorityText = (
  upperText: string,
  options: any
): boolean => {
    if (!isSchoolDocumentOptions(options)) {
    return false;
  }
  return (
    upperText.includes("HIỆU TRƯỞNG") ||
    upperText.includes("CHỦ TỊCH")
  );
};

const isSchoolDecisionAuthorityLineForSpecialDecision = (
  text: string
): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);

  return (
    t.startsWith("HIEU TRUONG TRUONG") ||
    t.startsWith("HIEU TRUONG") ||
    t.startsWith("PHO HIEU TRUONG") ||
    t.startsWith("GIAM DOC") ||
    t.startsWith("CHU TICH")
  );
};

const isDecisionLegalBasisLineForSpecialDecision = (
  text: string
): boolean => {
  const t = normalizeForSpecialDecisionDetect(text);

  return (
    t.startsWith("CAN CU") ||
    t.startsWith("XET") ||
    t.startsWith("THEO") ||
    t.startsWith("THUC HIEN")
  );
};

const applyMainDecisionAuthoritySpacingForSpecialDecision = (
  targetBody: Element | null,
  options: any
): void => {
  if (!targetBody) {
    return;
  }

  const blocks =
    getDirectChildElements(
      targetBody
    );

  const basisAfterTwips =
    String(
      Math.round(
        (
          options?.paragraph?.after ??
          6
        ) * TWIPS_PER_PT
      )
    );

  const basisLineTwips =
    String(
      Math.round(
        (
          options?.paragraph?.lineSpacing ??
          1.15
        ) * 240
      )
    );

  const basisFirstLineTwips =
    String(
      Math.round(
        (
          options?.paragraph?.indent ??
          1
        ) * TWIPS_PER_CM
      )
    );

  let hasFoundDecisionTitle =
    false;

  for (
    let i = 0;
    i < blocks.length;
    i++
  ) {
    const text =
      getXmlNodeText(
        blocks[i]
      ).trim();

    if (!text) {
      continue;
    }

    /*
     * “QUYẾT ĐỊNH” đầu tiên là tên loại
     * văn bản. Sau đó mới đến dòng:
     * “HIỆU TRƯỞNG TRƯỜNG...”
     */
    if (
      isMainDecisionCommandForSpecialDecision(
        text
      )
    ) {
      hasFoundDecisionTitle =
        true;

      continue;
    }

    if (
      !hasFoundDecisionTitle ||
      !isSchoolDecisionAuthorityLineForSpecialDecision(
        text
      )
    ) {
      continue;
    }

    /*
     * Chuẩn hóa khoảng cách của dòng
     * “HIỆU TRƯỞNG TRƯỜNG...”.
     */
    const authorityParagraphProperties =
      getOrCreate(
        blocks[i],
        "w:pPr"
      );

    const authoritySpacing =
      getOrCreate(
        authorityParagraphProperties,
        "w:spacing"
      );

    setAttr(
      authoritySpacing,
      "before",
      "0"
    );

    setAttr(
      authoritySpacing,
      "after",
      "360"
    );

    setAttr(
      authoritySpacing,
      "line",
      "240"
    );

    setAttr(
      authoritySpacing,
      "lineRule",
      "auto"
    );

    /*
     * Xử lý toàn bộ các paragraph căn cứ,
     * xét, theo, thực hiện... liên tiếp.
     *
     * Không còn chỉ xử lý paragraph đầu tiên.
     */
    for (
      let j = i + 1;
      j < blocks.length;
      j++
    ) {
      const basisBlock =
        blocks[j];

      if (
        getXmlNodeLocalName(
          basisBlock
        ) !== "p"
      ) {
        continue;
      }

      const basisText =
        getXmlNodeText(
          basisBlock
        ).trim();

      if (!basisText) {
        continue;
      }

      /*
       * Gặp “QUYẾT ĐỊNH:” lần thứ hai
       * thì kết thúc khu vực căn cứ.
       */
      if (
        isMainDecisionCommandForSpecialDecision(
          basisText
        )
      ) {
        break;
      }

      if (
        !isDecisionLegalBasisLineForSpecialDecision(
          basisText
        )
      ) {
        break;
      }

      const paragraphProperties =
        getOrCreate(
          basisBlock,
          "w:pPr"
        );

      const alignment =
        getOrCreate(
          paragraphProperties,
          "w:jc"
        );

      setAttr(
        alignment,
        "val",
        "both"
      );

      const spacing =
        getOrCreate(
          paragraphProperties,
          "w:spacing"
        );

      setAttr(
        spacing,
        "before",
        "0"
      );

      /*
       * Tạo khoảng cách sau mỗi căn cứ,
       * giúp từng căn cứ trở thành một
       * paragraph độc lập, dễ nhận biết.
       */
      setAttr(
        spacing,
        "after",
        basisAfterTwips
      );

      setAttr(
        spacing,
        "line",
        basisLineTwips
      );

      setAttr(
        spacing,
        "lineRule",
        "auto"
      );

      const indentation =
        getOrCreate(
          paragraphProperties,
          "w:ind"
        );

      setAttr(
        indentation,
        "left",
        "0"
      );

      setAttr(
        indentation,
        "right",
        "0"
      );

      setAttr(
        indentation,
        "firstLine",
        basisFirstLineTwips
      );

      indentation.removeAttributeNS(
        W_NS,
        "hanging"
      );

      indentation.removeAttribute(
        "w:hanging"
      );
    }

    break;
  }
};

export const applySchoolMainDecisionAuthoritySpacingIfApplicable = (
  targetBody: Element | null,
  options: any
): void => {
  if (
    options?.headerType !== HeaderType.SCHOOL ||
    options?.isDecision !== true
  ) {
    return;
  }

  applyMainDecisionAuthoritySpacingForSpecialDecision(
    targetBody,
    options
  );
};

const getSchoolTypePrefixForAttachmentHeader = (
  orgName: string
): string | null => {
  const normalized = normalizeForSpecialDecisionDetect(orgName);

  const prefixes = [
    "TRUONG THCS VA THPT",
    "TRUONG THPT",
    "TRUONG THCS",
    "TRUONG TIEU HOC VA THCS",
    "TRUONG TIEU HOC",
    "TRUONG TH",
    "TRUONG MN",
    "TRUONG MAM NON",
    "TRUONG"
  ];

  for (const prefix of prefixes) {
    if (normalized.startsWith(prefix + " ")) {
      return prefix
        .replace("TRUONG", "TRƯỜNG")
        .replace("TIEU HOC", "TIỂU HỌC")
        .replace("MAM NON", "MẦM NON");
    }
  }

  return null;
};

const smartSplitOrgNameForAttachmentHeader = (
  orgName: string
): string[] => {
  const clean = String(orgName || "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

  if (!clean) return [];

  if (clean.length <= 28) {
    return [clean];
  }

  const prefix = getSchoolTypePrefixForAttachmentHeader(clean);

  if (!prefix) {
    return [clean];
  }

  const normalized = normalizeForSpecialDecisionDetect(clean);
  const normalizedPrefix =
    normalizeForSpecialDecisionDetect(prefix);

  const prefixWords = normalizedPrefix.split(" ").length;
  const originalWords = clean.split(/\s+/);
  const rest = originalWords
    .slice(prefixWords)
    .join(" ")
    .trim();

  if (!rest) return [clean];

  return [prefix, rest];
};

const extractMainHeaderInfoForAttachment = (
  targetBody: Element | null,
  options: any
): {
  governingBody: string;
  orgName: string;
  nationalHeader: string;
  motto: string;
} => {
  const org = options?.orgInfo || {};

  const fallback = {
    governingBody: String(
      org.governingBody || ""
    ).toUpperCase(),
    orgName: String(
      org.orgName || "TRƯỜNG THCS CHU VĂN AN"
    ).toUpperCase(),
    nationalHeader: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
    motto: "Độc lập - Tự do - Hạnh phúc"
  };

  if (!targetBody) return fallback;

  const topBlocks =
    getDirectChildElements(targetBody).slice(0, 12);

  for (const block of topBlocks) {
    if (getXmlNodeLocalName(block) !== "tbl") continue;

    const tableText =
      normalizeForSpecialDecisionDetect(
        getXmlNodeText(block)
      );

    if (
      !tableText.includes(
        "CONG HOA XA HOI CHU NGHIA VIET NAM"
      )
    ) {
      continue;
    }

    const rows = Array.from(
      block.getElementsByTagNameNS(W_NS, "tr")
    );

    for (const row of rows) {
      const cells = Array.from(
        row.getElementsByTagNameNS(W_NS, "tc")
      );

      if (cells.length < 2) continue;

      let leftTexts =
        getParagraphTextsForSpecialDecision(cells[0]);

      let rightTexts =
        getParagraphTextsForSpecialDecision(cells[1]);

      const leftNormalized =
        normalizeForSpecialDecisionDetect(
          leftTexts.join(" ")
        );

      const rightNormalized =
        normalizeForSpecialDecisionDetect(
          rightTexts.join(" ")
        );

      if (
        leftNormalized.includes(
          "CONG HOA XA HOI CHU NGHIA VIET NAM"
        )
      ) {
        const tmp = leftTexts;
        leftTexts = rightTexts;
        rightTexts = tmp;
      } else if (
        !rightNormalized.includes(
          "CONG HOA XA HOI CHU NGHIA VIET NAM"
        )
      ) {
        continue;
      }

      const nationalHeader =
        rightTexts.find(text =>
          normalizeForSpecialDecisionDetect(text)
            .includes(
              "CONG HOA XA HOI CHU NGHIA VIET NAM"
            )
        ) || fallback.nationalHeader;

      const motto =
        rightTexts.find(text => {
          const t =
            normalizeForSpecialDecisionDetect(text);

          return (
            t.includes("DOC LAP") &&
            t.includes("TU DO") &&
            t.includes("HANH PHUC")
          );
        }) || fallback.motto;

      const cleanLeftTexts = leftTexts.filter(text => {
        const t =
          normalizeForSpecialDecisionDetect(text);

        return (
          !t.startsWith("SO:") &&
          !isDateLineForSpecialDecision(text)
        );
      });

      return {
        governingBody: (
          cleanLeftTexts[0] ||
          fallback.governingBody
        ).toUpperCase(),

        orgName: (
          cleanLeftTexts[1] ||
          fallback.orgName
        ).toUpperCase(),

        nationalHeader,
        motto
      };
    }
  }

  return fallback;
};

const applyFinalAttachmentSectionProperties = (
  docRef: Document,
  targetBody: Element,
  attachmentSectPr: Element | null,
  opts: any
): void => {
  if (
    !attachmentSectPr ||
    !sectionPropertiesIsLandscape(attachmentSectPr)
  ) {
    return;
  }

  const finalSectPr = ensureFinalBodySectPr(
    docRef,
    targetBody
  );

  Array.from(finalSectPr.childNodes).forEach(child =>
    finalSectPr.removeChild(child)
  );

  Array.from(attachmentSectPr.childNodes).forEach(child => {
    if (child.nodeType !== 1) return;

    const local = getXmlNodeLocalName(child);

    // Không cần w:type tại body-level sectPr cuối.
    if (local === "type") return;

    finalSectPr.appendChild(child.cloneNode(true));
  });

  const pgSz = getOrCreate(finalSectPr, "w:pgSz");
  setAttr(pgSz, "w", "16838");
  setAttr(pgSz, "h", "11906");
  setAttr(pgSz, "orient", "landscape");

  const pgMar = getOrCreate(finalSectPr, "w:pgMar");

  if (
    !pgMar.getAttributeNS(W_NS, "top") &&
    !pgMar.getAttribute("w:top")
  ) {
    setAttr(
      pgMar,
      "top",
      cmToTwips(getMarginCm(opts, "top", 2))
    );
  }

  if (
    !pgMar.getAttributeNS(W_NS, "bottom") &&
    !pgMar.getAttribute("w:bottom")
  ) {
    setAttr(
      pgMar,
      "bottom",
      cmToTwips(getMarginCm(opts, "bottom", 2))
    );
  }

  if (
    !pgMar.getAttributeNS(W_NS, "left") &&
    !pgMar.getAttribute("w:left")
  ) {
    setAttr(
      pgMar,
      "left",
      cmToTwips(getMarginCm(opts, "left", 3))
    );
  }

  if (
    !pgMar.getAttributeNS(W_NS, "right") &&
    !pgMar.getAttribute("w:right")
  ) {
    setAttr(
      pgMar,
      "right",
      cmToTwips(getMarginCm(opts, "right", 1.5))
    );
  }

  setAttr(pgMar, "header", "708");
  setAttr(pgMar, "footer", "708");
  setAttr(pgMar, "gutter", "0");

  const cols = getOrCreate(finalSectPr, "w:cols");
  setAttr(cols, "space", "708");

  const docGrid = getOrCreate(
    finalSectPr,
    "w:docGrid"
  );
  setAttr(docGrid, "linePitch", "360");

  ensureDefaultHeaderReferenceFirst(
    docRef,
    finalSectPr
  );
};

const applySchoolPreservedAttachmentFinalSectionIfAvailable = (
  docRef: Document,
  targetBody: Element,
  attachmentSectPr: Element | null,
  options: any
): void => {
  if (!attachmentSectPr) {
    return;
  }

  applyFinalAttachmentSectionProperties(
    docRef,
    targetBody,
    attachmentSectPr,
    options
  );
};

export const applySchoolPreservedAttachmentFinalSectionFromContext = (
  docRef: Document,
  targetBody: Element,
  context: SchoolPreservedAttachmentContext,
  options: any
): void => {
  if (options?.headerType !== HeaderType.SCHOOL) {
    return;
  }

  applySchoolPreservedAttachmentFinalSectionIfAvailable(
    docRef,
    targetBody,
    context.finalSectPr,
    options
  );
};

const createAttachmentHeaderForPreservedDecision = (
  docRef: Document,
  targetBody: Element | null,
  opts: any
): Node => {
  const fragment = docRef.createDocumentFragment();

  const headerInfo =
    extractMainHeaderInfoForAttachment(
      targetBody,
      opts
    );

  const tbl = docRef.createElementNS(W_NS, "w:tbl");
  const tblPr = getOrCreate(tbl, "w:tblPr");

  const tblBorders = getOrCreate(
    tblPr,
    "w:tblBorders"
  );

  [
    "top",
    "left",
    "bottom",
    "right",
    "insideH",
    "insideV"
  ].forEach(side => {
    const border = getOrCreate(
      tblBorders,
      `w:${side}`
    );
    setAttr(border, "val", "none");
  });

  const tblLayout = getOrCreate(
    tblPr,
    "w:tblLayout"
  );
  setAttr(tblLayout, "type", "fixed");

  const tblW = getOrCreate(tblPr, "w:tblW");
  setAttr(tblW, "w", "9350");
  setAttr(tblW, "type", "dxa");

  const tblGrid = getOrCreate(
    tbl,
    "w:tblGrid"
  );

  const col1 = docRef.createElementNS(
    W_NS,
    "w:gridCol"
  );
  setAttr(col1, "w", "3800");
  tblGrid.appendChild(col1);

  const col2 = docRef.createElementNS(
    W_NS,
    "w:gridCol"
  );
  setAttr(col2, "w", "5550");
  tblGrid.appendChild(col2);

  const tr = docRef.createElementNS(W_NS, "w:tr");
  tbl.appendChild(tr);

  const createCell = (
    width: string,
    noWrap: boolean = false
  ): Element => {
    const tc = docRef.createElementNS(
      W_NS,
      "w:tc"
    );

    const tcPr = getOrCreate(tc, "w:tcPr");

    const tcW = getOrCreate(tcPr, "w:tcW");
    setAttr(tcW, "w", width);
    setAttr(tcW, "type", "dxa");

    const tcMar = getOrCreate(
      tcPr,
      "w:tcMar"
    );

    ["top", "bottom", "left", "right"].forEach(
      side => {
        const mar = getOrCreate(
          tcMar,
          `w:${side}`
        );
        setAttr(mar, "w", "0");
        setAttr(mar, "type", "dxa");
      }
    );

    if (noWrap) {
      getOrCreate(tcPr, "w:noWrap");
    }

    return tc;
  };

  const leftCell = createCell("3800");
  const rightCell = createCell("5550", true);

  tr.appendChild(leftCell);
  tr.appendChild(rightCell);

  leftCell.appendChild(
    createSimpleParagraphForAttachmentHeader(
      docRef,
      headerInfo.governingBody,
      {
        bold: false,
        size: 13,
        fontFamily: opts.font.family
      }
    )
  );

  const orgNameLines =
    smartSplitOrgNameForAttachmentHeader(
      headerInfo.orgName
    );

  orgNameLines.forEach(line => {
    leftCell.appendChild(
      createSimpleParagraphForAttachmentHeader(
        docRef,
        line,
        {
          bold: true,
          size: 13,
          fontFamily: opts.font.family
        }
      )
    );
  });

  leftCell.appendChild(
    createSingleTopBorderLineTableForAttachment(
      docRef,
      "1000",
      "4",
      "0"
    )
  );

  rightCell.appendChild(
    createSimpleParagraphForAttachmentHeader(
      docRef,
      headerInfo.nationalHeader,
      {
        bold: true,
        size: 13,
        fontFamily: opts.font.family
      }
    )
  );

  rightCell.appendChild(
    createSimpleParagraphForAttachmentHeader(
      docRef,
      headerInfo.motto,
      {
        bold: true,
        size: 13,
        fontFamily: opts.font.family
      }
    )
  );
  rightCell.appendChild(
    createSingleTopBorderLineTableForAttachment(
      docRef,
      "3200",
      "6",
      "0"
    )
  );

  fragment.appendChild(tbl);

  return fragment;
};

const setPreservedParagraphRunStyle = (
  p: Element,
  opts: any,
  fontSizeHalfPoints: number,
  bold?: boolean,
  italic?: boolean
): void => {
  const runs = getNodes(p, "r");

  for (const r of runs) {
    const rPr = getOrCreate(r, "w:rPr");

    const rFonts = getOrCreate(rPr, "w:rFonts");
    setAttr(rFonts, "ascii", opts.font.family);
    setAttr(rFonts, "hAnsi", opts.font.family);
    setAttr(rFonts, "cs", opts.font.family);
    setAttr(rFonts, "eastAsia", opts.font.family);

    const sz = getOrCreate(rPr, "w:sz");
    setAttr(sz, "val", String(fontSizeHalfPoints));

    const szCs = getOrCreate(rPr, "w:szCs");
    setAttr(szCs, "val", String(fontSizeHalfPoints));

    if (bold === true) {
      const b = getOrCreate(rPr, "w:b");
      setAttr(b, "val", "1");

      const bCs = getOrCreate(rPr, "w:bCs");
      setAttr(bCs, "val", "1");
    } else if (bold === false) {
      Array.from(
        rPr.getElementsByTagNameNS(W_NS, "b")
      ).forEach(node => node.parentNode?.removeChild(node));

      Array.from(
        rPr.getElementsByTagNameNS(W_NS, "bCs")
      ).forEach(node => node.parentNode?.removeChild(node));
    }

    if (italic === true) {
      const i = getOrCreate(rPr, "w:i");
      setAttr(i, "val", "1");

      const iCs = getOrCreate(rPr, "w:iCs");
      setAttr(iCs, "val", "1");
    } else if (italic === false) {
      Array.from(
        rPr.getElementsByTagNameNS(W_NS, "i")
      ).forEach(node => node.parentNode?.removeChild(node));

      Array.from(
        rPr.getElementsByTagNameNS(W_NS, "iCs")
      ).forEach(node => node.parentNode?.removeChild(node));
    }
  }
};

const applyPreservedParagraphLayout = (
  p: Element,
  opts: any,
  layout: {
    align: "left" | "center" | "right" | "both";
    before: string;
    after: string;
    line: string;
    firstLine?: string;
    bold?: boolean;
    italic?: boolean;
    fontSizeHalfPoints: number;
  }
): void => {
  const pPr = getOrCreate(p, "w:pPr");

  const jc = getOrCreate(pPr, "w:jc");
  setAttr(jc, "val", layout.align);

  const spacing = getOrCreate(pPr, "w:spacing");
  setAttr(spacing, "before", layout.before);
  setAttr(spacing, "after", layout.after);
  setAttr(spacing, "line", layout.line);
  setAttr(spacing, "lineRule", "auto");

  const ind = getOrCreate(pPr, "w:ind");
  setAttr(ind, "left", "0");
  setAttr(ind, "right", "0");

  if (layout.firstLine) {
    setAttr(ind, "firstLine", layout.firstLine);
  } else {
    ind.removeAttributeNS(W_NS, "firstLine");
    ind.removeAttribute("w:firstLine");
  }

  ind.removeAttributeNS(W_NS, "hanging");
  ind.removeAttribute("w:hanging");

  setPreservedParagraphRunStyle(
    p,
    opts,
    layout.fontSizeHalfPoints,
    layout.bold,
    layout.italic
  );
};

const normalizePreservedAttachmentTablesSafely = (
  fragment: DocumentFragment,
  opts: any
): void => {
  const tables = Array.from(
    (fragment as any).querySelectorAll
      ? (fragment as any).querySelectorAll("tbl, w\\:tbl")
      : []
  ) as Element[];

  const fallbackTables =
    tables.length > 0
      ? tables
      : Array.from(fragment.childNodes).filter(
          node =>
            node.nodeType === 1 &&
            getXmlNodeLocalName(node) === "tbl"
        ) as Element[];

  for (const tbl of fallbackTables) {
    if (
      isSingleTopBorderDecorationTableForAttachment(tbl)
    ) {
      continue;
    }

    const paragraphs = Array.from(
      tbl.getElementsByTagNameNS(W_NS, "p")
    );

    for (const p of paragraphs) {
      const pPr = getOrCreate(p, "w:pPr");

      const spacing = getOrCreate(pPr, "w:spacing");
      setAttr(spacing, "before", "0");
      setAttr(spacing, "after", "0");
      setAttr(
        spacing,
        "line",
        String(
          Math.round(
            opts.paragraph.lineSpacing * 240
          )
        )
      );
      setAttr(spacing, "lineRule", "auto");

      const ind = getOrCreate(pPr, "w:ind");
      ind.removeAttributeNS(W_NS, "firstLine");
      ind.removeAttribute("w:firstLine");
      ind.removeAttributeNS(W_NS, "hanging");
      ind.removeAttribute("w:hanging");

      setPreservedParagraphRunStyle(
        p,
        opts,
        opts.font.sizeTable * 2
      );
    }
  }
};

/**
 * Nhận diện khoản hoặc điểm nằm trong nội dung
 * của một Điều:
 * - 1. ...
 * - 2) ...
 * - 1.1. ...
 * - a) ...
 * - b. ...
 * - đ) ...
 */
const isPreservedAttachmentNumberedContentParagraph = (
  text: string
): boolean => {
  const raw =
    String(text || "")
      .replace(/\s+/g, " ")
      .trim();

  return /^(?:\d+(?:\.\d+)*[.)]|[a-zđ][.)])\s+\S/i
    .test(raw);
};

/**
 * forceParagraphBold tạo w:b/w:bCs trong:
 * w:pPr → w:rPr.
 *
 * Đây là dấu hiệu đang được dùng để bảo toàn
 * các đề mục thật như:
 * 1. Nhắc nhở
 * 2. Khiển trách
 */
const hasPreservedAttachmentParagraphLevelBold = (
  paragraph: Element
): boolean => {
  const paragraphProperties =
    getNodes(
      paragraph,
      "pPr"
    )[0];

  if (!paragraphProperties) {
    return false;
  }

  const paragraphRunProperties =
    getNodes(
      paragraphProperties,
      "rPr"
    )[0];

  if (!paragraphRunProperties) {
    return false;
  }

  return (
    getNodes(
      paragraphRunProperties,
      "b"
    ).length > 0 ||
    getNodes(
      paragraphRunProperties,
      "bCs"
    ).length > 0
  );
};

/**
 * Chỉ coi paragraph là bị đậm sai khi toàn bộ
 * các run có nội dung đều đang mang w:b/w:bCs.
 *
 * Không xóa những trường hợp người dùng chỉ
 * chủ động bôi đậm một từ hoặc một cụm từ.
 */
const isPreservedAttachmentParagraphFullyBoldAtRunLevel = (
  paragraph: Element
): boolean => {
  const contentRuns =
    getNodes(
      paragraph,
      "r"
    ).filter(run =>
      getXmlNodeText(run)
        .trim()
        .length > 0
    );

  if (contentRuns.length === 0) {
    return false;
  }

  return contentRuns.every(run => {
    const runProperties =
      getNodes(
        run,
        "rPr"
      )[0];

    if (!runProperties) {
      return false;
    }

    return (
      getNodes(
        runProperties,
        "b"
      ).length > 0 ||
      getNodes(
        runProperties,
        "bCs"
      ).length > 0
    );
  });
};

/**
 * Chỉ xóa w:b/w:bCs ở cấp run.
 * Không thay font, cỡ chữ, spacing, căn lề
 * hoặc thụt đầu dòng của paragraph.
 */
const removePreservedAttachmentRunBold = (
  paragraph: Element
): void => {
  const runs =
    getNodes(
      paragraph,
      "r"
    );

  for (const run of runs) {
    const runProperties =
      getNodes(
        run,
        "rPr"
      )[0];

    if (!runProperties) {
      continue;
    }

    removeBoldNode(
      runProperties
    );
  }
};
const formatPreservedAttachmentFragmentSafely = (
  fragment: DocumentFragment,
  opts: any
): void => {
  removeInsertedLineShapesFromElement(fragment);

  // Xóa paragraph rỗng và bảng đường kẻ trang trí rỗng
  // ở cấp trực tiếp của phần văn bản được bảo vệ.
  const directChildren = Array.from(fragment.childNodes);

  for (const node of directChildren) {
    if (node.nodeType !== 1) continue;

    const el = node as Element;
    const local = getXmlNodeLocalName(el);

    const text = Array.from(
      el.getElementsByTagNameNS(W_NS, "t")
    )
      .map(textNode => textNode.textContent || "")
      .join("")
      .replace(
        /[\s\u00A0\u200B-\u200D\uFEFF]+/g,
        ""
      );

    const hasSectPr =
      el.getElementsByTagNameNS(W_NS, "sectPr")
        .length > 0;

    const hasPageBreak =
  hasExplicitPageBreak(el);

    if (
      local === "p" &&
      text.length === 0 &&
      !hasSectPr &&
      !hasPageBreak
    ) {
      el.parentNode?.removeChild(el);
      continue;
    }

    if (
      local === "tbl" &&
      text.length === 0 &&
      isSingleTopBorderDecorationTableForAttachment(el)
    ) {
      el.parentNode?.removeChild(el);
    }
  }

  const lineTwips = String(
    Math.round(opts.paragraph.lineSpacing * 240)
  );

  const afterTwips = String(
    Math.round(
      opts.paragraph.after * TWIPS_PER_PT
    )
  );

  const firstLineTwips = String(
    Math.round(
      opts.paragraph.indent * TWIPS_PER_CM
    )
  );

  const normalSize = opts.font.sizeNormal * 2;

  const bodyLevelParagraphs = Array.from(
    fragment.childNodes
  ).filter(
    node =>
      node.nodeType === 1 &&
      getXmlNodeLocalName(node) === "p"
  ) as Element[];

  let hasStartedAttachmentNote = false;
  let passedAttachmentNote = false;

  /**
   * Từ paragraph “Điều 1.” hoặc “Điều 1:”
   * trở đi là nội dung chính của văn bản
   * kèm theo.
   *
   * Vùng này phải bảo toàn định dạng gốc:
   * - không ép đậm khoản, điểm;
   * - không thay spacing;
   * - không thay căn lề;
   * - không thay thụt đầu dòng.
   */
  let hasEnteredArticleContent = false;

  for (const p of bodyLevelParagraphs) {
    const text = getXmlNodeText(p).trim();

    if (!text) continue;

        if (
      isArticleLineForSpecialDecision(
        text
      )
    ) {
      hasEnteredArticleContent = true;
    }

    /**
     * Bảo toàn nguyên trạng toàn bộ nội dung
     * từ Điều đầu tiên trở đi.
     *
     * Các đoạn:
     *   Điều 1. ...
     *   1. ...
     *   2. ...
     *   a) ...
     *   b. ...
     *   - ...
     *
     * không đi qua logic nhận diện heading
     * và không bị applyPreservedParagraphLayout
     * ghi đè định dạng.
     */
    if (hasEnteredArticleContent) {
      const shouldRemoveMistakenBold =
        isPreservedAttachmentNumberedContentParagraph(
          text
        ) &&
        !hasPreservedAttachmentParagraphLevelBold(
          p
        ) &&
        isPreservedAttachmentParagraphFullyBoldAtRunLevel(
          p
        );

      if (shouldRemoveMistakenBold) {
        removePreservedAttachmentRunBold(
          p
        );
      }

      continue;
    }

    const isAttachmentNoteStart =
      isAttachmentNoteStartLineForPreservedDecision(
        text
      );

    const isAttachmentNoteContinuation =
      hasStartedAttachmentNote &&
      !passedAttachmentNote &&
      isAttachmentNoteContinuationLineForPreservedDecision(
        text
      );

    if (
      isAttachmentNoteStart ||
      isAttachmentNoteContinuation
    ) {
      applyPreservedParagraphLayout(
        p,
        opts,
        {
          align: "center",
          before: "0",
          after: "0",
          line: "240",
          firstLine: "0",
          fontSizeHalfPoints: normalSize,
          bold: false,
          italic: true
        }
      );
      if (isAttachmentNoteStart) {
        hasStartedAttachmentNote = true;
      }

      if (text.includes(")")) {
        passedAttachmentNote = true;
      }

      continue;
    }

    if (isPreservedAttachmentHeadingText(text)) {
      const isIndentedHeading =
        isIndentedContentHeadingForSpecialDecision(
          text
        );

      const isAttachmentLeadInTitle =
        !hasStartedAttachmentNote;

      applyPreservedParagraphLayout(
        p,
        opts,
        {
          align: isIndentedHeading
            ? "both"
            : "center",
          before: isAttachmentLeadInTitle
            ? "0"
            : "240",
          after: isAttachmentLeadInTitle
            ? "0"
            : "120",
          line: isAttachmentLeadInTitle
            ? "240"
            : lineTwips,
          firstLine: isIndentedHeading
            ? firstLineTwips
            : isAttachmentLeadInTitle
              ? "0"
              : undefined,
          fontSizeHalfPoints: normalSize,
          bold: true,
          italic: false
        }
      );

      continue;
    }

    applyPreservedParagraphLayout(
      p,
      opts,
      {
        align: "both",
        before: "240",
        after: afterTwips,
        line: lineTwips,
        firstLine: firstLineTwips,
        fontSizeHalfPoints: normalSize,
        bold: undefined,
        italic: undefined
      }
    );
  }

  normalizePreservedAttachmentTablesSafely(
    fragment,
    opts
  );
};

const decoratePreservedAttachmentFragmentLeadIn = (
  docRef: Document,
  fragment: DocumentFragment,
  opts: any
): void => {
  const children = Array.from(fragment.childNodes).filter(
    (node): node is Element => node.nodeType === 1
  );

  if (children.length === 0) return;

  let titleIndex = -1;

  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    const local = getXmlNodeLocalName(el).toLowerCase();

    if (local !== "p") continue;

    const text = getXmlNodeText(el).trim();

    if (!text) continue;
    if (
      isAttachmentNoteStartLineForPreservedDecision(text)
    ) {
      continue;
    }

    titleIndex = i;
    break;
  }

  if (titleIndex < 0) return;

  let noteStart = -1;
  let noteEnd = -1;

  for (
    let i = titleIndex + 1;
    i < Math.min(children.length, titleIndex + 8);
    i++
  ) {
    const el = children[i];
    const local = getXmlNodeLocalName(el).toLowerCase();

    if (local !== "p") {
      if (noteStart >= 0) break;
      continue;
    }

    const text = getXmlNodeText(el).trim();

    if (!text) {
      if (noteStart >= 0) break;
      continue;
    }

    if (noteStart < 0) {
      if (
        isAttachmentNoteStartLineForPreservedDecision(text)
      ) {
        noteStart = i;
        noteEnd = i;

        if (text.includes(")")) break;
      } else if (i > titleIndex + 3) {
        break;
      }
    } else if (
      isAttachmentNoteContinuationLineForPreservedDecision(
        text
      )
    ) {
      noteEnd = i;

      if (text.includes(")")) break;
    } else {
      break;
    }
  }

  // Nếu không có dòng "(Ban hành kèm theo...)",
  // lấy dòng đầu tiên sau tên loại văn bản làm trích yếu.
  if (noteStart < 0 || noteEnd < 0) {
    for (
      let i = titleIndex + 1;
      i < Math.min(children.length, titleIndex + 5);
      i++
    ) {
      const el = children[i];
      const local = getXmlNodeLocalName(el).toLowerCase();

      if (local !== "p") continue;

      const text = getXmlNodeText(el).trim();

      if (!text) continue;
      if (isPreservedAttachmentHeadingText(text)) break;

      noteStart = i;
      noteEnd = i;
      break;
    }
  }

  if (noteStart < 0 || noteEnd < 0) return;

  // Xóa các bảng đường kẻ trang trí cũ.
  Array.from(fragment.childNodes)
    .filter(node =>
      isSingleTopBorderDecorationTableForAttachment(node)
    )
    .forEach(node => fragment.removeChild(node));

  const refreshedChildren = Array.from(
    fragment.childNodes
  ).filter(
    (node): node is Element => node.nodeType === 1
  );

  const noteEndText = getXmlNodeText(
    children[noteEnd]
  ).trim();

  const refreshedNoteEndIndex =
    refreshedChildren.findIndex(node => {
      if (getXmlNodeLocalName(node) !== "p") {
        return false;
      }

      return (
        getXmlNodeText(node).trim() === noteEndText
      );
    });

  const nextNode =
    refreshedChildren
      .slice(Math.max(refreshedNoteEndIndex + 1, 0))
      .find(node => {
        const local =
          getXmlNodeLocalName(node);

        if (local === "tbl") {
          return !isSingleTopBorderDecorationTableForAttachment(
            node
          );
        }

        if (local !== "p") {
          return false;
        }

        const text =
          getXmlNodeText(node).trim();

        if (!text) {
          return false;
        }

        if (
          isAttachmentNoteStartLineForPreservedDecision(
            text
          )
        ) {
          return false;
        }

        if (
          isAttachmentNoteContinuationLineForPreservedDecision(
            text
          )
        ) {
          return false;
        }

        return true;
      }) || null;

  const lineTable =
    createSingleTopBorderLineTableForAttachment(
      docRef,
      String(Math.round(3.5 * TWIPS_PER_CM)),
      "6",
      "0",
      "397"
    );

  if (nextNode) {
    fragment.insertBefore(
      lineTable,
      nextNode
    );

    if (
      getXmlNodeLocalName(
        nextNode
      ) === "p"
    ) {
      const nextText =
        getXmlNodeText(
          nextNode
        ).trim();

      /**
       * Paragraph bắt đầu bằng “Điều 1.”,
       * “Điều 1:”, “Điều 2.”...
       * là nội dung chính của văn bản kèm theo.
       *
       * Không được căn giữa, thêm khoảng cách
       * hoặc ép đậm tại bước trang trí phần dẫn đầu.
       */
      const isArticleStart =
        isArticleLineForSpecialDecision(
          nextText
        );

      if (!isArticleStart) {
        applyPreservedParagraphLayout(
          nextNode,
          opts,
          {
            align: "center",
            before: "360",
            after: "120",
            line: "276",
            fontSizeHalfPoints:
              opts.font.sizeNormal * 2,
            bold: true,
            italic: false
          }
        );
      }
    }
  } else {
    fragment.appendChild(
      lineTable
    );
  }
};

const enforceLeadInUnderlineGapAfterAssembly = (
  docRef: Document,
  root: Element,
  opts: any
): number => {
  const UNDERLINE_WIDTH_TWIPS = "1701";
  const UNDERLINE_ROW_HEIGHT_TWIPS = "397"; // xấp xỉ 0,7 cm
  const CONTENT_AFTER_TWIPS = "120";

  const LINE_TWIPS = String(
    Math.round(opts.paragraph.lineSpacing * 240)
  );

  const FIRST_LINE_TWIPS = String(
    Math.round(
      opts.paragraph.indent * TWIPS_PER_CM
    )
  );

  const NORMAL_SIZE = opts.font.sizeNormal * 2;

  const normalizeText = (value: string): string =>
    normalizeForSpecialDecisionDetect(value)
      .replace(/\s+/g, " ")
      .trim();

  const isDocumentTypeTitleText = (
    text: string
  ): boolean => {
    const t = normalizeText(text);

    return [
      "KE HOACH",
      "BAO CAO",
      "TO TRINH",
      "THONG BAO",
      "QUYET DINH",
      "CONG VAN",
      "BIEN BAN",
      "PHUONG AN",
      "DE AN",
      "QUY CHE",
      "NOI QUY"
    ].includes(t);
  };

    const isExplicitlyCenteredParagraph = (
    paragraph: Element
  ): boolean => {
    const paragraphProperties = Array.from(
      paragraph.getElementsByTagNameNS(
        W_NS,
        "pPr"
      )
    )[0];

    if (!paragraphProperties) {
      return false;
    }

    const alignment = Array.from(
      paragraphProperties.getElementsByTagNameNS(
        W_NS,
        "jc"
      )
    )[0];

    if (!alignment) {
      return false;
    }

    const value =
      alignment.getAttributeNS(
        W_NS,
        "val"
      ) ||
      alignment.getAttribute(
        "w:val"
      ) ||
      alignment.getAttribute(
        "val"
      ) ||
      "";

    return value === "center";
  };

  const isSchoolSummaryBoundaryText = (
    text: string
  ): boolean => {
    const normalized =
      normalizeForSpecialDecisionDetect(
        text
      );

    return (
      isSchoolDecisionAuthorityLineForSpecialDecision(
        text
      ) ||
      isDecisionLegalBasisLineForSpecialDecision(
        text
      ) ||
      normalized.startsWith(
        "KINH GUI"
      ) ||
      normalized.startsWith(
        "DONG KINH GUI"
      ) ||
      normalized.startsWith(
        "HOM NAY"
      ) ||
      normalized.startsWith(
        "THOI GIAN:"
      ) ||
      normalized.startsWith(
        "NOI NHAN"
      )
    );
  };

  const isSafeRemovableEmptyParagraph = (
    el: Element
  ): boolean => {
    if (getXmlNodeLocalName(el) !== "p") {
      return false;
    }

    const text = getXmlNodeText(el)
      .replace(
        /[\s\u00A0\u200B-\u200D\uFEFF]+/g,
        ""
      )
      .trim();

    if (text.length > 0) return false;

    if (
      el.getElementsByTagNameNS(W_NS, "sectPr")
        .length > 0
    ) {
      return false;
    }

    if (
      el.getElementsByTagNameNS(W_NS, "drawing")
        .length > 0
    ) {
      return false;
    }

    if (
      el.getElementsByTagNameNS(W_NS, "pict")
        .length > 0
    ) {
      return false;
    }

    if (
      el.getElementsByTagNameNS(W_NS, "object")
        .length > 0
    ) {
      return false;
    }

    if (hasExplicitPageBreak(el)) {
  return false;
}

    return true;
  };

    /**
   * Nhận diện đường phân cách cũ được tạo bằng
   * các ký tự "-", "—", "_", "*" trong văn bản School.
   *
   * Chỉ áp dụng cho paragraph thuần văn bản;
   * không xóa paragraph chứa ngắt trang, hình vẽ,
   * đối tượng hoặc thuộc tính Section.
   */
  const isSchoolTextSeparatorParagraph = (
    el: Element
  ): boolean => {
    if (
      getXmlNodeLocalName(el) !== "p"
    ) {
      return false;
    }

    if (
      el.getElementsByTagNameNS(
        W_NS,
        "sectPr"
      ).length > 0 ||
      el.getElementsByTagNameNS(
        W_NS,
        "drawing"
      ).length > 0 ||
      el.getElementsByTagNameNS(
        W_NS,
        "pict"
      ).length > 0 ||
      el.getElementsByTagNameNS(
        W_NS,
        "object"
      ).length > 0 ||
      hasExplicitPageBreak(el)
    ) {
      return false;
    }

    const compactText =
      getXmlNodeText(el)
        .replace(
          /[\s\u00A0\u200B-\u200D\uFEFF]+/g,
          ""
        )
        .replace(
          /[‐-‒–—―−]/g,
          "-"
        );

    return /^[-_*]{3,}$/.test(
      compactText
    );
  };

  const directChildren = Array.from(
    root.childNodes
  ).filter(
    node => node.nodeType === 1
  ) as Element[];

  let fixed = 0;

  for (
    let i = 0;
    i < directChildren.length;
    i++
  ) {
    const titleNode = directChildren[i];

    if (
      getXmlNodeLocalName(titleNode) !== "p"
    ) {
      continue;
    }

    const titleText =
      getXmlNodeText(titleNode).trim();

    if (!isDocumentTypeTitleText(titleText)) {
      continue;
    }

        let leadInNode: Element | null =
      null;

    let leadInIndex = -1;

    let leadInEndNode: Element | null =
      null;

    let leadInEndIndex = -1;

    // Giữ nguyên cách nhận diện hiện có:
    // dòng văn bản đầu tiên ngay sau tên
    // loại văn bản là ứng viên trích yếu.
    for (
      let j = i + 1;
      j <
      Math.min(
        directChildren.length,
        i + 8
      );
      j++
    ) {
      const node = directChildren[j];

      const local =
        getXmlNodeLocalName(node);

      if (
        local === "tbl" &&
        isSingleTopBorderDecorationTableForAttachment(
          node
        )
      ) {
        continue;
      }

      if (local !== "p") {
        continue;
      }

      const text =
        getXmlNodeText(node).trim();

      if (!text) {
        continue;
      }

      if (
        isDocumentTypeTitleText(text)
      ) {
        continue;
      }

      if (
        isIndentedContentHeadingForSpecialDecision(
          text
        )
      ) {
        break;
      }

      leadInNode = node;
      leadInIndex = j;
      leadInEndNode = node;
      leadInEndIndex = j;
      break;
    }

    if (
      !leadInNode ||
      leadInIndex < 0 ||
      !leadInEndNode ||
      leadInEndIndex < 0
    ) {
      continue;
    }

    // Bổ sung cách nhận diện:
    // các paragraph liền sau trích yếu đầu tiên
    // và được căn giữa tiếp tục thuộc cùng
    // một khối trích yếu.
    for (
      let j = leadInIndex + 1;
      j <
      Math.min(
        directChildren.length,
        leadInIndex + 8
      );
      j++
    ) {
      const node = directChildren[j];

      const local =
        getXmlNodeLocalName(node);

      // Đường gạch hiện có đánh dấu
      // điểm kết thúc khối trích yếu.
      if (local === "tbl") {
        break;
      }

      if (local !== "p") {
        continue;
      }

      const text =
        getXmlNodeText(node).trim();

      if (!text) {
        continue;
      }

      if (
        isDocumentTypeTitleText(text) ||
        isIndentedContentHeadingForSpecialDecision(
          text
        ) ||
        isSchoolSummaryBoundaryText(
          text
        )
      ) {
        break;
      }

      if (
        !isExplicitlyCenteredParagraph(
          node
        )
      ) {
        break;
      }

      leadInEndNode = node;
      leadInEndIndex = j;
    }

    let contentStartNode: Element | null =
      null;

    // Tìm nội dung đầu tiên sau toàn bộ
    // khối trích yếu, không chỉ sau dòng đầu.
    for (
      let k = leadInEndIndex + 1;
      k <
      Math.min(
        directChildren.length,
        leadInEndIndex + 12
      );
      k++
    ) {
      const node = directChildren[k];

      const local =
        getXmlNodeLocalName(node);

      if (
        local === "tbl" &&
        isSingleTopBorderDecorationTableForAttachment(
          node
        )
      ) {
        continue;
      }

      if (local !== "p") {
        continue;
      }

      const text =
        getXmlNodeText(node).trim();

      if (!text) {
        continue;
      }

      // Paragraph chỉ chứa dấu gạch là
      // đường phân cách cũ của văn bản School,
      // không phải nội dung chính.
      if (
        isSchoolTextSeparatorParagraph(
          node
        )
      ) {
        continue;
      }

      if (
        isDocumentTypeTitleText(text)
      ) {
        continue;
      }

      contentStartNode = node;
      break;
    }

    if (!contentStartNode) {
      continue;
    }

    // Xóa đường kẻ cũ hoặc đoạn rỗng
    // giữa trích yếu và nội dung đầu tiên.
    let cursor =
      leadInEndNode.nextSibling;

    while (
      cursor &&
      cursor !== contentStartNode
    ) {
      const next = cursor.nextSibling;

      if (cursor.nodeType === 1) {
        const el = cursor as Element;
        const local =
          getXmlNodeLocalName(el);

        if (
          (
            local === "tbl" &&
            isSingleTopBorderDecorationTableForAttachment(
              el
            )
          ) ||
          isSafeRemovableEmptyParagraph(
            el
          ) ||
          isSchoolTextSeparatorParagraph(
            el
          )
        ) {
          root.removeChild(cursor);
        }
      }

      cursor = next;
    }

    // Chèn duy nhất một đường kẻ
    // giữa trích yếu và nội dung.
    const underlineTable =
      createSingleTopBorderLineTableForAttachment(
        docRef,
        UNDERLINE_WIDTH_TWIPS,
        "6",
        "0",
        UNDERLINE_ROW_HEIGHT_TWIPS
      );

    root.insertBefore(
      underlineTable,
      contentStartNode
    );

    const contentStartText =
      getXmlNodeText(
        contentStartNode
      ).trim();

    const isAuthorityLine =
      isSchoolDecisionAuthorityLineForSpecialDecision(
        contentStartText
      );

    if (isAuthorityLine) {
      const pPr = getOrCreate(
        contentStartNode,
        "w:pPr"
      );

      const jc = getOrCreate(
        pPr,
        "w:jc"
      );

      setAttr(
        jc,
        "val",
        "center"
      );

      const ind = getOrCreate(
        pPr,
        "w:ind"
      );

      setAttr(ind, "left", "0");
      setAttr(ind, "right", "0");
      setAttr(ind, "firstLine", "0");

      ind.removeAttributeNS(
        W_NS,
        "hanging"
      );

      ind.removeAttribute(
        "w:hanging"
      );

      fixed++;
      continue;
    }

    const isHeading =
      isIndentedContentHeadingForSpecialDecision(
        contentStartText
      );

    applyPreservedParagraphLayout(
      contentStartNode,
      opts,
      {
        align: "both",
        before: "0",
        after: CONTENT_AFTER_TWIPS,
        line: LINE_TWIPS,
        firstLine: FIRST_LINE_TWIPS,
        fontSizeHalfPoints: NORMAL_SIZE,
        bold: isHeading
          ? true
          : undefined,
        italic: false
      }
    );

    fixed++;
  }

  return fixed;
};

const createTitleUnderlineFrag = (
  docRef: Document,
  protectedElements: Set<Element>
): DocumentFragment => {
  const frag = docRef.createDocumentFragment();

  const tbl = docRef.createElementNS(W_NS, "w:tbl");

  const tblPr = docRef.createElementNS(W_NS, "w:tblPr");
  tbl.appendChild(tblPr);

  const jcTbl = docRef.createElementNS(W_NS, "w:jc");
  setAttr(jcTbl, "val", "center");
  tblPr.appendChild(jcTbl);

  const tblW = docRef.createElementNS(W_NS, "w:tblW");
  setAttr(tblW, "w", "1500");
  setAttr(tblW, "type", "dxa");
  tblPr.appendChild(tblW);

  const tblLayout = docRef.createElementNS(
    W_NS,
    "w:tblLayout"
  );
  setAttr(tblLayout, "type", "fixed");
  tblPr.appendChild(tblLayout);

  const tblGrid = docRef.createElementNS(
    W_NS,
    "w:tblGrid"
  );

  const gridCol = docRef.createElementNS(
    W_NS,
    "w:gridCol"
  );
  setAttr(gridCol, "w", "1500");

  tblGrid.appendChild(gridCol);
  tbl.appendChild(tblGrid);

  const tr = docRef.createElementNS(W_NS, "w:tr");
  tbl.appendChild(tr);

  const trPr = docRef.createElementNS(W_NS, "w:trPr");

  const trHeight = docRef.createElementNS(
    W_NS,
    "w:trHeight"
  );
  setAttr(
    trHeight,
    "val",
    String(Math.round(0.1 * TWIPS_PER_CM))
  );
  setAttr(trHeight, "hRule", "exact");

  trPr.appendChild(trHeight);
  tr.appendChild(trPr);

  const tc = docRef.createElementNS(W_NS, "w:tc");
  tr.appendChild(tc);

  const tcPr = docRef.createElementNS(W_NS, "w:tcPr");
  tc.appendChild(tcPr);

  const tcW = docRef.createElementNS(W_NS, "w:tcW");
  setAttr(tcW, "w", "1500");
  setAttr(tcW, "type", "dxa");
  tcPr.appendChild(tcW);

  const tcMar = docRef.createElementNS(W_NS, "w:tcMar");

  ["top", "bottom", "left", "right"].forEach(side => {
    const mar = docRef.createElementNS(
      W_NS,
      `w:${side}`
    );

    setAttr(mar, "w", "0");
    setAttr(mar, "type", "dxa");
    tcMar.appendChild(mar);
  });

  tcPr.appendChild(tcMar);

  const tcBorders = docRef.createElementNS(
    W_NS,
    "w:tcBorders"
  );

  const top = docRef.createElementNS(W_NS, "w:top");
  setAttr(top, "val", "single");
  setAttr(top, "sz", "6");
  setAttr(top, "space", "0");
  setAttr(top, "color", "000000");

  tcBorders.appendChild(top);
  tcPr.appendChild(tcBorders);

  const p = docRef.createElementNS(W_NS, "w:p");

  const pPr = docRef.createElementNS(W_NS, "w:pPr");
  p.appendChild(pPr);

  const spacing = docRef.createElementNS(
    W_NS,
    "w:spacing"
  );
  setAttr(spacing, "before", "0");
  setAttr(spacing, "after", "120");
  setAttr(spacing, "line", "2");
  setAttr(spacing, "lineRule", "exact");

  pPr.appendChild(spacing);

  tc.appendChild(p);
  protectedElements.add(p);

  frag.appendChild(tbl);

  return frag;
};

export const insertSchoolTitleUnderlineFallback = (
  docRef: Document,
  targetNode: Element,
  nextNode: ChildNode | null,
  protectedElements: Set<Element>,
  options: any
): void => {
  if (!isSchoolDocumentOptions(options)) {
    return;
  }

  const underlineFrag =
  createTitleUnderlineFrag(
    docRef,
    protectedElements
  );

  if (nextNode) {
    targetNode.parentNode?.insertBefore(
      underlineFrag,
      nextNode
    );
  } else {
    targetNode.parentNode?.appendChild(
      underlineFrag
    );
  }
};

const isSchoolDocumentOptions = (
  options: any
): boolean => {
  return (
    options?.headerType === HeaderType.SCHOOL ||
    options?.headerType === HeaderType.DEPARTMENT
  );
};

const enforceFinalSchoolDecisionAuthorityLayout = (
  targetBody: Element,
  options: any
): void => {
  if (!isSchoolDocumentOptions(options)) {
    return;
  }

  const blocks =
    getDirectChildElements(targetBody);

  const hasDecisionDocument = blocks.some(
    block =>
      isMainDecisionCommandForSpecialDecision(
        getXmlNodeText(block)
      )
  );

  if (!hasDecisionDocument) {
    return;
  }

  for (const block of blocks) {
    if (
      getXmlNodeLocalName(block) !== "p"
    ) {
      continue;
    }

    const text =
      getXmlNodeText(block).trim();

    if (
      !isSchoolDecisionAuthorityLineForSpecialDecision(
        text
      )
    ) {
      continue;
    }

    const pPr = getOrCreate(
      block,
      "w:pPr"
    );

    const jc = getOrCreate(
      pPr,
      "w:jc"
    );

    setAttr(jc, "val", "center");

    const ind = getOrCreate(
      pPr,
      "w:ind"
    );

    setAttr(ind, "left", "0");
    setAttr(ind, "right", "0");
    setAttr(ind, "firstLine", "0");

    ind.removeAttributeNS(
      W_NS,
      "hanging"
    );

    ind.removeAttribute(
      "w:hanging"
    );

    const spacing = getOrCreate(
      pPr,
      "w:spacing"
    );

    setAttr(spacing, "before", "0");
    setAttr(spacing, "after", "360");
    setAttr(spacing, "line", "240");
    setAttr(spacing, "lineRule", "auto");

    break;
  }
};

export const enforceSchoolLeadInUnderlineGapIfApplicable = (
  docRef: Document,
  root: Element,
  options: any
): number => {
  if (!isSchoolDocumentOptions(options)) {
    return 0;
  }

  const fixed =
    enforceLeadInUnderlineGapAfterAssembly(
      docRef,
      root,
      options
    );

  enforceFinalSchoolDecisionAuthorityLayout(
    root,
    options
  );

  return fixed;
};

const createSchoolHeaderTemplate = (
  doc: Document,
  options: any
): Node => {
  const headerType =
    options?.headerType === HeaderType.DEPARTMENT
      ? HeaderType.DEPARTMENT
      : HeaderType.SCHOOL;

  return createHeaderTemplate(doc, {
    ...options,
    headerType
  });
};

export const createSchoolHeaderTemplateIfApplicable = (
  doc: Document,
  options: any
): Node | null => {
  if (!isSchoolDocumentOptions(options)) {
    return null;
  }

  return createSchoolHeaderTemplate(
    doc,
    options
  );
};

/**
 * Chuẩn hóa text chỉ để nhận diện chính xác
 * bảng chữ ký cũ của Biên bản School.
 *
 * Không sử dụng hàm này để định dạng nội dung.
 */
const normalizeSchoolMinutesSignatureDetectText = (
  value: string
): string => {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .replace(/[\u00A0\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
};

/**
 * Lấy các paragraph có nội dung trong một ô.
 * Các paragraph trống dành cho khoảng ký tên
 * không được tính là nội dung.
 */
const getSchoolMinutesSignatureCellLines = (
  cell: Element
): string[] => {
  return getParagraphTextsForSpecialDecision(
    cell
  )
    .map(text =>
      normalizeSchoolMinutesSignatureDetectText(
        text
      )
    )
    .filter(text => text.length > 0);
};

/**
 * Kiểm tra dòng sau chức danh có hình thức
 * giống họ tên người ký.
 *
 * Đây chỉ là chốt an toàn chống xóa nhầm
 * bảng dữ liệu có từ THƯ KÝ hoặc CHỦ TỌA.
 */
const isLikelySchoolMinutesSignerName = (
  value: string
): boolean => {
  const normalized =
    normalizeSchoolMinutesSignatureDetectText(
      value
    );

  if (!normalized) {
    return false;
  }

  if (
    normalized.length < 3 ||
    normalized.length > 80
  ) {
    return false;
  }

  if (/[0-9]/.test(normalized)) {
    return false;
  }

  const forbiddenTexts = [
    "NOI NHAN",
    "THU KY",
    "CHU TOA",
    "NOI DUNG",
    "GHI CHU",
    "HO VA TEN",
    "CHUC VU",
    "STT",
    "THOI GIAN",
    "DIA DIEM"
  ];

  if (
    forbiddenTexts.some(text =>
      normalized.includes(text)
    )
  ) {
    return false;
  }

  const words =
    normalized
      .split(/\s+/)
      .filter(Boolean);

  return (
    words.length >= 2 &&
    words.length <= 8 &&
    /^[A-Z\s'-]+$/.test(normalized)
  );
};

/**
 * Một ô chữ ký hợp lệ chỉ được có:
 * - dòng đầu là chức danh chính xác;
 * - tối đa một dòng họ tên phía dưới.
 */
const isExactSchoolMinutesSignatureCell = (
  cell: Element,
  requiredRole: "THU KY" | "CHU TOA"
): boolean => {
  const lines =
    getSchoolMinutesSignatureCellLines(
      cell
    );

  if (
    lines.length < 1 ||
    lines.length > 2
  ) {
    return false;
  }

  if (lines[0] !== requiredRole) {
    return false;
  }

  if (lines.length === 1) {
    return true;
  }

  return isLikelySchoolMinutesSignerName(
    lines[1]
  );
};

/**
 * Kiểm tra bảng có đúng cấu trúc chữ ký
 * Biên bản cũ hay không.
 *
 * Không sử dụng includes("THƯ KÝ") đơn thuần,
 * vì có thể xóa nhầm bảng dữ liệu.
 */
const isExactExistingSchoolMinutesSignatureTable = (
  table: Element
): boolean => {
  if (
    getXmlNodeLocalName(table) !== "tbl"
  ) {
    return false;
  }

  /**
   * Bảng chữ ký mẫu không được chứa bảng lồng.
   */
  if (
    table.getElementsByTagNameNS(
      W_NS,
      "tbl"
    ).length > 0
  ) {
    return false;
  }

  const directRows =
    getDirectChildElements(table)
      .filter(
        child =>
          getXmlNodeLocalName(child) === "tr"
      );

  if (directRows.length !== 1) {
    return false;
  }

  const directCells =
    getDirectChildElements(
      directRows[0]
    )
      .filter(
        child =>
          getXmlNodeLocalName(child) === "tc"
      );

  if (directCells.length !== 2) {
    return false;
  }

  const leftCellIsExact =
    isExactSchoolMinutesSignatureCell(
      directCells[0],
      "THU KY"
    );

  const rightCellIsExact =
    isExactSchoolMinutesSignatureCell(
      directCells[1],
      "CHU TOA"
    );

  return (
    leftCellIsExact &&
    rightCellIsExact
  );
};

/**
 * Chỉ coi bảng là bảng chữ ký kết thúc văn bản
 * khi sau nó không còn quá nhiều nội dung.
 *
 * Chốt này ngăn xóa một bảng dữ liệu tương tự
 * nằm giữa nội dung Biên bản.
 */
const isSchoolMinutesSignatureTableNearDocumentEnd = (
  directBlocks: Element[],
  tableIndex: number
): boolean => {
  const meaningfulTrailingBlocks =
    directBlocks
      .slice(tableIndex + 1)
      .filter(block => {
        const localName =
          getXmlNodeLocalName(block);

        if (localName === "sectPr") {
          return false;
        }

        const text =
          getXmlNodeText(block)
            .replace(
              /[\s\u00A0\u200B-\u200D\uFEFF]+/g,
              ""
            )
            .trim();

        return text.length > 0;
      });

  return meaningfulTrailingBlocks.length <= 12;
};

/**
 * Xóa duy nhất bảng chữ ký Biên bản cũ
 * khi khớp tuyệt đối toàn bộ điều kiện.
 *
 * Không chỉnh sửa hoặc thay thế cơ chế xử lý
 * bảng biểu hiện có của ứng dụng.
 */
const removeExistingSchoolMinutesSignatureTableIfExactMatch = (
  doc: Document,
  options: any,
  docType: string
): boolean => {
  /**
   * Chốt phạm vi tuyệt đối:
   * chỉ văn bản hành chính nhà trường.
   *
   * HeaderType.DEPARTMENT không được xử lý.
   */
  const isSupportedSchoolMinutesBranch =
    options?.headerType ===
      HeaderType.SCHOOL ||
    options?.headerType ===
      HeaderType.DEPARTMENT;

  if (!isSupportedSchoolMinutesBranch) {
    return false;
  }

  const normalizedDocType =
    normalizeSchoolMinutesSignatureDetectText(
      docType ||
      options?.docType ||
      ""
    );

  const isMinutesDocument =
    options?.isMinutes === true ||
    normalizedDocType.includes(
      "BIEN BAN"
    );

  if (!isMinutesDocument) {
    return false;
  }

  const body =
    Array.from(
      doc.getElementsByTagNameNS(
        W_NS,
        "body"
      )
    )[0] ||
    Array.from(
      doc.getElementsByTagName(
        "w:body"
      )
    )[0];

  if (!body) {
    return false;
  }

  const directBlocks =
    getDirectChildElements(
      body
    );

  /**
   * Quét từ cuối văn bản lên đầu.
   * Chỉ xóa bảng cuối cùng khớp chính xác.
   */
  for (
    let index = directBlocks.length - 1;
    index >= 0;
    index--
  ) {
    const block =
      directBlocks[index];

    if (
      getXmlNodeLocalName(block) !==
      "tbl"
    ) {
      continue;
    }

    if (
      !isSchoolMinutesSignatureTableNearDocumentEnd(
        directBlocks,
        index
      )
    ) {
      continue;
    }

    if (
      !isExactExistingSchoolMinutesSignatureTable(
        block
      )
    ) {
      continue;
    }

    if (block.parentNode === body) {
      body.removeChild(block);
      return true;
    }
  }

  return false;
};

const createSchoolSignatureBlock = (
  doc: Document,
  options: any,
  docType: string,
  applyCloudDictionary?: (text: string) => string
): Element => {
  const headerType =
    options?.headerType === HeaderType.DEPARTMENT
      ? HeaderType.DEPARTMENT
      : HeaderType.SCHOOL;

  return createSignatureBlock(
    doc,
    {
      ...options,
      headerType
    },
    docType,
    applyCloudDictionary
  );
};

export const createSchoolSignatureBlockIfApplicable = (
  doc: Document,
  options: any,
  docType: string,
  applyCloudDictionary?: (text: string) => string
): Element | null => {
  if (!isSchoolDocumentOptions(options)) {
    return null;
  }
  removeExistingSchoolMinutesSignatureTableIfExactMatch(
    doc,
    options,
    docType
  );
  return createSchoolSignatureBlock(
    doc,
    options,
    docType,
    applyCloudDictionary
  );
};

const createSimpleParagraphForAttachmentHeader = (
  docRef: Document,
  text: string,
  optionsForP: {
    bold?: boolean;
    align?: "left" | "center" | "right" | "both";
    size?: number;
    fontFamily?: string;
  } = {}
): Element => {
  const p = docRef.createElementNS(W_NS, "w:p");
  const pPr = getOrCreate(p, "w:pPr");

  const jc = getOrCreate(pPr, "w:jc");
  setAttr(jc, "val", optionsForP.align || "center");

  const spacing = getOrCreate(pPr, "w:spacing");
  setAttr(spacing, "before", "0");
  setAttr(spacing, "after", "0");
  setAttr(spacing, "line", "240");
  setAttr(spacing, "lineRule", "auto");

  const r = docRef.createElementNS(W_NS, "w:r");
  const rPr = getOrCreate(r, "w:rPr");

  const fontFamily =
    optionsForP.fontFamily ||
    "Times New Roman";

  const rFonts =
    getOrCreate(
      rPr,
      "w:rFonts"
    );

  setAttr(
    rFonts,
    "ascii",
    fontFamily
  );

  setAttr(
    rFonts,
    "hAnsi",
    fontFamily
  );

  setAttr(
    rFonts,
    "cs",
    fontFamily
  );

  setAttr(
    rFonts,
    "eastAsia",
    fontFamily
  );

  const sizeVal =
    String(
      (optionsForP.size || 13) * 2
    );
  const sz = getOrCreate(rPr, "w:sz");
  setAttr(sz, "val", sizeVal);

  const szCs = getOrCreate(rPr, "w:szCs");
  setAttr(szCs, "val", sizeVal);

  if (optionsForP.bold) {
    forceBoldNode(rPr);
    forceParagraphBold(pPr);
  }

  const t = docRef.createElementNS(W_NS, "w:t");
  t.textContent = text;
  r.appendChild(t);
  p.appendChild(r);

  return p;
};

const createAttachmentSpacerParagraph = (
  docRef: Document,
  afterTwips: string = "240"
): Element => {
  const p = docRef.createElementNS(W_NS, "w:p");
  const pPr = getOrCreate(p, "w:pPr");

  const jc = getOrCreate(pPr, "w:jc");
  setAttr(jc, "val", "center");

  const spacing = getOrCreate(pPr, "w:spacing");
  setAttr(spacing, "before", "0");
  setAttr(spacing, "after", afterTwips);
  setAttr(spacing, "line", "240");
  setAttr(spacing, "lineRule", "auto");

  const r = docRef.createElementNS(W_NS, "w:r");
  const t = docRef.createElementNS(W_NS, "w:t");
  t.textContent = "";

  r.appendChild(t);
  p.appendChild(r);

  return p;
};

const restoreSchoolPreservedAttachment = (
  docRef: Document,
  targetBody: Element,
  fragment: DocumentFragment | null,
  options: any
): number | null => {
  if (!fragment) {
    return null;
  }

  formatPreservedAttachmentFragmentSafely(
    fragment,
    options
  );

  decoratePreservedAttachmentFragmentLeadIn(
    docRef,
    fragment,
    options
  );

  insertBeforeSectPrOrAppendToBody(
    targetBody,
    createPortraitSectionBreakBeforePreservedAttachment(
      docRef,
      options
    )
  );

  insertBeforeSectPrOrAppendToBody(
    targetBody,
    createAttachmentHeaderForPreservedDecision(
      docRef,
      targetBody,
      options
    )
  );

  insertBeforeSectPrOrAppendToBody(
    targetBody,
    createAttachmentSpacerParagraph(
      docRef,
      "120"
    )
  );

  insertBeforeSectPrOrAppendToBody(
    targetBody,
    fragment
  );

  return removeInsertedLineShapesFromElement(
    targetBody
  );
};

export const restoreSchoolPreservedAttachmentFromContext = (
  docRef: Document,
  targetBody: Element,
  context: SchoolPreservedAttachmentContext,
  options: any
): number | null => {
  if (options?.headerType !== HeaderType.SCHOOL) {
    return null;
  }

  return restoreSchoolPreservedAttachment(
    docRef,
    targetBody,
    context.fragment,
    options
  );
};

const createSingleTopBorderLineTableForAttachment = (
  docRef: Document,
  widthTwips: string,
  borderSize: string = "6",
  afterTwips: string = "120",
  rowHeightTwips?: string
): Element => {
  const tbl = docRef.createElementNS(W_NS, "w:tbl");
  const tblPr = getOrCreate(tbl, "w:tblPr");

  const jcTbl = getOrCreate(tblPr, "w:jc");
  setAttr(jcTbl, "val", "center");

  const tblBorders = getOrCreate(tblPr, "w:tblBorders");

  ["top", "left", "bottom", "right", "insideH", "insideV"].forEach(
    side => {
      const border = getOrCreate(tblBorders, `w:${side}`);
      setAttr(border, "val", "none");
    }
  );

  const tblW = getOrCreate(tblPr, "w:tblW");
  setAttr(tblW, "w", widthTwips);
  setAttr(tblW, "type", "dxa");

  const tblLayout = getOrCreate(tblPr, "w:tblLayout");
  setAttr(tblLayout, "type", "fixed");

  const tblGrid = getOrCreate(tbl, "w:tblGrid");
  const gridCol = docRef.createElementNS(W_NS, "w:gridCol");
  setAttr(gridCol, "w", widthTwips);
  tblGrid.appendChild(gridCol);

  const tr = docRef.createElementNS(W_NS, "w:tr");
  tbl.appendChild(tr);

  if (rowHeightTwips) {
    const trPr = getOrCreate(tr, "w:trPr");
    const trHeight = getOrCreate(trPr, "w:trHeight");
    setAttr(trHeight, "val", rowHeightTwips);
    setAttr(trHeight, "hRule", "exact");
  }

  const tc = docRef.createElementNS(W_NS, "w:tc");
  tr.appendChild(tc);

  const tcPr = getOrCreate(tc, "w:tcPr");
  const tcW = getOrCreate(tcPr, "w:tcW");
  setAttr(tcW, "w", widthTwips);
  setAttr(tcW, "type", "dxa");

  const tcMar = getOrCreate(tcPr, "w:tcMar");

  ["top", "bottom", "left", "right"].forEach(side => {
    const mar = getOrCreate(tcMar, `w:${side}`);
    setAttr(mar, "w", "0");
    setAttr(mar, "type", "dxa");
  });

  const tcBorders = getOrCreate(tcPr, "w:tcBorders");
  const top = getOrCreate(tcBorders, "w:top");
  setAttr(top, "val", "single");
  setAttr(top, "sz", borderSize);
  setAttr(top, "space", "0");
  setAttr(top, "color", "000000");

  const p = docRef.createElementNS(W_NS, "w:p");
  const pPr = getOrCreate(p, "w:pPr");

  const spacing = getOrCreate(pPr, "w:spacing");
  setAttr(spacing, "before", "0");
  setAttr(spacing, "after", afterTwips);
  setAttr(spacing, "line", "2");
  setAttr(spacing, "lineRule", "exact");

  tc.appendChild(p);

  return tbl;
};
