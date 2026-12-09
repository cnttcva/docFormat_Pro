import { W_NS, getNodes } from './docxXmlUtils';
import {
  ensureDefaultHeaderReferenceFirst,
  normalizeSectPrChildOrder,
} from './docSection';

/**
 * Chuẩn hóa toàn bộ w:sectPr trong word/document.xml.
 *
 * Đây là xử lý WordprocessingML dùng chung,
 * không chứa logic riêng của School hoặc Party.
 */
const normalizeSectionProperties = (
  doc: Document,
  ensureTitlePage: boolean
): void => {
  const sectionProperties = getNodes(
    doc,
    "sectPr"
  );

  sectionProperties.forEach(
    (
      sectionProperty,
      sectionIndex
    ) => {
      const directTitlePages =
        Array.from(
          sectionProperty.childNodes
        ).filter(
          (child): child is Element => {
            if (child.nodeType !== 1) {
              return false;
            }

            const localName =
              (child as Element).localName ||
              child.nodeName
                .split(":")
                .pop() ||
              "";

            return localName === "titlePg";
          }
        );

      if (sectionIndex === 0) {
        // Chỉ Section đầu tiên được bật
        // chế độ không hiển thị Header trang đầu.
        if (
          ensureTitlePage &&
          directTitlePages.length === 0
        ) {
          const titlePage =
            doc.createElementNS(
              W_NS,
              "w:titlePg"
            );

          sectionProperty.appendChild(
            titlePage
          );
        }

        // Xóa titlePg bị trùng nếu tài liệu gốc
        // có nhiều phần tử giống nhau.
        directTitlePages
          .slice(1)
          .forEach(titlePage => {
            titlePage.parentNode
              ?.removeChild(titlePage);
          });
      } else {
        // Các Section tiếp theo phải tiếp tục
        // hiển thị số trang bình thường.
        directTitlePages.forEach(
          titlePage => {
            titlePage.parentNode
              ?.removeChild(titlePage);
          }
        );
      }

      ensureDefaultHeaderReferenceFirst(
        doc,
        sectionProperty
      );

      normalizeSectPrChildOrder(
        sectionProperty
      );
    }
  );
};

/**
 * Dùng ở giai đoạn đầu của bước hoàn thiện tài liệu:
 * vừa bảo đảm có w:titlePg, vừa chuẩn hóa w:sectPr.
 */
export const ensureTitlePageAndNormalizeSections = (
  doc: Document
): void => {
  normalizeSectionProperties(
    doc,
    true
  );
};

/**
 * Dùng ở các bước chuẩn hóa cuối:
 * chỉ sắp xếp lại w:sectPr, không tạo thêm w:titlePg.
 */
export const normalizeDocumentSections = (
  doc: Document
): void => {
  normalizeSectionProperties(
    doc,
    false
  );
};