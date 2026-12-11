import { DocxOptions } from '../../types';
import { captureDecisionBodyEvidence, captureDecisionCleanupGuard, assertDecisionCleanupGuard } from './docxDecisionContentGuard';
import { enforceSchema, getParagraphVisibleText } from './docxXmlUtils';
import { detachSupplement, findDecisionAuthority, formatAuthority, restoreSupplement, StructureEvidence } from './docxDocumentStructure';
import { normalizeDocumentRunFonts } from './docxFontNormalizer';
import { forceFinalPageMargins } from './docSection';
import { ensureTitlePageAndNormalizeSections } from './docxSectionNormalizer';
import {
  LockedDocumentBranch,
  isPartyDocumentBranch,
} from './docxDocumentBranch';
import {
  applyPartyRebuiltParagraphOverrides,
} from './partyDocumentService';
import {
  createCloudDictionaryApplier
} from './docxDictionary';
import {
  createParagraphRebuilder
} from './docxParagraphRebuilder';
import {
  prepareDocumentForFormatting
} from './docxInitialPreparationOrchestrator';
import {
  processDocumentTitleAndSummary
} from './docxTitleSummaryProcessor';
import {
  formatDocumentBodyParagraphs
} from './docxBodyFormattingOrchestrator';
import {
  runDocumentPostBodyProcessing
} from './docxPostBodyProcessingOrchestrator';
import {
  finalizeDocumentXmlBeforePackaging
} from './docxFinalizationOrchestrator';

/**
 * Điều phối toàn bộ quy trình định dạng đối với
 * một gói DOCX đã được nạp và phân tích XML.
 */
export const formatLoadedDocxDocument = async (
  doc: Document,
  body: Element,
  zip: any,
  parser: any,
  options: DocxOptions,
  routing: LockedDocumentBranch,
  dictionary: any[],
  logs: string[]
): Promise<StructureEvidence> => {
  const mainBody = captureDecisionBodyEvidence(body, options);
  const beforeDetach = captureDecisionCleanupGuard(body, options);
  const supplement = detachSupplement(body, options, logs);
  assertDecisionCleanupGuard(body, beforeDetach, logs);
  const applyCloudDictionary =
    createCloudDictionaryApplier(
      dictionary
    );

  const schoolPreservedAttachmentContext =
    await prepareDocumentForFormatting(
      doc,
      body,
      zip,
      parser,
      options,
      routing,
      logs
    );

  const authority = findDecisionAuthority(body, options);
  const evidence = {authority: authority.map(getParagraphVisibleText), supplement, mainBody};
  const paragraphOverrides =
    isPartyDocumentBranch(
      routing.branch
    )
      ? applyPartyRebuiltParagraphOverrides
      : undefined;

  const rebuildParagraph =
    createParagraphRebuilder(
      doc,
      options,
      applyCloudDictionary,
      paragraphOverrides
    );

  const {
    detectedDocType,
    docTypeElements,
    abstractElements,
    protectedElements,
    shouldAddSingleLineBeforeBody:
      initialShouldAddSingleLineBeforeBody
  } = processDocumentTitleAndSummary(
    doc,
    options,
    applyCloudDictionary,
    rebuildParagraph,
    new Set(authority)
  );

  formatDocumentBodyParagraphs(
    doc,
    options,
    detectedDocType,
    docTypeElements,
    abstractElements,
    protectedElements,
    initialShouldAddSingleLineBeforeBody,
    applyCloudDictionary
  );

  runDocumentPostBodyProcessing(
    doc,
    body,
    options,
    routing,
    detectedDocType,
    applyCloudDictionary,
    logs
  );

  /**
   * Không được ghi lại word/styles.xml hoặc
   * word/numbering.xml tại bước này.
   *
   * Việc ghi lại các phần đó từng làm Word báo:
   * "Word found unreadable content" và sửa lỗi "Styles 1".
   *
   * Font hiển thị đã được chuẩn hóa trực tiếp trong
   * word/document.xml. Giữ nguyên styles.xml và
   * numbering.xml giúp tránh lỗi sửa chữa tài liệu.
   */
  finalizeDocumentXmlBeforePackaging(
    doc,
    body,
    options,
    routing,
    schoolPreservedAttachmentContext,
    logs,
    authority
  );
  formatAuthority(authority, isPartyDocumentBranch(routing.branch) ? 14 : options.font.sizeNormal);
  if (supplement.blocks.length) {
    restoreSupplement(body, supplement, options);
    normalizeDocumentRunFonts(doc, options.font.family);
    forceFinalPageMargins(doc, options);
    ensureTitlePageAndNormalizeSections(doc);
  }
  if (authority.length || supplement.blocks.length) enforceSchema(doc);
  return evidence;
};
