import { DocxOptions } from '../../types';
import {
  getNodes,
  getOrCreate,
  setAttr,
  forceBoldNode,
  forceParagraphBold,
  removeRunItalicFormatting,
} from './docxXmlUtils';
import {
  getSchoolDecisionSpecialLineText,
} from './schoolDocumentService';
import {
  getPartyDecisionSpecialLineText,
} from './partyDocumentService';

/**
 * Nhận diện và định dạng dòng lệnh của Quyết định.
 *
 * Hàm chỉ điều phối:
 * - dòng Quyết định School;
 * - dòng Quyết định Party;
 * - dòng Quyết định mặc định.
 */
export const formatDecisionCommandParagraphIfApplicable = (
  paragraph: Element,
  paragraphProperties: Element,
  upperText: string,
  originalTrimmedText: string,
  detectedDocType: string,
  options: DocxOptions,
  isPartyDecision: boolean
): boolean => {
  let isDecisionSpecialLine = false;
  let normalizedDecisionSpecialText = "";

  if (
    (
      detectedDocType === "QUYẾT ĐỊNH" ||
      options.isDecision === true
    ) &&
    originalTrimmedText.length > 0
  ) {
    const schoolDecisionSpecialLineText =
      getSchoolDecisionSpecialLineText(
        upperText,
        options
      );

    if (
      schoolDecisionSpecialLineText !== null
    ) {
      isDecisionSpecialLine = true;

      normalizedDecisionSpecialText =
        schoolDecisionSpecialLineText;
    } else if (isPartyDecision) {
      const partyDecisionSpecialText =
        getPartyDecisionSpecialLineText(
          upperText
        );

      if (
        partyDecisionSpecialText !== null
      ) {
        isDecisionSpecialLine = true;

        normalizedDecisionSpecialText =
          partyDecisionSpecialText;
      }
    } else if (
      upperText === "QUYẾT ĐỊNH:" ||
      upperText === "QUYẾT ĐỊNH"
    ) {
      isDecisionSpecialLine = true;

      normalizedDecisionSpecialText =
        upperText === "QUYẾT ĐỊNH:"
          ? "QUYẾT ĐỊNH:"
          : "QUYẾT ĐỊNH";
    }
  }

  if (!isDecisionSpecialLine) {
    return false;
  }

  if (normalizedDecisionSpecialText) {
    const textNodes =
      getNodes(
        paragraph,
        "t"
      );

    if (textNodes.length > 0) {
      textNodes[0].textContent =
        normalizedDecisionSpecialText;

      for (
        let index = 1;
        index < textNodes.length;
        index++
      ) {
        textNodes[index].textContent = "";
      }
    }
  }

  const alignment =
    getOrCreate(
      paragraphProperties,
      "w:jc"
    );

  setAttr(
    alignment,
    "val",
    "center"
  );

  const spacing =
    getOrCreate(
      paragraphProperties,
      "w:spacing"
    );

  setAttr(
    spacing,
    "before",
    "120"
  );

  setAttr(
    spacing,
    "after",
    "120"
  );

  setAttr(
    spacing,
    "line",
    "240"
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
    "0"
  );

  indentation.removeAttributeNS(
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "hanging"
  );

  indentation.removeAttribute(
    "w:hanging"
  );

  const targetSize =
    options.font.sizeNormal * 2;

  const runs =
    getNodes(
      paragraph,
      "r"
    );

  for (const run of runs) {
    const runProperties =
      getOrCreate(
        run,
        "w:rPr"
      );

    forceBoldNode(
      runProperties
    );

    removeRunItalicFormatting(
      runProperties
    );

    const size =
      getOrCreate(
        runProperties,
        "w:sz"
      );

    setAttr(
      size,
      "val",
      String(targetSize)
    );

    const complexScriptSize =
      getOrCreate(
        runProperties,
        "w:szCs"
      );

    setAttr(
      complexScriptSize,
      "val",
      String(targetSize)
    );
  }

  forceParagraphBold(
    paragraphProperties
  );

  return true;
};