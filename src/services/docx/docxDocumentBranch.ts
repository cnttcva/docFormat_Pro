import {
  HeaderType,
} from '../../types';

export type DocumentBranch =
  | 'SCHOOL'
  | 'PARTY'
  | 'DEPARTMENT'
  | 'NONE';

export type LockedDocumentBranch = Readonly<{
  branch: DocumentBranch;
  headerType: HeaderType;
}>;

/**
 * Xác định duy nhất nhánh xử lý từ lựa chọn
 * HeaderType của người dùng.
 *
 * Không được sử dụng nội dung văn bản để
 * tự chuyển từ SCHOOL sang PARTY hoặc ngược lại.
 */
export const resolveDocumentBranch = (
  headerType: HeaderType
): DocumentBranch => {
  switch (headerType) {
    case HeaderType.SCHOOL:
      return 'SCHOOL';

    case HeaderType.PARTY:
      return 'PARTY';

    case HeaderType.DEPARTMENT:
      return 'DEPARTMENT';

    case HeaderType.NONE:
    default:
      return 'NONE';
  }
};

/**
 * Tạo thông tin định tuyến bất biến trong suốt
 * một lần xử lý DOCX.
 */
export const createLockedDocumentBranch = (
  headerType: HeaderType
): LockedDocumentBranch => {
  return Object.freeze({
    branch: resolveDocumentBranch(
      headerType
    ),
    headerType,
  });
};

export const isSchoolDocumentBranch = (
  branch: DocumentBranch
): boolean => {
  return branch === 'SCHOOL';
};

export const isPartyDocumentBranch = (
  branch: DocumentBranch
): boolean => {
  return branch === 'PARTY';
};

export const isDepartmentDocumentBranch = (
  branch: DocumentBranch
): boolean => {
  return branch === 'DEPARTMENT';
};