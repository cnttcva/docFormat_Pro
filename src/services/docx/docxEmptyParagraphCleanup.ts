import { DocxOptions } from '../../types';
import { W_NS } from './docxXmlUtils';
import {
  removeConsecutiveEmptyParagraphs,
  removeAllEmptyParagraphsDeep,
} from '../docCleaner';
import {
  containsSchoolSignatureTableAuthorityText,
} from './schoolDocumentService';

/**
 * Dọn các paragraph rỗng theo hai giai đoạn,
 * đồng thời bảo vệ những bảng Header, chữ ký,
 * Nơi nhận và bảng gạch chân đặc biệt.
 */
export const cleanupDocumentEmptyParagraphs = (
  doc: Document,
  options: DocxOptions,
  logs: string[]
): void => {
  const removedConsecutiveCount =
    removeConsecutiveEmptyParagraphs(
      doc
    );

  logs.push(
    `Cleanup phase 1: removed ${removedConsecutiveCount} consecutive empty paragraphs`
  );

  const protectedTables =
    new Set<Element>();

  const allTables =
    Array.from(
      doc.getElementsByTagNameNS(
        W_NS,
        "tbl"
      )
    );

  for (const table of allTables) {
    const upperText =
      (table.textContent || "")
        .toUpperCase();

    const trimmedText =
      (table.textContent || "")
        .trim();

    const isHeaderTable =
      upperText.includes("CỘNG HÒA") ||
      upperText.includes(
        "ĐẢNG CỘNG SẢN"
      );

    const isSignatureTable =
      containsSchoolSignatureTableAuthorityText(
        upperText,
        options
      ) ||
      upperText.includes("NƠI NHẬN") ||
      upperText.includes("BÍ THƯ") ||
      upperText.includes("T/M") ||
      upperText.includes("KT.") ||
      upperText.includes("TỔ TRƯỞNG") ||
      upperText.includes("CHỦ TỌA");

    const isUnderlineTable =
      trimmedText === "";

    if (
      isHeaderTable ||
      isSignatureTable ||
      isUnderlineTable
    ) {
      protectedTables.add(
        table
      );
    }
  }

  const removedDeepCount =
    removeAllEmptyParagraphsDeep(
      doc,
      protectedTables
    );

  logs.push(
    `Cleanup phase 2: removed ${removedDeepCount} empty paragraphs (deep scan)`
  );
};