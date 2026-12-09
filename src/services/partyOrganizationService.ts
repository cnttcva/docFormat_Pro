import { buildLicensePartyProfile } from './licensePartyProfileService';
import type {
  OrgInfo,
  PartyOrganizationKind,
} from '../types';

export type { PartyOrganizationKind } from '../types';

export interface PartyOrganizationDefinition {
  kind: PartyOrganizationKind | 'UNKNOWN';
  label: string;
  signatureAuthorityLabel: string;
  defaultDocSuffix: string;
  isPartyCell: boolean;
  isSchoolPartyCommittee: boolean;
}

export interface PartyOrganizationAnalysis {
  normalizedName: string;
  definition: PartyOrganizationDefinition;
}

const PARTY_ORGANIZATION_DEFINITIONS: Readonly<
  Record<
    PartyOrganizationKind | 'UNKNOWN',
    PartyOrganizationDefinition
  >
> = {
  PARTY_CELL: {
    kind: 'PARTY_CELL',
    label: 'Chi bộ',
    signatureAuthorityLabel: 'T/M CHI BỘ',
    defaultDocSuffix: 'CB',
    isPartyCell: true,
    isSchoolPartyCommittee: false,
  },

  SCHOOL_PARTY_COMMITTEE: {
    kind: 'SCHOOL_PARTY_COMMITTEE',
    label: 'Đảng bộ cơ sở (Đảng ủy trường)',
    signatureAuthorityLabel: 'T/M ĐẢNG ỦY',
    defaultDocSuffix: 'ĐU',
    isPartyCell: false,
    isSchoolPartyCommittee: true,
  },

  UNKNOWN: {
    kind: 'UNKNOWN',
    label: 'Tổ chức Đảng chưa xác định',
    signatureAuthorityLabel: '',
    defaultDocSuffix: '',
    isPartyCell: false,
    isSchoolPartyCommittee: false,
  },
};

export const normalizePartyOrganizationText = (
  value: unknown
): string => {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(
      /[Đđ]/g,
      match => (match === 'Đ' ? 'D' : 'd')
    )
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
};

export const detectPartyOrganizationKind = (
  organizationName: string
): PartyOrganizationKind | 'UNKNOWN' => {
  const normalized =
    normalizePartyOrganizationText(
      organizationName
    );

  if (!normalized) {
    return 'UNKNOWN';
  }

  if (
    normalized.startsWith('DANG UY ') ||
    normalized === 'DANG UY' ||
    normalized.includes('DANG UY TRUONG')
  ) {
    return 'SCHOOL_PARTY_COMMITTEE';
  }

  if (
    normalized.startsWith('CHI BO ') ||
    normalized === 'CHI BO' ||
    normalized.includes('CHI BO TRUONG') ||
    normalized.includes('CAP UY CHI BO')
  ) {
    return 'PARTY_CELL';
  }

  return 'UNKNOWN';
};

export const resolvePartyOrganizationKind = (
  explicitKind: unknown,
  organizationName: string
): PartyOrganizationKind => {
  if (
    explicitKind === 'PARTY_CELL' ||
    explicitKind === 'SCHOOL_PARTY_COMMITTEE'
  ) {
    return explicitKind;
  }

  const detected =
    detectPartyOrganizationKind(
      organizationName
    );

  return detected === 'SCHOOL_PARTY_COMMITTEE'
    ? 'SCHOOL_PARTY_COMMITTEE'
    : 'PARTY_CELL';
};

export const getPartyOrganizationDefinition = (
  kind: PartyOrganizationKind | 'UNKNOWN'
): PartyOrganizationDefinition => {
  return (
    PARTY_ORGANIZATION_DEFINITIONS[kind] ||
    PARTY_ORGANIZATION_DEFINITIONS.UNKNOWN
  );
};

