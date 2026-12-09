import { DocxOptions, HeaderType } from '../../../types';
import {
  resolvePartyDocumentDefinition,
  validateLegalComplianceOptions,
} from '../../compliance/legalCompliancePolicy';
import {
  createStrictFormatContract,
  getAllowedStrictDocSymbols,
  normalizeStrictDocSymbol,
  resolveStrictSpecialMode,
} from './strictFormatContracts';
import { StrictFormatContract, StrictFormatFinding } from './strictFormatTypes';

export interface StrictOptionGuardResult {
  contract: StrictFormatContract;
  findings: StrictFormatFinding[];
  blockerCount: number;
}

const hasText = (value: unknown): boolean => typeof value === 'string' && value.trim().length > 0;
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const addBlocker = (
  findings: StrictFormatFinding[], options: DocxOptions, code: StrictFormatFinding['code'],
  message: string, expected?: string, actual?: string
) => {
  findings.push({ code, severity: 'BLOCKER', branch: options.headerType, component: 'OPTIONS', message, expected, actual });
};

const validateLayout = (options: DocxOptions, findings: StrictFormatFinding[]) => {
  const values: Array<[string, unknown, (value: number) => boolean]> = [
    ['margins.top', options.margins?.top, v => v > 0],
    ['margins.bottom', options.margins?.bottom, v => v > 0],
    ['margins.left', options.margins?.left, v => v > 0],
    ['margins.right', options.margins?.right, v => v > 0],
    ['font.sizeNormal', options.font?.sizeNormal, v => v > 0],
    ['font.sizeTable', options.font?.sizeTable, v => v > 0],
    ['paragraph.lineSpacing', options.paragraph?.lineSpacing, v => v > 0],
    ['paragraph.after', options.paragraph?.after, v => v >= 0],
    ['paragraph.indent', options.paragraph?.indent, v => v >= 0],
    ['table.rowHeight', options.table?.rowHeight, v => v > 0]
  ];
  for (const [name, rawValue, predicate] of values) {
    if (!isFiniteNumber(rawValue) || !predicate(rawValue)) {
      addBlocker(findings, options, 'SF-OPT-006', `Thông số định dạng không hợp lệ: ${name}.`, 'finite numeric value within strict contract', String(rawValue));
    }
  }
  if (!hasText(options.font?.family)) {
    addBlocker(findings, options, 'SF-OPT-006', 'Tên phông chữ không được để trống.', 'non-empty font.family', String(options.font?.family ?? ''));
  }
};

export const runStrictOptionGuard = (options: DocxOptions): StrictOptionGuardResult => {
  const findings: StrictFormatFinding[] = [];
  const branch = options.headerType;
  const allowedBranches = new Set<HeaderType>([HeaderType.SCHOOL, HeaderType.PARTY, HeaderType.DEPARTMENT]);

  if (!allowedBranches.has(branch)) {
    addBlocker(findings, options, 'SF-OPT-001', 'Chưa chọn đúng nhánh thể thức văn bản.', 'SCHOOL | PARTY | DEPARTMENT', String(branch));
  }

  const symbol = normalizeStrictDocSymbol(options.docSymbol);
  const allowedSymbols = getAllowedStrictDocSymbols(branch);
  if (!symbol || !allowedSymbols.has(symbol)) {
    addBlocker(findings, options, 'SF-OPT-002', 'Ký hiệu văn bản không hợp lệ đối với nhánh đã chọn.', Array.from(allowedSymbols).join(', '), symbol || '<empty>');
  }

  const activeSpecialModes = [options.isMinutes === true, options.isCongVan === true, options.isDecision === true].filter(Boolean).length;
  if (activeSpecialModes > 1) {
    addBlocker(findings, options, 'SF-OPT-003', 'Biên bản, Công văn và Quyết định là các chế độ loại trừ lẫn nhau.', 'at most one active special mode', String(activeSpecialModes));
  }

  const specialMode = resolveStrictSpecialMode(options);
  const partyDefinition = branch === HeaderType.PARTY
    ? resolvePartyDocumentDefinition(options)
    : undefined;
  const expectedModeBySymbol = branch === HeaderType.PARTY && partyDefinition
    ? partyDefinition.specialMode
    : symbol === 'BB'
      ? 'MINUTES'
      : symbol === 'CV'
        ? 'CONG_VAN'
        : (symbol === 'QĐ' || symbol === 'QD')
          ? 'DECISION'
          : 'STANDARD';

  if (specialMode !== expectedModeBySymbol) {
    addBlocker(findings, options, 'SF-OPT-003', 'Chế độ xử lý đặc biệt không khớp với loại văn bản.', expectedModeBySymbol, specialMode);
  }

  if (branch === HeaderType.DEPARTMENT && (options.isDecision === true || symbol === 'QĐ' || symbol === 'QD')) {
    addBlocker(findings, options, 'SF-OPT-004', 'Quyết định không được xử lý theo nhánh Tổ chuyên môn.', 'SCHOOL or PARTY for Decision', 'DEPARTMENT');
  }

  if (branch === HeaderType.DEPARTMENT && (options.isCongVan === true || symbol === 'CV')) {
    addBlocker(findings, options, 'SF-OPT-004', 'Cấp Tổ chuyên môn không sử dụng loại văn bản Công văn.', 'non-CV Department document', 'DEPARTMENT/CV');
  }

  if (specialMode === 'MINUTES') {
    if (!hasText(options.presiderName) || !hasText(options.secretaryName)) {
      addBlocker(findings, options, 'SF-OPT-005', 'Biên bản bắt buộc phải có Chủ tọa và Thư ký.', 'presiderName + secretaryName', 'missing required minutes identity');
    }
  } else if (specialMode === 'CONG_VAN') {
    if (!hasText(options.congVanSummary) || !hasText(options.signerTitle) || !hasText(options.signerName)) {
      addBlocker(findings, options, 'SF-OPT-005', 'Công văn bắt buộc phải có trích yếu, chức vụ người ký và họ tên người ký.', 'congVanSummary + signerTitle + signerName', 'missing required CongVan fields');
    }
  } else if (branch === HeaderType.DEPARTMENT) {
    if (!hasText(options.signerTitle) || !hasText(options.signerName) || !hasText(options.approverTitle) || !hasText(options.approverName)) {
      addBlocker(findings, options, 'SF-OPT-005', 'Văn bản Tổ chuyên môn bắt buộc phải có người ký và thông tin BGH duyệt.', 'signerTitle + signerName + approverTitle + approverName', 'missing required Department fields');
    }
  } else if (branch === HeaderType.SCHOOL || branch === HeaderType.PARTY) {
    if (!hasText(options.signerTitle) || !hasText(options.signerName)) {
      addBlocker(findings, options, 'SF-OPT-005', 'Văn bản bắt buộc phải có chức vụ và họ tên người ký.', 'signerTitle + signerName', 'missing required signer fields');
    }
  }

  validateLayout(options, findings);

  for (const legalFinding of validateLegalComplianceOptions(options)) {
    addBlocker(
      findings,
      options,
      legalFinding.code,
      legalFinding.message,
      legalFinding.expected,
      legalFinding.actual
    );
  }

  return { contract: createStrictFormatContract(options), findings, blockerCount: findings.filter(x => x.severity === 'BLOCKER').length };
};
