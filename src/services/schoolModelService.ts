export type SchoolModelCode =
  | 'PRESCHOOL'
  | 'PRIMARY'
  | 'LOWER_SECONDARY'
  | 'PRIMARY_LOWER_SECONDARY'
  | 'UPPER_SECONDARY'
  | 'LOWER_UPPER_SECONDARY'
  | 'PRIMARY_LOWER_UPPER_SECONDARY'
  | 'MULTI_LEVEL_WITH_UPPER_SECONDARY'
  | 'OTHER';

export type SchoolManagementLevel =
  | 'COMMUNE_WARD'
  | 'PROVINCIAL_EDUCATION_DEPARTMENT'
  | 'UNKNOWN';

export type GoverningBodyCompatibility =
  | 'MATCHED'
  | 'MISMATCHED'
  | 'UNKNOWN';

export interface SchoolModelDefinition {
  code: SchoolModelCode;
  label: string;
  hasPreschoolLevel: boolean;
  hasPrimaryLevel: boolean;
  hasLowerSecondaryLevel: boolean;
  hasUpperSecondaryLevel: boolean;
  expectedManagementLevel: SchoolManagementLevel;
  expectedManagementLabel: string;
}

export interface SchoolModelAnalysis {
  normalizedSchoolName: string;
  model: SchoolModelDefinition;
  governingBodyCompatibility: GoverningBodyCompatibility;
  warning: string;
}

export const SCHOOL_MODEL_DEFINITIONS: Readonly<
  Record<SchoolModelCode, SchoolModelDefinition>
> = {
  PRESCHOOL: {
    code: 'PRESCHOOL',
    label: 'Trường Mầm non',
    hasPreschoolLevel: true,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: false,
    hasUpperSecondaryLevel: false,
    expectedManagementLevel: 'COMMUNE_WARD',
    expectedManagementLabel: 'UBND xã/phường',
  },

  PRIMARY: {
    code: 'PRIMARY',
    label: 'Trường Tiểu học',
    hasPreschoolLevel: false,
    hasPrimaryLevel: true,
    hasLowerSecondaryLevel: false,
    hasUpperSecondaryLevel: false,
    expectedManagementLevel: 'COMMUNE_WARD',
    expectedManagementLabel: 'UBND xã/phường',
  },

  LOWER_SECONDARY: {
    code: 'LOWER_SECONDARY',
    label: 'Trường THCS',
    hasPreschoolLevel: false,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: true,
    hasUpperSecondaryLevel: false,
    expectedManagementLevel: 'COMMUNE_WARD',
    expectedManagementLabel: 'UBND xã/phường',
  },

  PRIMARY_LOWER_SECONDARY: {
    code: 'PRIMARY_LOWER_SECONDARY',
    label: 'Trường Tiểu học - THCS',
    hasPreschoolLevel: false,
    hasPrimaryLevel: true,
    hasLowerSecondaryLevel: true,
    hasUpperSecondaryLevel: false,
    expectedManagementLevel: 'COMMUNE_WARD',
    expectedManagementLabel: 'UBND xã/phường',
  },

  UPPER_SECONDARY: {
    code: 'UPPER_SECONDARY',
    label: 'Trường THPT',
    hasPreschoolLevel: false,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: false,
    hasUpperSecondaryLevel: true,
    expectedManagementLevel: 'PROVINCIAL_EDUCATION_DEPARTMENT',
    expectedManagementLabel: 'Sở Giáo dục và Đào tạo',
  },

  LOWER_UPPER_SECONDARY: {
    code: 'LOWER_UPPER_SECONDARY',
    label: 'Trường THCS - THPT',
    hasPreschoolLevel: false,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: true,
    hasUpperSecondaryLevel: true,
    expectedManagementLevel: 'PROVINCIAL_EDUCATION_DEPARTMENT',
    expectedManagementLabel: 'Sở Giáo dục và Đào tạo',
  },

  PRIMARY_LOWER_UPPER_SECONDARY: {
    code: 'PRIMARY_LOWER_UPPER_SECONDARY',
    label: 'Trường Tiểu học - THCS - THPT',
    hasPreschoolLevel: false,
    hasPrimaryLevel: true,
    hasLowerSecondaryLevel: true,
    hasUpperSecondaryLevel: true,
    expectedManagementLevel: 'PROVINCIAL_EDUCATION_DEPARTMENT',
    expectedManagementLabel: 'Sở Giáo dục và Đào tạo',
  },

  MULTI_LEVEL_WITH_UPPER_SECONDARY: {
    code: 'MULTI_LEVEL_WITH_UPPER_SECONDARY',
    label: 'Trường phổ thông nhiều cấp có cấp THPT',
    hasPreschoolLevel: false,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: false,
    hasUpperSecondaryLevel: true,
    expectedManagementLevel: 'PROVINCIAL_EDUCATION_DEPARTMENT',
    expectedManagementLabel: 'Sở Giáo dục và Đào tạo',
  },

  OTHER: {
    code: 'OTHER',
    label: 'Mô hình trường khác hoặc chưa xác định',
    hasPreschoolLevel: false,
    hasPrimaryLevel: false,
    hasLowerSecondaryLevel: false,
    hasUpperSecondaryLevel: false,
    expectedManagementLevel: 'UNKNOWN',
    expectedManagementLabel: 'Chưa xác định',
  },
};

