/**
 * Dịch vụ dành riêng cho văn bản Đảng và Chi bộ.
 *
 * Module này không được chứa logic của:
 * - HeaderType.SCHOOL
 * - HeaderType.DEPARTMENT
 *
 * Giai đoạn đầu chỉ thiết lập điểm vào riêng cho phần đầu văn bản PARTY.
 * Logic hiện tại vẫn được ủy quyền cho docSignature
 * để bảo toàn hoàn toàn hành vi đang hoạt động.
 */

import { HeaderType } from '../../types';
import { DOC_TYPE_KEYWORDS } from '../docUtils';
import { isSchoolPartyCommittee } from '../partyOrganizationService';
import {
  createHeaderTemplate,
  createSignatureBlock
} from '../docSignature';
import {
  W_NS,
  getNodes,
  getOrCreate,
  setAttr,
  removeBoldNode,
  normalizeXmlInlineTextForDetect,
  isDashOnlyLine,
  forceBoldNode,
  forceParagraphBold,
  getXmlNodeLocalName,
  getXmlNodeText,
    getDirectChildElements,
} from './docxXmlUtils';

const setPartyRunFontFamily = (
  runProperties: Element,
  fontFamily: string
): void => {
  const rFonts = getOrCreate(
    runProperties,
    "w:rFonts"
  );

  setAttr(rFonts, "ascii", fontFamily);
  setAttr(rFonts, "hAnsi", fontFamily);
  setAttr(rFonts, "cs", fontFamily);
  setAttr(rFonts, "eastAsia", fontFamily);
};

const setPartyRunFontSize = (
  runProperties: Element,
  fontSize: string
): void => {
  const sz = getOrCreate(
    runProperties,
    "w:sz"
  );

  setAttr(sz, "val", fontSize);

  const szCs = getOrCreate(
    runProperties,
    "w:szCs"
  );

  setAttr(szCs, "val", fontSize);
};

const setPartyParagraphIndent = (
  paragraphProperties: Element
): void => {
  const ind = getOrCreate(
    paragraphProperties,
    "w:ind"
  );

  setAttr(ind, "left", "0");
  setAttr(ind, "right", "0");
  setAttr(ind, "firstLine", "0");

  ind.removeAttributeNS(W_NS, "hanging");
  ind.removeAttribute("w:hanging");
};

const setPartyParagraphSpacing = (
  paragraphProperties: Element,
  before: string,
  after: string
): void => {
  const spacing = getOrCreate(
    paragraphProperties,
    "w:spacing"
  );

  setAttr(spacing, "before", before);
  setAttr(spacing, "after", after);
  setAttr(spacing, "line", "240");
  setAttr(spacing, "lineRule", "auto");
};

const setPartyParagraphAlignment = (
  paragraphProperties: Element,
  alignment: string
): void => {
  const jc = getOrCreate(
    paragraphProperties,
    "w:jc"
  );

  setAttr(jc, "val", alignment);
};

const normalizePartyDetectionText = (
  value: string,
  normalizeSeparators: boolean
): string => {
  let normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D");

  if (normalizeSeparators) {
    normalized = normalized.replace(
      /[-_]+/g,
      " "
    );
  }

  return normalized
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
};

const markOptionsAsPartyDecision = (
  options: any
): void => {
  options.headerType = HeaderType.PARTY;
  options.isChiBoDecision = true;
  options.isPartyDecision = true;

  options.specialDocumentType =
    options.specialDocumentType ||
    "quyet-dinh-chi-bo";
};

const normalizeEarlyForChiBoDecision = (
  value: string
): string => {
  return normalizePartyDetectionText(
    value,
    true
  );
};

