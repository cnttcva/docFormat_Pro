import {
  DocxOptions,
  HeaderType,
} from '../../types';
import {
  W_NS,
  getNodes,
} from './docxXmlUtils';
import {
  createHeaderTemplate,
  createSignatureBlock,
} from '../docSignature';
import {
  createSchoolHeaderTemplateIfApplicable,
  createSchoolSignatureBlockIfApplicable,
} from './schoolDocumentService';
import {
  createPartyHeaderTemplateIfApplicable,
  createPartySignatureBlockIfApplicable,
} from './partyDocumentService';
import {
  insertSpecialDocumentSignatureBlock,
} from '../specialDocuments';
import {
  LockedDocumentBranch,
  isPartyDocumentBranch,
  isSchoolDocumentBranch,
  isDepartmentDocumentBranch,
} from './docxDocumentBranch';

/**
 * Điều phối việc chèn Header và khối chữ ký.
 *
 * Module này chỉ lựa chọn đúng bộ xử lý School, Party
 * hoặc bộ xử lý mặc định; không chứa thuật toán định dạng
 * chuyên biệt của từng loại văn bản.
 */
export const insertDocumentHeaderAndSignatureBlocks = (
  doc: Document,
  body: Element | undefined,
  options: DocxOptions,
  routing: LockedDocumentBranch,
  detectedDocType: string,
  applyCloudDictionary?: (text: string) => string
): void => {
  if (
    options.headerType === HeaderType.NONE ||
    !body
  ) {
    return;
  }

    const isPartyBranch =
    isPartyDocumentBranch(
      routing.branch
    );

  const isAdministrativeBranch =
    isSchoolDocumentBranch(
      routing.branch
    ) ||
    isDepartmentDocumentBranch(
      routing.branch
    );

  let headerTable: Node;

  if (isPartyBranch) {
    headerTable =
      createPartyHeaderTemplateIfApplicable(
        doc,
        options
      ) ??
      createHeaderTemplate(
        doc,
        options
      );
  } else if (isAdministrativeBranch) {
    headerTable =
      createSchoolHeaderTemplateIfApplicable(
        doc,
        options
      ) ??
      createHeaderTemplate(
        doc,
        options
      );
  } else {
    headerTable =
      createHeaderTemplate(
        doc,
        options
      );
  }

  if (body.firstChild) {
    body.insertBefore(
      headerTable,
      body.firstChild
    );
  } else {
    body.appendChild(
      headerTable
    );
  }

  const handledBySpecialDocument =
    insertSpecialDocumentSignatureBlock(
      doc,
      options as any,
      routing,
      detectedDocType
    );

  if (handledBySpecialDocument) {
    return;
  }

  const sectionProperties =
    getNodes(
      doc,
      "sectPr"
    );

  const lastSectionProperty =
    sectionProperties.length > 0
      ? sectionProperties[
          sectionProperties.length - 1
        ]
      : null;

  const blankParagraph =
    doc.createElementNS(
      W_NS,
      "w:p"
    );

  let signatureBlock: Element;

  if (isPartyBranch) {
    signatureBlock =
      createPartySignatureBlockIfApplicable(
        doc,
        options as any,
        detectedDocType
      ) ??
      createSignatureBlock(
        doc,
        options as any,
        detectedDocType
      );
  } else if (isAdministrativeBranch) {
    signatureBlock =
      createSchoolSignatureBlockIfApplicable(
        doc,
        options as any,
        detectedDocType,
        applyCloudDictionary
      ) ??
      createSignatureBlock(
        doc,
        options as any,
        detectedDocType
      );
  } else {
    signatureBlock =
      createSignatureBlock(
        doc,
        options as any,
        detectedDocType
      );
  }

  if (
    lastSectionProperty &&
    lastSectionProperty.parentNode === body
  ) {
    body.insertBefore(
      blankParagraph,
      lastSectionProperty
    );

    body.insertBefore(
      signatureBlock,
      lastSectionProperty
    );
  } else {
    body.appendChild(
      blankParagraph
    );

    body.appendChild(
      signatureBlock
    );
  }
};
