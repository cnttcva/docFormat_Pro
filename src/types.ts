export enum ProcessingStatus {
  IDLE = 'IDLE',
  PROCESSING = 'PROCESSING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export enum HeaderType {
  NONE = 'NONE',
  SCHOOL = 'SCHOOL',
  PARTY = 'PARTY',
  DEPARTMENT = 'DEPARTMENT'
}

export type PartyOrganizationKind =
  | 'PARTY_CELL'
  | 'SCHOOL_PARTY_COMMITTEE';

export type CompliancePolicyId =
  | 'STATE_ND30_2020'
  | 'PARTY_QD399_HD05_2026';

export interface OrgInfo {
  governingBody: string;
  orgName: string;
  partyUpper: string;
  partyCell: string;
  location: string;
  departmentName?: string;
  partyPosition?: string;
  partyOrganizationKind?: PartyOrganizationKind;
  partyOrganizationName?: string;
  subPartyCells?: string[];
  subPartyCellCount?: number;
  departments?: string[];
  schoolId?: string;
  receivers?: string[];
}

export interface DocxOptions {
  headerType: HeaderType;
  orgInfo?: OrgInfo;
  departmentName?: string;
  partyOrganizationKind?: PartyOrganizationKind;
  partySuperiorName?: string;
  compliancePolicyId?: CompliancePolicyId;
  documentDate?: string;

  removeNumbering: boolean;

  margins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };

  font: {
    family: string;
    sizeNormal: number;
    sizeTable: number;
  };

  paragraph: {
    lineSpacing: number;
    after: number;
    indent: number;
  };

  table: {
    rowHeight: number;
  };

  signerTitle?: string;
  signerName?: string;

  docTypeKey?: string;
  docSymbol?: string;
  docSuffix?: string;

  keepOriginalReceivers?: boolean;
  directRecipients?: string[];
  additionalReceivers?: string[];
  archiveReceiver?: string;

  // BIÊN BẢN
  isMinutes?: boolean;
  presiderName?: string;
  secretaryName?: string;

  // CÔNG VĂN
  isCongVan?: boolean;
  congVanSummary?: string;

  // QUYẾT ĐỊNH
  // HeaderType.SCHOOL + isDecision = Quyết định hành chính nhà trường
  // HeaderType.PARTY + isDecision = Quyết định của tổ chức Đảng đã chọn (Chi bộ / Đảng ủy)
  isDecision?: boolean;

  // BGH duyệt đối với văn bản tổ chuyên môn
  approverTitle?: string;
  approverName?: string;

  extractedReceivers?: string[] | null;
}

export interface ProcessResult {
  success: boolean;
  blob?: Blob;
  fileName?: string;
  error?: string;
  logs?: string[];
}

export interface Staff {
  id: string;
  fullName: string;
  position: string;
  partyPosition?: string;
  unitName: string;
  email: string;
  schoolId: string;
  status: string;
}