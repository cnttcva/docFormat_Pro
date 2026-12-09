/**
 * Tiện ích XML/WordprocessingML dùng chung.
 *
 * Module này không được chứa logic riêng của:
 * - HeaderType.SCHOOL
 * - HeaderType.PARTY
 * - HeaderType.DEPARTMENT
 *
 * Trong giai đoạn phân tách, các tiện ích được xuất lại từ docUtils
 * để bảo toàn hoàn toàn hành vi hiện tại.
 */

import {
  getNodes,
  W_NS,
  isTableParagraph,
} from '../docUtils';

export {
  W_NS,
  TWIPS_PER_CM,
  TWIPS_PER_PT,
  setAttr,
  getNodes,
  getOrCreate,
  forceBoldNode,
  removeBoldNode,
  forceParagraphBold,
  isParagraphBold,
  isTableParagraph,
  enforceSchema
} from '../docUtils';

export const getParagraphVisibleText = (p: Element): string => {
  const textNodes = getNodes(p, "t");

  if (textNodes.length === 0) {
    return "";
  }

  return textNodes
    .map(node => node.textContent || "")
    .join("")
    .trim();
};

export const normalizeXmlInlineTextForDetect = (text: string): string => {
  return (text || "")
    .replace(/[‐-‒–—―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
};

export const isDashOnlyLine = (text: string): boolean => {
  const compact = normalizeXmlInlineTextForDetect(text).replace(/\s+/g, "");
  return /^[-–—*]{3,}$/.test(compact);
};

export const getXmlNodeLocalName = (node: Node): string => {
  const name = (node as Element).localName || node.nodeName || "";

  return name.includes(":")
    ? name.split(":").pop() || name
    : name;
};

export const getXmlNodeText = (
  node: Node | null | undefined
): string => {
  return String(node?.textContent || "")
    .replace(/\s+/g, " ")
    .trim();
};

export const getDirectChildElements = (
  parent: Element
): Element[] => {
  return Array.from(parent.childNodes).filter(
    (node): node is Element => node.nodeType === 1
  );
};

export const insertBeforeSectPrOrAppendToBody = (
  targetBody: Element,
  node: Node
): void => {
  const children = Array.from(targetBody.childNodes);

  const sectPr = children.find(
    child =>
      child.nodeType === 1 &&
      getXmlNodeLocalName(child) === "sectPr"
  );

  if (sectPr) {
    targetBody.insertBefore(node, sectPr);
  } else {
    targetBody.appendChild(node);
  }
};

export const getParagraphTextsForSpecialDecision = (
  root: Element
): string[] => {
  const paragraphs = Array.from(
    root.getElementsByTagNameNS(W_NS, "p")
  );

  return paragraphs
    .map(paragraph => getXmlNodeText(paragraph))
    .filter(text => text.length > 0);
};

const collectElementNodesForInsertedLineCleanup = (
  root: Node
): Element[] => {
  const result: Element[] = [];

  const visit = (node: Node): void => {
    if (node.nodeType === 1) {
      result.push(node as Element);
    }

    Array.from(node.childNodes || []).forEach(visit);
  };

  visit(root);

  return result;
};

const getRealWordTextForInsertedLineCleanup = (
  el: Element
): string =>
  Array.from(el.getElementsByTagNameNS(W_NS, "t"))
    .map(t => t.textContent || "")
    .join("")
    .replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, "");

const hasInsertedLineShape = (
  el: Element
): boolean => {
  const nodes = collectElementNodesForInsertedLineCleanup(el);

  return nodes.some(node => {
    const local = getXmlNodeLocalName(node).toLowerCase();

    // Word Insert > Shapes > Line dạng VML fallback.
    if (local === "line") return true;

    // Word Insert > Shapes > Line dạng DrawingML.
    if (
      local === "prstgeom" &&
      (node.getAttribute("prst") || "").toLowerCase() === "line"
    ) {
      return true;
    }

    // Tên đối tượng thường là Straight Connector 1, Straight Connector 2...
    if (local === "docpr") {
      const name = (node.getAttribute("name") || "").toLowerCase();

      if (
        name.includes("straight connector") ||
        name.includes("connector") ||
        name.includes("line")
      ) {
        return true;
      }
    }

    const id = (node.getAttribute("id") || "").toLowerCase();

    return (
      id.includes("straight connector") ||
      id.includes("connector")
    );
  });
};

export const removeInsertedLineShapesFromElement = (
  root: Node
): number => {
  let removed = 0;

  const paragraphs =
    collectElementNodesForInsertedLineCleanup(
      root
    ).filter(
      element =>
        getXmlNodeLocalName(
          element
        ).toLowerCase() === "p"
    );

  for (const paragraph of paragraphs) {
    /*
     * Word thường lưu cùng một Shape Line trong
     * mc:AlternateContent:
     *
     * - mc:Choice chứa DrawingML;
     * - mc:Fallback chứa VML.
     *
     * Phải xóa cả AlternateContent để tránh
     * chỉ xóa một dạng nhưng Word vẫn hiển thị
     * dạng còn lại.
     */
    const alternateContents =
      collectElementNodesForInsertedLineCleanup(
        paragraph
      )
        .filter(element => {
          return (
            getXmlNodeLocalName(
              element
            ).toLowerCase() ===
              "alternatecontent" &&
            hasInsertedLineShape(
              element
            )
          );
        })
        .reverse();

    for (
      const alternateContent
      of alternateContents
    ) {
      const parent =
        alternateContent.parentNode;

      if (!parent) {
        continue;
      }

      parent.removeChild(
        alternateContent
      );

      removed++;
    }

    /*
     * Xử lý thêm trường hợp DrawingML hoặc VML
     * được lưu trực tiếp, không nằm trong
     * mc:AlternateContent.
     */
    const directShapeContainers =
      collectElementNodesForInsertedLineCleanup(
        paragraph
      )
        .filter(element => {
          const local =
            getXmlNodeLocalName(
              element
            ).toLowerCase();

          return (
            (
              local === "drawing" ||
              local === "pict"
            ) &&
            hasInsertedLineShape(
              element
            )
          );
        })
        .reverse();

    for (
      const shapeContainer
      of directShapeContainers
    ) {
      const parent =
        shapeContainer.parentNode;

      if (!parent) {
        continue;
      }

      parent.removeChild(
        shapeContainer
      );

      removed++;
    }

    /*
     * Sau khi xóa Shape, một số w:r chỉ còn
     * lại w:rPr. Xóa các run rỗng đó nhưng
     * giữ nguyên run chứa chữ và các nội dung
     * Word hợp lệ khác.
     */
    const runs =
      collectElementNodesForInsertedLineCleanup(
        paragraph
      ).reverse();

    for (const run of runs) {
      if (
        getXmlNodeLocalName(
          run
        ).toLowerCase() !== "r"
      ) {
        continue;
      }

      const hasRunContent =
        Array.from(
          run.childNodes
        ).some(child => {
          if (child.nodeType !== 1) {
            return false;
          }

          return (
            getXmlNodeLocalName(
              child
            ).toLowerCase() !== "rpr"
          );
        });

      if (!hasRunContent) {
        run.parentNode?.removeChild(
          run
        );
      }
    }
  }

  return removed;
};

export const splitParagraphsByLineBreaks = (
  docRef: Document,
  targetBody: Element
): number => {
  const allParagraphs = Array.from(
    targetBody.getElementsByTagNameNS(W_NS, "p")
  );

  let splitCount = 0;

  for (const paragraph of allParagraphs) {
    if (isTableParagraph(paragraph)) continue;

    const hasLineBreak = Array.from(
      paragraph.getElementsByTagNameNS(W_NS, "br")
    ).some(br => {
      const type =
        br.getAttribute("w:type") ||
        br.getAttributeNS(W_NS, "type");

      return !type || type === "textWrapping";
    });

    if (!hasLineBreak) continue;

    const originalParagraphProperties =
      getNodes(paragraph, "pPr")[0];

    const paragraphPropertiesClone =
      originalParagraphProperties
        ? (
            originalParagraphProperties.cloneNode(
              true
            ) as Element
          )
        : null;

    const children = Array.from(
      paragraph.childNodes
    ).filter((node): node is Element => {
      if (node.nodeType !== 1) return false;

      return (
        (node as Element).localName !== "pPr"
      );
    });

    const groups: Element[][] = [[]];

    for (const child of children) {
      if (child.localName !== "r") {
        groups[groups.length - 1].push(child);
        continue;
      }

      const runProperties =
        getNodes(child, "rPr")[0];

      const runChildren = Array.from(
        child.childNodes
      ).filter(
        (node): node is Element =>
          node.nodeType === 1
      );

      let currentRun = docRef.createElementNS(
        W_NS,
        "w:r"
      );

      if (runProperties) {
        currentRun.appendChild(
          runProperties.cloneNode(true)
        );
      }

      for (const runChild of runChildren) {
        if (runChild.localName === "rPr") {
          continue;
        }

        if (runChild.localName === "br") {
          const breakType =
            runChild.getAttribute("w:type") ||
            runChild.getAttributeNS(
              W_NS,
              "type"
            );

          if (
            !breakType ||
            breakType === "textWrapping"
          ) {
            const hasContent =
              currentRun.getElementsByTagNameNS(
                W_NS,
                "t"
              ).length > 0 ||
              currentRun.getElementsByTagNameNS(
                W_NS,
                "drawing"
              ).length > 0;

            if (hasContent) {
              groups[groups.length - 1].push(
                currentRun
              );
            }

            groups.push([]);

            currentRun = docRef.createElementNS(
              W_NS,
              "w:r"
            );

            if (runProperties) {
              currentRun.appendChild(
                runProperties.cloneNode(true)
              );
            }
          } else {
            currentRun.appendChild(
              runChild.cloneNode(true)
            );
          }
        } else {
          currentRun.appendChild(
            runChild.cloneNode(true)
          );
        }
      }

      const hasFinalContent =
        currentRun.getElementsByTagNameNS(
          W_NS,
          "t"
        ).length > 0 ||
        currentRun.getElementsByTagNameNS(
          W_NS,
          "drawing"
        ).length > 0;

      if (hasFinalContent) {
        groups[groups.length - 1].push(
          currentRun
        );
      }
    }

    if (groups.length <= 1) continue;

    const parent = paragraph.parentNode;

    if (!parent) continue;

    const newParagraphs: Element[] = [];

    for (const group of groups) {
      if (group.length === 0) continue;

      const newParagraph =
        docRef.createElementNS(W_NS, "w:p");

      if (paragraphPropertiesClone) {
        newParagraph.appendChild(
          paragraphPropertiesClone.cloneNode(true)
        );
      }

      for (const element of group) {
        newParagraph.appendChild(element);
      }

      newParagraphs.push(newParagraph);
    }

    if (newParagraphs.length === 0) {
      continue;
    }

    for (const newParagraph of newParagraphs) {
      parent.insertBefore(
        newParagraph,
        paragraph
      );
    }

    parent.removeChild(paragraph);
    splitCount++;
  }

  return splitCount;
};

export const hasExplicitPageBreak = (
  element: Element
): boolean => {
  const breaks = getNodes(element, "br");

  return breaks.some(br => {
    return (
      br.getAttribute("w:type") === "page" ||
      br.getAttributeNS(W_NS, "type") === "page"
    );
  });
};

export const trimParagraphLeadingWhitespace = (
  paragraph: Element
): void => {
  let startTrimmed = false;
  const runsForTrim = getNodes(
    paragraph,
    "r"
  );

  for (const run of runsForTrim) {
    if (startTrimmed) {
      break;
    }

    const children = Array.from(
      run.childNodes
    );

    for (const child of children) {
      const name = child.nodeName.replace(
        "w:",
        ""
      );

      if (name === "tab") {
        run.removeChild(child);
      } else if (name === "t") {
        if (child.textContent) {
          const original = child.textContent;

          const trimmed = original.replace(
            /^[\s\xA0]+/,
            ""
          );

          child.textContent = trimmed;

          if (trimmed.length > 0) {
            startTrimmed = true;
            break;
          }
        }
      } else if (
        name === "drawing" ||
        name === "pict"
      ) {
        startTrimmed = true;
        break;
      }
    }
  }
};

export const hasParagraphNonTextContent = (
  paragraph: Element
): boolean => {
  return (
    getNodes(paragraph, "drawing").length > 0 ||
    getNodes(paragraph, "pict").length > 0 ||
    getNodes(paragraph, "object").length > 0 ||
    getNodes(paragraph, "sectPr").length > 0 ||
    hasExplicitPageBreak(paragraph)
  );
};

export const getParagraphTextWithTabsAsSpaces = (
  paragraph: Element
): string => {
  let text = "";
  const runs = getNodes(paragraph, "r");

  for (const run of runs) {
    const children = Array.from(
      run.childNodes
    );

    for (const child of children) {
      const name = child.nodeName.replace(
        "w:",
        ""
      );

      if (name === "t") {
        text += child.textContent || "";
      } else if (name === "tab") {
        text += " ";
      }
    }
  }

  return text;
};

export const removeParagraphContextualSpacing = (
  paragraphProperties: Element
): void => {
  const contextualSpacing = getNodes(
    paragraphProperties,
    "contextualSpacing"
  )[0];

  if (contextualSpacing) {
    contextualSpacing.parentNode?.removeChild(
      contextualSpacing
    );
  }
};

export const removeRunItalicFormatting = (
  runProperties: Element
): void => {
  const italic = getNodes(
    runProperties,
    "i"
  )[0];

  if (italic) {
    italic.parentNode?.removeChild(italic);
  }

  const italicComplexScript = getNodes(
    runProperties,
    "iCs"
  )[0];

  if (italicComplexScript) {
    italicComplexScript.parentNode?.removeChild(
      italicComplexScript
    );
  }
};