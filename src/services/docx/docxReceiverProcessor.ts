import { DocxOptions } from '../../types';
import { getNodes } from './docxXmlUtils';
import {
  shouldSkipAutoFormatNoiNhanForSchool,
  containsSchoolAdministrativeAuthorityTextIfApplicable,
} from './schoolDocumentService';
import {
  applyPartyReceiverParagraphFormatting,
} from './partyDocumentService';
import { autoCorrectText } from '../textCorrector';
import { coreSmartFormat } from '../docTextProcessor';

/**
 * Tự động định dạng vùng "Nơi nhận".
 *
 * Hàm này chỉ điều phối:
 * - bỏ qua phần Nơi nhận School đã được module riêng khóa cứng;
 * - chuyển xử lý Party sang partyDocumentService;
 * - áp dụng luồng mặc định cho các loại văn bản còn lại.
 */
export const formatDocumentReceiverParagraphs = (
  doc: Document,
  options: DocxOptions,
  applyCloudDictionary: (text: string) => string
): void => {
  const allParagraphs = getNodes(
    doc,
    "p"
  );

  let inReceiverZone = false;

  const skipAutoFormatForSchool =
    shouldSkipAutoFormatNoiNhanForSchool(
      options
    );

  for (const paragraph of allParagraphs) {
    if (skipAutoFormatForSchool) {
      continue;
    }

    const textNodes = getNodes(
      paragraph,
      "t"
    );

    if (textNodes.length === 0) {
      continue;
    }

    const fullText = textNodes
      .map(textNode => textNode.textContent || "")
      .join("");

    const upperFullText =
      fullText.trim().toUpperCase();

    if (
      upperFullText === "NƠI NHẬN:" ||
      upperFullText === "NƠI NHẬN"
    ) {
      inReceiverZone = true;
      continue;
    }

    if (!inReceiverZone) {
      continue;
    }

    if (
      containsSchoolAdministrativeAuthorityTextIfApplicable(
        upperFullText,
        options
      ) ||
      [
        "BÍ THƯ",
        "T/M",
        "KT.",
        "QUYỀN",
        "CHỦ TỌA",
        "THƯ KÝ",
        "NGƯỜI LẬP",
        "NGƯỜI VIẾT",
        "TỔ TRƯỞNG",
        "DUYỆT"
      ].some(keyword =>
        upperFullText.includes(keyword)
      )
    ) {
      inReceiverZone = false;
      continue;
    }

    if (
      fullText.trim().length === 0 ||
      fullText.trim().length >= 150
    ) {
      continue;
    }

    const cleanText = fullText
      .replace(/^[\-\+•\s]+/, '')
      .trim();

    if (!cleanText) {
      continue;
    }

    const prefixMatch =
      fullText.match(/^[\-\+•\s]+/);

    const prefix =
      prefixMatch ? prefixMatch[0] : "";

    const partyReceiverHandled =
      applyPartyReceiverParagraphFormatting(
        paragraph,
        textNodes,
        cleanText,
        prefix,
        options,
        applyCloudDictionary
      );

    if (partyReceiverHandled) {
      continue;
    }

    const lowerText =
      cleanText.toLowerCase();

    let formattedText =
      coreSmartFormat(lowerText);

    formattedText =
      applyCloudDictionary(
        autoCorrectText(formattedText)
      );

    if (
      lowerText.startsWith("lưu") ||
      lowerText.includes("lưu vt")
    ) {
      formattedText =
        formattedText.replace(
          /[\.\,\;]+$/,
          ''
        ) + ".";
    } else if (!formattedText.endsWith(";")) {
      formattedText =
        formattedText.replace(
          /[\.\,\;]+$/,
          ''
        ) + ";";
    }

    textNodes[0].textContent =
      prefix + formattedText;

    for (
      let index = 1;
      index < textNodes.length;
      index++
    ) {
      textNodes[index].textContent = "";
    }
  }
};