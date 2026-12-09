import {
  DocxOptions,
  HeaderType,
  PartyOrganizationKind,
  CompliancePolicyId,
} from '../../types';
import {
  getPartyDefaultSuffix,
  resolvePartyOrganizationKind,
} from '../partyOrganizationService';

export type LegalComplianceCode =
  | 'SF-LEGAL-001'
  | 'SF-LEGAL-002'
  | 'SF-LEGAL-003'
  | 'SF-LEGAL-004'
  | 'SF-LEGAL-005'
  | 'SF-LEGAL-006';

export interface LegalComplianceFinding {
  code: LegalComplianceCode;
  message: string;
  expected?: string;
  actual?: string;
}

export interface PartyDocumentDefinition {
  key: string;
  name: string;
  symbol: string;
  allowedFor: readonly PartyOrganizationKind[];
  specialMode: 'STANDARD' | 'MINUTES' | 'CONG_VAN' | 'DECISION';
}

export const STATE_POLICY_ID: CompliancePolicyId =
  'STATE_ND30_2020';

export const PARTY_POLICY_ID: CompliancePolicyId =
  'PARTY_QD399_HD05_2026';

const BOTH: readonly PartyOrganizationKind[] = [
  'PARTY_CELL',
  'SCHOOL_PARTY_COMMITTEE',
];

const COMMITTEE_ONLY: readonly PartyOrganizationKind[] = [
  'SCHOOL_PARTY_COMMITTEE',
];

export const PARTY_DOCUMENT_DEFINITIONS: readonly PartyDocumentDefinition[] = [
  { key: 'PARTY_NGHI_QUYET', name: 'Nghị quyết', symbol: 'NQ', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_QUYET_DINH', name: 'Quyết định', symbol: 'QĐ', allowedFor: BOTH, specialMode: 'DECISION' },
  { key: 'PARTY_KET_LUAN', name: 'Kết luận', symbol: 'KL', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_QUY_CHE', name: 'Quy chế', symbol: 'QC', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_QUY_DINH', name: 'Quy định', symbol: 'QĐ', allowedFor: COMMITTEE_ONLY, specialMode: 'STANDARD' },
  { key: 'PARTY_THONG_BAO', name: 'Thông báo', symbol: 'TB', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_BAO_CAO', name: 'Báo cáo', symbol: 'BC', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_KE_HOACH', name: 'Kế hoạch', symbol: 'KH', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_QUY_HOACH', name: 'Quy hoạch', symbol: 'QH', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_CHUONG_TRINH', name: 'Chương trình', symbol: 'CTr', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_DE_AN', name: 'Đề án', symbol: 'ĐA', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_PHUONG_AN', name: 'Phương án', symbol: 'PA', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_DU_AN', name: 'Dự án', symbol: 'DA', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_TO_TRINH', name: 'Tờ trình', symbol: 'TTr', allowedFor: BOTH, specialMode: 'STANDARD' },
  { key: 'PARTY_CONG_VAN', name: 'Công văn', symbol: 'CV', allowedFor: BOTH, specialMode: 'CONG_VAN' },
  { key: 'PARTY_BIEN_BAN', name: 'Biên bản', symbol: 'BB', allowedFor: BOTH, specialMode: 'MINUTES' },
];

export const normalizeLegalDocSymbol = (
  value: unknown
): string =>
  String(value ?? '')
    .normalize('NFC')
    .trim()
    .toLocaleUpperCase('vi-VN');

export const getPartyDocumentDefinitionsForKind = (
  kind: PartyOrganizationKind
): PartyDocumentDefinition[] =>
  PARTY_DOCUMENT_DEFINITIONS.filter(
    definition =>
      definition.allowedFor.includes(kind)
  );

export const getPartyDocumentDefinitionByKey = (
  key: unknown
): PartyDocumentDefinition | undefined => {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) return undefined;
  return PARTY_DOCUMENT_DEFINITIONS.find(
    definition => definition.key === normalizedKey
  );
};

export const resolvePartyDocumentDefinition = (
  options: Pick<DocxOptions, 'docTypeKey' | 'docSymbol' | 'isDecision' | 'isMinutes' | 'isCongVan'>
): PartyDocumentDefinition | undefined => {
  const byKey = getPartyDocumentDefinitionByKey(options.docTypeKey);
  if (byKey) return byKey;

  const symbol = normalizeLegalDocSymbol(options.docSymbol);
  if (!symbol) return undefined;

  if (symbol === 'QĐ' || symbol === 'QD') {
    return PARTY_DOCUMENT_DEFINITIONS.find(
      definition =>
        definition.key === (
          options.isDecision === true
            ? 'PARTY_QUYET_DINH'
            : 'PARTY_QUY_DINH'
        )
    );
  }

  return PARTY_DOCUMENT_DEFINITIONS.find(
    definition =>
      normalizeLegalDocSymbol(definition.symbol) === symbol
  );
};

export const resolveCompliancePolicyId = (
  options: DocxOptions
): CompliancePolicyId =>
  options.headerType === HeaderType.PARTY
    ? PARTY_POLICY_ID
    : STATE_POLICY_ID;

const isInRange = (
  value: number,
  min: number,
  max: number
): boolean =>
  Number.isFinite(value) &&
  value >= min &&
  value <= max;

const isTimesNewRoman = (
  value: unknown
): boolean =>
  String(value || '')
    .trim()
    .toLocaleLowerCase('en-US') ===
  'times new roman';

