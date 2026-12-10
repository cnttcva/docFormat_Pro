import { normalizeDocumentRunFonts } from './docxFontNormalizer';
import { DocxOptions } from '../../types';
import {
  enforceSchema,
  removeInsertedLineShapesFromElement,
} from './docxXmlUtils';
import {
  restoreSchoolPreservedAttachmentFromContext,
  applySchoolDecisionLegalBasisSpacing,
  applySchoolPreservedAttachmentFinalSectionFromContext,
  enforceSchoolLeadInUnderlineGapIfApplicable,
  hasSchoolPreservedAttachmentContent,
} from './schoolDocumentService';
import {
  forceFinalPageMargins,
} from './docSection';
import {
  ensureTitlePageAndNormalizeSections,
  normalizeDocumentSections,
} from './docxSectionNormalizer';
import {
  insertQuyetDinhNTAttachmentSignerAfterRestore,
} from '../specialDocuments/quyetDinhNT';
import {
  LockedDocumentBranch,
  isSchoolDocumentBranch,
  isDepartmentDocumentBranch,
} from './docxDocumentBranch';

type SchoolPreservedAttachmentContext =
  | Parameters<
      typeof restoreSchoolPreservedAttachmentFromContext
    >[2]
  | null;

/**
 * Hoàn thiện cấu trúc word/document.xml trước khi đóng gói.
 *
 * Các xử lý School/Department chỉ được chạy trong
 * nhánh hành chính đã khóa từ đầu pipeline.
 *
 * Nhánh PARTY tuyệt đối không được gọi logic School.
 */
export const finalizeDocumentXmlBeforePackaging = (
  doc: Document,
  body: Element,
  options: DocxOptions,
  routing: LockedDocumentBranch,
  schoolPreservedAttachmentContext:
    SchoolPreservedAttachmentContext,
  logs: string[],
  authority: Element[]
): void => {
  const isSchoolBranch =
    isSchoolDocumentBranch(
      routing.branch
    );

  const isAdministrativeBranch =
    isSchoolBranch ||
    isDepartmentDocumentBranch(
      routing.branch
    );

  const hasSchoolPreservedAttachment =
    isSchoolBranch &&
    schoolPreservedAttachmentContext !== null &&
    hasSchoolPreservedAttachmentContent(
      schoolPreservedAttachmentContext
    );

  /*
   * Các văn bản không có phần kèm theo
   * tiếp tục giữ nguyên thứ tự xử lý cũ.
   *
   * Riêng Quyết định School có văn bản
   * kèm theo sẽ tạo titlePg sau khi đã
   * khôi phục đầy đủ các Section.
   */
  if (!hasSchoolPreservedAttachment) {
    ensureTitlePageAndNormalizeSections(
      doc
    );
  }

  /*
   * Chỉ SCHOOL được khôi phục phần văn bản
   * ban hành kèm theo của Quyết định nhà trường.
   */
  if (
    isSchoolBranch &&
    schoolPreservedAttachmentContext !== null
  ) {
    const restoredSchoolAttachmentLineCleanupCount =
      restoreSchoolPreservedAttachmentFromContext(
        doc,
        body,
        schoolPreservedAttachmentContext,
        options
      );

    if (
      restoredSchoolAttachmentLineCleanupCount !== null
    ) {
      logs.push(
        `DocFormatPro: removed inserted line shapes = ${restoredSchoolAttachmentLineCleanupCount}`
      );

      logs.push(
        'QuyetDinhNT: restored and safely formatted protected attached document/tables after signature'
      );

      const attachmentSignerInserted =
        insertQuyetDinhNTAttachmentSignerAfterRestore(
          doc,
          body,
          options
        );

      logs.push(
        `QuyetDinhNT: attachment signer after restore = ${attachmentSignerInserted}`
      );

      /*
       * Phần văn bản ban hành kèm theo được khôi phục sau bước
       * chuẩn hóa font của post-body. Chuẩn hóa lại font family
       * để các run vừa khôi phục cũng tuân thủ font chuẩn.
       * Hàm này không thay đổi cỡ chữ, đậm/nghiêng, spacing hay bảng.
       */
      normalizeDocumentRunFonts(
        doc,
        options.font.family
      );

      logs.push(
        'QuyetDinhNT: normalized restored attachment run fonts after restore'
      );
    }
  }

  /*
   * SCHOOL/DEPARTMENT thuộc nhánh hành chính.
   * PARTY không được chạy các hàm này.
   */
  if (isAdministrativeBranch) {
    applySchoolDecisionLegalBasisSpacing(
      body,
      options,
      authority
    );
  }

  forceFinalPageMargins(
    doc,
    options
  );

  const finalInsertedLineCleanupCount =
    removeInsertedLineShapesFromElement(
      body
    );

  logs.push(
    `DocFormatPro: final inserted line cleanup = ${finalInsertedLineCleanupCount}`
  );

  let leadInUnderlineGapCount = 0;

  if (isAdministrativeBranch) {
    leadInUnderlineGapCount =
      enforceSchoolLeadInUnderlineGapIfApplicable(
        doc,
        body,
        options,
        new Set(authority)
      );
  }

  logs.push(
    `DocFormatPro: enforced lead-in underline gap = ${leadInUnderlineGapCount}`
  );

  if (
    isSchoolBranch &&
    schoolPreservedAttachmentContext !== null
  ) {
    applySchoolPreservedAttachmentFinalSectionFromContext(
      doc,
      body,
      schoolPreservedAttachmentContext,
      options
    );
  }

  /*
   * Với Quyết định School có văn bản kèm theo,
   * chỉ tạo w:titlePg sau khi toàn bộ Section
   * đã được khôi phục và hoàn thiện.
   *
   * Các loại văn bản khác tiếp tục dùng
   * quy trình chuẩn hóa cũ.
   */
  if (hasSchoolPreservedAttachment) {
    ensureTitlePageAndNormalizeSections(
      doc
    );
  } else {
    normalizeDocumentSections(
      doc
    );
  }

  enforceSchema(
    doc
  );

  /*
   * Chạy lại sau enforceSchema vì Word đặc biệt
   * nghiêm ngặt về thứ tự trực tiếp của các
   * phần tử con trong w:sectPr.
   */
  normalizeDocumentSections(
    doc
  );
};
