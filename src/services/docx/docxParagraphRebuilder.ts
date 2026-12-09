import {
  W_NS,
  getOrCreate,
  setAttr,
  forceBoldNode,
  forceParagraphBold,
  removeBoldNode,
  removeRunItalicFormatting,
} from './docxXmlUtils';

type ParagraphRebuiltOverrides = (
  pPr: Element,
  rPr: Element,
  options: any
) => void;

export const createParagraphRebuilder = (
  docRef: Document,
  options: any,
  applyDictionary: (text: string) => string,
  applyOverrides?: ParagraphRebuiltOverrides
): ((
  p: Element,
  text: string,
  isBold: boolean,
  fontSize: string,
  isTitle: boolean
) => void) => {
  return (
    p: Element,
    text: string,
    isBold: boolean,
    fontSize: string,
    isTitle: boolean
  ): void => {
    Array.from(p.childNodes).forEach(child => {
      const localName = child.nodeName.includes(":")
        ? child.nodeName.split(":")[1]
        : child.nodeName;

      if (localName !== "pPr") {
        p.removeChild(child);
      }
    });

    const r = docRef.createElementNS(W_NS, "w:r");
    const rPr = docRef.createElementNS(W_NS, "w:rPr");
    r.appendChild(rPr);

    const pPr = getOrCreate(p, "w:pPr");

    const jc = getOrCreate(pPr, "w:jc");
    setAttr(jc, "val", "center");

    const ind = getOrCreate(pPr, "w:ind");
    setAttr(ind, "left", "0");
    setAttr(ind, "right", "0");
    setAttr(ind, "firstLine", "0");
    ind.removeAttributeNS(W_NS, "hanging");
    ind.removeAttribute("w:hanging");

    const spacing = getOrCreate(pPr, "w:spacing");
    setAttr(spacing, "before", isTitle ? "480" : "0");
    setAttr(spacing, "after", "0");
    setAttr(spacing, "line", "240");
    setAttr(spacing, "lineRule", "auto");

    const rFonts = getOrCreate(rPr, "w:rFonts");
    setAttr(rFonts, "ascii", options.font.family);
    setAttr(rFonts, "hAnsi", options.font.family);
    setAttr(rFonts, "cs", options.font.family);
    setAttr(rFonts, "eastAsia", options.font.family);

    if (isBold) {
      forceBoldNode(rPr);
      forceParagraphBold(pPr);
    } else {
      removeBoldNode(rPr);
    }

    removeRunItalicFormatting(rPr);

    if (applyOverrides) {
      applyOverrides(
        pPr,
        rPr,
        options
      );
    }

    const sz = getOrCreate(rPr, "w:sz");
    setAttr(sz, "val", fontSize);

    const szCs = getOrCreate(rPr, "w:szCs");
    setAttr(szCs, "val", fontSize);

    const t = docRef.createElementNS(W_NS, "w:t");
    t.textContent = applyDictionary(text);

    r.appendChild(t);
    p.appendChild(r);
  };
};