export const validateLegalComplianceOptions = (
  options: DocxOptions
): LegalComplianceFinding[] => {
  const findings: LegalComplianceFinding[] = [];
  const policyId = resolveCompliancePolicyId(options);

  if (!isTimesNewRoman(options.font?.family)) {
    findings.push({
      code: 'SF-LEGAL-001',
      message:
        'Phông chữ bắt buộc là Times New Roman theo bộ quy tắc pháp lý đang áp dụng.',
      expected: 'Times New Roman',
      actual: String(options.font?.family || ''),
    });
  }

  if (
    options.headerType === HeaderType.DEPARTMENT &&
    (
      options.isCongVan === true ||
      normalizeLegalDocSymbol(options.docSymbol) === 'CV'
    )
  ) {
    findings.push({
      code: 'SF-LEGAL-006',
      message:
        'Cấp Tổ chuyên môn không sử dụng loại văn bản Công văn.',
      expected:
        'Kế hoạch, Báo cáo, Biên bản hoặc loại văn bản nội bộ phù hợp',
      actual: 'Công văn',
    });
  }

  if (policyId === PARTY_POLICY_ID) {
    const partySuperiorName =
      String(
        options.partySuperiorName ||
        options.orgInfo?.partyUpper ||
        ''
      ).trim();

    if (!partySuperiorName) {
      findings.push({
        code: 'SF-LEGAL-005',
        message:
          'Văn bản Đảng bắt buộc phải xác định Đảng bộ cấp trên trực tiếp của tổ chức ban hành.',
        expected:
          'Tên Đảng bộ cấp trên trực tiếp, ví dụ: ĐẢNG BỘ XÃ EA KAR',
        actual: '<empty>',
      });
    }

    const kind = resolvePartyOrganizationKind(
      options.partyOrganizationKind,
      options.orgInfo?.partyCell || ''
    );

    const definition = resolvePartyDocumentDefinition(options);
    const allowedDefinitions = getPartyDocumentDefinitionsForKind(kind);

    if (
      !definition ||
      !definition.allowedFor.includes(kind)
    ) {
      findings.push({
        code: 'SF-LEGAL-002',
        message:
          'Loại văn bản không thuộc thẩm quyền ban hành của tổ chức Đảng đã chọn theo Quy định 399-QĐ/TW.',
        expected: allowedDefinitions
          .map(item => item.name)
          .join(', '),
        actual:
          definition?.name ||
          String(options.docTypeKey || options.docSymbol || '<empty>'),
      });
    } else {
      const actualSymbol = normalizeLegalDocSymbol(options.docSymbol);
      const expectedSymbol = normalizeLegalDocSymbol(definition.symbol);
      if (actualSymbol !== expectedSymbol) {
        findings.push({
          code: 'SF-LEGAL-002',
          message:
            'Ký hiệu tên loại văn bản Đảng không khớp với loại văn bản đã chọn.',
          expected: definition.symbol,
          actual: actualSymbol || '<empty>',
        });
      }
    }

    const expectedSuffix = getPartyDefaultSuffix(kind);
    const actualSuffix = String(options.docSuffix || '')
      .normalize('NFC')
      .trim()
      .toLocaleUpperCase('vi-VN');

    if (actualSuffix !== expectedSuffix) {
      findings.push({
        code: 'SF-LEGAL-003',
        message:
          'Ký hiệu cơ quan ban hành văn bản Đảng không phù hợp với tổ chức đã chọn.',
        expected: expectedSuffix,
        actual: actualSuffix || '<empty>',
      });
    }

    const exactPartyMargins =
      options.margins?.top === 2 &&
      options.margins?.bottom === 2 &&
      options.margins?.left === 3 &&
      options.margins?.right === 1.5;

    const partyBodySize =
      options.font?.sizeNormal === 14 ||
      options.font?.sizeNormal === 15;

    const partyAfterSpacing =
      Number(options.paragraph?.after) >= 6;

    if (
      !exactPartyMargins ||
      !partyBodySize ||
      !partyAfterSpacing
    ) {
      findings.push({
        code: 'SF-LEGAL-004',
        message:
          'Thông số trình bày văn bản Đảng không phù hợp Hướng dẫn 05-HD/VPTW.',
        expected:
          'A4; margins 2/2/3/1.5 cm; body 14-15 pt; paragraph after >= 6 pt',
        actual:
          `margins=${options.margins?.top}/${options.margins?.bottom}/${options.margins?.left}/${options.margins?.right}; body=${options.font?.sizeNormal}; after=${options.paragraph?.after}`,
      });
    }

    return findings;
  }

  const stateMarginsValid =
    isInRange(options.margins?.top, 2, 2.5) &&
    isInRange(options.margins?.bottom, 2, 2.5) &&
    isInRange(options.margins?.left, 3, 3.5) &&
    isInRange(options.margins?.right, 1.5, 2);

  const stateBodySize =
    options.font?.sizeNormal === 13 ||
    options.font?.sizeNormal === 14;

  if (
    !stateMarginsValid ||
    !stateBodySize ||
    Number(options.paragraph?.after) < 6
  ) {
    findings.push({
      code: 'SF-LEGAL-004',
      message:
        'Thông số trình bày văn bản hành chính không nằm trong giới hạn của Nghị định 30/2020/NĐ-CP.',
      expected:
        'A4; top/bottom 2-2.5 cm; left 3-3.5 cm; right 1.5-2 cm; body 13-14 pt; paragraph after >= 6 pt',
      actual:
        `margins=${options.margins?.top}/${options.margins?.bottom}/${options.margins?.left}/${options.margins?.right}; body=${options.font?.sizeNormal}; after=${options.paragraph?.after}`,
    });
  }

  return findings;
};
