import JSZip from 'jszip';
import { getNodes } from './docxXmlUtils';

export interface LoadedDocxPackage {
  zip: JSZip;
  parser: DOMParser;
  doc: Document;
  body: Element;
  docXmlPath: string;
}

/**
 * Mở gói DOCX và phân tích word/document.xml.
 *
 * Hàm này chỉ thực hiện thao tác kỹ thuật ZIP/XML dùng chung,
 * không chứa logic riêng của School hoặc Party.
 */
export const loadDocxPackage = async (
  file: File
): Promise<LoadedDocxPackage> => {
  const arrayBuffer =
    await file.arrayBuffer();

  const zip =
    await JSZip.loadAsync(arrayBuffer);

  const docXmlPath =
    "word/document.xml";

  const docXmlContent =
    await zip
      .file(docXmlPath)
      ?.async("string");

  if (!docXmlContent) {
    throw new Error("Invalid DOCX");
  }

  const parser =
    new DOMParser();

  const doc =
    parser.parseFromString(
      docXmlContent,
      "application/xml"
    );

  const body =
    getNodes(doc, "body")[0];

  return {
    zip,
    parser,
    doc,
    body,
    docXmlPath,
  };
};