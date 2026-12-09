import JSZip from 'jszip';

const W_NS =
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

const HEADER_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml';

const HEADER_REL_TYPE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header';

type PackageFinding = {
  code: string;
  message: string;
  expected?: string;
  actual?: string;
};

const add = (
  findings: PackageFinding[],
  code: string,
  message: string,
  expected?: string,
  actual?: string
): void => {
  findings.push({
    code,
    message,
    expected,
    actual
  });
};

const parseXml = (
  xml: string
): Document | null => {
  const doc = new DOMParser()
    .parseFromString(
      xml,
      'application/xml'
    );

  if (
    doc.getElementsByTagName(
      'parsererror'
    ).length > 0
  ) {
    return null;
  }

  return doc;
};

const normalizeInstruction = (
  value: string
): string =>
  value
    .replace(/\s+/g, ' ')
    .trim();

const countPageFields = (
  xml: string
): number => {
  const doc = parseXml(xml);

  if (!doc) return -1;

  let count = 0;

  const simpleFields =
    Array.from(
      doc.getElementsByTagNameNS(
        W_NS,
        'fldSimple'
      )
    );

  simpleFields.forEach(
    field => {
      const instruction =
        normalizeInstruction(
          field.getAttributeNS(
            W_NS,
            'instr'
          ) ||
          field.getAttribute(
            'w:instr'
          ) ||
          field.getAttribute(
            'instr'
          ) ||
          ''
        );

      if (
        /^PAGE(?:\s|$)/i.test(
          instruction
        )
      ) {
        count++;
      }
    }
  );

  const instructionNodes =
    Array.from(
      doc.getElementsByTagNameNS(
        W_NS,
        'instrText'
      )
    );

  instructionNodes.forEach(
    node => {
      const instruction =
        normalizeInstruction(
          node.textContent || ''
        );

      if (
        /^PAGE(?:\s|$)/i.test(
          instruction
        )
      ) {
        count++;
      }
    }
  );

  return count;
};

const validateCustomHeader = async (
  zip: JSZip,
  findings: PackageFinding[]
): Promise<void> => {
  const path =
    'word/header_custom.xml';

  const headerFile =
    zip.file(path);

  if (!headerFile) {
    add(
      findings,
      'SF-PKG-002',
      'Thiếu word/header_custom.xml.'
    );
    return;
  }

  const xml =
    await headerFile.async(
      'string'
    );

  if (!parseXml(xml)) {
    add(
      findings,
      'SF-PKG-002',
      'header_custom.xml không phải XML hợp lệ.'
    );
    return;
  }

  const pageCount =
    countPageFields(xml);

  if (pageCount !== 1) {
    add(
      findings,
      'SF-PKG-005',
      'Header tùy biến phải có đúng một trường PAGE.',
      '1',
      String(pageCount)
    );
  }
};

const validateContentTypes = async (
  zip: JSZip,
  findings: PackageFinding[]
): Promise<void> => {
  const file =
    zip.file(
      '[Content_Types].xml'
    );

  if (!file) {
    add(
      findings,
      'SF-PKG-004',
      'Thiếu [Content_Types].xml.'
    );
    return;
  }

  const xml =
    await file.async(
      'string'
    );

  const doc =
    parseXml(xml);

  if (!doc) {
    add(
      findings,
      'SF-PKG-004',
      '[Content_Types].xml không hợp lệ.'
    );
    return;
  }

  const overrides =
    Array.from(
      doc.getElementsByTagNameNS(
        '*',
        'Override'
      )
    ).filter(
      item =>
        item.getAttribute(
          'PartName'
        ) ===
        '/word/header_custom.xml'
    );

  const valid =
    overrides.filter(
      item =>
        item.getAttribute(
          'ContentType'
        ) === HEADER_CONTENT_TYPE
    );

  if (
    overrides.length !== 1 ||
    valid.length !== 1
  ) {
    add(
      findings,
      'SF-PKG-004',
      'Content Types phải đăng ký đúng một header_custom.xml.',
      '1 valid Override',
      `${overrides.length} override(s), ${valid.length} valid`
    );
  }
};

