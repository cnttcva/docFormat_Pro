import { DocxOptions, HeaderType } from '../../../types';
import { DEFAULT_OPTIONS } from '../../docUtils';
import {
  resolvePartyOrgInfoForKind,
  resolvePartyOrganizationKind,
} from '../../partyOrganizationService';
import {
  PARTY_POLICY_ID,
  STATE_POLICY_ID,
  resolvePartyDocumentDefinition,
} from '../../compliance/legalCompliancePolicy';
import { StrictFormatContract, StrictSpecialMode } from './strictFormatTypes';

const SCHOOL_SYMBOLS = new Set([
  'NQ','QĐ','QC','QYĐ','TB','HD','CTR','KH','PA','ĐA','DA','BC','BB','TTR','HĐ','BTT','GUQ','GM','GGT','GNP','CV'
]);
const PARTY_SYMBOLS = new Set([
  'NQ','QĐ','KL','QC','TB','BC','KH','QH','CTR','ĐA','PA','DA','TTR','CV','BB'
]);

export const normalizeStrictDocSymbol = (value: unknown): string =>
  String(value ?? '').normalize('NFC').trim().toLocaleUpperCase('vi-VN');

export const getAllowedStrictDocSymbols = (headerType: HeaderType): Set<string> => {
  if (headerType === HeaderType.PARTY) return PARTY_SYMBOLS;
  if (headerType === HeaderType.SCHOOL || headerType === HeaderType.DEPARTMENT) return SCHOOL_SYMBOLS;
  return new Set<string>();
};

export const resolveStrictSpecialMode = (options: DocxOptions): StrictSpecialMode => {
  if (options.isMinutes === true) return 'MINUTES';
  if (options.isCongVan === true) return 'CONG_VAN';
  if (options.isDecision === true) return 'DECISION';
  return 'STANDARD';
};

export const resolveStrictDocxOptions = (options: DocxOptions): DocxOptions => {
  const merged: DocxOptions = {
    ...DEFAULT_OPTIONS,
    ...options,
    margins: { ...DEFAULT_OPTIONS.margins, ...(options?.margins || {}) },
    font: { ...DEFAULT_OPTIONS.font, ...(options?.font || {}) },
    paragraph: { ...DEFAULT_OPTIONS.paragraph, ...(options?.paragraph || {}) },
    table: { ...DEFAULT_OPTIONS.table, ...(options?.table || {}) },
  };

  if (merged.headerType === HeaderType.PARTY) {
    const kind = resolvePartyOrganizationKind(
      merged.partyOrganizationKind,
      merged.orgInfo?.partyCell || ''
    );
    const definition = resolvePartyDocumentDefinition(merged);

    return {
      ...merged,
      compliancePolicyId: PARTY_POLICY_ID,
      partyOrganizationKind: kind,
      docTypeKey: merged.docTypeKey || definition?.key,
      orgInfo: resolvePartyOrgInfoForKind(merged.orgInfo, kind),
    };
  }

  return {
    ...merged,
    compliancePolicyId: STATE_POLICY_ID,
  };
};

export const createStrictFormatContract = (options: DocxOptions): StrictFormatContract => ({
  version: '2.0',
  branch: options.headerType,
  docTypeKey: options.docTypeKey,
  docSymbol: normalizeStrictDocSymbol(options.docSymbol),
  specialMode: resolveStrictSpecialMode(options),
  layout: {
    margins: { ...options.margins },
    font: { ...options.font },
    paragraph: { ...options.paragraph },
    table: { ...options.table }
  }
});