export const applyEarlyChiBoDecisionRouting = (
  body: Element | null | undefined,
  options: any,
  logs: string[]
): void => {
  const declaredPartyOrganization = String(
    options?.orgInfo?.partyCell ||
    options?.partyOrgInfo?.partyCell ||
    options?.partyCell ||
    ''
  );

  if (
    options?.isDecision === true &&
    isSchoolPartyCommittee(
      declaredPartyOrganization
    )
  ) {
    options.headerType = HeaderType.PARTY;
    options.isPartyDecision = true;
    options.isDangUySchoolDecision = true;
    options.specialDocumentType =
      options.specialDocumentType ||
      'quyet-dinh-dang-uy';

    logs.push(
      'QuyetDinhDangUy EARLY: routed PARTY Decision to Đảng ủy school decision engine'
    );
    return;
  }

  const earlyBodyTextForChiBoDecision =
    normalizeEarlyForChiBoDecision(body?.textContent || "");

  const earlyDocTypeForChiBoDecision =
    normalizeEarlyForChiBoDecision(
      String(options?.docType || "")
    );

  const earlySpecialTypeForChiBoDecision =
    normalizeEarlyForChiBoDecision(
      String(options?.specialDocumentType || "")
    );

  const earlyHeaderTypeForChiBoDecision =
    normalizeEarlyForChiBoDecision(
      String(options?.headerType || "")
    );

  const isEarlyChiBoDecision =
    options?.isDecision === true &&
    (
      earlyBodyTextForChiBoDecision.includes("CHI BO QUYET DINH") ||
      earlyBodyTextForChiBoDecision.includes("CAP UY CHI BO") ||
      earlyBodyTextForChiBoDecision.includes("CHI UY CHI BO") ||
      earlyBodyTextForChiBoDecision.includes("CHI BO TRUONG") ||
      earlyBodyTextForChiBoDecision.includes("DANG UY XA") ||
      earlyDocTypeForChiBoDecision.includes("CHI BO") ||
      earlyDocTypeForChiBoDecision.includes("CAP UY CHI BO") ||
      earlySpecialTypeForChiBoDecision.includes("CHI BO") ||
      earlySpecialTypeForChiBoDecision.includes("CAP UY CHI BO") ||
      earlyHeaderTypeForChiBoDecision.includes("PARTY") ||
      earlyHeaderTypeForChiBoDecision.includes("DANG") ||
      earlyHeaderTypeForChiBoDecision.includes("CHI BO") ||
      (
        earlyBodyTextForChiBoDecision.includes(
          "DANG CONG SAN VIET NAM"
        ) &&
        earlyBodyTextForChiBoDecision.includes("CHI BO")
      )
    );

  if (!isEarlyChiBoDecision) return;

  markOptionsAsPartyDecision(options);

  options.docType =
  options.docType ||
  "Quyết định của cấp ủy chi bộ Đảng";

  logs.push(
    "QuyetDinhChiBo EARLY: forced HeaderType.PARTY before clean/header pipeline"
  );
};

export const removeLegacyPartyHeaderArtifacts = (
  body: Element,
  options: any
): void => {
  if (options?.headerType !== HeaderType.PARTY) return;

  const topElements = Array.from(body.childNodes).slice(0, 15);

  for (const node of topElements) {
    if (node.nodeType !== 1) continue;

    const element = node as Element;
    const nodeName = element.nodeName.replace("w:", "");

    if (nodeName !== "tbl" && nodeName !== "p") continue;

    const text = element.textContent?.toUpperCase() || "";
    const cleanText = text.replace(/^[\s\xA0]+/, "");

    const isMainTitle = DOC_TYPE_KEYWORDS.some(keyword =>
      cleanText
        .replace(/^[^A-ZÀ-Ỹ]+/, "")
        .startsWith(keyword)
    );

    if (isMainTitle && cleanText.length < 100) break;

    let isArtifact = false;

    if (
      nodeName === "tbl" &&
      cleanText.includes("ĐẢNG CỘNG SẢN")
    ) {
      isArtifact = true;
    } else if (nodeName === "p") {
      if (
        cleanText.startsWith("ĐẢNG CỘNG SẢN") ||
        cleanText.startsWith("ĐẢNG BỘ") ||
        cleanText.startsWith("CHI BỘ") ||
        /^SỐ[:\s]+.*-/i.test(cleanText) ||
        (
          cleanText.includes("NGÀY") &&
          cleanText.includes("THÁNG") &&
          cleanText.includes("NĂM") &&
          cleanText.length < 80 &&
          !cleanText.startsWith("KÍNH GỬI")
        )
      ) {
        isArtifact = true;
      }
    }

    if (isArtifact) {
      element.parentNode?.removeChild(element);
    }
  }
};