export const analyzePartyOrganization = (
  organizationName: string
): PartyOrganizationAnalysis => {
  const normalizedName =
    normalizePartyOrganizationText(
      organizationName
    );

  const kind =
    detectPartyOrganizationKind(
      organizationName
    );

  return {
    normalizedName,
    definition:
      getPartyOrganizationDefinition(kind),
  };
};

export const getPartyDefaultSuffix = (
  kind: PartyOrganizationKind
): string =>
  getPartyOrganizationDefinition(
    kind
  ).defaultDocSuffix;

const buildPartyIssuerName = (
  kind: PartyOrganizationKind,
  orgName: string,
  existingIssuer: string
): string => {
  const normalizedExisting =
    normalizePartyOrganizationText(
      existingIssuer
    );

  const cleanOrgName =
    String(orgName || '')
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleUpperCase('vi-VN');

  if (
    kind === 'SCHOOL_PARTY_COMMITTEE'
  ) {
    if (
      normalizedExisting.startsWith(
        'DANG UY '
      )
    ) {
      return String(existingIssuer)
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleUpperCase('vi-VN');
    }

    return cleanOrgName
      ? `ĐẢNG ỦY ${cleanOrgName}`
      : 'ĐẢNG ỦY';
  }

  if (
    normalizedExisting.startsWith(
      'CHI BO '
    )
  ) {
    return String(existingIssuer)
      .normalize('NFC')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleUpperCase('vi-VN');
  }

  return cleanOrgName
    ? `CHI BỘ ${cleanOrgName}`
    : 'CHI BỘ';
};

export const resolvePartyOrgInfoForKind = (
  orgInfo: OrgInfo | undefined,
  kind: PartyOrganizationKind
): OrgInfo | undefined => {
  if (!orgInfo) {
    return orgInfo;
  }

  return {
    ...orgInfo,
    partyOrganizationKind: kind,
    partyCell: buildPartyIssuerName(
      kind,
      orgInfo.orgName,
      orgInfo.partyCell
    ),
  };
};

export const isSchoolPartyCommittee = (
  organizationName: string
): boolean => {
  return (
    detectPartyOrganizationKind(
      organizationName
    ) === 'SCHOOL_PARTY_COMMITTEE'
  );
};

export const isPartyCell = (
  organizationName: string
): boolean => {
  return (
    detectPartyOrganizationKind(
      organizationName
    ) === 'PARTY_CELL'
  );
};

export const getPartySignatureAuthorityLabel = (
  organizationName: string
): string => {
  return analyzePartyOrganization(
    organizationName
  ).definition.signatureAuthorityLabel;
};

export const getPartySignatureAuthorityLabelForKind = (
  kind: PartyOrganizationKind
): string =>
  getPartyOrganizationDefinition(
    kind
  ).signatureAuthorityLabel;

// The licensed organization describes the school, not the document issuer.
// Resolve a fresh document-only view; never mutate the license profile.
const issuerText = (v: unknown): string => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleUpperCase('vi-VN');
export const getLicensedPartyIssuerChoices = (orgInfo?: OrgInfo) => {
  const profile = buildLicensePartyProfile(orgInfo);
  const explicit = orgInfo?.partyOrganizationKind as unknown;
  const kind = explicit !== undefined && explicit !== 'PARTY_CELL' && explicit !== 'SCHOOL_PARTY_COMMITTEE' ? '' : profile.partyOrganizationKind;
  const name = issuerText(profile.partyOrganizationName);
  const upper = issuerText(profile.partyUpper);
  const committee = kind === 'SCHOOL_PARTY_COMMITTEE';
  // Only replace the registered organizational prefix; never invent a name from orgName.
  const committeeName = committee && /^ĐẢNG (ỦY|UỶ|BỘ)\s+/.test(name) ? name.replace(/^ĐẢNG (BỘ|UỶ)\s+/, 'ĐẢNG ỦY ') : '';
  const schoolPartyName = committeeName ? committeeName.replace(/^ĐẢNG ỦY\s+/, 'ĐẢNG BỘ ') : '';
  const cells = committee ? profile.subPartyCells.map(issuerText) : [];
  const key = JSON.stringify([orgInfo?.schoolId || '', kind, name, upper, cells]);
  return { kind, name, upper, committeeName, schoolPartyName, cells, key };
};

