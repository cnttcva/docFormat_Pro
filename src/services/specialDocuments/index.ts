// File: src/services/specialDocuments/index.ts
import {
  LockedDocumentBranch,
  isPartyDocumentBranch,
  isSchoolDocumentBranch,
  isDepartmentDocumentBranch,
} from '../docx/docxDocumentBranch';
import {
  insertSchoolSpecialDocumentSignatureBlock,
} from './school';
import {
  insertPartySpecialDocumentSignatureBlock,
} from './party';

/**
 * Router trung lập cho văn bản đặc biệt.
 *
 * Nhánh xử lý đã được khóa từ đầu pipeline.
 * Không được quét nội dung DOCX để tự chuyển
 * giữa SCHOOL và PARTY.
 *
 * Không được fallback từ nhánh này sang nhánh kia.
 */
export const insertSpecialDocumentSignatureBlock = (
  doc: Document,
  options: any,
  routing: LockedDocumentBranch,
  docType: string
): boolean => {
  if (
    isPartyDocumentBranch(
      routing.branch
    )
  ) {
    return insertPartySpecialDocumentSignatureBlock(
      doc,
      options,
      docType
    );
  }

  if (
    isSchoolDocumentBranch(
      routing.branch
    ) ||
    isDepartmentDocumentBranch(
      routing.branch
    )
  ) {
    return insertSchoolSpecialDocumentSignatureBlock(
      doc,
      options,
      docType
    );
  }

  return false;
};