const normalizeForChiBoDecisionForce = (
  value: string
): string => {
  return normalizePartyDetectionText(
    value,
    false
  );
};

const stripBulletForChiBoDecisionForce = (
  value: string
): string => {
  return normalizeForChiBoDecisionForce(value)
    .replace(/^[-+*•—\s]+/, "")
    .trim();
};

const isChiBoDecisionLegalBasisLine = (
  text: string
): boolean => {
  const normalizedText = stripBulletForChiBoDecisionForce(text);

  return (
    normalizedText.startsWith("CAN CU") ||
    normalizedText.startsWith("XET") ||
    normalizedText.startsWith("THEO") ||
    normalizedText.startsWith("THUC HIEN")
  );
};

const isChiBoDecisionArticleOneLine = (
  text: string
): boolean => {
  const normalizedText = stripBulletForChiBoDecisionForce(text);

  return (
    /^DIEU\s+1[\.\:]/.test(normalizedText) ||
    /^DIEU\s+1\s+/.test(normalizedText)
  );
};

const isChiBoDecisionTitleLine = (
  text: string
): boolean => {
  const normalizedText = normalizeForChiBoDecisionForce(text);

  return (
    normalizedText === "QUYET DINH" ||
    normalizedText === "QUYET DINH:"
  );
};

const isPartyDocumentOptions = (
  options: any
): boolean => {
  return options?.headerType === HeaderType.PARTY;
};

export const isPartyDecisionOptions = (
  options: any
): boolean => {
  return (
    options?.isDecision === true &&
    isPartyDocumentOptions(options)
  );
};

export const getPartyDecisionSpecialLineText = (
  upperText: string
): string | null => {
  const normalizedText = String(upperText || "")
    .trim()
    .toUpperCase();

  if (
    normalizedText === "CẤP ỦY CHI BỘ" ||
    normalizedText === "CẤP UỶ CHI BỘ" ||
    normalizedText === "CHI ỦY CHI BỘ" ||
    normalizedText === "CHI UỶ CHI BỘ"
  ) {
    return "CẤP ỦY CHI BỘ";
  }

  if (
    normalizedText === "QUYẾT ĐỊNH" ||
    normalizedText === "QUYẾT ĐỊNH:"
  ) {
    return "QUYẾT ĐỊNH";
  }

  return null;
};

const isChiBoDecisionDocumentForForce = (
  body: Element,
  options: any
): boolean => {
  const declaredPartyOrganization = String(
    options?.orgInfo?.partyCell ||
    options?.partyOrgInfo?.partyCell ||
    options?.partyCell ||
    ''
  );

  if (
    isSchoolPartyCommittee(
      declaredPartyOrganization
    )
  ) {
    return false;
  }

  const allText = normalizeForChiBoDecisionForce(
    body.textContent || ""
  );

  const optionDocType = normalizeForChiBoDecisionForce(
    String(options?.docType || "")
  );

  const specialType = normalizeForChiBoDecisionForce(
    String(options?.specialDocumentType || "")
  );

  return (
    options?.isDecision === true &&
    (
      allText.includes("CHI BO QUYET DINH") ||
      allText.includes("CAP UY CHI BO") ||
      allText.includes("CHI UY CHI BO") ||
      allText.includes("CHI BO TRUONG") ||
      allText.includes("DANG UY XA") ||
      optionDocType.includes("CHI BO") ||
      optionDocType.includes("CAP UY CHI BO") ||
      specialType.includes("CHI BO") ||
      specialType.includes("CAP UY CHI BO") ||
      (
        allText.includes("DANG CONG SAN VIET NAM") &&
        allText.includes("CHI BO")
      )
    )
  );
};

