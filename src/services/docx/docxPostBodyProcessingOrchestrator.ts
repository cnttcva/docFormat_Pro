import { DocxOptions } from '../../types';
import {
  applyPartyFinalTextColor,
  forceNormalizeChiBoDecisionAuthorityCommand,
} from './partyDocumentService';
import {
  LockedDocumentBranch,
  isPartyDocumentBranch,
} from './docxDocumentBranch';
import {
  normalizeDocumentRunFonts
} from './docxFontNormalizer';
import {
  insertDocumentHeaderAndSignatureBlocks
} from './docxHeaderSignatureOrchestrator';
import {
  formatDocumentReceiverParagraphs
} from './docxReceiverProcessor';
import {
  cleanupDocumentEmptyParagraphs
} from './docxEmptyParagraphCleanup';

type ApplyCloudDictionary = (
  text: string
) => string;

/**
 * Điều phối các bước xử lý hậu kỳ sau khi
 * phần thân văn bản đã được định dạng.
 *
 * Phải giữ nguyên thứ tự thực hiện vì các bước sau
 * có thể phụ thuộc vào cấu trúc XML do bước trước tạo ra.
 */
export const runDocumentPostBodyProcessing = (
  doc: Document,
  body: Element,
  options: DocxOptions,
  routing: LockedDocumentBranch,
  detectedDocType: string,
  applyCloudDictionary: ApplyCloudDictionary,
  logs: string[]
): void => {
  if (
    isPartyDocumentBranch(
      routing.branch
    )
  ) {
    forceNormalizeChiBoDecisionAuthorityCommand(
      doc,
      body,
      options,
      logs
    );
  }

  insertDocumentHeaderAndSignatureBlocks(
    doc,
    body,
    options,
    routing,
    detectedDocType
  );
  normalizeDocumentRunFonts(
    doc,
    options.font.family
  );

  if (
    isPartyDocumentBranch(
      routing.branch
    )
  ) {
    applyPartyFinalTextColor(
      doc,
      options
    );
  }

  formatDocumentReceiverParagraphs(
    doc,
    options,
    applyCloudDictionary
  );

  cleanupDocumentEmptyParagraphs(
    doc,
    options,
    logs
  );
};