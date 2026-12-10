import JSZip from 'jszip';
import type { StructureEvidence } from './docxDocumentStructure';
import { DocxOptions } from '../../types';
import {
  ensureEveryTableCellEndsWithParagraph,
  normalizeTableXmlForWord,
} from './docRepairGuards';
import {
  writeCustomHeaderPart
} from './docxHeaderPart';
import {
  normalizeDocumentSections
} from './docxSectionNormalizer';
import {
  runStrictDocumentValidator
} from './strict/strictDocumentValidator';
import {
  runStrictPackageValidator
} from './strict/strictPackageValidator';

/**
 * Finalize word/document.xml and package the DOCX.
 *
 * STRICT FORMAT order:
 * 1. write custom Header package parts;
 * 2. run existing Word repair guards;
 * 3. validate final document DOM;
 * 4. serialize document.xml into the ZIP;
 * 5. validate final package relationships/content-types/header/footer;
 * 6. generate Blob only when all strict gates PASS.
 */
export const finalizeDocxPackage = async (
  zip: JSZip,
  doc: Document,
  docXmlPath: string,
  options: DocxOptions & {
    isDraft?: boolean;
  },
  logs: string[] = [],
  structure?: StructureEvidence
): Promise<Blob> => {
  await writeCustomHeaderPart(
    zip,
    options
  );

  normalizeTableXmlForWord(doc);
  ensureEveryTableCellEndsWithParagraph(doc);
  normalizeTableXmlForWord(doc);

  normalizeDocumentSections(
    doc
  );

  runStrictDocumentValidator(
    doc,
    options,
    logs,
    structure
  );

  const serializer =
    new XMLSerializer();

  const newDocXml =
    serializer.serializeToString(doc);

  zip.file(
    docXmlPath,
    newDocXml
  );

  await runStrictPackageValidator(
    zip,
    docXmlPath,
    logs
  );

  return zip.generateAsync({
    type: 'blob'
  });
};
