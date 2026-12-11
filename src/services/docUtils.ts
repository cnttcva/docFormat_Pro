import { HeaderType } from '../types';

export const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const TWIPS_PER_CM = 567;
export const TWIPS_PER_PT = 20;

export const DOC_TYPE_KEYWORDS = [
  "NGHỊ QUYẾT", "QUYẾT ĐỊNH", "CHỈ THỊ", "KẾT LUẬN", "QUY CHẾ", "QUY ĐỊNH",
  "HƯỚNG DẪN", "BÁO CÁO", "KẾ HOẠCH", "QUY HOẠCH", "CHƯƠNG TRÌNH", "THÔNG BÁO", "THÔNG TRI",
  "CÔNG VĂN", "TỜ TRÌNH", "BIÊN BẢN", "PHƯƠNG ÁN", "ĐỀ ÁN", "DỰ ÁN",
  "HỢP ĐỒNG", "BẢN THỎA THUẬN", "GIẤY ỦY QUYỀN", "GIẤY MỜI", "GIẤY GIỚI THIỆU", "GIẤY NGHỈ PHÉP"
];

export const ACRONYMS_LIST = [
  "UBND", "THCS", "THPT", "BGDĐT", "SGDĐT", "PGDĐT", "ĐTN", "CĐ", "ĐCS", "VN",
  "GDĐT", "CNTT", "KHTN", "KHXH", "GDCD", "TDTT", "BCH", "CSCS", "CMHS", "ĐĐ",
  "BĐD", "STT", "GV", "HS", "SKKN",
  "NQ", "QĐ", "CT", "KL", "QC", "QYĐ", "HD", "BC", "KH", "QH", "CTR", "TB", "TTR", "CV", "BB",
  "PA", "ĐA", "DA", "HĐ", "BTT", "GUQ", "GM", "GGT", "GNP"
];

export const DEFAULT_OPTIONS: any = {
  headerType: HeaderType.NONE,
  removeNumbering: true,
  margins: { top: 2, bottom: 2, left: 3, right: 1.5 },
  font: { family: "Times New Roman", sizeNormal: 14, sizeTable: 13 },
  paragraph: { lineSpacing: 1.0, after: 6, indent: 1.27 },
  table: { rowHeight: 0.8 },
  isCongVan: false,
  congVanSummary: "",
  approverTitle: "",
  approverName: "",
  isDraft: false
};

export const setAttr = (el: Element, name: string, value: string) => {
    try { el.setAttributeNS(W_NS, `w:${name}`, value); } catch(e) {}
    el.setAttribute(`w:${name}`, value);
    // R4: an explicit paragraph distance must win over source auto/line-based distance.
    // Do not alter run spacing, untouched paragraphs, or exact line heights.
    if (el.namespaceURI === W_NS && el.localName === 'spacing' &&
        el.parentElement?.namespaceURI === W_NS && el.parentElement.localName === 'pPr' &&
        (name === 'before' || name === 'after')) {
        const automatic = `${name}Autospacing`;
        const lines = `${name}Lines`;
        el.removeAttributeNS(W_NS, lines);
        el.removeAttribute(`w:${lines}`);
        el.setAttributeNS(W_NS, `w:${automatic}`, '0');
    }
};

export const getNodes = (parent: Element | Document, tagName: string): Element[] => {
    let els = Array.from(parent.getElementsByTagName(`w:${tagName}`));
    if (els.length === 0) els = Array.from(parent.getElementsByTagNameNS(W_NS, tagName));
    if (els.length === 0) els = Array.from(parent.getElementsByTagName(tagName));
    return els;
};

export const getOrCreate = (parent: Element, tagName: string): Element => {
    let child = getNodes(parent, tagName.replace("w:", ""))[0];
    if (!child) {
        child = parent.ownerDocument.createElementNS(W_NS, tagName);
        if (tagName.endsWith("Pr") && parent.firstChild) {
            parent.insertBefore(child, parent.firstChild);
        } else {
            parent.appendChild(child);
        }
    }
    return child;
};