export const normalizeSchoolModelText = (value: unknown): string => {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[Đđ]/g, match => (match === 'Đ' ? 'D' : 'd'))
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
};

const containsWholePhrase = (
  normalizedText: string,
  phrase: string
): boolean => {
  const normalizedPhrase =
    normalizeSchoolModelText(phrase);

  return (
    normalizedText === normalizedPhrase ||
    normalizedText.startsWith(
      `${normalizedPhrase} `
    ) ||
    normalizedText.endsWith(
      ` ${normalizedPhrase}`
    ) ||
    normalizedText.includes(
      ` ${normalizedPhrase} `
    )
  );
};

const detectSchoolLevels = (
  schoolName: string
): {
  hasPreschoolLevel: boolean;
  hasPrimaryLevel: boolean;
  hasLowerSecondaryLevel: boolean;
  hasUpperSecondaryLevel: boolean;
  hasMultiLevelMarker: boolean;
} => {
  const normalized =
    normalizeSchoolModelText(schoolName);

  const hasPreschoolLevel =
    normalized.includes('MAM NON') ||
    normalized.includes('MAU GIAO');

  const hasPrimaryLevel =
    normalized.includes('TIEU HOC') ||
    containsWholePhrase(normalized, 'TH');

  const hasLowerSecondaryLevel =
    normalized.includes('THCS') ||
    normalized.includes(
      'TRUNG HOC CO SO'
    );

  const hasUpperSecondaryLevel =
    normalized.includes('THPT') ||
    normalized.includes(
      'TRUNG HOC PHO THONG'
    );

  const hasMultiLevelMarker =
    normalized.includes('LIEN CAP') ||
    normalized.includes(
      'PHO THONG NHIEU CAP'
    ) ||
    normalized.includes(
      'TRUONG NHIEU CAP HOC'
    );

  return {
    hasPreschoolLevel,
    hasPrimaryLevel,
    hasLowerSecondaryLevel,
    hasUpperSecondaryLevel,
    hasMultiLevelMarker,
  };
};

