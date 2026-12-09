import {
  buildLicensePartyProfile,
  validateLicensePartyProfile,
} from '../../services/licensePartyProfileService';
// File: src/components/hooks/useLicenseAuth.ts
import { useEffect, useState } from 'react';
import { OrgInfo } from '../../types';
import {
  collection,
  addDoc,
  getDoc,
  getDocs,
  doc,
  updateDoc,
  query,
  where,
  limit,
  serverTimestamp,
  increment,
} from 'firebase/firestore';
import { db } from '../../services/firebaseConfig';

type AuthStatus = 'REGISTERED' | 'PENDING' | 'UNREGISTERED';

type RegisterRequestPayload = {
  requestType?: 'NEW_SCHOOL' | 'EXISTING_SCHOOL';
  schoolId?: string;
  requestedSchoolId?: string;
  userName?: string;
  userRole?: string;
  deviceName?: string;
  phone?: string;
};
type RestoreLicensePayload = {
  schoolId: string;
  phoneOrZalo: string;
  deviceName?: string;
};
type LicenseNotice = {
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  message: string;
  status?: string;
};

const DEVICE_STORAGE_KEY = 'docFormat_deviceId';
const ORG_STORAGE_KEY = 'docFormat_OrgInfo';
const PENDING_STORAGE_KEY = 'docFormat_PendingAuth';

const getLicenseApiBaseUrl = () => {
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  return `${baseUrl}/api/license`;
};

