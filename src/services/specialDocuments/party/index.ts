import {
  insertQuyetDinhChiBoSignatureBlock,
} from '../quyetDinhChiBo';

/**
 * Điểm vào độc lập cho văn bản đặc biệt
 * thuộc nhánh Chi bộ/Đảng ủy.
 *
 * Module này tuyệt đối không được import
 * hoặc gọi logic của văn bản School.
 */
export const insertPartySpecialDocumentSignatureBlock = (
  doc: Document,
  options: any,
  docType: string
): boolean => {
  return insertQuyetDinhChiBoSignatureBlock(
    doc,
    options,
    docType
  );
};