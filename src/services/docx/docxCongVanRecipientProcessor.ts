import { DocxOptions } from '../../types';
import {
  W_NS,
  getNodes,
  getOrCreate,
  setAttr,
  forceBoldNode,
  forceParagraphBold,
  removeRunItalicFormatting,
} from './docxXmlUtils';

export interface CongVanRecipientParagraphResult {
  handled: boolean;
  inKinhGuiBlock: boolean;
  addSpaceBeforeMainContent: boolean;
}

/**
 * Định dạng dòng Kính gửi và các dòng người nhận của Công văn.
 */
export const formatCongVanRecipientParagraphIfApplicable = (
  paragraph: Element,
  paragraphProperties: Element,
  upperText: string,
  originalTrimmedText: string,
  options: DocxOptions,
  inKinhGuiBlock: boolean
): CongVanRecipientParagraphResult => {
  if (!options.isCongVan) {
    return {
      handled: false,
      inKinhGuiBlock,
      addSpaceBeforeMainContent: false,
    };
  }

  const formatRecipientParagraph = (
    leftIndent: string,
    spacingBefore: string
  ): void => {
    const alignment =
      getOrCreate(
        paragraphProperties,
        "w:jc"
      );

    setAttr(
      alignment,
      "val",
      "left"
    );

    const indentation =
      getOrCreate(
        paragraphProperties,
        "w:ind"
      );

    setAttr(
      indentation,
      "left",
      leftIndent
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
      W_NS,
      "hanging"
    );

    indentation.removeAttribute(
      "w:hanging"
    );

    const spacing =
      getOrCreate(
        paragraphProperties,
        "w:spacing"
      );

    setAttr(
      spacing,
      "before",
      spacingBefore
    );

    setAttr(
      spacing,
      "after",
      "0"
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
  };

  if (
    upperText.startsWith(
      "KÍNH GỬI:"
    ) ||
    upperText === "KÍNH GỬI"
  ) {
    formatRecipientParagraph(
      "2160",
      "240"
    );

    return {
      handled: true,
      inKinhGuiBlock: true,
      addSpaceBeforeMainContent: false,
    };
  }

  if (inKinhGuiBlock) {
    if (
      originalTrimmedText.startsWith("-") ||
      originalTrimmedText.startsWith("+")
    ) {
      formatRecipientParagraph(
        "2880",
        "0"
      );

      return {
        handled: true,
        inKinhGuiBlock: true,
        addSpaceBeforeMainContent: false,
      };
    }

    if (
      originalTrimmedText.length > 0
    ) {
      return {
        handled: false,
        inKinhGuiBlock: false,
        addSpaceBeforeMainContent: true,
      };
    }
  }

  return {
    handled: false,
    inKinhGuiBlock,
    addSpaceBeforeMainContent: false,
  };
};