const postLicenseApi = async <TResponse,>(path: string, payload: Record<string, unknown>): Promise<TResponse> => {
  const response = await fetch(`${getLicenseApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();

  if (!response.ok || data.ok !== true) {
  const apiError = new Error(
    data.error || `API cấp phép trả lỗi HTTP ${response.status}.`
  ) as Error & { data?: any; response?: { data?: any; status?: number } };

  apiError.data = data;
  apiError.response = {
    data,
    status: response.status,
  };

  throw apiError;
}

  return data as TResponse;
};

type ClientLicenseRequestResponse = {
  ok: boolean;
  service: string;
  alreadyPending?: boolean;
  alreadyLicensed?: boolean;
  requestId?: string | null;
  requestType?: 'NEW_SCHOOL' | 'EXISTING_SCHOOL';
  schoolId?: string | null;
  requestedSchoolId?: string | null;
  licenseDocId?: string | null;
  orgName?: string | null;
  deviceId: string;
  deviceName?: string;
  userName?: string;
  userRole?: string;
  phone?: string;
  status: 'PENDING' | 'ACTIVE' | 'APPROVED' | 'REJECTED' | 'REVOKED' | 'BLOCKED';
  createdAt?: string | null;
  updatedAt?: string | null;
  message?: string;
};
type ClientLicenseStatusResponse = {
  ok: boolean;
  service: string;
  restored?: boolean;
  status: 'ACTIVE' | 'UNREGISTERED' | 'REVOKED' | 'BLOCKED' | 'LICENSE_INACTIVE';
  device?: {
    id?: string;
    firestoreDocId?: string;
    licenseDocId?: string;
    schoolId?: string;
    orgName?: string;
    deviceId?: string;
    deviceName?: string;
    userName?: string;
    userRole?: string;
    phone?: string;
    status?: string;
    activatedAt?: string | null;
    lastSeenAt?: string | null;
  };
  license?: {
    id?: string;
    firestoreDocId?: string;
    activationCode?: string;
    schoolId?: string;
    orgName?: string;
    licenseType?: string;
    status?: string;
    activatedAt?: string | null;
    expiresAt?: string | null;
    renewRequestedAt?: string | null;
    renewedAt?: string | null;
    maxDevices?: number;
    activeDeviceCount?: number;
    governingBody?: string;
    location?: string;
    partyCell?: string;
    partyUpper?: string;
    partyOrganizationKind?: 'PARTY_CELL' | 'SCHOOL_PARTY_COMMITTEE';
    partyOrganizationName?: string;
    subPartyCells?: string[];
    subPartyCellCount?: number;
    departments?: any[];
    receivers?: any[];
  };
  error?: string;
};
/**
 * Danh sách collection có thể chứa CSDL nhân sự.
 *
 * QUAN TRỌNG:
 * - Nếu dự án của bạn biết chính xác collection nhân sự tên gì,
 *   hãy đưa tên đó lên đầu danh sách hoặc chỉ giữ lại 1 tên duy nhất.
 * - Mọi truy vấn bên dưới đều có where('schoolId', '==', normalizedSchoolId),
 *   nên không lấy lẫn tổ chuyên môn của trường khác.
 */
const STAFF_COLLECTION_CANDIDATES = [
  /**
   * Collection nhân sự hiện đang được
   * trang quản trị DocFormatPro sử dụng.
   */
  'staffs',

  /**
   * Các collection cũ được giữ nguyên
   * làm nguồn tương thích dự phòng.
   */
  'staff',
  'personnel',
  'schoolStaff',
  'humanResources',
  'staffDatabase',
];

/**
 * Các field có thể đang lưu tên tổ/phòng ban trong hồ sơ nhân sự.
 * Có thể bổ sung field thực tế của dự án nếu khác.
 */
const DEPARTMENT_FIELD_CANDIDATES = [
  /**
   * Field đang sử dụng trong CSDL nhân sự
   * của DocFormatPro.
   */
  'unitName',

  /**
   * Các tên field cũ được giữ nguyên
   * để tương thích dữ liệu trước đây.
   */
  'department',
  'departmentName',
  'unit',
  'team',
  'group',
  'groupName',
  'specializedGroup',
  'professionalGroup',
  'organizationUnit',
  'division',
];

const normalizeSchoolId = (value: string) => {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');
};

const normalizeText = (value: any) => {
  return String(value || '').trim();
};

const normalizeDepartmentKey = (value: any) => {
  return normalizeText(value).toLowerCase();
};

const dedupeDepartments = (departments: string[]) => {
  const seen = new Set<string>();

  return departments
    .map(normalizeText)
    .filter(Boolean)
    .filter((department) => {
      const key = normalizeDepartmentKey(department);

      if (seen.has(key)) return false;

      seen.add(key);
      return true;
    });
};

const normalizeDepartments = (value: any): string[] => {
  if (Array.isArray(value)) {
    return dedupeDepartments(value.map(String));
  }

  if (typeof value === 'string') {
    return dedupeDepartments(value.split(',').map(v => v.trim()));
  }

  return [];
};

const extractDepartmentFromStaffRecord = (staff: any): string => {
  if (!staff || typeof staff !== 'object') return '';

  for (const fieldName of DEPARTMENT_FIELD_CANDIDATES) {
    const value = staff[fieldName];

    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }

    /**
     * Trường hợp một số CSDL lưu tổ chuyên môn dạng object:
     * department: { name: 'Tổ Ngữ văn' }
     */
    if (value && typeof value === 'object') {
      if (typeof value.name === 'string' && value.name.trim()) {
        return value.name.trim();
      }

      if (typeof value.label === 'string' && value.label.trim()) {
        return value.label.trim();
      }

      if (typeof value.title === 'string' && value.title.trim()) {
        return value.title.trim();
      }
    }
  }

  return '';
};

/**
 * Lấy danh sách tổ/phòng ban từ CSDL nhân sự theo đúng schoolId.
 *
 * Nguyên tắc:
 * - Tuyệt đối không đọc toàn bộ nhân sự rồi gom tổ.
 * - Luôn query có điều kiện schoolId.
 * - Nếu collection không tồn tại hoặc không có quyền đọc, bỏ qua collection đó.
 */
const getDepartmentsFromStaffBySchoolId = async (schoolId: string): Promise<string[]> => {
  const normalizedSchoolId = normalizeSchoolId(schoolId);

  if (!normalizedSchoolId) return [];

  const allDepartments: string[] = [];

  for (const collectionName of STAFF_COLLECTION_CANDIDATES) {
    try {
      const q = query(
        collection(db, collectionName),
        where('schoolId', '==', normalizedSchoolId)
      );

      const snap = await getDocs(q);

      if (snap.empty) continue;

      const departmentsInCollection = snap.docs
        .map((staffDoc) => staffDoc.data())
        .map(extractDepartmentFromStaffRecord)
        .filter(Boolean);

      allDepartments.push(...departmentsInCollection);

      /**
       * Nếu collection hiện tại đã có dữ liệu hợp lệ thì dừng lại.
       * Việc này tránh merge nhầm dữ liệu từ nhiều collection cũ/mới.
       */
      const uniqueDepartments = dedupeDepartments(allDepartments);

      if (uniqueDepartments.length > 0) {
        return uniqueDepartments;
      }
    } catch (error) {
      console.warn(
        `Không thể đọc collection nhân sự "${collectionName}". Bỏ qua collection này:`,
        error
      );
    }
  }

  return dedupeDepartments(allDepartments);
};

const getNowIso = () => new Date().toISOString();

const getTimeValue = (value: any): number => {
  try {
    if (!value) return 0;
    if (typeof value?.toMillis === 'function') return value.toMillis();
    if (typeof value?.toDate === 'function') return value.toDate().getTime();
    if (typeof value === 'string') return new Date(value).getTime();
    return 0;
  } catch {
    return 0;
  }
};

const getOrCreateDeviceId = () => {
  let deviceId = localStorage.getItem(DEVICE_STORAGE_KEY);

  if (!deviceId) {
    const randomPart =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? (crypto as any).randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
        : Math.random().toString(36).substring(2, 14).toUpperCase();

    deviceId = `DOCDEVICE_${randomPart}`;
    localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
  }

  return deviceId;
};

export const useLicenseAuth = () => {
  const [orgInfo, setOrgInfo] = useState<OrgInfo | undefined>(() => {
    const saved = localStorage.getItem(ORG_STORAGE_KEY);
    return saved ? JSON.parse(saved) : undefined;
  });

  const [pendingAuth, setPendingAuth] = useState<any>(() => {
    const saved = localStorage.getItem(PENDING_STORAGE_KEY);
    return saved ? JSON.parse(saved) : undefined;
  });

  const [authStatus, setAuthStatus] = useState<AuthStatus>(() => {
    if (localStorage.getItem(ORG_STORAGE_KEY)) return 'REGISTERED';
    if (localStorage.getItem(PENDING_STORAGE_KEY)) return 'PENDING';
    return 'UNREGISTERED';
  });

  const [unlockCode, setUnlockCode] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [isCheckingLicense, setIsCheckingLicense] = useState(false);
  const [licenseNotice, setLicenseNotice] = useState<LicenseNotice | null>(null);

  const [orgFormValues, setOrgFormValues] = useState<{
    governingBody: string;
    orgName: string;
    partyUpper: string;
    partyCell: string;
    partyOrganizationKind: '' | 'PARTY_CELL' | 'SCHOOL_PARTY_COMMITTEE';
    partyOrganizationName: string;
    subPartyCells: string;
    location: string;
    departments: string;
    schoolId: string;
  }>({
    governingBody: orgInfo?.governingBody || pendingAuth?.governingBody || '',
    orgName: orgInfo?.orgName || pendingAuth?.orgName || '',
    partyUpper: orgInfo?.partyUpper || (pendingAuth as any)?.partyUpper || '',
    partyCell: orgInfo?.partyCell || (pendingAuth as any)?.partyCell || '',
    partyOrganizationKind:
      (orgInfo?.partyOrganizationKind ||
        (pendingAuth as any)?.partyOrganizationKind ||
        '') as '' | 'PARTY_CELL' | 'SCHOOL_PARTY_COMMITTEE',
    partyOrganizationName:
      orgInfo?.partyOrganizationName ||
      orgInfo?.partyCell ||
      (pendingAuth as any)?.partyOrganizationName ||
      (pendingAuth as any)?.partyCell ||
      '',
    subPartyCells:
      Array.isArray(orgInfo?.subPartyCells)
        ? orgInfo.subPartyCells.join('\n')
        : Array.isArray((pendingAuth as any)?.subPartyCells)
          ? (pendingAuth as any).subPartyCells.join('\n')
          : '',
    location: orgInfo?.location || pendingAuth?.location || '',
    departments: orgInfo?.departments
      ? orgInfo.departments.join(', ')
      : pendingAuth?.departments || '',
    schoolId: orgInfo?.schoolId || pendingAuth?.schoolId || '',
  });

  const clearLocalLicense = () => {
    localStorage.removeItem(ORG_STORAGE_KEY);
    localStorage.removeItem(PENDING_STORAGE_KEY);

    setOrgInfo(undefined);
    setPendingAuth(undefined);
    setAuthStatus('UNREGISTERED');
    setUnlockCode('');
  };

  const findLicenseBySchoolId = async (schoolId: string) => {
    const normalizedSchoolId = normalizeSchoolId(schoolId);

    const q = query(
      collection(db, 'licenses'),
      where('schoolId', '==', normalizedSchoolId),
      limit(1)
    );

    const snap = await getDocs(q);

    if (snap.empty) return null;

    const licenseDoc = snap.docs[0];

    return {
      id: licenseDoc.id,
      data: licenseDoc.data(),
    };
  };

  const buildOrgInfo = (licenseData: any, fallbackSchoolId?: string): OrgInfo => {
    const schoolId = normalizeSchoolId(licenseData?.schoolId || fallbackSchoolId || '');
    const partyProfile = buildLicensePartyProfile(licenseData);

    return {
      governingBody: licenseData?.governingBody || '',
      orgName: licenseData?.orgName || licenseData?.schoolName || '',
      partyUpper: partyProfile.partyUpper || licenseData?.partyUpper || '',
      partyCell: partyProfile.partyCell || '',
      partyOrganizationKind:
        partyProfile.partyOrganizationKind || undefined,
      partyOrganizationName:
        partyProfile.partyOrganizationName || '',
      subPartyCells: partyProfile.subPartyCells,
      subPartyCellCount: partyProfile.subPartyCellCount,
      location: licenseData?.location || '',
      /**
       * Đây chỉ là nguồn dự phòng.
       * Nguồn chính sẽ được ghi đè bởi CSDL nhân sự trong buildOrgInfoWithStaffDepartments().
       */
      departments: normalizeDepartments(licenseData?.departments),
      schoolId,
      receivers: Array.isArray(licenseData?.receivers) ? licenseData.receivers : undefined,
    };
  };

  const buildOrgInfoWithStaffDepartments = async (
    licenseData: any,
    fallbackSchoolId?: string
  ): Promise<OrgInfo> => {
    const baseOrgInfo = buildOrgInfo(licenseData, fallbackSchoolId);

    try {
      const staffDepartments = await getDepartmentsFromStaffBySchoolId(baseOrgInfo.schoolId);

      return {
        ...baseOrgInfo,
        /**
         * Ưu tiên CSDL nhân sự của đúng schoolId.
         * Nếu chưa có dữ liệu nhân sự hoặc không đọc được thì fallback về licenses.departments.
         */
        departments:
          staffDepartments.length > 0
            ? staffDepartments
            : baseOrgInfo.departments,
      };
    } catch (error) {
      console.warn(
        'Không thể lấy danh sách tổ/phòng ban từ CSDL nhân sự. Sử dụng departments trong license làm dự phòng:',
        error
      );

      return baseOrgInfo;
    }
  };

  const saveRegisteredOrg = (
    newOrgInfo: OrgInfo,
    setOptions?: any,
    currentOptions?: any
  ) => {
    const partyProfile = buildLicensePartyProfile(newOrgInfo);

    const normalizedOrgInfo: OrgInfo = {
      ...newOrgInfo,
      schoolId: normalizeSchoolId(newOrgInfo.schoolId || ''),
      partyUpper: partyProfile.partyUpper,
      partyCell: partyProfile.partyCell,
      partyOrganizationKind:
        partyProfile.partyOrganizationKind || undefined,
      partyOrganizationName:
        partyProfile.partyOrganizationName || '',
      subPartyCells: partyProfile.subPartyCells,
      subPartyCellCount: partyProfile.subPartyCellCount,
      departments: dedupeDepartments(newOrgInfo.departments || []),
    };

    localStorage.setItem(ORG_STORAGE_KEY, JSON.stringify(normalizedOrgInfo));
    localStorage.removeItem(PENDING_STORAGE_KEY);

    setOrgInfo(normalizedOrgInfo);
    setPendingAuth(undefined);
    setAuthStatus('REGISTERED');
    setUnlockCode('');

    setOrgFormValues((prev) => ({
      ...prev,
      governingBody: normalizedOrgInfo.governingBody || '',
      orgName: normalizedOrgInfo.orgName || '',
      partyUpper: normalizedOrgInfo.partyUpper || '',
      partyCell: normalizedOrgInfo.partyCell || '',
      partyOrganizationKind:
        normalizedOrgInfo.partyOrganizationKind || '',
      partyOrganizationName:
        normalizedOrgInfo.partyOrganizationName ||
        normalizedOrgInfo.partyCell ||
        '',
      subPartyCells:
        normalizedOrgInfo.subPartyCells?.join('\n') || '',
      location: normalizedOrgInfo.location || '',
      departments: normalizedOrgInfo.departments?.join(', ') || '',
      schoolId: normalizedOrgInfo.schoolId || '',
    }));

    if (
      setOptions &&
      currentOptions &&
      normalizedOrgInfo.departments &&
      normalizedOrgInfo.departments.length > 0
    ) {
      const currentDepartmentName = normalizeDepartmentKey(currentOptions.departmentName);

      const hasCurrentDepartment = normalizedOrgInfo.departments.some(
        (department) => normalizeDepartmentKey(department) === currentDepartmentName
      );

      if (!currentDepartmentName || !hasCurrentDepartment) {
        setOptions({
          ...currentOptions,
          departmentName: normalizedOrgInfo.departments[0],
        });
      }
    }
  };

  const findLatestRequestByDeviceId = async (deviceId: string) => {
    const q = query(
      collection(db, 'licenseRequests'),
      where('deviceId', '==', deviceId),
      limit(20)
    );

    const snap = await getDocs(q);

    if (snap.empty) return null;

    const requests = snap.docs
      .map(requestDoc => ({
        id: requestDoc.id,
        data: requestDoc.data(),
      }))
      .sort((a, b) => {
        const bTime = getTimeValue(b.data.updatedAt || b.data.createdAt);
        const aTime = getTimeValue(a.data.updatedAt || a.data.createdAt);
        return bTime - aTime;
      });

    return requests[0] || null;
  };

  const findPendingRequestByDeviceId = async (deviceId: string) => {
    const latestRequest = await findLatestRequestByDeviceId(deviceId);

    if (!latestRequest) return null;

    if (latestRequest.data?.status === 'PENDING') {
      return latestRequest;
    }

    return null;
  };

  const loadLicenseDataFromDevice = async (deviceData: any) => {
    let licenseData: any = null;

    if (deviceData.licenseDocId) {
      const licenseRef = doc(db, 'licenses', deviceData.licenseDocId);
      const licenseSnap = await getDoc(licenseRef);

      if (licenseSnap.exists()) {
        licenseData = {
          id: licenseSnap.id,
          ...licenseSnap.data(),
        };
      }
    }

    if (!licenseData && deviceData.schoolId) {
      const license = await findLicenseBySchoolId(deviceData.schoolId);

      if (license) {
        licenseData = {
          id: license.id,
          ...license.data,
        };
      }
    }

    return licenseData;
  };

  const tryUpdateLastSeenAt = async (deviceId: string) => {
    try {
      const deviceRef = doc(db, 'licenseDevices', deviceId);

      await updateDoc(deviceRef, {
        lastSeenAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn(
        'Không thể cập nhật lastSeenAt do Firestore Rules. Bỏ qua và tiếp tục mở khóa bản quyền:',
        error
      );
    }
  };

  const verifyCurrentDeviceLicense = async (
    setOptions?: any,
    currentOptions?: any,
    options?: { silent?: boolean }
  ) => {
    const silent = options?.silent === true;
    setIsCheckingLicense(true);

    try {
  const deviceId = getOrCreateDeviceId();

  try {
    const mysqlStatus = await postLicenseApi<ClientLicenseStatusResponse>('/status', { deviceId });

    if (mysqlStatus.ok && mysqlStatus.status === 'ACTIVE' && mysqlStatus.license) {
     const newOrgInfo = {
  id: mysqlStatus.license.firestoreDocId || mysqlStatus.license.id || mysqlStatus.device?.licenseDocId || '',
  schoolId: mysqlStatus.license.schoolId || mysqlStatus.device?.schoolId || '',
  orgId: mysqlStatus.license.schoolId || mysqlStatus.device?.schoolId || '',
  orgName: mysqlStatus.license.orgName || mysqlStatus.device?.orgName || '',
  licenseType: mysqlStatus.license.licenseType || '',
  status: 'ACTIVE',
  licenseStatus: 'ACTIVE',
  licenseSource: 'mysql',
  activatedAt: (mysqlStatus.license as any)?.activatedAt || (mysqlStatus.license as any)?.activated_at || null,
  expiresAt: (mysqlStatus.license as any)?.expiresAt || (mysqlStatus.license as any)?.expires_at || null,
  renewRequestedAt: (mysqlStatus.license as any)?.renewRequestedAt || (mysqlStatus.license as any)?.renew_requested_at || null,
  renewedAt: (mysqlStatus.license as any)?.renewedAt || (mysqlStatus.license as any)?.renewed_at || null,
  governingBody: mysqlStatus.license.governingBody || '',
  location: mysqlStatus.license.location || '',
  partyCell: mysqlStatus.license.partyCell || '',
  partyUpper: mysqlStatus.license.partyUpper || '',
  partyOrganizationKind:
    mysqlStatus.license.partyOrganizationKind || undefined,
  partyOrganizationName:
    mysqlStatus.license.partyOrganizationName ||
    mysqlStatus.license.partyCell ||
    '',
  subPartyCells: mysqlStatus.license.subPartyCells || [],
  subPartyCellCount:
    Number(mysqlStatus.license.subPartyCellCount || 0),
  departments: mysqlStatus.license.departments || [],
  receivers: mysqlStatus.license.receivers || [],
  maxDevices: mysqlStatus.license.maxDevices || 15,
  activeDeviceCount: mysqlStatus.license.activeDeviceCount || 0,

  staffDepartments: [],
  staff: [],
  personnel: [],
  schoolStaff: [],
  humanResources: [],
  staffDatabase: [],
};

      saveRegisteredOrg(newOrgInfo);
      localStorage.removeItem(PENDING_STORAGE_KEY);

      setOrgInfo(newOrgInfo);
      setPendingAuth(null);
      setAuthStatus('REGISTERED');

      if (!silent) {
        alert('Thiết bị đã được cấp phép. Hệ thống đã mở khóa.');
      }

      return true;
    }
  } catch (mysqlError) {
  const mysqlErrorData =
    (mysqlError as any)?.response?.data ||
    (mysqlError as any)?.data ||
    {};

  if (mysqlErrorData?.status === 'EXPIRED') {
    clearLocalLicense();
    localStorage.removeItem(ORG_STORAGE_KEY);

    setOrgInfo(undefined);
    setPendingAuth(null);
    setAuthStatus('UNREGISTERED');

    setLicenseNotice({
      type: 'ERROR',
      status: 'EXPIRED',
      message:
        'Bản quyền của bạn đã hết hạn sử dụng chính thức. Muốn sử dụng tiếp, vui lòng chọn Gia hạn bản quyền.',
    });

    if (!silent) {
      alert(
        'Bản quyền của bạn đã hết hạn sử dụng chính thức. Muốn sử dụng tiếp, vui lòng chọn Gia hạn bản quyền.'
      );
    }

    return false;
  }
        if (mysqlErrorData?.status === 'UNREGISTERED') {
        clearLocalLicense();
        localStorage.removeItem(ORG_STORAGE_KEY);
        localStorage.removeItem(PENDING_STORAGE_KEY);

        setOrgInfo(undefined);
        setPendingAuth(null);
        setAuthStatus('UNREGISTERED');

        setLicenseNotice({
          type: 'INFO',
          status: 'UNREGISTERED',
          message:
            'Thiết bị này chưa được đăng ký bản quyền. Vui lòng chọn đăng ký dùng thử / bản quyền để gửi thông tin đăng ký.',
        });

        return false;
      }

  console.warn('Không kiểm tra được license MySQL, chuyển sang kiểm tra Firebase cũ:', mysqlError);
}

  const deviceRef = doc(db, 'licenseDevices', deviceId);
  const deviceSnap = await getDoc(deviceRef);

      if (!deviceSnap.exists()) {
        const latestRequest = await findLatestRequestByDeviceId(deviceId);

        if (latestRequest?.data?.status === 'PENDING') {
          const localPending = {
            id: latestRequest.id,
            ...latestRequest.data,
          };

          localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(localPending));
          localStorage.removeItem(ORG_STORAGE_KEY);

          setOrgInfo(undefined);
          setPendingAuth(localPending);
          setAuthStatus('PENDING');

          setLicenseNotice({
            type: 'INFO',
            status: 'PENDING',
            message: 'Yêu cầu cấp phép của thiết bị này đang chờ Admin duyệt.',
          });

          if (!silent) {
            alert('Yêu cầu của thiết bị này vẫn đang chờ Admin duyệt.');
          }

          return false;
        }

        if (latestRequest?.data?.status === 'REJECTED') {
          clearLocalLicense();

          setLicenseNotice({
            type: 'ERROR',
            status: 'REJECTED',
            message: 'Yêu cầu cấp phép của thiết bị này đã bị từ chối.',
          });

          if (!silent) {
            alert('Yêu cầu cấp phép của thiết bị này đã bị từ chối. Vui lòng liên hệ Admin.');
          }

          return false;
        }

        if (latestRequest?.data?.status === 'APPROVED') {
          clearLocalLicense();

          setLicenseNotice({
            type: 'WARNING',
            status: 'APPROVED_BUT_DEVICE_MISSING',
            message:
              'Yêu cầu đã được duyệt nhưng chưa tìm thấy thiết bị ACTIVE. Vui lòng bấm Cập nhật làm mới trong Admin hoặc kiểm tra dữ liệu Firebase.',
          });

          if (!silent) {
            alert(
              'Yêu cầu đã được duyệt nhưng chưa tìm thấy thiết bị ACTIVE. Vui lòng kiểm tra lại dữ liệu cấp phép trong Admin.'
            );
          }

          return false;
        }

        clearLocalLicense();

        setLicenseNotice({
          type: 'INFO',
          status: 'UNREGISTERED',
          message: 'Thiết bị này chưa được cấp phép.',
        });

        if (!silent) {
          alert('Thiết bị này chưa được cấp phép. Vui lòng gửi yêu cầu đăng ký bản quyền.');
        }

        return false;
      }

      const deviceData = deviceSnap.data();
      const deviceStatus = deviceData?.status || 'UNKNOWN';

      if (deviceStatus !== 'ACTIVE') {
        clearLocalLicense();

        let message = 'Thiết bị này chưa ở trạng thái ACTIVE.';

        if (deviceStatus === 'PENDING') {
          message = 'Thiết bị này đang chờ Admin duyệt.';
        }

        if (deviceStatus === 'REVOKED') {
          message = 'Thiết bị này đã bị thu hồi bản quyền.';
        }

        if (deviceStatus === 'BLOCKED') {
          message = 'Thiết bị này đã bị khóa.';
        }

        setLicenseNotice({
          type: deviceStatus === 'PENDING' ? 'INFO' : 'ERROR',
          status: deviceStatus,
          message,
        });

        if (!silent) {
          alert(message);
        }

        return false;
      }

      const licenseData = await loadLicenseDataFromDevice(deviceData);

      if (!licenseData) {
        clearLocalLicense();

        setLicenseNotice({
          type: 'ERROR',
          status: 'LICENSE_NOT_FOUND',
          message: 'Không tìm thấy hồ sơ bản quyền của đơn vị.',
        });

        if (!silent) {
          alert('Không tìm thấy hồ sơ bản quyền của đơn vị.');
        }

        return false;
      }

      if (licenseData.status !== 'ACTIVE') {
        clearLocalLicense();

        const message =
          licenseData.status === 'BLOCKED'
            ? 'Bản quyền của đơn vị này đã bị khóa.'
            : 'Bản quyền của đơn vị chưa hoạt động hoặc đã bị khóa.';

        setLicenseNotice({
          type: 'ERROR',
          status: licenseData.status || 'LICENSE_NOT_ACTIVE',
          message,
        });

        if (!silent) {
          alert(message);
        }

        return false;
      }

      const newOrgInfo = {
  ...licenseData,
  schoolId: deviceData.schoolId,
  orgId: deviceData.schoolId,
  licenseStatus: 'ACTIVE',
  licenseSource: 'mysql',
  activatedAt: licenseData?.activatedAt || licenseData?.activated_at || null,
  expiresAt: licenseData?.expiresAt || licenseData?.expires_at || null,
  renewRequestedAt: licenseData?.renewRequestedAt || licenseData?.renew_requested_at || null,
  renewedAt: licenseData?.renewedAt || licenseData?.renewed_at || null,
  staffDepartments: [],
  departments: [],
  staff: [],
  personnel: [],
  schoolStaff: [],
  humanResources: [],
  staffDatabase: [],
};

      saveRegisteredOrg(newOrgInfo, setOptions, currentOptions);

      setLicenseNotice({
        type: 'SUCCESS',
        status: 'ACTIVE',
        message: 'Thiết bị này đã được cấp phép và đang hoạt động.',
      });

      await tryUpdateLastSeenAt(deviceId);

      if (!silent) {
        alert('Kích hoạt thành công. Thiết bị này đã được cấp phép.');
      }

      return true;
    } catch (error: any) {
      console.error('Lỗi kiểm tra bản quyền:', error);

      setLicenseNotice({
        type: 'ERROR',
        status: 'CHECK_ERROR',
        message: 'Đã xảy ra lỗi khi kiểm tra bản quyền.',
      });

      if (!silent) {
        alert('Đã xảy ra lỗi khi kiểm tra bản quyền: ' + (error?.message || String(error)));
      }

      return false;
    } finally {
      setIsCheckingLicense(false);
    }
  };

  useEffect(() => {
    if (import.meta.env.DEV) {
      try {
        const savedOrgInfo =
          localStorage.getItem(
            ORG_STORAGE_KEY
          );

        const localTestOrgInfo =
          savedOrgInfo
            ? JSON.parse(savedOrgInfo)
            : null;

        if (
          localTestOrgInfo?.licenseSource ===
          'LOCAL_TEST'
        ) {
          setOrgInfo(localTestOrgInfo);
          setAuthStatus('REGISTERED');

          console.info(
            'DocFormatPro DEV: đang sử dụng hồ sơ LOCAL_TEST, bỏ qua xác minh bản quyền máy chủ.'
          );

          return;
        }
      } catch (error) {
        console.warn(
          'Không đọc được hồ sơ LOCAL_TEST. Tiếp tục xác minh bản quyền bình thường:',
          error
        );
      }
    }

    verifyCurrentDeviceLicense(
      undefined,
      undefined,
      { silent: true }
    );

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

    /**
   * School ID đang hoạt động và chữ ký hiện tại
   * của danh sách tổ/phòng ban.
   *
   * Chữ ký này giúp chạy lại đồng bộ khi dữ liệu
   * bản quyền ghi đè departments bằng mảng rỗng.
   */
  const activeStaffDepartmentSchoolId =
    normalizeSchoolId(
      orgInfo?.schoolId || ''
    );

  const currentStaffDepartmentSignature =
    dedupeDepartments(
      orgInfo?.departments || []
    )
      .map(normalizeDepartmentKey)
      .sort()
      .join('|');

  /**
   * Đồng bộ danh sách tổ/phòng ban từ CSDL nhân sự
   * vào orgInfo.departments.
   *
   * Cơ chế này hoạt động cho cả:
   * - LOCAL_TEST;
   * - license MySQL;
   * - license Firebase cũ;
   * - khôi phục bản quyền.
   *
   * Không can thiệp danh sách họ tên nhân sự.
   */
  useEffect(() => {
    if (!activeStaffDepartmentSchoolId) {
      return;
    }

    let cancelled = false;

    const synchronizeStaffDepartments =
      async (): Promise<void> => {
        try {
          const staffDepartments =
            await getDepartmentsFromStaffBySchoolId(
              activeStaffDepartmentSchoolId
            );

          if (
            cancelled ||
            staffDepartments.length === 0
          ) {
            return;
          }

          const nextDepartmentKeys =
            staffDepartments
              .map(normalizeDepartmentKey)
              .sort();

          setOrgInfo(previousOrgInfo => {
            if (!previousOrgInfo) {
              return previousOrgInfo;
            }

            const previousSchoolId =
              normalizeSchoolId(
                previousOrgInfo.schoolId || ''
              );

            /**
             * Không cập nhật nếu trong lúc truy vấn
             * người dùng đã chuyển sang School ID khác.
             */
            if (
              previousSchoolId !==
              activeStaffDepartmentSchoolId
            ) {
              return previousOrgInfo;
            }

            const currentDepartments =
              dedupeDepartments(
                previousOrgInfo.departments || []
              );

            const currentDepartmentKeys =
              currentDepartments
                .map(normalizeDepartmentKey)
                .sort();

            const hasSameDepartments =
              currentDepartmentKeys.length ===
                nextDepartmentKeys.length &&
              currentDepartmentKeys.every(
                (departmentKey, index) =>
                  departmentKey ===
                  nextDepartmentKeys[index]
              );

            if (hasSameDepartments) {
              return previousOrgInfo;
            }

            const nextOrgInfo: OrgInfo = {
              ...previousOrgInfo,
              schoolId:
                activeStaffDepartmentSchoolId,
              departments:
                staffDepartments
            };

            localStorage.setItem(
              ORG_STORAGE_KEY,
              JSON.stringify(nextOrgInfo)
            );

            return nextOrgInfo;
          });

          if (!cancelled) {
            setOrgFormValues(previousValues => ({
              ...previousValues,
              departments:
                staffDepartments.join(', '),
              schoolId:
                activeStaffDepartmentSchoolId
            }));
          }
        } catch (error) {
          console.warn(
            'Không thể đồng bộ tổ/phòng ban từ CSDL nhân sự:',
            error
          );
        }
      };

    synchronizeStaffDepartments();

    return () => {
      cancelled = true;
    };
  }, [
    activeStaffDepartmentSchoolId,
    currentStaffDepartmentSignature
  ]);

  const handleRegisterRequest = async (payload?: RegisterRequestPayload) => {
    const requestType = payload?.requestType || 'NEW_SCHOOL';
    const deviceId = getOrCreateDeviceId();

    try {
      const existingDeviceRef = doc(db, 'licenseDevices', deviceId);
      const existingDeviceSnap = await getDoc(existingDeviceRef);

      if (existingDeviceSnap.exists()) {
        const existingDevice = existingDeviceSnap.data();

        if (existingDevice.status === 'ACTIVE') {
          const licenseData = await loadLicenseDataFromDevice(existingDevice);

          if (licenseData?.status === 'ACTIVE') {
            const newOrgInfo = {
  ...licenseData,
  schoolId: existingDevice.schoolId,
  orgId: existingDevice.schoolId,
  licenseStatus: 'ACTIVE',
  licenseSource: 'mysql',
  activatedAt: licenseData?.activatedAt || licenseData?.activated_at || null,
  expiresAt: licenseData?.expiresAt || licenseData?.expires_at || null,
  renewRequestedAt: licenseData?.renewRequestedAt || licenseData?.renew_requested_at || null,
  renewedAt: licenseData?.renewedAt || licenseData?.renewed_at || null,
  staffDepartments: [],
  departments: [],
  staff: [],
  personnel: [],
  schoolStaff: [],
  humanResources: [],
  staffDatabase: [],
};

            saveRegisteredOrg(newOrgInfo);

            await tryUpdateLastSeenAt(deviceId);

            alert('Thiết bị này đã được cấp phép trước đó. Hệ thống đã mở khóa.');
            return true;
          }
        }

        if (existingDevice.status === 'REVOKED') {
          alert('Thiết bị này đã bị thu hồi bản quyền. Vui lòng liên hệ Admin để được cấp lại.');
          return false;
        }

        if (existingDevice.status === 'BLOCKED') {
          alert('Thiết bị này đã bị khóa. Vui lòng liên hệ Admin.');
          return false;
        }
      }

      const pendingRequest = await findPendingRequestByDeviceId(deviceId);

      if (pendingRequest) {
        const localPending = {
          id: pendingRequest.id,
          ...pendingRequest.data,
        };

        localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(localPending));
        localStorage.removeItem(ORG_STORAGE_KEY);

        setOrgInfo(undefined);
        setPendingAuth(localPending);
        setAuthStatus('PENDING');

        alert('Thiết bị này đã có yêu cầu đang chờ duyệt.');
        return true;
      }

      if (requestType === 'EXISTING_SCHOOL') {
        const schoolId = normalizeSchoolId(payload?.schoolId || '');

        if (!schoolId) {
          alert('Vui lòng nhập Mã định danh trường.');
          return false;
        }

        if (!payload?.userName?.trim()) {
          alert('Vui lòng nhập Họ tên người sử dụng.');
          return false;
        }

        if (!payload?.deviceName?.trim()) {
          alert('Vui lòng nhập Tên máy / ghi chú thiết bị.');
          return false;
        }

        const requestPayload = {
  requestType: 'EXISTING_SCHOOL',
  schoolId,
  licenseDocId: '',
  orgName: '',
  deviceId,
  deviceName: payload.deviceName.trim(),
  userName: payload.userName.trim(),
  userRole: payload.userRole?.trim() || '',
  phone: payload.phone?.trim() || '',
  status: 'PENDING',
};
        
        const mysqlResult = await postLicenseApi<ClientLicenseRequestResponse>('/request', requestPayload);

const localPending = {
  ...requestPayload,
  id: mysqlResult.requestId || '',
  licenseDocId: mysqlResult.licenseDocId || requestPayload.licenseDocId || '',
  orgName: mysqlResult.orgName || requestPayload.orgName || '',
  status: 'PENDING',
  createdAt: mysqlResult.createdAt || getNowIso(),
  updatedAt: mysqlResult.updatedAt || getNowIso(),
};

        localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(localPending));
        localStorage.removeItem(ORG_STORAGE_KEY);

        setOrgInfo(undefined);
        setPendingAuth(localPending);
        setAuthStatus('PENDING');

        alert('Đã gửi yêu cầu cấp phép thiết bị. Vui lòng chờ Admin duyệt.');
        return true;
      }

      const requestedSchoolId = normalizeSchoolId(
        payload?.requestedSchoolId || payload?.schoolId || orgFormValues.schoolId
      );

      if (!orgFormValues.orgName.trim()) {
        alert('Vui lòng nhập Tên Đơn vị / Trường học.');
        return false;
      }

      if (!requestedSchoolId) {
        alert('Vui lòng nhập Mã định danh mong muốn, ví dụ: THCS_CVA.');
        return false;
      }

      if (!payload?.userName?.trim()) {
        alert('Vui lòng nhập Họ tên người sử dụng.');
        return false;
      }
      if (!payload?.phone?.trim()) {
  alert('Vui lòng nhập Số điện thoại/Zalo để đăng ký dùng thử hoặc bản quyền.');
  return false;
}

      if (!payload?.deviceName?.trim()) {
        alert('Vui lòng nhập Tên máy / ghi chú thiết bị.');
        return false;
      }

      const partyValidation = validateLicensePartyProfile(orgFormValues);
      if (!partyValidation.valid) {
        alert(partyValidation.message);
        return false;
      }
      const partyProfile = partyValidation.profile;

      const existedLicense = await findLicenseBySchoolId(requestedSchoolId);

      if (existedLicense) {
        alert(
          `Mã định danh ${requestedSchoolId} đã tồn tại. Nếu trường đã có mã, hãy chọn "Trường đã có mã định danh".`
        );
        return false;
      }
      if (!payload?.phone?.trim()) {
      alert('Vui lòng nhập Số điện thoại / Zalo để đăng ký dùng thử.');
      return false;
}

      const requestPayload = {
        requestType: 'NEW_SCHOOL',
        requestedSchoolId,
        schoolId: requestedSchoolId,
        orgName: orgFormValues.orgName.trim(),
        governingBody: orgFormValues.governingBody.trim(),
        location: orgFormValues.location.trim(),
        ...(partyProfile.partyOrganizationKind
          ? {
              partyUpper: partyProfile.partyUpper,
              partyCell: partyProfile.partyCell,
              partyOrganizationKind: partyProfile.partyOrganizationKind,
              partyOrganizationName: partyProfile.partyOrganizationName,
              subPartyCells: partyProfile.subPartyCells,
              subPartyCellCount: partyProfile.subPartyCellCount,
            }
          : { partyOrganizationKind: null }),
        departments: orgFormValues.departments.trim(),
        deviceId,
        deviceName: payload.deviceName.trim(),
        userName: payload.userName.trim(),
        userRole: payload.userRole?.trim() || '',
        phone: payload.phone?.trim() || '',
        status: 'PENDING',
      };
      const requestRes = await fetch('/VB/api/license/request', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify(requestPayload),
});

const requestText = await requestRes.text();
let requestData: any = {};

try {
  requestData = JSON.parse(requestText);
} catch {
  requestData = {};
}

if (!requestRes.ok || requestData?.ok === false) {
  throw new Error(
    requestData?.error ||
      requestData?.message ||
      requestText ||
      'Không gửi được yêu cầu đăng ký đơn vị lên MySQL.'
  );
}

      const localPending = {
        ...requestPayload,
        id: requestData.requestId || requestPayload.deviceId,
        createdAt: getNowIso(),
        updatedAt: getNowIso(),
      };

      localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(localPending));
      localStorage.removeItem(ORG_STORAGE_KEY);

      setOrgInfo(undefined);
      setPendingAuth(localPending);
      setAuthStatus('PENDING');

      alert('Đã gửi yêu cầu đăng ký đơn vị mới. Vui lòng chờ Admin duyệt.');
      return true;
    } catch (error: any) {
      console.error('Lỗi gửi yêu cầu bản quyền:', error);
      alert('Đã xảy ra lỗi khi gửi yêu cầu: ' + (error?.message || String(error)));
      return false;
    }
  };
const handleRestoreLicense = async (payload: RestoreLicensePayload) => {
  const schoolId = normalizeSchoolId(payload.schoolId || '');
  const phoneOrZalo = String(payload.phoneOrZalo || '').trim();
  const deviceName = String(payload.deviceName || '').trim();
  const deviceId = getOrCreateDeviceId();

  if (!schoolId) {
    alert('Vui lòng nhập Mã đơn vị / School ID đã đăng ký bản quyền.');
    return false;
  }

  if (!phoneOrZalo) {
    alert('Vui lòng nhập Số điện thoại/Zalo đã dùng để đăng ký bản quyền.');
    return false;
  }

  try {
    setIsCheckingLicense(true);

    const restoreResult = await postLicenseApi<ClientLicenseStatusResponse>('/restore', {
      deviceId,
      schoolId,
      phoneOrZalo,
      deviceName,
    });

    if (!restoreResult.ok || restoreResult.status !== 'ACTIVE' || !restoreResult.license) {
      throw new Error(
        restoreResult.error ||
          'Không thể khôi phục kích hoạt. Vui lòng kiểm tra lại thông tin đã nhập.'
      );
    }

    const restoredDevice = restoreResult.device || {};
    const restoredLicense = restoreResult.license || {};

    const newOrgInfo = {
      ...restoredLicense,
      schoolId: restoredLicense.schoolId || restoredDevice.schoolId || schoolId,
      orgId: restoredLicense.schoolId || restoredDevice.schoolId || schoolId,
      orgName: restoredLicense.orgName || restoredDevice.orgName || '',
      licenseStatus: 'ACTIVE',
      licenseSource: 'mysql',
      activatedAt: restoredLicense.activatedAt || restoredDevice.activatedAt || null,
      expiresAt: restoredLicense.expiresAt || null,
      renewRequestedAt: restoredLicense.renewRequestedAt || null,
      renewedAt: restoredLicense.renewedAt || null,
      maxDevices: restoredLicense.maxDevices || 15,
      activeDeviceCount: restoredLicense.activeDeviceCount || 0,
      governingBody: restoredLicense.governingBody || '',
      location: restoredLicense.location || '',
      partyCell: restoredLicense.partyCell || '',
      partyUpper: restoredLicense.partyUpper || '',
      partyOrganizationKind:
        restoredLicense.partyOrganizationKind || undefined,
      partyOrganizationName:
        restoredLicense.partyOrganizationName ||
        restoredLicense.partyCell ||
        '',
      subPartyCells: restoredLicense.subPartyCells || [],
      subPartyCellCount:
        Number(restoredLicense.subPartyCellCount || 0),
      departments: restoredLicense.departments || [],
      receivers: restoredLicense.receivers || [],
      staffDepartments: [],
      staff: [],
      personnel: [],
      schoolStaff: [],
      humanResources: [],
      staffDatabase: [],
    };

    saveRegisteredOrg(newOrgInfo);
    localStorage.removeItem(PENDING_STORAGE_KEY);

    setOrgInfo(newOrgInfo);
    setPendingAuth(undefined);
    setAuthStatus('REGISTERED');
    setLicenseNotice({
      type: 'SUCCESS',
      message: 'Đã khôi phục kích hoạt bản quyền thành công.',
      status: 'ACTIVE',
    });

    alert('Đã khôi phục kích hoạt bản quyền thành công.');
    return true;
  } catch (error: any) {
    console.error('Lỗi khôi phục bản quyền:', error);
    alert('Đã xảy ra lỗi khi khôi phục bản quyền: ' + (error?.message || String(error)));
    return false;
  } finally {
    setIsCheckingLicense(false);
  }
};

  const handleActivate = async (setOptions?: any, currentOptions?: any) => {
    return verifyCurrentDeviceLicense(setOptions, currentOptions, { silent: false });
  };

  const handleCancelRegistration = async () => {
    try {
      const requestId = pendingAuth?.id;

      if (requestId) {
        await updateDoc(doc(db, 'licenseRequests', requestId), {
          status: 'CANCELLED',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      console.warn('Không thể cập nhật trạng thái hủy yêu cầu:', error);
    } finally {
      localStorage.removeItem(PENDING_STORAGE_KEY);
      localStorage.removeItem(ORG_STORAGE_KEY);

      setOrgInfo(undefined);
      setPendingAuth(undefined);
      setAuthStatus('UNREGISTERED');
      setUnlockCode('');

      setLicenseNotice({
        type: 'INFO',
        status: 'CANCELLED',
        message: 'Bạn đã hủy yêu cầu đăng ký bản quyền.',
      });
    }
  };

  const handleRemoveLicense = async () => {
    try {
      const deviceId = getOrCreateDeviceId();
      const deviceRef = doc(db, 'licenseDevices', deviceId);
      const deviceSnap = await getDoc(deviceRef);

      if (deviceSnap.exists() && deviceSnap.data()?.status === 'ACTIVE') {
        const deviceData = deviceSnap.data();

        try {
          await updateDoc(deviceRef, {
            status: 'REVOKED',
            revokedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (deviceData.licenseDocId) {
            await updateDoc(doc(db, 'licenses', deviceData.licenseDocId), {
              activeDeviceCount: increment(-1),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (firebaseError) {
          console.warn(
            'Người dùng hiện không có quyền tự thu hồi thiết bị trên Firebase. Chỉ xóa dữ liệu cục bộ:',
            firebaseError
          );
        }
      }
    } catch (error) {
      console.warn('Không thể kiểm tra thiết bị trước khi xóa bản quyền cục bộ:', error);
    } finally {
      localStorage.removeItem(ORG_STORAGE_KEY);
      localStorage.removeItem(PENDING_STORAGE_KEY);

      setOrgInfo(undefined);
      setPendingAuth(undefined);
      setAuthStatus('UNREGISTERED');

      setLicenseNotice({
        type: 'WARNING',
        status: 'LOCAL_REMOVED',
        message:
          'Thông tin bản quyền cục bộ đã được xóa. Nếu thiết bị vẫn còn ACTIVE trên máy chủ, app có thể tự mở khóa lại khi kiểm tra bản quyền.',
      });

      window.location.reload();
    }
  };

  return {
    orgInfo,
    pendingAuth,
    authStatus,
    unlockCode,
    setUnlockCode,
    confirmRemove,
    setConfirmRemove,
    orgFormValues,
    setOrgFormValues,
    isCheckingLicense,
    licenseNotice,
    handleRegisterRequest,
    handleRestoreLicense,
    handleActivate,
    handleCancelRegistration,
    handleRemoveLicense,
  };
};