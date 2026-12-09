import { DocxOptions } from '../../types';
import {
  containsSchoolAdministrativeAuthorityTextIfApplicable,
  isSchoolTopHeaderAuthorityBeforeDecisionCommand,
} from './schoolDocumentService';

export interface DocumentBodyAreaState {
  isBodyArea: boolean;
  hasPassedDecisionWord: boolean;
  validContentLines: number;
}

export const createInitialDocumentBodyAreaState =
  (): DocumentBodyAreaState => ({
    isBodyArea: true,
    hasPassedDecisionWord: false,
    validContentLines: 0,
  });

/**
 * Cập nhật trạng thái xác định phạm vi thân văn bản.
 *
 * Logic kết thúc thân văn bản khi gặp:
 * - Nơi nhận;
 * - chức danh hoặc khối chữ ký;
 * - dòng thẩm quyền hành chính phù hợp.
 *
 * Các dòng thẩm quyền phía trên dòng lệnh Quyết định được bảo vệ,
 * không bị nhận nhầm là chữ ký.
 */
export const updateDocumentBodyAreaState = (
  originalTrimmedText: string,
  upperText: string,
  detectedDocType: string,
  options: DocxOptions,
  currentState: DocumentBodyAreaState
): DocumentBodyAreaState => {
  let {
    isBodyArea,
    hasPassedDecisionWord,
    validContentLines,
  } = currentState;

  if (
    upperText === "QUYẾT ĐỊNH" ||
    upperText === "QUYẾT ĐỊNH:"
  ) {
    hasPassedDecisionWord = true;
  }

  if (
    originalTrimmedText.length > 0
  ) {
    validContentLines++;
  }

  if (
    isBodyArea &&
    originalTrimmedText.length > 0
  ) {
    const isDecisionBeforeCommand =
      (
        detectedDocType ===
          "QUYẾT ĐỊNH" ||
        options.isDecision === true
      ) &&
      !hasPassedDecisionWord;

    const isTopHeaderAuthority =
      isSchoolTopHeaderAuthorityBeforeDecisionCommand(
        isDecisionBeforeCommand,
        upperText,
        options
      ) ||
      (
        isDecisionBeforeCommand &&
        upperText.includes(
          "CẤP ỦY"
        )
      );

    const isReceiverHeading =
      upperText.startsWith(
        "NƠI NHẬN:"
      ) ||
      upperText === "NƠI NHẬN";

    const isSignatureOrAuthorityLine =
      !isTopHeaderAuthority &&
      validContentLines > 2 &&
      originalTrimmedText.length < 40 &&
      (
        containsSchoolAdministrativeAuthorityTextIfApplicable(
          upperText,
          options
        ) ||
        upperText.includes(
          "BÍ THƯ"
        ) ||
        upperText.includes(
          "BỘ TRƯỞNG"
        ) ||
        upperText.startsWith(
          "KT. "
        ) ||
        upperText.startsWith(
          "TM. "
        ) ||
        upperText.startsWith(
          "T/M "
        ) ||
        upperText ===
          "THỦ TRƯỞNG ĐƠN VỊ" ||
        upperText ===
          "CHỦ TỌA" ||
        upperText ===
          "THƯ KÝ" ||
        upperText ===
          "NGƯỜI LẬP" ||
        upperText ===
          "NGƯỜI VIẾT"
      );

    if (
      isReceiverHeading ||
      isSignatureOrAuthorityLine
    ) {
      isBodyArea = false;
    }
  }

  return {
    isBodyArea,
    hasPassedDecisionWord,
    validContentLines,
  };
};