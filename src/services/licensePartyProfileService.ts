export type LicensedPartyOrganizationKind =
  | ''
  | 'PARTY_CELL'
  | 'SCHOOL_PARTY_COMMITTEE';

export interface LicensePartyProfile {
  partyOrganizationKind: LicensedPartyOrganizationKind;
  partyOrganizationName: string;
  partyUpper: string;
  partyCell: string;
  subPartyCells: string[];
  subPartyCellCount: number;
}

const cleanText = (value: unknown): string =>
  String(value ?? '')
    .normalize('NFC')
    .replace(/[\u00A0\t\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeKey = (value: unknown): string =>
  cleanText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[Đđ]/g, match => (match === 'Đ' ? 'D' : 'd'))
    .toUpperCase();

export const normalizeLicensePartyOrganizationKind = (
  value: unknown,
  organizationName: unknown = ''
): LicensedPartyOrganizationKind => {
  const explicit = normalizeKey(value);

  if (
    explicit === 'PARTY_CELL' ||
    explicit === 'CHI BO' ||
    explicit === 'CHI BO TRUONG'
  ) {
    return 'PARTY_CELL';
  }

  if (
    explicit === 'SCHOOL_PARTY_COMMITTEE' ||
    explicit === 'DANG UY TRUONG' ||
    explicit === 'DANG BO CO SO'
  ) {
    return 'SCHOOL_PARTY_COMMITTEE';
  }

  const name = normalizeKey(organizationName);

  if (
    name.startsWith('DANG UY ') ||
    name.startsWith('DANG BO ') ||
    name.includes('DANG UY TRUONG') ||
    name.includes('DANG BO TRUONG')
  ) {
    return 'SCHOOL_PARTY_COMMITTEE';
  }

  if (
    name.startsWith('CHI BO ') ||
    name.includes('CHI BO TRUONG')
  ) {
    return 'PARTY_CELL';
  }

  return '';
};

export const normalizeSubPartyCells = (value: unknown): string[] => {
  const rawItems: string[] = [];

  if (Array.isArray(value)) {
    value.forEach(item => rawItems.push(String(item ?? '')));
  } else {
    const raw = String(value ?? '').trim();

    if (raw) {
      if (raw.startsWith('[')) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach(item => rawItems.push(String(item ?? '')));
          } else {
            rawItems.push(raw);
          }
        } catch {
          rawItems.push(...raw.split(/[\r\n;]+/));
        }
      } else {
        rawItems.push(...raw.split(/[\r\n;]+/));
      }
    }
  }

  const seen = new Set<string>();
  const result: string[] = [];

  rawItems.forEach(item => {
    const clean = cleanText(item).replace(/^[-+*•–—]\s*/, '');

    if (!clean) return;

    const key = normalizeKey(clean);

    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  });

  return result;
};

export const parseSubPartyCellsText = (value: unknown): string[] =>
  normalizeSubPartyCells(value);

export const buildLicensePartyProfile = (
  source: any
): LicensePartyProfile => {
  const partyOrganizationName = cleanText(
    source?.partyOrganizationName ||
      source?.partyCell ||
      source?.partyCellName ||
      ''
  );

  const partyOrganizationKind =
    normalizeLicensePartyOrganizationKind(
      source?.partyOrganizationKind,
      partyOrganizationName
    );

  const partyUpper = cleanText(source?.partyUpper || '');

  const subPartyCells =
    partyOrganizationKind === 'SCHOOL_PARTY_COMMITTEE'
      ? normalizeSubPartyCells(source?.subPartyCells)
      : [];

  return {
    partyOrganizationKind,
    partyOrganizationName,
    partyUpper,
    partyCell: partyOrganizationName,
    subPartyCells,
    subPartyCellCount: subPartyCells.length,
  };
};

export const validateLicensePartyProfile = (
  source: any
): {
  valid: boolean;
  message: string;
  profile: LicensePartyProfile;
} => {
  const profile = buildLicensePartyProfile(source);
  const fail = (message: string) => ({ valid: false, message, profile });
  const explicit = Object.prototype.hasOwnProperty.call(source ?? {}, 'partyOrganizationKind');
  const kind = source?.partyOrganizationKind;
  const names = [source?.partyOrganizationName, source?.partyCell, source?.partyCellName]
    .map(cleanText).filter(Boolean);
  const rawCells = normalizeSubPartyCells(source?.subPartyCells);

  if (explicit && kind !== '' && kind !== null && kind !== 'NONE' &&
      kind !== 'PARTY_CELL' && kind !== 'SCHOOL_PARTY_COMMITTEE') {
    return fail('Loại tổ chức Đảng không hợp lệ.');
  }

  if (explicit && (kind === '' || kind === null || kind === 'NONE')) {
    if (names.length || cleanText(source?.partyUpper) || rawCells.length) {
      return fail('Không khai báo tổ chức Đảng thì không được có dữ liệu tổ chức Đảng.');
    }
    return { valid: true, message: '', profile: buildLicensePartyProfile({}) };
  }

  const hasAnyPartyData = Boolean(profile.partyOrganizationKind || names.length ||
    profile.partyUpper || rawCells.length);
  if (!hasAnyPartyData) return { valid: true, message: '', profile };
  if (!profile.partyOrganizationKind) {
    return fail('Vui lòng chọn loại tổ chức Đảng tại trường: Chi bộ trường hoặc Đảng bộ cơ sở (Đảng ủy trường).');
  }
  if (!profile.partyUpper) return fail('Vui lòng nhập Đảng bộ cấp trên trực tiếp.');
  // A newly selected kind must have a newly entered canonical name.
  if (!profile.partyOrganizationName || (explicit && !cleanText(source?.partyOrganizationName))) {
    return fail(profile.partyOrganizationKind === 'SCHOOL_PARTY_COMMITTEE'
      ? 'Vui lòng nhập tên Đảng bộ/Đảng ủy trường.' : 'Vui lòng nhập tên Chi bộ trường.');
  }
  if (names.some(name => normalizeKey(name) !== normalizeKey(profile.partyOrganizationName))) {
    return fail('Tên tổ chức Đảng không thống nhất.');
  }
  const namedKind = normalizeLicensePartyOrganizationKind('', profile.partyOrganizationName);
  if (namedKind && namedKind !== profile.partyOrganizationKind) {
    return fail('Tên tổ chức Đảng không phù hợp với loại tổ chức đã chọn.');
  }
  if (profile.partyOrganizationKind === 'PARTY_CELL' && rawCells.length) {
    return fail('Chi bộ trường không được khai báo chi bộ trực thuộc.');
  }
  if (profile.partyOrganizationKind === 'SCHOOL_PARTY_COMMITTEE' && !rawCells.length) {
    return fail('Đảng bộ cơ sở phải khai báo ít nhất 01 chi bộ trực thuộc.');
  }
  return { valid: true, message: '', profile };
};

// Registration draft only; do not mutate a persisted license or an existing-school request.
export const transitionLicensePartyKind = <T extends {
  partyOrganizationKind: LicensedPartyOrganizationKind;
  partyOrganizationName: string;
  partyCell: string;
  partyUpper: string;
  subPartyCells: string;
}>(previous: T, next: LicensedPartyOrganizationKind): T => {
  if (next && next === previous.partyOrganizationKind) return previous;
  return {
    ...previous,
    partyOrganizationKind: next,
    partyOrganizationName: '',
    partyCell: '',
    partyUpper: next && previous.partyOrganizationKind ? previous.partyUpper : '',
    subPartyCells: '',
  };
};
