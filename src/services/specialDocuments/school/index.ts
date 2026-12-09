import {
  insertQuyetDinhNTSignatureBlock,
} from '../quyetDinhNT';

/**
 * Điểm vào độc lập cho văn bản đặc biệt
 * thuộc nhánh hành chính nhà trường.
 *
 * Module này tuyệt đối không được import
 * hoặc gọi logic của văn bản Party.
 */
export const insertSchoolSpecialDocumentSignatureBlock = (
  doc: Document,
  options: any,
  docType: string
): boolean => {
  return insertQuyetDinhNTSignatureBlock(
    doc,
    options,
    docType
  );
};