export const forceNormalizeChiBoDecisionAuthorityCommand = (
  doc: Document,
  body: Element | null | undefined,
  options: any,
  logs: string[]
): void => {
  if (!body) return;

  if (!isChiBoDecisionDocumentForForce(body, options)) return;

  const blocks = Array.from(body.childNodes).filter(
    (node): node is Element => node.nodeType === 1
  );

  let firstDecisionTitleIndex = -1;
  let lastLegalBasisIndex = -1;
  let firstArticleOneIndex = -1;

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];

    if (getXmlNodeLocalName(block) !== "p") continue;

    const text = getXmlNodeText(block);

    if (!text) continue;

    if (
      firstDecisionTitleIndex < 0 &&
      isChiBoDecisionTitleLine(text)
    ) {
      firstDecisionTitleIndex = i;
      continue;
    }

    if (firstDecisionTitleIndex < 0) continue;

    if (isChiBoDecisionLegalBasisLine(text)) {
      lastLegalBasisIndex = i;
      continue;
    }

    if (
      lastLegalBasisIndex >= 0 &&
      isChiBoDecisionArticleOneLine(text)
    ) {
      firstArticleOneIndex = i;
      break;
    }
  }

  if (
    lastLegalBasisIndex < 0 ||
    firstArticleOneIndex < 0
  ) {
    return;
  }

  const zoneBlocks = blocks
    .slice(lastLegalBasisIndex + 1, firstArticleOneIndex)
    .filter(block => getXmlNodeLocalName(block) === "p");

  const insertBeforeBlock = blocks[firstArticleOneIndex];

  const hardP = doc.createElementNS(W_NS, "w:p");
  const pPr = getOrCreate(hardP, "w:pPr");

    setPartyParagraphAlignment(
    pPr,
    "center"
  );

  setPartyParagraphIndent(pPr);

  setPartyParagraphSpacing(
    pPr,
    "240",
    "240"
  );

  forceParagraphBold(pPr);

  const r = doc.createElementNS(W_NS, "w:r");
  const rPr = getOrCreate(r, "w:rPr");

  setPartyRunFontFamily(
    rPr,
    options.font.family
  );

  forceBoldNode(rPr);

  setPartyRunFontSize(
    rPr,
    "28"
  );

  const t = doc.createElementNS(W_NS, "w:t");
  t.textContent = "CẤP ỦY CHI BỘ QUYẾT ĐỊNH";

  r.appendChild(t);
  hardP.appendChild(r);

  body.insertBefore(hardP, insertBeforeBlock);

  zoneBlocks.forEach(block => {
    if (block.parentNode === body) {
      body.removeChild(block);
    }
  });

  markOptionsAsPartyDecision(options);

  logs.push(
    "QuyetDinhChiBo FORCE: replaced authority command zone with CẤP ỦY CHI BỘ QUYẾT ĐỊNH"
  );
};