export const resolveLicensedPartyIssuer = (orgInfo: OrgInfo | undefined, options: any = {}) => {
  const choices = getLicensedPartyIssuerChoices(orgInfo);
  const sameProfile = options.partyIssuerProfileKey === choices.key;
  const kind: PartyOrganizationKind | '' = choices.kind === 'SCHOOL_PARTY_COMMITTEE'
    ? (sameProfile && options.partyOrganizationKind === 'PARTY_CELL' ? 'PARTY_CELL' : 'SCHOOL_PARTY_COMMITTEE')
    : choices.kind === 'PARTY_CELL' ? 'PARTY_CELL' : '';
  const childMode = choices.kind === 'SCHOOL_PARTY_COMMITTEE' && kind === 'PARTY_CELL';
  const requestedCell = sameProfile ? issuerText(options.partySubCell) : '';
  const cell = childMode && choices.cells.includes(requestedCell) ? requestedCell : '';
  const issuer = childMode ? cell : kind === 'SCHOOL_PARTY_COMMITTEE' ? choices.committeeName : kind === 'PARTY_CELL' ? choices.name : '';
  const superior = childMode ? choices.schoolPartyName : kind ? choices.upper : '';
  let message = '';
  if (!kind) message = 'Đơn vị chưa khai báo tổ chức Đảng. Vui lòng bổ sung hồ sơ bản quyền trước khi chuẩn hóa văn bản Đảng.';
  else if (!superior) message = 'Hồ sơ bản quyền thiếu tên Đảng bộ cấp trên hoặc tên Đảng bộ trường hợp lệ.';
  else if (childMode && !cell) message = choices.cells.length ? 'Vui lòng chọn chi bộ trực thuộc ban hành văn bản.' : 'Hồ sơ bản quyền chưa có danh sách chi bộ trực thuộc.';
  else if (!issuer || (kind === 'PARTY_CELL' && !/^CHI BỘ\s+/.test(issuer)) || (kind === 'SCHOOL_PARTY_COMMITTEE' && !/^ĐẢNG ỦY\s+/.test(issuer))) message = 'Tên tổ chức Đảng trong hồ sơ bản quyền chưa hợp lệ.';
  return { choices, kind, childMode, cell, issuer, superior, valid: !message, message, suffix: kind ? getPartyDefaultSuffix(kind) : '' };
};

export const selectLicensedPartyIssuer = (orgInfo: OrgInfo | undefined, kind: PartyOrganizationKind, cell = '') => {
  const choices = getLicensedPartyIssuerChoices(orgInfo);
  return { partyIssuerProfileKey: choices.key, partyOrganizationKind: kind, partySubCell: cell };
};

export const createLicensedPartyDocumentOptions = (orgInfo: OrgInfo | undefined, options: any) => {
  const selection = resolveLicensedPartyIssuer(orgInfo, options);
  if (!selection.valid || !orgInfo || !selection.kind) throw new Error(selection.message || 'Thiếu thông tin tổ chức Đảng.');
  return {
    partyOrganizationKind: selection.kind,
    partySuperiorName: selection.superior,
    docSuffix: selection.suffix,
    orgInfo: {
      ...orgInfo,
      departmentName: options.departmentName,
      partyUpper: selection.superior,
      partyCell: selection.issuer,
      partyOrganizationKind: selection.kind,
      partyOrganizationName: selection.issuer,
      subPartyCells: selection.kind === 'PARTY_CELL' ? [] : [...selection.choices.cells],
      subPartyCellCount: selection.kind === 'PARTY_CELL' ? 0 : selection.choices.cells.length,
    },
  };
};
