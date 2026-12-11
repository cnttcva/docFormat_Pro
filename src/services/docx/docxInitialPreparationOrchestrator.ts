import JSZip from 'jszip';
import { captureDecisionCleanupGuard, assertDecisionCleanupGuard } from './docxDecisionContentGuard';
import { DocxOptions } from '../../types';
import { normalizeTables } from '../docTable';
import {
  cleanHeader,
  cleanTail,
  trimParagraphs,
} from '../docCleaner';
import { extractReceivers } from '../docExtractor';
import {
  splitParagraphsByLineBreaks,
} from './docxXmlUtils';
import {
  removeAutomaticNumbering,
} from './docNumbering';
import {
  applyEarlyChiBoDecisionRouting,
  removeLegacyPartyHeaderArtifacts,
} from './partyDocumentService';
import {
  prepareSchoolPreservedAttachmentContext,
  hasSchoolPreservedAttachmentContent,
} from './schoolDocumentService';
import {
  LockedDocumentBranch,
  isPartyDocumentBranch,
  isSchoolDocumentBranch,
} from './docxDocumentBranch';

type SchoolPreservedAttachmentContext =
  | ReturnType<
      typeof prepareSchoolPreservedAttachmentContext
    >
  | null;

/**
 * Thực hiện toàn bộ giai đoạn tiền xử lý DOCX
 * trước khi nhận diện tiêu đề và định dạng nội dung.
 *
 * Hàm chỉ điều phối các module School, Party và
 * tiện ích dùng chung theo đúng thứ tự đã ổn định.
 */
export const prepareDocumentForFormatting = async (
  doc: Document,
  body: Element,
  zip: JSZip,
  parser: DOMParser,
  options: DocxOptions,
  routing: LockedDocumentBranch,
  logs: string[]
): Promise<SchoolPreservedAttachmentContext> => {
  const cleanupGuard = captureDecisionCleanupGuard(body, options);
  /**
   * Chỉ nhánh PARTY đã được người dùng lựa chọn
   * mới được phép chạy nhận diện sớm Quyết định Đảng.
   *
   * SCHOOL và DEPARTMENT tuyệt đối không được
   * tự chuyển sang PARTY dựa trên nội dung văn bản.
   */
  if (
    isPartyDocumentBranch(
      routing.branch
    )
  ) {
    applyEarlyChiBoDecisionRouting(
      body,
      options,
      logs
    );
  }

  /**
   * Quyết định School có văn bản ban hành kèm theo:
   * tách và bảo vệ phần kèm theo trước các bước xử lý chung.
   */
  const schoolPreservedAttachmentContext =
    isSchoolDocumentBranch(
      routing.branch
    )
      ? prepareSchoolPreservedAttachmentContext(
          doc,
          body,
          options
        )
      : null;

  if (
    schoolPreservedAttachmentContext !== null &&
    hasSchoolPreservedAttachmentContent(
      schoolPreservedAttachmentContext
    )
  ) {
    logs.push(
      'QuyetDinhNT: extracted and protected only the attached document content after the main decision ending article'
    );
  }

  extractReceivers(
    doc,
    options
  );

  trimParagraphs(doc);

  cleanHeader(
    doc,
    options.headerType
  );

  cleanTail(doc, new Set(cleanupGuard.blocks));
  assertDecisionCleanupGuard(body, cleanupGuard, logs);

  const splitParagraphCount =
    splitParagraphsByLineBreaks(
      doc,
      body
    );

  logs.push(
    `Split ${splitParagraphCount} paragraphs by line breaks`
  );

  if (
    isPartyDocumentBranch(
      routing.branch
    )
  ) {
    removeLegacyPartyHeaderArtifacts(
      body,
      options
    );
  }

  await removeAutomaticNumbering(
    doc,
    zip,
    parser,
    options
  );

  normalizeTables(
    doc,
    options
  );

  return schoolPreservedAttachmentContext;
};