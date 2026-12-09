import { DocxOptions } from '../../types';
import {
  getNodes,
  getOrCreate,
  isTableParagraph,
  trimParagraphLeadingWhitespace,
  hasParagraphNonTextContent,
  removeParagraphContextualSpacing,
} from './docxXmlUtils';
import {
  isPartyDecisionOptions
} from './partyDocumentService';
import {
  createInitialDocumentBodyAreaState,
  updateDocumentBodyAreaState
} from './docxBodyAreaTracker';
import {
  formatCongVanRecipientParagraphIfApplicable
} from './docxCongVanRecipientProcessor';
import {
  formatDecisionCommandParagraphIfApplicable
} from './docxDecisionCommandProcessor';
import {
  formatStandardBodyParagraph
} from './docxStandardBodyParagraphFormatter';

type ApplyCloudDictionary = (
  text: string
) => string;

/**
 * Điều phối toàn bộ quá trình định dạng các paragraph
 * thuộc phần thân văn bản.
 */
export const formatDocumentBodyParagraphs = (
  doc: Document,
  options: DocxOptions,
  detectedDocType: string,
  docTypeElements: Set<Element>,
  abstractElements: Set<Element>,
  protectedElements: Set<Element>,
  initialShouldAddSingleLineBeforeBody: boolean,
  applyCloudDictionary: ApplyCloudDictionary
): void => {
  let shouldAddSingleLineBeforeBody =
    initialShouldAddSingleLineBeforeBody;

  const paragraphs =
    getNodes(
      doc,
      "p"
    );

  let inKinhGuiBlock = false;
  let addSpaceBeforeMainContent = false;

  let bodyAreaState =
    createInitialDocumentBodyAreaState();

  const isPartyDecision =
    isPartyDecisionOptions(
      options
    );

  for (const paragraph of paragraphs) {
    if (
      docTypeElements.has(paragraph) ||
      abstractElements.has(paragraph) ||
      protectedElements.has(paragraph)
    ) {
      continue;
    }

    const paragraphText =
      paragraph.textContent || "";

    const originalTrimmedText =
      paragraphText.trim();

    const upperText =
      originalTrimmedText.toUpperCase();

    bodyAreaState =
      updateDocumentBodyAreaState(
        originalTrimmedText,
        upperText,
        detectedDocType,
        options,
        bodyAreaState
      );

    const {
      isBodyArea
    } = bodyAreaState;

    const isTable =
      isTableParagraph(
        paragraph
      );

    const rawTextForEmptyCheck =
      paragraphText.replace(
        /[\s\u200B-\u200D\uFEFF\xA0]+/g,
        ""
      );

    if (
      isBodyArea &&
      rawTextForEmptyCheck.length === 0 &&
      !isTable
    ) {
      const hasContent =
        hasParagraphNonTextContent(
          paragraph
        );

      if (!hasContent) {
        paragraph.parentNode?.removeChild(
          paragraph
        );

        continue;
      }
    }

    if (isTable) {
      continue;
    }

    const paragraphProperties =
      getOrCreate(
        paragraph,
        "w:pPr"
      );

    if (
      shouldAddSingleLineBeforeBody &&
      isBodyArea &&
      originalTrimmedText.length > 0
    ) {
      addSpaceBeforeMainContent = true;
      shouldAddSingleLineBeforeBody = false;
    }

    trimParagraphLeadingWhitespace(
      paragraph
    );

    removeParagraphContextualSpacing(
      paragraphProperties
    );

    const congVanRecipientResult =
      formatCongVanRecipientParagraphIfApplicable(
        paragraph,
        paragraphProperties,
        upperText,
        originalTrimmedText,
        options,
        inKinhGuiBlock
      );

    inKinhGuiBlock =
      congVanRecipientResult
        .inKinhGuiBlock;

    if (
      congVanRecipientResult
        .addSpaceBeforeMainContent
    ) {
      addSpaceBeforeMainContent = true;
    }

    if (
      congVanRecipientResult.handled
    ) {
      continue;
    }

    const decisionCommandHandled =
      formatDecisionCommandParagraphIfApplicable(
        paragraph,
        paragraphProperties,
        upperText,
        originalTrimmedText,
        detectedDocType,
        options,
        isPartyDecision
      );

    if (decisionCommandHandled) {
      continue;
    }

    formatStandardBodyParagraph(
      doc,
      paragraph,
      paragraphProperties,
      options,
      detectedDocType,
      isPartyDecision,
      addSpaceBeforeMainContent,
      applyCloudDictionary
    );

    addSpaceBeforeMainContent = false;
  }
};