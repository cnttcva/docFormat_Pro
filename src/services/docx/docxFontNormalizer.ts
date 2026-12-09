import {
  W_NS,
  getNodes,
  getOrCreate,
  setAttr,
} from './docxXmlUtils';

/**
 * Chuẩn hóa font cho toàn bộ run và paragraph mark
 * trong word/document.xml.
 *
 * Hàm này chỉ xử lý cấu trúc WordprocessingML dùng chung,
 * không chứa logic riêng của văn bản School hoặc Party.
 */
export const normalizeDocumentRunFonts = (
  doc: Document,
  fontFamily: string
): void => {
  const allRuns = getNodes(doc, "r");

  for (const run of allRuns) {
    getOrCreate(run, "w:rPr");
  }

  const allParagraphProperties =
    getNodes(doc, "pPr");

  for (const paragraphProperties of allParagraphProperties) {
    getOrCreate(
      paragraphProperties,
      "w:rPr"
    );
  }

  const allRunProperties =
    getNodes(doc, "rPr");

  for (const runProperties of allRunProperties) {
    const runFonts =
      getOrCreate(
        runProperties,
        "w:rFonts"
      );

    setAttr(
      runFonts,
      "ascii",
      fontFamily
    );

    setAttr(
      runFonts,
      "hAnsi",
      fontFamily
    );

    setAttr(
      runFonts,
      "cs",
      fontFamily
    );

    setAttr(
      runFonts,
      "eastAsia",
      fontFamily
    );

    [
      "asciiTheme",
      "hAnsiTheme",
      "cstheme",
      "eastAsiaTheme"
    ].forEach(theme => {
      runFonts.removeAttributeNS(
        W_NS,
        theme
      );

      runFonts.removeAttribute(
        theme
      );

      runFonts.removeAttribute(
        `w:${theme}`
      );
    });
  }
};