const formatPartyReceiverLine = (
  cleanText: string,
  options: any
): string | null => {
  const normalizedReceiver = String(cleanText || "")
    .replace(/[.,;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  if (
    normalizedReceiver === "như trên" ||
    normalizedReceiver === "nhu tren"
  ) {
    return "Như trên;";
  }

  let formattedText = String(cleanText || "")
    .replace(/\btpt\b/ig, "TPT")
    .replace(/\bhscb\b/ig, "HSCB")
    .replace(/\bbt\b/ig, "BT")
    .replace(/[.,;]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  /*
   * Chuẩn hóa nơi lưu theo đúng tổ chức Đảng ban hành.
   * Đảng ủy trường -> “Lưu: Đảng ủy”; Chi bộ -> “Lưu: Chi bộ”.
   */
  if (
    /^(?:lưu|luu)\s*:?\s*vt$/i.test(
      formattedText
    )
  ) {
    const issuer = String(
      options?.orgInfo?.partyCell || ''
    )
      .normalize('NFC')
      .trim()
      .toLocaleUpperCase('vi-VN');

    formattedText =
      issuer.startsWith('ĐẢNG ỦY')
        ? "Lưu: Đảng ủy"
        : "Lưu: Chi bộ";
  }

  if (!formattedText) {
    return formattedText;
  }

  const isStorageLine =
    /^(?:lưu|luu)\b/i.test(
      formattedText
    );

  return isStorageLine
    ? `${formattedText}.`
    : `${formattedText};`;
};

export const applyPartyReceiverParagraphFormatting = (
  paragraph: Element,
  textNodes: Element[],
  cleanText: string,
  prefix: string,
  options: any,
  applyDictionary: (text: string) => string
): boolean => {
  if (!isPartyDocumentOptions(options)) {
  return false;
  }

  const formattedPartyReceiver =
    formatPartyReceiverLine(
      cleanText,
      options
    );

  if (formattedPartyReceiver === null) {
    paragraph.parentNode?.removeChild(paragraph);
    return true;
  }

  // Nơi nhận là dữ liệu định danh do người dùng khai báo.
  // Không chạy qua từ điển sửa nội dung để tránh làm biến dạng
  // tên cơ quan, tổ chức, cá nhân (ví dụ mất khoảng trắng hoặc đổi tên riêng).
  const finalString =
    prefix +
    formattedPartyReceiver;

  textNodes[0].textContent = finalString;

  for (let i = 1; i < textNodes.length; i++) {
    textNodes[i].textContent = "";
  }

  return true;
};

export const applyPartyRebuiltParagraphOverrides = (
  pPr: Element,
  rPr: Element,
  options: any
): void => {
  if (!isPartyDocumentOptions(options)) return;

  const pStyle = getNodes(pPr, "pStyle")[0];

  if (pStyle) {
    pPr.removeChild(pStyle);
  }

  const underline = getOrCreate(rPr, "w:u");
  setAttr(underline, "val", "none");
};

const createPartyHeaderTemplate = (
  doc: Document,
  options: any
): Node => {
  return createHeaderTemplate(doc, {
    ...options,
    headerType: HeaderType.PARTY
  });
};

export const createPartyHeaderTemplateIfApplicable = (
  doc: Document,
  options: any
): Node | null => {
  if (!isPartyDocumentOptions(options)) {
    return null;
  }

  return createPartyHeaderTemplate(
    doc,
    options
  );
};

/**
 * Chuẩn hóa text chỉ phục vụ nhận diện
 * bảng chữ ký cũ của Biên bản Party.
 *
 * Không sử dụng hàm này để định dạng văn bản.
 */
const normalizePartyMinutesSignatureDetectText = (
  value: string
): string => {
  return normalizePartyDetectionText(
    value,
    false
  );
};

/**
 * Lấy các paragraph có nội dung trong ô.
 * Paragraph trống dành cho khoảng ký tên
 * không được tính.
 */
const getPartyMinutesSignatureCellLines = (
  cell: Element
): string[] => {
  return getNodes(
    cell,
    "p"
  )
    .map(paragraph =>
      normalizePartyMinutesSignatureDetectText(
        getXmlNodeText(
          paragraph
        )
      )
    )
    .filter(text => text.length > 0);
};

/**
 * Chỉ chấp nhận dòng sau chức danh
 * khi có hình thức giống họ tên người ký.
 *
 * Đây là chốt an toàn để không xóa nhầm
 * bảng dữ liệu chứa từ THƯ KÝ hoặc CHỦ TỌA.
 */
const isLikelyPartyMinutesSignerName = (
  value: string
): boolean => {
  const normalized =
    normalizePartyMinutesSignatureDetectText(
      value
    );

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
    "DIA DIEM",
    "DANG VIEN",
    "CAP UY"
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
    /^[A-Z\s'-]+$/.test(
      normalized
    )
  );
};

/**
 * Một ô chữ ký Biên bản cũ chỉ được có:
 * - dòng đầu là chức danh chính xác;
 * - tối đa một dòng họ tên phía dưới.
 */
const isExactPartyMinutesSignatureCell = (
  cell: Element,
  requiredRole: "THU KY" | "CHU TOA"
): boolean => {
  const lines =
    getPartyMinutesSignatureCellLines(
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

  return isLikelyPartyMinutesSignerName(
    lines[1]
  );
};

/**
 * Nhận diện chính xác bảng chữ ký cũ:
 * - đúng 1 hàng;
 * - đúng 2 ô;
 * - không chứa bảng lồng;
 * - ô trái THƯ KÝ;
 * - ô phải CHỦ TỌA/CHỦ TOẠ.
 */
const isExactExistingPartyMinutesSignatureTable = (
  table: Element
): boolean => {
  if (
    getXmlNodeLocalName(table) !==
    "tbl"
  ) {
    return false;
  }

  /**
   * getElementsByTagNameNS chỉ trả về
   * các bảng con, không tính chính table.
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
    getDirectChildElements(
      table
    ).filter(
      child =>
        getXmlNodeLocalName(child) ===
        "tr"
    );

  if (directRows.length !== 1) {
    return false;
  }

  const directCells =
    getDirectChildElements(
      directRows[0]
    ).filter(
      child =>
        getXmlNodeLocalName(child) ===
        "tc"
    );

  if (directCells.length !== 2) {
    return false;
  }

  return (
    isExactPartyMinutesSignatureCell(
      directCells[0],
      "THU KY"
    ) &&
    isExactPartyMinutesSignatureCell(
      directCells[1],
      "CHU TOA"
    )
  );
};

/**
 * Bảng chữ ký phải nằm gần cuối văn bản.
 * Không xóa bảng có cấu trúc tương tự
 * nằm giữa nội dung cuộc họp.
 */
const isPartyMinutesSignatureTableNearDocumentEnd = (
  directBlocks: Element[],
  tableIndex: number
): boolean => {
  const meaningfulTrailingBlocks =
    directBlocks
      .slice(tableIndex + 1)
      .filter(block => {
        if (
          getXmlNodeLocalName(block) ===
          "sectPr"
        ) {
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

  return (
    meaningfulTrailingBlocks.length <= 12
  );
};

/**
 * Chỉ xóa bảng chữ ký cũ của Biên bản Party
 * khi khớp tuyệt đối toàn bộ điều kiện.
 *
 * Không thay đổi cơ chế xử lý bảng biểu chung.
 */
const removeExistingPartyMinutesSignatureTableIfExactMatch = (
  doc: Document,
  options: any,
  docType: string
): boolean => {
  /**
   * Chốt tuyệt đối theo kiến trúc:
   * chỉ nhánh PARTY được xử lý.
   */
  if (
    options?.headerType !==
    HeaderType.PARTY
  ) {
    return false;
  }

  const normalizedDocType =
    normalizePartyMinutesSignatureDetectText(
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
   * Chỉ xóa bảng cuối cùng khớp mẫu.
   */
  for (
    let index =
      directBlocks.length - 1;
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
      !isPartyMinutesSignatureTableNearDocumentEnd(
        directBlocks,
        index
      )
    ) {
      continue;
    }

    if (
      !isExactExistingPartyMinutesSignatureTable(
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

const createPartySignatureBlock = (
  doc: Document,
  options: any,
  docType: string
): Element => {
  return createSignatureBlock(
    doc,
    {
      ...options,
      headerType: HeaderType.PARTY
    },
    docType
  );
};

export const createPartySignatureBlockIfApplicable = (
  doc: Document,
  options: any,
  docType: string
): Element | null => {
  if (!isPartyDocumentOptions(options)) {
    return null;
  }
    removeExistingPartyMinutesSignatureTableIfExactMatch(
    doc,
    options,
    docType
  );

  return createPartySignatureBlock(
    doc,
    options,
    docType
  );
};

/**
 * Ép toàn bộ màu chữ của văn bản Đảng về màu đen.
 *
 * Hàm này chỉ được gọi cho HeaderType.PARTY.
 */
const enforcePartyTextColor = (doc: Document): void => {
  const allRPrs = getNodes(doc, 'rPr');

  for (const rPr of allRPrs) {
    const color = getOrCreate(rPr, 'w:color');
    setAttr(color, 'val', '000000');

    ['themeColor', 'themeTint', 'themeShade'].forEach(attributeName => {
      color.removeAttributeNS(W_NS, attributeName);
      color.removeAttribute(attributeName);
      color.removeAttribute(`w:${attributeName}`);
    });
  }
};

/**
 * Tạo dòng phân cách đúng 5 dấu gạch dưới trích yếu văn bản Đảng.
 *
 * Hàm này chỉ dành cho HeaderType.PARTY.
 */
export const applyPartyFinalTextColor = (
  doc: Document,
  options: any
): void => {
    if (!isPartyDocumentOptions(options)) {
    return;
  }

  enforcePartyTextColor(doc);
};

const createPartyDashLine = (
  doc: Document,
  options: any,
  protectedElements: Set<Element>
): Element => {
  const p = doc.createElementNS(W_NS, 'w:p');
  const pPr = getOrCreate(p, 'w:pPr');

    setPartyParagraphAlignment(
    pPr,
    "center"
  );

  setPartyParagraphIndent(pPr);

  setPartyParagraphSpacing(
    pPr,
    "0",
    "120"
  );

  const r = doc.createElementNS(W_NS, 'w:r');
  const rPr = getOrCreate(r, 'w:rPr');

  setPartyRunFontFamily(
    rPr,
    options.font.family
  );

  removeBoldNode(rPr);

  setPartyRunFontSize(
    rPr,
    String(options.font.sizeNormal * 2)
  );

  const t = doc.createElementNS(W_NS, 'w:t');
  t.textContent = '-----';

  r.appendChild(t);
  p.appendChild(r);

  protectedElements.add(p);

  return p;
};

export const insertPartySummaryDivider = (
  doc: Document,
  targetNode: Element,
  nextNode: ChildNode | null,
  options: any,
  protectedElements: Set<Element>
): boolean => {
    if (!isPartyDocumentOptions(options)) {
    return false;
  }

  const dashP = createPartyDashLine(
    doc,
    options,
    protectedElements
  );

  if (nextNode) {
    targetNode.parentNode?.insertBefore(
      dashP,
      nextNode
    );
  } else {
    targetNode.parentNode?.appendChild(dashP);
  }

  return true;
};

const isPartyBodyOpeningLine = (
  text: string
): boolean => {
  const normalizedText =
    normalizeXmlInlineTextForDetect(text);

  return /^Ngày\s+\d{1,2}\s+tháng\s+\d{1,2}\s+năm\s+\d{4}/i.test(
    normalizedText
  );
};

export const getPartySummaryBoundaryAction = (
  text: string,
  options: any
): "continue" | "remove-and-stop" | "stop" => {
    if (!isPartyDocumentOptions(options)) {
    return "continue";
  }

  if (isDashOnlyLine(text)) {
    return "remove-and-stop";
  }

  if (isPartyBodyOpeningLine(text)) {
    return "stop";
  }

  return "continue";
};