export const detectSchoolModelCode = (
  schoolName: string
): SchoolModelCode => {
  const levels =
    detectSchoolLevels(schoolName);

  if (
    levels.hasPrimaryLevel &&
    levels.hasLowerSecondaryLevel &&
    levels.hasUpperSecondaryLevel
  ) {
    return 'PRIMARY_LOWER_UPPER_SECONDARY';
  }

  if (
    levels.hasLowerSecondaryLevel &&
    levels.hasUpperSecondaryLevel
  ) {
    return 'LOWER_UPPER_SECONDARY';
  }

  if (
    levels.hasMultiLevelMarker &&
    levels.hasUpperSecondaryLevel
  ) {
    return 'MULTI_LEVEL_WITH_UPPER_SECONDARY';
  }

  if (
    levels.hasPrimaryLevel &&
    levels.hasLowerSecondaryLevel
  ) {
    return 'PRIMARY_LOWER_SECONDARY';
  }

  if (levels.hasUpperSecondaryLevel) {
    return 'UPPER_SECONDARY';
  }

  if (levels.hasLowerSecondaryLevel) {
    return 'LOWER_SECONDARY';
  }

  if (levels.hasPrimaryLevel) {
    return 'PRIMARY';
  }

  if (levels.hasPreschoolLevel) {
    return 'PRESCHOOL';
  }

  return 'OTHER';
};

export const getSchoolModelDefinition = (
  modelCode: SchoolModelCode
): SchoolModelDefinition => {
  return (
    SCHOOL_MODEL_DEFINITIONS[modelCode] ||
    SCHOOL_MODEL_DEFINITIONS.OTHER
  );
};

export const detectSchoolModel = (
  schoolName: string
): SchoolModelDefinition => {
  return getSchoolModelDefinition(
    detectSchoolModelCode(schoolName)
  );
};

export const schoolHasUpperSecondaryLevel = (
  schoolName: string
): boolean => {
  return detectSchoolModel(
    schoolName
  ).hasUpperSecondaryLevel;
};

export const getExpectedManagementLevel = (
  schoolName: string
): SchoolManagementLevel => {
  return detectSchoolModel(
    schoolName
  ).expectedManagementLevel;
};

const detectGoverningBodyManagementLevel = (
  governingBody: string
): SchoolManagementLevel => {
  const normalized =
    normalizeSchoolModelText(governingBody);

  if (!normalized) {
    return 'UNKNOWN';
  }

  if (
    normalized.includes(
      'SO GIAO DUC VA DAO TAO'
    ) ||
    normalized.includes('SO GD VA DT') ||
    normalized.includes('SO GDDT')
  ) {
    return 'PROVINCIAL_EDUCATION_DEPARTMENT';
  }

  if (
    normalized.includes('UBND') ||
    normalized.includes(
      'UY BAN NHAN DAN'
    )
  ) {
    return 'COMMUNE_WARD';
  }

  return 'UNKNOWN';
};

export const checkGoverningBodyCompatibility = (
  schoolName: string,
  governingBody: string
): GoverningBodyCompatibility => {
  const expectedLevel =
    getExpectedManagementLevel(schoolName);

  const actualLevel =
    detectGoverningBodyManagementLevel(
      governingBody
    );

  if (
    expectedLevel === 'UNKNOWN' ||
    actualLevel === 'UNKNOWN'
  ) {
    return 'UNKNOWN';
  }

  return expectedLevel === actualLevel
    ? 'MATCHED'
    : 'MISMATCHED';
};

export const analyzeSchoolModel = (
  schoolName: string,
  governingBody = ''
): SchoolModelAnalysis => {
  const model =
    detectSchoolModel(schoolName);

  const governingBodyCompatibility =
    checkGoverningBodyCompatibility(
      schoolName,
      governingBody
    );

  let warning = '';

  if (
    governingBodyCompatibility ===
      'MISMATCHED' &&
    model.hasUpperSecondaryLevel
  ) {
    warning =
      'Tên trường có cấp THPT. Vui lòng kiểm tra lại cơ quan chủ quản; nhóm trường này dự kiến thuộc Sở Giáo dục và Đào tạo quản lý.';
  } else if (
    governingBodyCompatibility ===
      'MISMATCHED' &&
    !model.hasUpperSecondaryLevel &&
    model.expectedManagementLevel ===
      'COMMUNE_WARD'
  ) {
    warning =
      'Mô hình trường này dự kiến thuộc UBND xã/phường quản lý. Vui lòng kiểm tra lại cơ quan chủ quản.';
  }

  return {
    normalizedSchoolName:
      normalizeSchoolModelText(schoolName),
    model,
    governingBodyCompatibility,
    warning,
  };
};