import {
  DocxOptions,
  HeaderType,
} from '../../types';
import {
  cleanPunctuation
} from '../docUtils';
import {
  autoCorrectText
} from '../textCorrector';
import {
  getSchoolDecisionBasisItalicIfApplicable
} from './schoolDocumentService';
import {
  W_NS,
  TWIPS_PER_CM,
  TWIPS_PER_PT,
  getNodes,
  getOrCreate,
  setAttr,
  forceBoldNode,
  forceParagraphBold,
  removeBoldNode,
  getParagraphTextWithTabsAsSpaces,
  removeRunItalicFormatting,
} from './docxXmlUtils';

type ApplyCloudDictionary = (
  text: string
) => string;

type NumberedParagraphInfo = {
  paragraph: Element;
  sequence: number[];
  text: string;
  content: string;
};

const getLocalNodeName = (
  node: Node | null
): string => {
  if (!node) {
    return '';
  }

  const element =
    node as Element;

  const name =
    element.localName ||
    node.nodeName ||
    '';

  return name.includes(':')
    ? name.split(':').pop() || name
    : name;
};

const getAdjacentElement = (
  node: Node,
  direction: 'previous' | 'next'
): Element | null => {
  let currentNode =
    direction === 'previous'
      ? node.previousSibling
      : node.nextSibling;

  while (currentNode) {
    if (
      currentNode.nodeType === 1
    ) {
      return currentNode as Element;
    }

    currentNode =
      direction === 'previous'
        ? currentNode.previousSibling
        : currentNode.nextSibling;
  }

  return null;
};

const parseNumberedParagraph = (
  paragraph: Element
): NumberedParagraphInfo | null => {
  const text =
    getParagraphTextWithTabsAsSpaces(
      paragraph
    )
      .replace(/\s+/g, ' ')
      .trim();

  const match =
    /^(\d+(?:\.\d+)*)[.)]\s+(.+)$/
      .exec(text);

  if (!match) {
    return null;
  }

  const sequence =
    match[1]
      .split('.')
      .map(value =>
        Number(value)
      );

  if (
    sequence.some(value =>
      Number.isNaN(value)
    )
  ) {
    return null;
  }

  return {
    paragraph,
    sequence,
    text,
    content: match[2].trim(),
  };
};

const isSequentialNumber = (
  previous: number[],
  next: number[]
): boolean => {
  if (
    previous.length !== next.length ||
    previous.length === 0
  ) {
    return false;
  }

  for (
    let index = 0;
    index < previous.length - 1;
    index++
  ) {
    if (
      previous[index] !== next[index]
    ) {
      return false;
    }
  }

  const lastIndex =
    previous.length - 1;

  return (
    next[lastIndex] ===
    previous[lastIndex] + 1
  );
};

const getParagraphBeforeClusterText = (
  firstParagraph: Element
): string => {
  let previousElement =
    getAdjacentElement(
      firstParagraph,
      'previous'
    );

  while (
    previousElement &&
    getLocalNodeName(
      previousElement
    ) === 'p'
  ) {
    const text =
      getParagraphTextWithTabsAsSpaces(
        previousElement
      )
        .replace(/\s+/g, ' ')
        .trim();

    if (text) {
      return text;
    }

    previousElement =
      getAdjacentElement(
        previousElement,
        'previous'
      );
  }

  return '';
};

/**
 * Nhận diện paragraph thuộc một cụm danh sách đánh số,
 * không phải đề mục.
 *
 * Các tín hiệu được kết hợp:
 * - có ít nhất hai số tăng liên tiếp;
 * - câu dẫn phía trước kết thúc bằng dấu ":";
 * - câu dẫn chứa "gồm", "như sau", "có tên sau"...;
 * - các dòng giữa kết thúc bằng dấu ";";
 * - các dòng có cấu trúc nội dung giống nhau.
 */