const validateRelationships = async (
  zip: JSZip,
  findings: PackageFinding[]
): Promise<void> => {
  const path =
    'word/_rels/document.xml.rels';

  const file = zip.file(path);

  if (!file) {
    add(
      findings,
      'SF-PKG-003',
      'Thiếu document.xml.rels.'
    );
    return;
  }

  const xml =
    await file.async(
      'string'
    );

  const doc = parseXml(xml);

  if (!doc) {
    add(
      findings,
      'SF-PKG-003',
      'document.xml.rels không hợp lệ.'
    );
    return;
  }

  const relationships =
    Array.from(
      doc.getElementsByTagNameNS(
        '*',
        'Relationship'
      )
    );

  const related =
    relationships.filter(
      item =>
        item.getAttribute('Id') ===
          'rIdCustomHdr' ||
        item.getAttribute('Target') ===
          'header_custom.xml'
    );

  const valid =
    related.filter(
      item =>
        item.getAttribute('Id') ===
          'rIdCustomHdr' &&
        item.getAttribute('Target') ===
          'header_custom.xml' &&
        item.getAttribute('Type') ===
          HEADER_REL_TYPE
    );

  if (
    related.length !== 1 ||
    valid.length !== 1
  ) {
    add(
      findings,
      'SF-PKG-003',
      'Relationship của header tùy biến phải duy nhất và đúng chuẩn.',
      '1 valid rIdCustomHdr',
      `${related.length} related, ${valid.length} valid`
    );
  }
};

const validateDocumentPart = async (
  zip: JSZip,
  docXmlPath: string,
  findings: PackageFinding[]
): Promise<void> => {
  const file =
    zip.file(docXmlPath);

  if (!file) {
    add(
      findings,
      'SF-PKG-001',
      `Thiếu ${docXmlPath}.`
    );
    return;
  }

  const xml =
    await file.async('string');

  if (!parseXml(xml)) {
    add(
      findings,
      'SF-PKG-001',
      `${docXmlPath} không phải XML hợp lệ.`
    );
  }
};

const validateFooters = async (
  zip: JSZip,
  findings: PackageFinding[]
): Promise<void> => {
  const footerPaths =
    Object.keys(zip.files)
      .filter(
        path =>
          /^word\/footer[^/]*\.xml$/i
            .test(path)
      );

  for (
    const footerPath of footerPaths
  ) {
    const file =
      zip.file(footerPath);

    if (!file) continue;

    const xml =
      await file.async('string');

    const pageCount =
      countPageFields(xml);

    if (pageCount < 0) {
      add(
        findings,
        'SF-PKG-005',
        `${footerPath} không phải XML hợp lệ.`
      );
      continue;
    }

    if (pageCount > 0) {
      add(
        findings,
        'SF-PKG-005',
        `${footerPath} vẫn còn trường PAGE sau finalization.`,
        '0',
        String(pageCount)
      );
    }
  }
};

export const runStrictPackageValidator = async (
  zip: JSZip,
  docXmlPath: string,
  logs: string[]
): Promise<void> => {
  const findings:
    PackageFinding[] = [];

  await validateDocumentPart(
    zip,
    docXmlPath,
    findings
  );

  await validateCustomHeader(
    zip,
    findings
  );

  await validateContentTypes(
    zip,
    findings
  );

  await validateRelationships(
    zip,
    findings
  );

  await validateFooters(
    zip,
    findings
  );

  findings.forEach(
    finding => {
      logs.push(
        `[STRICT_FORMAT][BLOCKER][${finding.code}] ${finding.message}` +
        (
          finding.expected
            ? ` expected=${finding.expected}`
            : ''
        ) +
        (
          finding.actual
            ? ` actual=${finding.actual}`
            : ''
        )
      );
    }
  );

  if (findings.length > 0) {
    logs.push(
      `[STRICT_FORMAT] PACKAGE=FAIL BLOCKERS=${findings.length}`
    );

    throw new Error(
      `STRICT_FORMAT_PACKAGE_FAILED (${findings.length} blocker(s))`
    );
  }

  logs.push(
    '[STRICT_FORMAT] PACKAGE=PASS'
  );
};