export const forceBoldNode = (rPr: Element) => {
    const b = getOrCreate(rPr, "w:b");
    b.removeAttributeNS(W_NS, "val"); b.removeAttribute("w:val");
    const bCs = getOrCreate(rPr, "w:bCs");
    bCs.removeAttributeNS(W_NS, "val"); bCs.removeAttribute("w:val");
};

export const removeBoldNode = (rPr: Element) => {
    const bNodes = getNodes(rPr, "b");
    bNodes.forEach(b => rPr.removeChild(b));
    const bCsNodes = getNodes(rPr, "bCs");
    bCsNodes.forEach(bCs => rPr.removeChild(bCs));
};

export const forceParagraphBold = (pPr: Element) => {
    const rPr = getOrCreate(pPr, "w:rPr");
    forceBoldNode(rPr);
};

export const smartNormalizeText = (text: string): string => {
    let t = String(text || '').normalize('NFC').trim();
    if (!t) return "";

    return t
        .split(/\s+/)
        .map((word, index) => {
            const rawWord = word.normalize('NFC');

            const leading = rawWord.match(/^[^\p{L}\p{N}]+/u)?.[0] || '';
            const trailing = rawWord.match(/[^\p{L}\p{N}]+$/u)?.[0] || '';
            const core = rawWord.slice(
                leading.length,
                rawWord.length - trailing.length
            );

            if (!core) return rawWord;

            const upperCore = core.toLocaleUpperCase('vi-VN');

            if (ACRONYMS_LIST.includes(upperCore)) {
                return leading + upperCore + trailing;
            }

            if (/[0-9\/\-]/.test(core)) {
                return rawWord;
            }

            const lowerCore = core.toLocaleLowerCase('vi-VN');

            if (index === 0) {
                return (
                    leading +
                    lowerCore.charAt(0).toLocaleUpperCase('vi-VN') +
                    lowerCore.slice(1) +
                    trailing
                );
            }

            return leading + lowerCore + trailing;
        })
        .join(' ');
};

export const normalizeSummary = (text: string): string => {
    let summary = text.trim();
    if (!summary) return "";
    summary = summary.replace(/^[:-]\s*/, '').trim();
    summary = smartNormalizeText(summary);
    summary = summary.replace(/(^|\s)(?:-|–)?\s*tháng\s+(\d{1,2})(?:\/|-)(\d{4})/gi, (match, prefix, m, y) => {
        return `${prefix}tháng ${m.padStart(2, '0')} năm ${y}`;
    });
    const currentYear = new Date().getFullYear();
    summary = summary.replace(/(^|\s)(?:-|–)?\s*tháng\s+(\d{1,2})\b(?!\s*năm|\/|-)/gi, (match, prefix, m) => {
        return `${prefix}tháng ${m.padStart(2, '0')} năm ${currentYear}`;
    });
    return summary.trim();
};

export interface RegisteredOrganizationInfoForSummary {
    orgName?: string | null;
    governingBody?: string | null;
    location?: string | null;
};

const escapeRegExpForProtectedPhrase = (
    value: string
): string => {
    return value.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
    );
};