const isParagraphInNumberedContentList = (
  paragraph: Element
): boolean => {
  const currentInfo =
    parseNumberedParagraph(
      paragraph
    );

  if (!currentInfo) {
    return false;
  }

  const items:
    NumberedParagraphInfo[] = [
      currentInfo
    ];

  let previousElement =
    getAdjacentElement(
      paragraph,
      'previous'
    );

  while (
    previousElement &&
    getLocalNodeName(
      previousElement
    ) === 'p'
  ) {
    const previousInfo =
      parseNumberedParagraph(
        previousElement
      );

    if (
      !previousInfo ||
      !isSequentialNumber(
        previousInfo.sequence,
        items[0].sequence
      )
    ) {
      break;
    }

    items.unshift(
      previousInfo
    );

    previousElement =
      getAdjacentElement(
        previousElement,
        'previous'
      );
  }

  let nextElement =
    getAdjacentElement(
      paragraph,
      'next'
    );

  while (
    nextElement &&
    getLocalNodeName(
      nextElement
    ) === 'p'
  ) {
    const nextInfo =
      parseNumberedParagraph(
        nextElement
      );

    const lastItem =
      items[
        items.length - 1
      ];

    if (
      !nextInfo ||
      !isSequentialNumber(
        lastItem.sequence,
        nextInfo.sequence
      )
    ) {
      break;
    }

    items.push(
      nextInfo
    );

    nextElement =
      getAdjacentElement(
        nextElement,
        'next'
      );
  }

  // Một dòng đơn lẻ chưa đủ cơ sở
  // để kết luận là danh sách nội dung.
  if (items.length < 2) {
    return false;
  }

  const previousText =
    getParagraphBeforeClusterText(
      items[0].paragraph
    );

  const previousLowerText =
    previousText.toLowerCase();

  const listCuePhrases = [
    'gồm',
    'bao gồm',
    'như sau',
    'có tên sau',
    'cụ thể như sau',
    'danh sách',
    'các nội dung sau',
    'các trường hợp sau',
  ];

  let listScore = 0;

  // Có một chuỗi số tăng liên tiếp.
  listScore += 2;

  // Câu dẫn kết thúc bằng ":" là tín hiệu
  // rất mạnh của một danh sách phía sau.
  if (
    previousText.endsWith(':')
  ) {
    listScore += 4;
  }

  if (
    listCuePhrases.some(
      phrase =>
        previousLowerText.includes(
          phrase
        )
    )
  ) {
    listScore += 3;
  }

  const lastItem =
    items[
      items.length - 1
    ];

  const hasListEndingPattern =
    items
      .slice(0, -1)
      .every(item =>
        /;\s*$/.test(
          item.text
        )
      ) &&
    /[.;]\s*$/.test(
      lastItem.text
    );

  if (hasListEndingPattern) {
    listScore += 4;
  }

  const internalColonCount =
    items.filter(item =>
      item.content.includes(':')
    ).length;

  if (
    internalColonCount >=
    Math.min(
      2,
      items.length
    )
  ) {
    listScore += 2;
  }

  const firstWords =
    items.map(item =>
      item.content
        .split(/\s+/)[0]
        .toLowerCase()
        .replace(
          /[,:;.\-–—]+$/g,
          ''
        )
    );

  const hasCommonFirstWord =
    firstWords[0].length > 1 &&
    firstWords.every(
      word =>
        word === firstWords[0]
    );

  if (hasCommonFirstWord) {
    listScore += 2;
  }

  return listScore >= 6;
};

/**
 * Định dạng một paragraph thân văn bản thông thường.
 *
 * Bao gồm:
 * - dòng căn cứ;
 * - đề mục La Mã và đề mục số;
 * - căn lề, khoảng cách, giãn dòng;
 * - thụt đầu dòng;
 * - chuẩn hóa nội dung và định dạng run.
 */
