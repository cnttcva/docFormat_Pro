import {
  DocxOptions,
  HeaderType,
} from '../../types';
import {
  DOC_TYPE_KEYWORDS,
  normalizeSummaryWithRegisteredProperNames,
} from '../docUtils';
import {
  W_NS,
  getNodes,
  getParagraphVisibleText,
  isTableParagraph,
  isParagraphBold,
  hasExplicitPageBreak,
} from './docxXmlUtils';
import {
  isSchoolAdministrativeAuthoritySummaryBoundary,
  insertSchoolTitleUnderlineFallback,
} from './schoolDocumentService';
import {
  insertPartySummaryDivider,
  getPartySummaryBoundaryAction,
  isPartyDecisionOptions,
} from './partyDocumentService';
import {
  protectQuyetDinhChiBoSummaryPersonNames,
} from '../specialDocuments/quyetDinhChiBoSummaryNameGuard';
import { isDecisionBodyBoundary } from './docxDocumentStructure';

type ApplyCloudDictionary = (
  text: string
) => string;

type RebuildParagraph = (
  paragraph: Element,
  text: string,
  bold: boolean,
  fontSize: string,
  isTitle: boolean
) => unknown;

const cleanDirectRecipients = (
  value: unknown
): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map(item =>
      String(item || '')
        .normalize('NFC')
        .replace(/^[\s\-+*•–—]+/, '')
        .replace(/[.;,]+$/, '')
        .trim()
    )
    .filter(Boolean);
};

const rewriteDirectRecipientBlock = (
  doc: Document,
  options: DocxOptions
): void => {
  const recipients =
    cleanDirectRecipients(
      options.directRecipients
    );

  if (recipients.length === 0) {
    return;
  }

  const isPartyToTrinh =
    options.headerType === HeaderType.PARTY &&
    options.docTypeKey === 'PARTY_TO_TRINH';

  const label =
    isPartyToTrinh
      ? 'Kính trình'
      : 'Kính gửi';

  const target =
    getNodes(doc, 'p').find(
      paragraph => {
        if (
          isTableParagraph(
            paragraph
          )
        ) {
          return false;
        }

        const upper =
          getParagraphVisibleText(
            paragraph
          )
            .normalize('NFC')
            .trim()
            .toLocaleUpperCase('vi-VN');

        return (
          upper.startsWith(
            'KÍNH GỬI'
          ) ||
          upper.startsWith(
            'KÍNH TRÌNH'
          ) ||
          upper.startsWith(
            'ĐỒNG KÍNH GỬI'
          )
        );
      }
    );

  if (!target) {
    return;
  }

  const pPr =
    Array.from(
      target.childNodes
    ).find(
      node =>
        node.nodeType === 1 &&
        (
          (node as Element)
            .localName === 'pPr' ||
          (node as Element)
            .nodeName === 'w:pPr'
        )
    );

  Array.from(
    target.childNodes
  ).forEach(node => {
    if (node !== pPr) {
      target.removeChild(node);
    }
  });

  const halfPoints =
    String(
      options.headerType ===
        HeaderType.PARTY
        ? 28
        : Number(
            options.font?.sizeNormal ||
              14
          ) * 2
    );

  const appendRun = (
    text: string,
    italic: boolean
  ) => {
    const run =
      doc.createElementNS(
        W_NS,
        'w:r'
      );

    const rPr =
      doc.createElementNS(
        W_NS,
        'w:rPr'
      );

    const rFonts =
      doc.createElementNS(
        W_NS,
        'w:rFonts'
      );

    [
      'ascii',
      'hAnsi',
      'eastAsia',
      'cs',
    ].forEach(attr => {
      rFonts.setAttributeNS(
        W_NS,
        `w:${attr}`,
        options.font?.family ||
          'Times New Roman'
      );
    });

    rPr.appendChild(
      rFonts
    );

    for (
      const tagName of [
        'w:sz',
        'w:szCs',
      ]
    ) {
      const size =
        doc.createElementNS(
          W_NS,
          tagName
        );

      size.setAttributeNS(
        W_NS,
        'w:val',
        halfPoints
      );

      rPr.appendChild(
        size
      );
    }

    if (italic) {
      for (
        const tagName of [
          'w:i',
          'w:iCs',
        ]
      ) {
        const italicNode =
          doc.createElementNS(
            W_NS,
            tagName
          );

        italicNode.setAttributeNS(
          W_NS,
          'w:val',
          'true'
        );

        rPr.appendChild(
          italicNode
        );
      }
    }

    run.appendChild(
      rPr
    );

    const textNode =
      doc.createElementNS(
        W_NS,
        'w:t'
      );

    textNode.setAttributeNS(
      'http://www.w3.org/XML/1998/namespace',
      'xml:space',
      'preserve'
    );

    textNode.textContent =
      text;

    run.appendChild(
      textNode
    );

    target.appendChild(
      run
    );
  };

  const appendBreak = () => {
    const run =
      doc.createElementNS(
        W_NS,
        'w:r'
      );

    run.appendChild(
      doc.createElementNS(
        W_NS,
        'w:br'
      )
    );

    target.appendChild(
      run
    );
  };

  appendRun(
    `${label}:`,
    options.headerType ===
      HeaderType.PARTY
  );

  if (
    recipients.length === 1
  ) {
    appendRun(
      ` ${recipients[0]}`,
      false
    );

    return;
  }

  recipients.forEach(
    (
      recipient,
      index
    ) => {
      appendBreak();

      const ending =
        options.headerType ===
          HeaderType.PARTY
          ? ';'
          : index ===
              recipients.length - 1
            ? '.'
            : ';';

      appendRun(
        `- ${recipient}${ending}`,
        false
      );
    }
  );
};