const toVietnameseProperNameCase = (
    value: string
): string => {
    const clean = String(value || '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean) return '';

    return clean
        .split(' ')
        .map(word => {
            const leading =
                word.match(
                    /^[^\p{L}\p{N}]+/u
                )?.[0] || '';

            const trailing =
                word.match(
                    /[^\p{L}\p{N}]+$/u
                )?.[0] || '';

            const core = word.slice(
                leading.length,
                word.length - trailing.length
            );

            if (!core) {
                return word;
            }

            const upperCore =
                core.toLocaleUpperCase(
                    'vi-VN'
                );

            if (
                ACRONYMS_LIST.includes(
                    upperCore
                ) ||
                /^[IVXLCDM]+$/i.test(core) ||
                /\d/.test(core)
            ) {
                return (
                    leading +
                    upperCore +
                    trailing
                );
            }

            const lowerCore =
                core.toLocaleLowerCase(
                    'vi-VN'
                );

            return (
                leading +
                lowerCore
                    .charAt(0)
                    .toLocaleUpperCase(
                        'vi-VN'
                    ) +
                lowerCore.slice(1) +
                trailing
            );
        })
        .join(' ');
};

const stripSchoolTypePrefixForProtectedName = (
    value: string
): string => {
    let clean = String(value || '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean) return '';

    const schoolTypePrefixes: RegExp[] = [
        /^TRƯỜNG\s+THCS\s+(?:VÀ|&)\s+THPT\s+/iu,
        /^TRƯỜNG\s+TIỂU\s+HỌC\s+(?:VÀ|&)\s+THCS\s+/iu,
        /^TRƯỜNG\s+PHỔ\s+THÔNG\s+DÂN\s+TỘC\s+NỘI\s+TRÚ(?:\s+THCS)?\s+/iu,
        /^TRƯỜNG\s+PHỔ\s+THÔNG\s+DÂN\s+TỘC\s+BÁN\s+TRÚ(?:\s+THCS)?\s+/iu,
        /^TRƯỜNG\s+PTDTNT(?:\s+THCS)?\s+/iu,
        /^TRƯỜNG\s+PTDTBT(?:\s+THCS)?\s+/iu,
        /^TRƯỜNG\s+THPT\s+/iu,
        /^TRƯỜNG\s+THCS\s+/iu,
        /^TRƯỜNG\s+TIỂU\s+HỌC\s+/iu,
        /^TRƯỜNG\s+MẦM\s+NON\s+/iu,
        /^TRƯỜNG\s+MẪU\s+GIÁO\s+/iu,
        /^TRƯỜNG\s+TH\s+/iu,
        /^TRƯỜNG\s+/iu
    ];

    for (
        const prefix
        of schoolTypePrefixes
    ) {
        if (prefix.test(clean)) {
            clean = clean.replace(
                prefix,
                ''
            );

            break;
        }
    }

    return clean.trim();
};

const stripAdministrativePrefixForProtectedName = (
    value: string
): string => {
    let clean = String(value || '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean) return '';

    let previous = '';

    while (
        clean &&
        clean !== previous
    ) {
        previous = clean;

        clean = clean.replace(
            /^(?:UBND|ỦY\s+BAN\s+NHÂN\s+DÂN|HĐND|HỘI\s+ĐỒNG\s+NHÂN\s+DÂN|ĐẢNG\s+ỦY|SỞ\s+GDĐT|SỞ\s+GIÁO\s+DỤC\s+VÀ\s+ĐÀO\s+TẠO|PHÒNG\s+GDĐT|PHÒNG\s+GIÁO\s+DỤC\s+VÀ\s+ĐÀO\s+TẠO)\s+/iu,
            ''
        );

        clean = clean.replace(
            /^(?:XÃ|PHƯỜNG|THỊ\s+TRẤN|HUYỆN|THỊ\s+XÃ|THÀNH\s+PHỐ|TỈNH)\s+/iu,
            ''
        );

        clean = clean.trim();
    }

    return clean;
};

export const buildRegisteredProperNamePhrases = (
    orgInfo?:
        RegisteredOrganizationInfoForSummary
        | null
): string[] => {
    if (!orgInfo) return [];

    const candidates: string[] = [];

    const schoolProperName =
        stripSchoolTypePrefixForProtectedName(
            String(
                orgInfo.orgName || ''
            )
        );

    if (schoolProperName) {
        candidates.push(
            schoolProperName
        );
    }

    const addAdministrativeNameParts = (
        value: unknown
    ): void => {
        String(value || '')
            .split(/[;,]/)
            .map(part =>
                stripAdministrativePrefixForProtectedName(
                    part
                )
            )
            .filter(Boolean)
            .forEach(part =>
                candidates.push(part)
            );
    };

    addAdministrativeNameParts(
        orgInfo.location
    );

    addAdministrativeNameParts(
        orgInfo.governingBody
    );

    const uniquePhrases =
        new Map<string, string>();

    for (const candidate of candidates) {
        const canonical =
            toVietnameseProperNameCase(
                candidate
            );

        const letterCount =
            canonical.replace(
                /[^\p{L}]/gu,
                ''
            ).length;

        if (letterCount < 2) {
            continue;
        }

        const key =
            canonical
                .toLocaleLowerCase(
                    'vi-VN'
                );

        if (!uniquePhrases.has(key)) {
            uniquePhrases.set(
                key,
                canonical
            );
        }
    }

    return Array.from(
        uniquePhrases.values()
    ).sort(
        (a, b) =>
            b.length - a.length
    );
};

export const normalizeSummaryWithRegisteredProperNames = (
    text: string,
    orgInfo?:
        RegisteredOrganizationInfoForSummary
        | null
): string => {
    const phrases =
        buildRegisteredProperNamePhrases(
            orgInfo
        );

    if (phrases.length === 0) {
        return normalizeSummary(text);
    }

    let protectedText =
        String(text || '');

    const protectedValues:
        Array<{
            token: string;
            value: string;
        }> = [];

    phrases.forEach(
        (phrase, index) => {
            const token =
                `DPROTECTEDNAME${index}TOKEN`;

            const phrasePattern =
                phrase
                    .split(/\s+/)
                    .map(
                        escapeRegExpForProtectedPhrase
                    )
                    .join('\\s+');

            const regex = new RegExp(
                `(^|[^\\p{L}\\p{N}])(${phrasePattern})(?=$|[^\\p{L}\\p{N}])`,
                'giu'
            );

            let found = false;

            protectedText =
                protectedText.replace(
                    regex,
                    (
                        _match: string,
                        prefix: string
                    ) => {
                        found = true;

                        return (
                            prefix +
                            token
                        );
                    }
                );

            if (found) {
                protectedValues.push({
                    token,
                    value: phrase
                });
            }
        }
    );

    let normalized =
        normalizeSummary(
            protectedText
        );

    for (
        const protectedValue
        of protectedValues
    ) {
        normalized =
            normalized.replace(
                new RegExp(
                    escapeRegExpForProtectedPhrase(
                        protectedValue.token
                    ),
                    'gi'
                ),
                protectedValue.value
            );
    }

    return normalized.trim();
};

/**
 * 🔥 FIX: Bảo toàn ellipsis (...) và không thêm space giữa ... và %, ), ", '
 * Sửa lỗi: "đạt ...%" bị biến thành "đạt... %"
 */
export const cleanPunctuation = (text: string): string => {
    let t = text;

    // Bước 1: Bảo vệ ellipsis "..." bằng ký tự tạm thời \uE000 (Private Use Area)
    t = t.replace(/\.{3,}/g, '\uE000');
    // Bảo vệ ellipsis Unicode (…) luôn
    t = t.replace(/\u2026/g, '\uE000');

    // Bước 2: Xóa space TRƯỚC dấu câu
    t = t.replace(/\s+([,\.:;!?])/g, '$1');

    // Bước 3: Thêm space SAU dấu câu — NHƯNG bỏ qua nếu ký tự kế là:
    //   - whitespace, số, ), ", ', %, ellipsis-placeholder
    t = t.replace(/([,\.:;!?])([^\s\d\)\%"'”’\uE000])/g, '$1 $2');

    // Bước 4: Xóa space trong ngoặc
    t = t.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

    // Bước 5: Phục hồi ellipsis
    t = t.replace(/\uE000/g, '...');

    // Bước 6: Sửa khoảng cách giữa "..." và các ký tự đặc biệt
    t = t.replace(/\.{3}\s+%/g, '...%');
    t = t.replace(/\.{3}\s+\)/g, '...)');

    // Bước 7: Bảo toàn ký hiệu kết thúc văn bản "./."
    // Đồng thời sửa các biến thể bị chèn khoảng trắng như ". /."
    t = t.replace(/\.\s*\/\s*\./g, './.');

    return t;
};

export const isParagraphBold = (p: Element): boolean => {
    const runs = getNodes(p, "r");
    for (const r of runs) {
        const t = getNodes(r, "t")[0];
        if (t && t.textContent && t.textContent.trim().length > 0) {
            const rPr = getNodes(r, "rPr")[0];
            if (rPr) {
                const b = getNodes(rPr, "b")[0];
                if (b) {
                    const val = b.getAttributeNS(W_NS, "val") || b.getAttribute("w:val");
                    if (val !== "false" && val !== "0") return true;
                }
            }
        }
    }
    return false;
};

export const isTableParagraph = (p: Element): boolean => {
    let parent = p.parentNode;
    while(parent) {
      const nodeName = parent.nodeName;
      if (nodeName === 'w:tbl' || nodeName === 'tbl') return true;
      parent = parent.parentNode;
    }
    return false;
};

export const enforceSchema = (doc: Document) => {
    const schema: Record<string, string[]> = {
        "w:pPr": [ "w:pStyle", "w:keepNext", "w:keepLines", "w:pageBreakBefore", "w:framePr", "w:widowControl", "w:numPr", "w:suppressLineNumbers", "w:pBdr", "w:shd", "w:tabs", "w:suppressAutoHyphens", "w:kinsoku", "w:wordWrap", "w:overflowPunct", "w:topLinePunct", "w:autoSpaceDE", "w:autoSpaceDN", "w:bidi", "w:adjustRightInd", "w:snapToGrid", "w:spacing", "w:ind", "w:contextualSpacing", "w:mirrorIndents", "w:suppressOverlap", "w:jc", "w:textDirection", "w:textAlignment", "w:textboxTightWrap", "w:outlineLvl", "w:divId", "w:cnfStyle", "w:rPr", "w:sectPr", "w:pPrChange" ],
        "w:rPr": [ "w:rStyle", "w:rFonts", "w:b", "w:bCs", "w:i", "w:iCs", "w:caps", "w:smallCaps", "w:strike", "w:dstrike", "w:outline", "w:shadow", "w:emboss", "w:imprint", "w:noProof", "w:snapToGrid", "w:vanish", "w:webHidden", "w:color", "w:spacing", "w:w", "w:kern", "w:position", "w:sz", "w:szCs", "w:highlight", "w:u", "w:effect", "w:bdr", "w:shd", "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang", "w:eastAsianLayout", "w:specVanish", "w:oMath", "w:rPrChange" ],
        "w:tblPr": [ "w:tblStyle", "w:tblpPr", "w:tblOverlap", "w:bidiVisual", "w:tblStyleRowBandSize", "w:tblStyleColBandSize", "w:tblW", "w:jc", "w:tblCellSpacing", "w:tblInd", "w:tblBorders", "w:shd", "w:tblLayout", "w:tblCellMar", "w:tblLook", "w:tblCaption", "w:tblDescription", "w:tblPrChange" ],
        "w:sectPr": [ "w:headerReference", "w:footerReference", "w:footnotePr", "w:endnotePr", "w:type", "w:pgSz", "w:pgMar", "w:paperSrc", "w:bidi", "w:rtlGutter", "w:docGrid", "w:printerSettings", "w:titlePg", "w:textDirection", "w:sectPrChange" ]
    };
    Object.keys(schema).forEach(tagName => {
        let elements = Array.from(doc.getElementsByTagName(tagName));
        if (elements.length === 0) {
            const localName = tagName.split(":")[1];
            elements = Array.from(doc.getElementsByTagNameNS(W_NS, localName));
        }
        elements.forEach(el => {
            const order = schema[tagName];
            const elementsMap = new Map<string, Element[]>();
            const unknownElements: Element[] = [];
            Array.from(el.childNodes).forEach(child => {
                if (child.nodeType === 1) {
                    const childName = child.nodeName.includes(":") ? child.nodeName : `w:${child.nodeName}`;
                    if (order.includes(childName)) {
                        if (!elementsMap.has(childName)) elementsMap.set(childName, []);
                        elementsMap.get(childName)!.push(child as Element);
                    } else { unknownElements.push(child as Element); }
                }
            });
            Array.from(el.childNodes).forEach(child => { if (child.nodeType === 1) el.removeChild(child); });
            order.forEach(childName => {
                if (elementsMap.has(childName)) elementsMap.get(childName)!.forEach(childEl => el.appendChild(childEl));
            });
            unknownElements.forEach(childEl => el.appendChild(childEl));
        });
    });
};
