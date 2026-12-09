import JSZip from 'jszip';
import { DocxOptions } from '../../types';
const WORDPROCESSINGML_NS =
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

const getWordAttribute = (
  element: Element,
  localName: string
): string => {
  return (
    element.getAttributeNS(
      WORDPROCESSINGML_NS,
      localName
    ) ||
    element.getAttribute(
      `w:${localName}`
    ) ||
    element.getAttribute(
      localName
    ) ||
    ''
  );
};

const normalizeFieldInstruction = (
  value: string
): string => {
  return value
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Xóa riêng trường PAGE trong một Footer XML.
 *
 * Hỗ trợ:
 * - trường đơn w:fldSimple;
 * - trường phức hợp gồm fldChar begin/instrText/end.
 *
 * Không xóa:
 * - nội dung chữ thông thường;
 * - bảng, hình ảnh hoặc đường kẻ Footer;
 * - các trường khác như NUMPAGES, DATE...
 */
const removePageFieldsFromFooterXml = (
  footerXml: string
): string => {
  const parser = new DOMParser();

  const footerDoc =
    parser.parseFromString(
      footerXml,
      'application/xml'
    );

  if (
    footerDoc
      .getElementsByTagName(
        'parsererror'
      )
      .length > 0
  ) {
    return footerXml;
  }

  // Xử lý trường đơn:
  // <w:fldSimple w:instr="PAGE">...</w:fldSimple>
  const simpleFields =
    Array.from(
      footerDoc
        .getElementsByTagNameNS(
          WORDPROCESSINGML_NS,
          'fldSimple'
        )
    );

  for (const simpleField of simpleFields) {
    const instruction =
      normalizeFieldInstruction(
        getWordAttribute(
          simpleField,
          'instr'
        )
      );

    if (
      /^PAGE(?:\s|$)/i.test(
        instruction
      )
    ) {
      simpleField.parentNode
        ?.removeChild(
          simpleField
        );
    }
  }

  // Xử lý trường phức hợp:
  // fldChar begin → instrText PAGE → fldChar end.
  const runs =
    Array.from(
      footerDoc
        .getElementsByTagNameNS(
          WORDPROCESSINGML_NS,
          'r'
        )
    );

  let fieldStartIndex = -1;

  for (
    let runIndex = 0;
    runIndex < runs.length;
    runIndex++
  ) {
    const run = runs[runIndex];

    const fieldChars =
      Array.from(
        run.getElementsByTagNameNS(
          WORDPROCESSINGML_NS,
          'fldChar'
        )
      );

    const hasFieldBegin =
      fieldChars.some(
        fieldChar =>
          getWordAttribute(
            fieldChar,
            'fldCharType'
          ) === 'begin'
      );

    const hasFieldEnd =
      fieldChars.some(
        fieldChar =>
          getWordAttribute(
            fieldChar,
            'fldCharType'
          ) === 'end'
      );

    if (hasFieldBegin) {
      fieldStartIndex =
        runIndex;
    }

    if (
      fieldStartIndex >= 0 &&
      hasFieldEnd
    ) {
      const fieldRuns =
        runs.slice(
          fieldStartIndex,
          runIndex + 1
        );

      const instruction =
        normalizeFieldInstruction(
          fieldRuns
            .flatMap(fieldRun =>
              Array.from(
                fieldRun
                  .getElementsByTagNameNS(
                    WORDPROCESSINGML_NS,
                    'instrText'
                  )
              ).map(
                instructionNode =>
                  instructionNode
                    .textContent ||
                  ''
              )
            )
            .join(' ')
        );

      if (
        /^PAGE(?:\s|$)/i.test(
          instruction
        )
      ) {
        fieldRuns.forEach(
          fieldRun => {
            fieldRun.parentNode
              ?.removeChild(
                fieldRun
              );
          }
        );
      }

      fieldStartIndex = -1;
    }
  }

  return new XMLSerializer()
    .serializeToString(
      footerDoc
    );
};

/**
 * Duyệt toàn bộ Footer Part của file DOCX
 * và xóa trường PAGE nếu có.
 */
const removePageFieldsFromExistingFooters =
  async (
    zip: JSZip
  ): Promise<void> => {
    const footerPaths =
      Object.keys(
        zip.files
      ).filter(
        path =>
          /^word\/footer[^/]*\.xml$/i
            .test(path)
      );

    for (
      const footerPath of footerPaths
    ) {
      const footerXml =
        await zip
          .file(footerPath)
          ?.async('string');

      if (!footerXml) {
        continue;
      }

      const cleanedFooterXml =
        removePageFieldsFromFooterXml(
          footerXml
        );

      if (
        cleanedFooterXml !==
        footerXml
      ) {
        zip.file(
          footerPath,
          cleanedFooterXml
        );
      }
    }
  };
/**
 * Tạo Header Part dùng chung của tài liệu DOCX:
 * - hiển thị số trang;
 * - chèn watermark DỰ THẢO khi được yêu cầu;
 * - đăng ký Header Part trong Content Types;
 * - đăng ký relationship rIdCustomHdr.
 */
export const writeCustomHeaderPart = async (
  zip: JSZip,
  options: DocxOptions & {
    isDraft?: boolean;
  }
): Promise<void> => {
  // Văn bản sau định dạng chỉ hiển thị số trang ở Header.
  // Xóa riêng trường PAGE khỏi các Footer gốc,
  // nhưng giữ nguyên mọi nội dung Footer khác.
  await removePageFieldsFromExistingFooters(
    zip
  );

  // w:sz sử dụng đơn vị nửa point:
  // 14 pt = 28 half-points.
  const fontSize = 28;
  const fontFamily = options.font.family;

  const draftWatermarkXml = options.isDraft
    ? `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:noProof/></w:rPr><w:pict><v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e"><v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas><v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/><v:textpath on="t" fitshape="t"/><o:handles v="h,position,#0,bottomRight"/><o:lock v="ext" shapetype="t"/></v:shapetype><v:shape id="WaterMarkObject1" o:spid="_x0000_s1025" type="#_x0000_t136" style="position:absolute;left:0;text-align:left;margin-left:0;margin-top:0;width:500pt;height:120pt;rotation:315;z-index:-251657216;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" o:allowincell="f" fillcolor="#d9d9d9" stroked="f"><v:fill opacity="0.3"/><v:textpath style="font-family:&quot;${fontFamily}&quot;;font-size:1pt;font-weight:bold" string="DỰ THẢO"/><w10:wrap anchorx="margin" anchory="margin"/></v:shape></w:pict></w:r></w:p>`
    : '';

  const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word">
        <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:cs="${fontFamily}" w:eastAsia="${fontFamily}"/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:cs="${fontFamily}" w:eastAsia="${fontFamily}"/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:cs="${fontFamily}" w:eastAsia="${fontFamily}"/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:noProof/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:cs="${fontFamily}" w:eastAsia="${fontFamily}"/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/><w:noProof/></w:rPr><w:t></w:t></w:r><w:r><w:rPr><w:rFonts w:ascii="${fontFamily}" w:hAnsi="${fontFamily}" w:cs="${fontFamily}" w:eastAsia="${fontFamily}"/><w:sz w:val="${fontSize}"/><w:szCs w:val="${fontSize}"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>
        ${draftWatermarkXml}
    </w:hdr>`;

  zip.file("word/header_custom.xml", headerXml);

  let contentTypesXml =
    await zip.file("[Content_Types].xml")?.async("string");

  if (
    contentTypesXml &&
    !contentTypesXml.includes(
      'PartName="/word/header_custom.xml"'
    )
  ) {
    contentTypesXml = contentTypesXml.replace(
      '</Types>',
      '<Override PartName="/word/header_custom.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/></Types>'
    );

    zip.file("[Content_Types].xml", contentTypesXml);
  }

  let relsXml =
    await zip
      .file("word/_rels/document.xml.rels")
      ?.async("string");

  if (
    relsXml &&
    !relsXml.includes('Target="header_custom.xml"')
  ) {
    relsXml = relsXml.replace(
      '</Relationships>',
      '<Relationship Id="rIdCustomHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header_custom.xml"/></Relationships>'
    );

    zip.file(
      "word/_rels/document.xml.rels",
      relsXml
    );
  }
};