const normalizeSummaryForDocument = (
  text: string,
  options: DocxOptions,
  applyCloudDictionary: ApplyCloudDictionary
): string => {
  const cleanText = String(text || '')
    .normalize('NFC')
    .replace(/^[:-]\s*/, '')
    .trim();

  if (isPartyDecisionOptions(options)) {
    return protectQuyetDinhChiBoSummaryPersonNames(
      cleanText,
      applyCloudDictionary
    );
  }

  return applyCloudDictionary(
    normalizeSummaryWithRegisteredProperNames(
      cleanText,
      options.orgInfo
    )
  );
};

export interface DocumentTitleSummaryResult {
  detectedDocType: string;
  docTypeElements: Set<Element>;
  abstractElements: Set<Element>;
  protectedElements: Set<Element>;
  shouldAddSingleLineBeforeBody: boolean;
}

/**
 * Nhận diện loại văn bản, chuẩn hóa tiêu đề và trích yếu,
 * sau đó điều phối việc chèn đường phân cách School hoặc Party.
 */
export const processDocumentTitleAndSummary = (
  doc: Document,
  options: DocxOptions,
  applyCloudDictionary: ApplyCloudDictionary,
  rebuildParagraph: RebuildParagraph,
  authority: Set<Element> = new Set()
): DocumentTitleSummaryResult => {
  const paragraphs = getNodes(
    doc,
    "p"
  );

  let detectedDocType = "";

  const docTypeElements =
    new Set<Element>();

  const abstractElements =
    new Set<Element>();

  const protectedElements =
    new Set<Element>(authority);

  let shouldAddSingleLineBeforeBody =
    false;

  const limit =
    Math.min(
      paragraphs.length,
      20
    );

  for (
    let index = 0;
    index < limit;
    index++
  ) {
    const paragraph =
      paragraphs[index];

    if (
      isTableParagraph(paragraph)
    ) {
      continue;
    }

    const text =
      getParagraphVisibleText(
        paragraph
      );

    if (!text) {
      continue;
    }

    if (options.isCongVan) {
      const upperText =
        text.toUpperCase();

      if (
        upperText === "CÔNG VĂN" ||
        upperText.startsWith("V/V") ||
        upperText.startsWith("VỀ VIỆC") ||
        upperText.startsWith("TRÍCH YẾU")
      ) {
        abstractElements.add(
          paragraph
        );

        paragraph.parentNode?.removeChild(
          paragraph
        );
      }

      continue;
    }

    const cleanText =
      text
        .toUpperCase()
        .replace(
          /^[^A-ZÀ-Ỹ]+/,
          ''
        );

    const matchedKeyword =
      DOC_TYPE_KEYWORDS.find(
        keyword =>
          cleanText.startsWith(keyword)
      );

    if (!matchedKeyword) {
      continue;
    }

    docTypeElements.add(
      paragraph
    );

    detectedDocType =
      matchedKeyword;

    const summaryParagraphs:
      Element[] = [];

    const originalUpper =
      text.toUpperCase();

    const keywordIndex =
      originalUpper.indexOf(
        matchedKeyword
      );

    const remainingText =
      text
        .slice(
          keywordIndex +
            matchedKeyword.length
        )
        .trim();

    rebuildParagraph(
      paragraph,
      matchedKeyword,
      true,
      options.headerType === HeaderType.PARTY
        ? "30"
        : "28",
      true
    );

    if (
      remainingText.length > 3
    ) {
      const newParagraph =
        doc.createElementNS(
          W_NS,
          "w:p"
        );

      if (paragraph.nextSibling) {
        paragraph.parentNode?.insertBefore(
          newParagraph,
          paragraph.nextSibling
        );
      } else {
        paragraph.parentNode?.appendChild(
          newParagraph
        );
      }

      summaryParagraphs.push(
        newParagraph
      );

      rebuildParagraph(
        newParagraph,
        normalizeSummaryForDocument(
          remainingText,
          options,
          applyCloudDictionary
        ),
        true,
        String(
          options.headerType === HeaderType.PARTY
            ? 28
            : options.font.sizeNormal * 2
        ),
        false
      );
    }

    let linesCaptured = 0;
    let currentIndex = index + 1;
    let hasFoundBoldSummary = false;

    while (
      currentIndex <
        paragraphs.length &&
      linesCaptured < 8
    ) {
      const candidateParagraph =
        paragraphs[currentIndex];
      if (authority.has(candidateParagraph)) break;

      if (
        isTableParagraph(
          candidateParagraph
        )
      ) {
        break;
      }

      const candidateText =
        getParagraphVisibleText(
          candidateParagraph
        );

      if (
        candidateText.length === 0
      ) {
        candidateParagraph
          .parentNode
          ?.removeChild(
            candidateParagraph
          );

        currentIndex++;
        continue;
      }

      const upperCandidateText =
        candidateText.toUpperCase();

      if (options.isDecision && isDecisionBodyBoundary(candidateText)) break;

      const partyBoundaryAction =
        getPartySummaryBoundaryAction(
          candidateText,
          options
        );

      if (
        partyBoundaryAction ===
        "remove-and-stop"
      ) {
        candidateParagraph
          .parentNode
          ?.removeChild(
            candidateParagraph
          );

        currentIndex++;
        break;
      }

      if (
        partyBoundaryAction === "stop"
      ) {
        break;
      }

      if (
        upperCandidateText.startsWith(
          "CĂN CỨ"
        ) ||
        upperCandidateText.startsWith(
          "XÉT"
        ) ||
        upperCandidateText.startsWith(
          "THEO"
        ) ||
        upperCandidateText.startsWith(
          "KÍNH GỬI"
        ) ||
        upperCandidateText.startsWith(
          "KÍNH TRÌNH"
        ) ||
        upperCandidateText.startsWith(
          "HÔM NAY"
        ) ||
        upperCandidateText.startsWith(
          "THỜI GIAN:"
        ) ||
        upperCandidateText.startsWith(
          "ĐỒNG KÍNH GỬI"
        )
      ) {
        break;
      }

      if (
        isSchoolAdministrativeAuthoritySummaryBoundary(
          upperCandidateText,
          options
        ) ||
        upperCandidateText.startsWith(
          "QUYẾT ĐỊNH"
        )
      ) {
        break;
      }

      if (
        /^([IVXLCDM]+|[0-9]+)[\.\)]\s/.test(
          candidateText
        )
      ) {
        break;
      }

      if (
        candidateText.length > 250
      ) {
        break;
      }

      const isBold =
        isParagraphBold(
          candidateParagraph
        );

      if (
        hasFoundBoldSummary &&
        !isBold
      ) {
        break;
      }

      if (isBold) {
        hasFoundBoldSummary = true;
      }

      if (
        !hasFoundBoldSummary &&
        linesCaptured >= 3
      ) {
        break;
      }

      summaryParagraphs.push(
        candidateParagraph
      );

      rebuildParagraph(
        candidateParagraph,
        normalizeSummaryForDocument(
          candidateText,
          options,
          applyCloudDictionary
        ),
        true,
        String(
          options.headerType === HeaderType.PARTY
            ? 28
            : options.font.sizeNormal * 2
        ),
        false
      );

      linesCaptured++;
      currentIndex++;
    }

    summaryParagraphs.forEach(
      summaryParagraph =>
        abstractElements.add(
          summaryParagraph
        )
    );

    if (!options.isCongVan) {
      const targetNode =
        summaryParagraphs.length > 0
          ? summaryParagraphs[
              summaryParagraphs.length - 1
            ]
          : paragraph;

      let nextNode =
        targetNode.nextSibling;

      while (nextNode) {
        const nodeName =
          nextNode.nodeName;

        if (
          nodeName === "w:p" ||
          nodeName === "p"
        ) {
          const element =
            nextNode as Element;

          const textNodes =
            getNodes(
              element,
              "t"
            );

          const nextText =
            textNodes
              .map(
                textNode =>
                  textNode.textContent ||
                  ""
              )
              .join("")
              .trim();

          const hasPageBreak =
            hasExplicitPageBreak(
              element
            );

          if (
            nextText.length === 0 &&
            !hasPageBreak
          ) {
            const nodeToDelete =
              nextNode;

            nextNode =
              nextNode.nextSibling;

            nodeToDelete
              .parentNode
              ?.removeChild(
                nodeToDelete
              );

            continue;
          }

          break;
        }

        if (
          nodeName === "w:tbl" ||
          nodeName === "tbl"
        ) {
          const element =
            nextNode as Element;

          const nextText =
            (element.textContent || "")
              .replace(
                /[\s\u00A0\u200B-\u200D\uFEFF]+/g,
                ""
              );

          if (
            nextText.length === 0
          ) {
            const nodeToDelete =
              nextNode;

            nextNode =
              nextNode.nextSibling;

            nodeToDelete
              .parentNode
              ?.removeChild(
                nodeToDelete
              );

            continue;
          }

          break;
        }

        nextNode =
          nextNode.nextSibling;
      }

      const partyDividerInserted =
        insertPartySummaryDivider(
          doc,
          targetNode,
          nextNode,
          options,
          protectedElements
        );

      if (!partyDividerInserted) {
        insertSchoolTitleUnderlineFallback(
          doc,
          targetNode,
          nextNode,
          protectedElements,
          options
        );
      }
    }

    if (
      detectedDocType !==
        "QUYẾT ĐỊNH" &&
      options.isDecision !== true &&
      options.isCongVan !== true
    ) {
      shouldAddSingleLineBeforeBody =
        true;
    }

    break;
  }

  rewriteDirectRecipientBlock(
    doc,
    options
  );

  return {
    detectedDocType,
    docTypeElements,
    abstractElements,
    protectedElements,
    shouldAddSingleLineBeforeBody,
  };
};