export const formatStandardBodyParagraph = (
  doc: Document,
  paragraph: Element,
  paragraphProperties: Element,
  options: DocxOptions,
  detectedDocType: string,
  isPartyDecision: boolean,
  addSpaceBeforeMainContent: boolean,
  applyCloudDictionary: ApplyCloudDictionary
): void => {
  const trimmedText =
    getParagraphTextWithTabsAsSpaces(
      paragraph
    ).trim();

  const lowerText =
    trimmedText
      .toLowerCase()
      .replace(
        /^[\-\+*•\s]+/,
        ''
      );

  const isBasisLine =
    lowerText.startsWith(
      "căn cứ"
    ) ||
    lowerText.startsWith(
      "xét"
    ) ||
    lowerText.startsWith(
      "theo"
    );

  let isItalicBasis = false;

  if (isBasisLine) {
    const schoolDecisionBasisItalic =
      getSchoolDecisionBasisItalicIfApplicable(
        options
      );

    if (
      schoolDecisionBasisItalic !== null
    ) {
      isItalicBasis =
        schoolDecisionBasisItalic;
    } else if (isPartyDecision) {
      isItalicBasis = false;
    } else if (
      detectedDocType ===
        "QUYẾT ĐỊNH" ||
      detectedDocType ===
        "NGHỊ QUYẾT"
    ) {
      isItalicBasis = true;
    }
  }

  const isRomanHeading =
    /^[IVXLCDM]+\.\s+\S/.test(
      trimmedText
    );

  const isNumberHeading =
    /^\d+(?:\.\d+)*[\.\)]\s*\S/.test(
      trimmedText
    );

  const isNumberedContentListItem =
    isNumberHeading &&
    isParagraphInNumberedContentList(
      paragraph
    );

  let isHeading =
    isRomanHeading ||
    (
      isNumberHeading &&
      !isNumberedContentListItem
    );

  if (isHeading) {
    const firstLine =
      trimmedText
        .split(/[\r\n]/)[0]
        .trim();

    const endsWithPunctuation =
      /[\.\;\:\,]$/.test(
        firstLine
      );

    if (
      endsWithPunctuation &&
      firstLine.length > 50
    ) {
      isHeading = false;
    }

    if (
      firstLine.length > 200
    ) {
      isHeading = false;
    }
  }

  if (
    isRomanHeading &&
    isHeading
  ) {
    const textNodes =
      getNodes(
        paragraph,
        "t"
      );

    for (
      const textNode of textNodes
    ) {
      if (textNode.textContent) {
        textNode.textContent =
          textNode.textContent
            .toUpperCase();
      }
    }
  }

  const isRomanOrNumberHeading =
    isRomanHeading ||
    isNumberHeading;

  const alignmentValue =
    isRomanOrNumberHeading
      ? "left"
      : "both";

  const alignment =
    getOrCreate(
      paragraphProperties,
      "w:jc"
    );

  setAttr(
    alignment,
    "val",
    alignmentValue
  );

  const spacing =
    getOrCreate(
      paragraphProperties,
      "w:spacing"
    );

  if (addSpaceBeforeMainContent) {
    setAttr(
      spacing,
      "before",
      "240"
    );
  } else {
    setAttr(
      spacing,
      "before",
      "0"
    );
  }

  setAttr(
    spacing,
    "after",
    String(
      Math.round(
        options.paragraph.after *
          TWIPS_PER_PT
      )
    )
  );

  if (
    options.headerType ===
    HeaderType.PARTY
  ) {
    setAttr(
      spacing,
      "line",
      "400"
    );

    setAttr(
      spacing,
      "lineRule",
      "exact"
    );
  } else {
    setAttr(
      spacing,
      "line",
      String(
        Math.round(
          options.paragraph.lineSpacing *
            240
        )
      )
    );

    setAttr(
      spacing,
      "lineRule",
      "auto"
    );
  }

  const indentation =
    getOrCreate(
      paragraphProperties,
      "w:ind"
    );

  setAttr(
    indentation,
    "left",
    "0"
  );

  setAttr(
    indentation,
    "right",
    "0"
  );

  setAttr(
    indentation,
    "firstLine",
    String(
      Math.round(
        (
          options.headerType ===
          HeaderType.PARTY
            ? 1
            : options.paragraph.indent
        ) *
          TWIPS_PER_CM
      )
    )
  );

  indentation.removeAttributeNS(
    W_NS,
    "hanging"
  );

  indentation.removeAttribute(
    "w:hanging"
  );

  const targetSize =
    options.font.sizeNormal * 2;

  const runs =
    getNodes(
      paragraph,
      "r"
    );

  /*
   * forceParagraphBold tạo w:rPr chứa w:b/w:bCs
   * ngay trong w:pPr.
   *
   * Dấu này giúp phân biệt:
   * - paragraph từng bị ứng dụng ép đậm;
   * - run được người dùng chủ động đậm cục bộ.
   */
  const paragraphRunProperties =
    getNodes(
      paragraphProperties,
      "rPr"
    )[0];

  const hasPreviouslyForcedListBold =
    isNumberedContentListItem &&
    Boolean(
      paragraphRunProperties &&
      (
        getNodes(
          paragraphRunProperties,
          "b"
        ).length > 0 ||
        getNodes(
          paragraphRunProperties,
          "bCs"
        ).length > 0
      )
    );

  for (const run of runs) {
    const textNodes =
      getNodes(
        run,
        "t"
      );

    for (
      const textNode of textNodes
    ) {
      if (!textNode.textContent) {
        continue;
      }

      const hasLeadingSpace =
        /^\s/.test(
          textNode.textContent
        );

      const hasTrailingSpace =
        /\s$/.test(
          textNode.textContent
        );

      let cleanedText =
        applyCloudDictionary(
          textNode.textContent
        );

      cleanedText =
        autoCorrectText(
          cleanPunctuation(
            cleanedText
          )
        );

      if (
        hasLeadingSpace &&
        !/^\s/.test(cleanedText)
      ) {
        cleanedText =
          " " + cleanedText;
      }

      if (
        hasTrailingSpace &&
        !/\s$/.test(cleanedText)
      ) {
        cleanedText =
          cleanedText + " ";
      }

      textNode.textContent =
        cleanedText;
    }

    const runProperties =
      getOrCreate(
        run,
        "w:rPr"
      );

    const size =
      getOrCreate(
        runProperties,
        "w:sz"
      );

    setAttr(
      size,
      "val",
      String(targetSize)
    );

    const complexScriptSize =
      getOrCreate(
        runProperties,
        "w:szCs"
      );

    setAttr(
      complexScriptSize,
      "val",
      String(targetSize)
    );

    const underlineNode =
      getNodes(
        runProperties,
        "u"
      )[0];

    if (underlineNode) {
      const newUnderline =
        doc.createElementNS(
          W_NS,
          "w:u"
        );

      setAttr(
        newUnderline,
        "val",
        underlineNode.getAttributeNS(
          W_NS,
          "val"
        ) ||
          underlineNode.getAttribute(
            "w:val"
          ) ||
          "single"
      );

      runProperties.appendChild(
        newUnderline
      );
    }

    if (isHeading) {
      forceBoldNode(
        runProperties
      );
    }

    /*
     * Khi paragraph là danh sách nội dung
     * nhưng đã từng bị ép đậm ở lần định dạng
     * trước, xóa dấu đậm khỏi các run.
     *
     * Không chạy đối với đề mục thật.
     */
    if (
      hasPreviouslyForcedListBold
    ) {
      removeBoldNode(
        runProperties
      );
    }

    if (isBasisLine) {
      if (isItalicBasis) {
        const italic =
          getOrCreate(
            runProperties,
            "w:i"
          );

        setAttr(
          italic,
          "val",
          "true"
        );

        const complexScriptItalic =
          getOrCreate(
            runProperties,
            "w:iCs"
          );

        setAttr(
          complexScriptItalic,
          "val",
          "true"
        );
      } else {
        removeRunItalicFormatting(
          runProperties
        );
      }

      removeBoldNode(
        runProperties
      );
    }
  }

  /*
   * Danh sách nội dung có thể đã bị ép đậm
   * bởi một lần định dạng cũ.
   *
   * Chỉ xóa đậm cấp paragraph khi đã xác định
   * chắc chắn đây là danh sách nội dung và có
   * dấu vết forceParagraphBold từ trước.
   */
  if (
    hasPreviouslyForcedListBold &&
    paragraphRunProperties
  ) {
    removeBoldNode(
      paragraphRunProperties
    );
  }

  if (isHeading) {
    forceParagraphBold(
      paragraphProperties
    );
  }
};