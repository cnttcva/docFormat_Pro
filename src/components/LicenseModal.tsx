import {
  parseSubPartyCellsText,
  validateLicensePartyProfile,
  transitionLicensePartyKind,
} from '../services/licensePartyProfileService';
// File: src/components/LicenseModal.tsx
import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  MonitorSmartphone,
  KeyRound,
  ShieldCheck,
  ArrowLeft,
  Trash2,
  Clock,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Copy,
  Info,
  UserRound,
  Phone,
  Laptop,
  Sparkles,
} from 'lucide-react';
import {
  analyzeSchoolModel,
} from '../services/schoolModelService';

type ViewMode = 'SELECT' | 'NEW' | 'EXISTING' | 'RESTORE';

type LicenseNotice = {
  type?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ERROR';
  message?: string;
  status?: string;
};

const getDeviceId = () => {
  return localStorage.getItem('docFormat_deviceId') || 'Thiết bị chưa tạo mã';
};

const normalizeSchoolIdInput = (value: string) => {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');
};
const formatDateOnly = (value: any) => {
  if (!value) return '—';

  try {
    let dateValue: Date;

    if (typeof value?.toDate === 'function') {
      dateValue = value.toDate();
    } else {
      dateValue = new Date(value);
    }

    if (Number.isNaN(dateValue.getTime())) return '—';

    return dateValue.toLocaleDateString('vi-VN');
  } catch {
    return '—';
  }
};

const getLicenseRemainingDays = (expiresAt: any): number | null => {
  if (!expiresAt) return null;

  try {
    let expireDate: Date;

    if (typeof expiresAt?.toDate === 'function') {
      expireDate = expiresAt.toDate();
    } else {
      expireDate = new Date(expiresAt);
    }

    if (Number.isNaN(expireDate.getTime())) return null;

    const now = new Date();
    const diffMs = expireDate.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  } catch {
    return null;
  }
};
const NoticeBox = ({ notice }: { notice?: LicenseNotice | null }) => {
  if (!notice?.message) return null;

  const type = notice.type || 'INFO';

  const styleMap: Record<string, string> = {
    SUCCESS: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    INFO: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    WARNING: 'bg-amber-50 border-amber-200 text-amber-800',
    ERROR: 'bg-rose-50 border-rose-200 text-rose-800',
  };

  const iconMap: Record<string, React.ReactNode> = {
    SUCCESS: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />,
    INFO: <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />,
    WARNING: <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />,
    ERROR: <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />,
  };

  return (
    <div className={`border rounded-2xl p-4 flex items-start gap-3 ${styleMap[type] || styleMap.INFO}`}>
      {iconMap[type] || iconMap.INFO}
      <div>
        <p className="font-bold text-sm">Thông báo bản quyền</p>
        <p className="text-sm mt-1 leading-6">{notice.message}</p>
        {notice.status && (
          <p className="mt-2 text-[11px] font-black uppercase tracking-wider opacity-70">
            Trạng thái: {notice.status}
          </p>
        )}
      </div>
    </div>
  );
};

const DeviceIdBox = ({ compact = false }: { compact?: boolean }) => {
  const deviceId = getDeviceId();

  const handleCopyDeviceId = async () => {
    if (!deviceId || deviceId === 'Thiết bị chưa tạo mã') return;

    try {
      await navigator.clipboard.writeText(deviceId);
      alert(`Đã copy mã thiết bị: ${deviceId}`);
    } catch {
      alert('Không thể copy mã thiết bị.');
    }
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-slate-50 ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
            Mã thiết bị hiện tại
          </p>
          <p className="font-mono text-xs sm:text-sm font-black text-slate-700 mt-1 truncate">
            {deviceId}
          </p>
        </div>

        <button
          onClick={handleCopyDeviceId}
          className="shrink-0 p-2 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-colors"
          title="Copy mã thiết bị"
        >
          <Copy className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const FieldLabel = ({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) => (
  <label className="block text-sm font-bold text-slate-700 mb-1.5">
    {children} {required && <span className="text-rose-500">*</span>}
  </label>
);

const TextInput = ({
  value,
  onChange,
  placeholder,
  className = '',
  mono = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  mono?: boolean;
}) => (
  <input
    type="text"
    value={value}
    onChange={e => onChange(e.target.value)}
    className={`w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-400 outline-none transition-all ${
      mono ? 'font-mono font-bold tracking-wider' : ''
    } ${className}`}
    placeholder={placeholder}
  />
);

export const LicenseModal = ({
  isOpen,
  onClose,
  authStatus,
  orgInfo,
  pendingAuth,
  orgFormValues,
  setOrgFormValues,
  confirmRemove,
  setConfirmRemove,
  handleRemoveLicense,
  handleCancelRegistration,
  handleActivate,
  handleRegisterRequest,
  handleRestoreLicense,

  // Hai prop này đã có trong useLicenseAuth.ts bản mới.
  // Nếu MainApp chưa truyền vào thì vẫn chạy bình thường.
  isCheckingLicense = false,
  licenseNotice = null,
}: any) => {
  const [viewMode, setViewMode] = useState<ViewMode>('SELECT');
  const [schoolIdInput, setSchoolIdInput] = useState('');
  const [userName, setUserName] = useState('');
  const [userRole, setUserRole] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [phone, setPhone] = useState('');
  const [localError, setLocalError] = useState('');
  const licenseExpiresAt = orgInfo?.expiresAt || orgInfo?.expires_at || null;
  const licenseRemainingDays = getLicenseRemainingDays(licenseExpiresAt);
  const isLicenseExpiringSoon = licenseRemainingDays !== null && licenseRemainingDays > 0 && licenseRemainingDays <= 5;
  const isLicenseExpired =
    licenseRemainingDays !== null &&
    licenseRemainingDays <= 0;

  const schoolModelAnalysis =
    analyzeSchoolModel(
      orgFormValues?.orgName || '',
      orgFormValues?.governingBody || ''
    );

  useEffect(() => {
    if (isOpen && authStatus === 'UNREGISTERED') {
      setViewMode('SELECT');
      setLocalError('');
    }
  }, [isOpen, authStatus]);

  useEffect(() => {
    if (isOpen && pendingAuth) {
      setSchoolIdInput(pendingAuth.schoolId || pendingAuth.requestedSchoolId || '');
      setUserName(pendingAuth.userName || '');
      setUserRole(pendingAuth.userRole || '');
      setDeviceName(pendingAuth.deviceName || '');
      setPhone(pendingAuth.phone || '');
    }
  }, [isOpen, pendingAuth]);

  if (!isOpen) return null;

  const resetLocalError = () => setLocalError('');

  const goSelect = () => {
    resetLocalError();
    setViewMode('SELECT');
  };

  const goExisting = () => {
    resetLocalError();
    setViewMode('EXISTING');
  };

  const goNew = () => {
    resetLocalError();
    setViewMode('NEW');
  };

  const goRestore = () => {
  resetLocalError();
  setViewMode('RESTORE');
};

  const onSubmitExisting = async () => {
    const schoolId = normalizeSchoolIdInput(schoolIdInput);

    if (!schoolId) {
      setLocalError('Vui lòng nhập Mã định danh trường.');
      return;
    }

    if (!userName.trim()) {
      setLocalError('Vui lòng nhập Họ tên người sử dụng.');
      return;
    }

    if (!deviceName.trim()) {
      setLocalError('Vui lòng nhập Tên máy / ghi chú thiết bị.');
      return;
    }

    resetLocalError();

    await handleRegisterRequest({
      requestType: 'EXISTING_SCHOOL',
      schoolId,
      userName: userName.trim(),
      userRole: userRole.trim(),
      deviceName: deviceName.trim(),
      phone: phone.trim(),
    });
  };
const onSubmitRestore = async () => {
  const schoolId = normalizeSchoolIdInput(schoolIdInput);

  if (!schoolId) {
    setLocalError('Vui lòng nhập Mã đơn vị / School ID đã đăng ký bản quyền.');
    return;
  }

  if (!phone.trim()) {
    setLocalError('Vui lòng nhập Số điện thoại/Zalo đã dùng để đăng ký bản quyền.');
    return;
  }

  resetLocalError();

  await handleRestoreLicense({
    schoolId,
    phoneOrZalo: phone.trim(),
    deviceName: deviceName.trim(),
  });
};

  const onSubmitNewSchool = async () => {
    const requestedSchoolId = normalizeSchoolIdInput(orgFormValues.schoolId || '');

    if (!orgFormValues.orgName?.trim()) {
      setLocalError('Vui lòng nhập Tên đơn vị / trường học.');
      return;
    }

    if (!requestedSchoolId) {
      setLocalError('Vui lòng nhập Mã định danh mong muốn, ví dụ: THCS_CVA.');
      return;
    }

    const partyValidation =
      validateLicensePartyProfile(orgFormValues);

    if (!partyValidation.valid) {
      setLocalError(partyValidation.message);
      return;
    }

    if (!userName.trim()) {
      setLocalError('Vui lòng nhập Họ tên người đại diện hoặc người sử dụng.');
      return;
    }
    if (!phone.trim()) {
  setLocalError('Vui lòng nhập Số điện thoại/Zalo để đăng ký dùng thử hoặc bản quyền.');
  return;
}

    if (!deviceName.trim()) {
      setLocalError('Vui lòng nhập Tên máy / ghi chú thiết bị.');
      return;
    }

    resetLocalError();

    await handleRegisterRequest({
      requestType: 'NEW_SCHOOL',
      requestedSchoolId,
      schoolId: requestedSchoolId,
      userName: userName.trim(),
      userRole: userRole.trim(),
      deviceName: deviceName.trim(),
      phone: phone.trim(),
    });
  };

  const requestTitle =
    pendingAuth?.requestType === 'NEW_SCHOOL'
      ? 'Đăng ký đơn vị mới'
      : 'Cấp phép thiết bị mới';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm" onClick={onClose}></div>

      <div className="bg-white w-full max-w-3xl rounded-[2rem] shadow-[0_24px_80px_rgba(15,23,42,0.35)] relative z-10 overflow-hidden flex flex-col max-h-[92vh] animate-fadeIn border border-white/60">
        <div className="relative bg-gradient-to-r from-violet-700 via-indigo-700 to-blue-700 p-6 flex items-center justify-between shrink-0 overflow-hidden">
          <div className="absolute -top-10 -left-10 w-44 h-44 bg-white/20 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-10 right-10 w-44 h-44 bg-cyan-300/20 rounded-full blur-3xl"></div>

          <div className="relative flex items-center gap-3">
            <div className="bg-white/15 border border-white/20 p-3 rounded-2xl shadow-lg">
              <ShieldCheck className="w-7 h-7 text-white" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Quản lý Bản quyền
              </h2>
              <p className="text-xs sm:text-sm text-indigo-100 font-semibold mt-0.5">
                docFormat Pro • License Device Center
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="relative p-2.5 text-white/75 hover:text-white hover:bg-white/15 rounded-2xl transition-colors"
            title="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto bg-gradient-to-b from-slate-50 to-white">
          <div className="mb-5">
            <NoticeBox notice={licenseNotice} />
          </div>

          {authStatus === 'REGISTERED' && (
            <div className="space-y-6">
              <div className="bg-emerald-50 border border-emerald-200 p-6 rounded-3xl flex flex-col items-center text-center shadow-sm">
                <div className="w-20 h-20 rounded-3xl bg-white border border-emerald-100 shadow-sm flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-11 h-11 text-emerald-500" />
                </div>

                <h3 className="text-xl font-black text-emerald-800">
                  Thiết bị đã được cấp phép
                </h3>

                <p className="text-emerald-700 text-sm mt-2 max-w-md leading-6">
                  Thiết bị này đang hoạt động hợp lệ trong hệ thống bản quyền của đơn vị.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <DeviceIdBox />

                <div className="bg-white p-5 rounded-3xl border border-slate-200 space-y-3 shadow-sm">
                  <div className="flex justify-between items-center gap-4 pb-3 border-b border-slate-100">
                    <span className="text-slate-500 text-sm font-medium">Đơn vị:</span>
                    <span className="font-black text-slate-800 text-right">
                      {orgInfo?.orgName || '—'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center gap-4 pb-3 border-b border-slate-100">
                    <span className="text-slate-500 text-sm font-medium">Mã định danh:</span>
                    <span className="font-mono font-black text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-100">
                      {orgInfo?.schoolId || '—'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center gap-4">
                    <span className="text-slate-500 text-sm font-medium">Trạng thái:</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-black bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" /> ACTIVE
                    </span>
                  </div>
                  <div className="flex justify-between items-start gap-4 pt-3 border-t border-slate-100">
  <span className="text-slate-500 text-sm font-medium">Thời hạn bản quyền:</span>
  <div className="text-right">
    <p className="font-black text-slate-800">
      {formatDateOnly(licenseExpiresAt)}
    </p>

    {licenseRemainingDays === null ? (
      <p className="text-xs font-bold text-slate-400 mt-1">Chưa có dữ liệu thời hạn</p>
    ) : isLicenseExpired ? (
      <p className="text-xs font-black text-rose-600 mt-1">
        Bản quyền đã hết hạn
      </p>
    ) : isLicenseExpiringSoon ? (
      <p className="text-xs font-black text-amber-600 mt-1">
        Còn {licenseRemainingDays} ngày - vui lòng gia hạn
      </p>
    ) : (
      <p className="text-xs font-black text-emerald-600 mt-1">
        Còn hiệu lực {licenseRemainingDays} ngày
      </p>
    )}
  </div>
</div>
                </div>
              </div>

              {!confirmRemove ? (
                <button
                  onClick={() => setConfirmRemove(true)}
                  className="w-full py-3.5 flex items-center justify-center gap-2 text-rose-600 font-black bg-rose-50 hover:bg-rose-100 border border-rose-100 rounded-2xl transition-colors"
                >
                  <Trash2 className="w-5 h-5" /> Thu hồi bản quyền thiết bị này
                </button>
              ) : (
                <div className="bg-rose-50 p-5 rounded-2xl border border-rose-200 space-y-4 animate-fadeIn">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-rose-800 text-base font-black">
                        Xác nhận thu hồi thiết bị
                      </p>
                      <p className="text-rose-700 text-sm mt-1 leading-6">
                        Sau khi thu hồi, thiết bị này sẽ bị khóa trở lại và cần Admin cấp phép nếu muốn sử dụng lại.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => setConfirmRemove(false)}
                      className="flex-1 py-2.5 bg-white text-slate-600 rounded-xl font-bold border border-slate-200 hover:bg-slate-50"
                    >
                      Hủy
                    </button>

                    <button
                      onClick={handleRemoveLicense}
                      className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black shadow-md"
                    >
                      Đồng ý Thu hồi
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {authStatus === 'PENDING' && (
            <div className="space-y-6">
              <div className="bg-amber-50 border border-amber-200 p-6 rounded-3xl text-center shadow-sm">
                <div className="w-20 h-20 bg-white rounded-3xl border border-amber-100 flex items-center justify-center mx-auto mb-4 shadow-sm">
                  <Clock className="w-11 h-11 text-amber-500 animate-pulse" />
                </div>

                <h3 className="text-xl font-black text-slate-800">
                  Yêu cầu đang chờ Admin duyệt
                </h3>

                <p className="text-slate-600 mt-2 text-sm max-w-md mx-auto leading-6">
                  Yêu cầu <span className="font-bold text-amber-700">{requestTitle}</span> đã được gửi lên hệ thống.
                  Sau khi Admin duyệt, bạn hãy bấm kiểm tra trạng thái để mở khóa ứng dụng.
                </p>
              </div>

              <DeviceIdBox />

              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex justify-between items-center gap-4 pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm font-medium">Đơn vị / Mã trường:</span>
                  <span className="font-black text-slate-800 text-right">
                    {pendingAuth?.orgName || pendingAuth?.schoolId || pendingAuth?.requestedSchoolId || '—'}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-4 pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm font-medium">Tên thiết bị:</span>
                  <span className="font-bold text-slate-700 text-right">
                    {pendingAuth?.deviceName || '—'}
                  </span>
                </div>

                <div className="flex justify-between items-center gap-4">
                  <span className="text-slate-500 text-sm font-medium">Người dùng:</span>
                  <span className="font-bold text-slate-700 text-right">
                    {pendingAuth?.userName || '—'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <button
                  onClick={handleActivate}
                  disabled={isCheckingLicense}
                  className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black shadow-md inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
                >
                  {isCheckingLicense ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  {isCheckingLicense ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái cấp phép'}
                </button>

                <button
                  onClick={handleCancelRegistration}
                  disabled={isCheckingLicense}
                  className="px-5 py-3 bg-white border border-rose-200 text-rose-500 hover:bg-rose-50 rounded-2xl font-black disabled:opacity-60"
                >
                  Hủy yêu cầu đăng ký
                </button>
              </div>
            </div>
          )}

          {authStatus === 'UNREGISTERED' && viewMode === 'SELECT' && (
            <div className="space-y-5 py-2 animate-fadeIn">
              <div className="text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-black uppercase tracking-wider mb-4">
                  <Sparkles className="w-4 h-4" />
{licenseNotice?.status === 'EXPIRED'
  ? 'Gia hạn bản quyền'
  : 'Chọn hình thức đăng ký'}
                </div>

                <h3 className={`text-xl font-black ${licenseNotice?.status === 'EXPIRED' ? 'text-rose-700' : 'text-slate-800'}`}>
  {licenseNotice?.status === 'EXPIRED'
    ? 'Bản quyền của bạn đã hết hạn sử dụng chính thức'
    : 'Thiết bị này chưa được cấp quyền sử dụng'}
</h3>

<p className="text-slate-500 text-sm mt-2 max-w-lg mx-auto leading-6">
  {licenseNotice?.status === 'EXPIRED'
    ? 'Muốn sử dụng tiếp, vui lòng chọn “Gia hạn bản quyền”.'
    : 'Vui lòng chọn đúng trường hợp bên dưới để gửi yêu cầu bản quyền cho thiết bị hiện tại.'}
</p>
              </div>

              <DeviceIdBox compact />
              <button
              onClick={goRestore}
              className="w-full group text-left bg-white border-2 border-emerald-200 hover:border-emerald-500 p-5 rounded-3xl flex items-center gap-4 transition-all hover:shadow-lg"
>
              <div className="bg-emerald-50 group-hover:bg-emerald-100 p-4 rounded-2xl transition-colors">
              <RefreshCw className="w-8 h-8 text-emerald-500 group-hover:text-emerald-600" />
              </div>

              <div className="flex-1">
              <h4 className="text-lg font-black text-slate-800 group-hover:text-emerald-700">
              Đã có bản quyền? Khôi phục kích hoạt
              </h4>
              <p className="text-sm text-slate-500 mt-1 leading-6">
              Dành cho trường hợp đã được cấp bản quyền nhưng bị mất dữ liệu trình duyệt.
    </p>
  </div>
</button>

              <button
                onClick={goExisting}
                className="w-full group text-left bg-white border-2 border-slate-200 hover:border-indigo-500 p-5 rounded-3xl flex items-center gap-5 transition-all duration-300 hover:shadow-lg hover:shadow-indigo-100"
              >
                <div className="bg-slate-50 group-hover:bg-indigo-50 p-4 rounded-2xl transition-colors">
                  <MonitorSmartphone className="w-8 h-8 text-slate-400 group-hover:text-indigo-600" />
                </div>

                <div className="flex-1">
                  <h4 className="text-lg font-black text-slate-800 group-hover:text-indigo-700">
                    Trường đã đăng ký và đã có mã định danh
                  </h4>
                  <p className="text-sm text-slate-500 mt-1 leading-6">
                    Dành cho máy tính mới thuộc trường đã có mã, ví dụ: THCS_CVA.
                  </p>
                </div>
              </button>

              <button
                onClick={goNew}
                className="w-full group text-left bg-white border-2 border-slate-200 hover:border-violet-500 p-5 rounded-3xl flex items-center gap-5 transition-all duration-300 hover:shadow-lg hover:shadow-violet-100"
              >
                <div className="bg-slate-50 group-hover:bg-violet-50 p-4 rounded-2xl transition-colors">
                  <Building2 className="w-8 h-8 text-slate-400 group-hover:text-violet-600" />
                </div>

                <div className="flex-1">
                  <h4 className="text-lg font-black text-slate-800 group-hover:text-violet-700">
                    Trường đăng ký bản quyền lần đầu
                  </h4>
                  <p className="text-sm text-slate-500 mt-1 leading-6">
                    Dành cho đơn vị chưa từng được cấp mã định danh trên hệ thống.
                  </p>
                </div>
              </button>
            </div>
          )}

          {authStatus === 'UNREGISTERED' && viewMode !== 'SELECT' && localError && (
            <div className="mb-4 p-3 bg-rose-50 text-rose-600 text-sm font-bold rounded-xl flex items-center gap-2 border border-rose-100">
              <AlertCircle className="w-4 h-4" /> {localError}
            </div>
          )}
          {authStatus === 'UNREGISTERED' && viewMode === 'RESTORE' && (
  <div className="space-y-5 animate-fadeIn">
    <button
      onClick={goSelect}
      className="flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-slate-800 mb-2"
    >
      <ArrowLeft className="w-4 h-4" /> Quay lại lựa chọn
    </button>

    <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl flex gap-3 text-emerald-800 text-sm">
      <RefreshCw className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
      <p className="leading-6">
        Dành cho trường hợp đơn vị đã được cấp bản quyền nhưng trình duyệt bị xoá dữ liệu. 
        Hệ thống sẽ kiểm tra theo <strong>Mã đơn vị</strong> và <strong>Số điện thoại/Zalo đã đăng ký</strong>.
      </p>
    </div>

    <DeviceIdBox compact />

    <div className="space-y-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
      <div>
        <FieldLabel required>Mã đơn vị / School ID đã đăng ký</FieldLabel>
        <TextInput
          value={schoolIdInput}
          onChange={(value) => setSchoolIdInput(normalizeSchoolIdInput(value))}
          placeholder="VD: THCS_CVA"
          mono
          className="text-lg"
        />
      </div>

      <div>
        <FieldLabel required>Số điện thoại/Zalo đã dùng để đăng ký</FieldLabel>
        <TextInput
          value={phone}
          onChange={setPhone}
          placeholder="VD: 090xxxxxxx"
          className="text-lg"
        />
      </div>

      <div>
        <FieldLabel>Tên máy / ghi chú thiết bị</FieldLabel>
        <TextInput
          value={deviceName}
          onChange={setDeviceName}
          placeholder="VD: Máy văn thư, máy Hiệu trưởng..."
          className="text-lg"
        />
      </div>

      {localError && (
        <div className="p-3 bg-rose-50 text-rose-600 text-sm font-bold rounded-xl flex items-center gap-2 border border-rose-100">
          <AlertCircle className="w-4 h-4" /> {localError}
        </div>
      )}

      <button
        onClick={onSubmitRestore}
        disabled={isCheckingLicense}
        className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black py-4 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2"
      >
        <RefreshCw className="w-5 h-5" />
        {isCheckingLicense ? 'Đang khôi phục...' : 'Khôi phục kích hoạt bản quyền'}
      </button>
    </div>
  </div>
)}

          {authStatus === 'UNREGISTERED' && viewMode === 'EXISTING' && (
            <div className="space-y-5 animate-fadeIn">
              <button
                onClick={goSelect}
                className="flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-slate-800 mb-2"
              >
                <ArrowLeft className="w-4 h-4" /> Quay lại lựa chọn
              </button>

              <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl flex gap-3 text-indigo-800 text-sm">
                <KeyRound className="w-5 h-5 shrink-0 text-indigo-600 mt-0.5" />
                <p className="leading-6">
                  Nhập mã định danh trường đã được cấp. Admin sẽ duyệt thiết bị này trong giới hạn tối đa{' '}
                  <strong>15 máy/đơn vị</strong>.
                </p>
              </div>

              <DeviceIdBox compact />
              
              <div className="space-y-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
                <div>
                  <FieldLabel required>Mã định danh trường</FieldLabel>
                  <TextInput
                    value={schoolIdInput}
                    onChange={value => setSchoolIdInput(normalizeSchoolIdInput(value))}
                    placeholder="VD: THCS_CVA"
                    mono
                    className="text-lg"
                  />
                </div>

                <div>
                  <FieldLabel required>Họ tên người sử dụng</FieldLabel>
                  <div className="relative">
                    <UserRound className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                    <TextInput
                      value={userName}
                      onChange={setUserName}
                      placeholder="VD: Nguyễn Văn A"
                      className="pl-10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel>Chức vụ / bộ phận</FieldLabel>
                    <TextInput
                      value={userRole}
                      onChange={setUserRole}
                      placeholder="VD: Giáo viên, Văn phòng"
                    />
                  </div>

                  <div>
                    <FieldLabel required>Số điện thoại / Zalo</FieldLabel>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                      <TextInput
                        value={phone}
                        onChange={setPhone}
                        placeholder="VD: 0912 345 678 hoặc Zalo"
                        className="pl-10"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <FieldLabel required>Tên máy / ghi chú thiết bị</FieldLabel>
                  <div className="relative">
                    <Laptop className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                    <TextInput
                      value={deviceName}
                      onChange={setDeviceName}
                      placeholder="VD: Máy văn phòng, máy hiệu trưởng, laptop cá nhân..."
                      className="pl-10"
                    />
                  </div>
                </div>

                <button
                  onClick={onSubmitExisting}
                  className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-black shadow-lg transition-all mt-2"
                >
                  Gửi yêu cầu cấp phép thiết bị
                </button>
              </div>
            </div>
          )}

          {authStatus === 'UNREGISTERED' && viewMode === 'NEW' && (
            <div className="space-y-5 animate-fadeIn">
              <button
                onClick={goSelect}
                className="flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-slate-800 mb-4"
              >
                <ArrowLeft className="w-4 h-4" /> Quay lại lựa chọn
              </button>

              <DeviceIdBox compact />

              <div className="space-y-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
                <div>
                  <FieldLabel required>Tên đơn vị / Trường học</FieldLabel>
                  <TextInput
                    value={orgFormValues.orgName || ''}
                    onChange={value => setOrgFormValues({ ...orgFormValues, orgName: value })}
                    placeholder="VD: Trường THCS Chu Văn An"
                  />
                </div>

                <div>
                  <FieldLabel required>Mã định danh mong muốn</FieldLabel>
                  <TextInput
                    value={orgFormValues.schoolId || ''}
                    onChange={value =>
                      setOrgFormValues({
                        ...orgFormValues,
                        schoolId: normalizeSchoolIdInput(value),
                      })
                    }
                    placeholder="VD: THCS_CVA"
                    mono
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <FieldLabel>Cơ quan chủ quản</FieldLabel>
                    <TextInput
                      value={orgFormValues.governingBody || ''}
                      onChange={value =>
                        setOrgFormValues({
                          ...orgFormValues,
                          governingBody: value,
                        })
                      }
                      placeholder="VD: UBND xã Ea Kar"
                    />
                  </div>

                  <div>
                    <FieldLabel>Địa phương</FieldLabel>
                    <TextInput
                      value={orgFormValues.location || ''}
                      onChange={value => setOrgFormValues({ ...orgFormValues, location: value })}
                      placeholder="VD: Ea Kar"
                    />
                  </div>
                </div>
                                </div>

                {orgFormValues.orgName?.trim() && (
                  <div
                    className={`rounded-2xl border p-4 ${
                      schoolModelAnalysis.warning
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-sky-50 border-sky-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Info
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          schoolModelAnalysis.warning
                            ? 'text-amber-600'
                            : 'text-sky-600'
                        }`}
                      />

                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-800">
                          Nhận diện mô hình trường học
                        </p>

                        <p className="text-sm text-slate-700 mt-1 leading-6">
                          Mô hình:{' '}
                          <strong>
                            {schoolModelAnalysis.model.label}
                          </strong>
                        </p>

                        <p className="text-sm text-slate-700 leading-6">
                          Cấp quản lý dự kiến:{' '}
                          <strong>
                            {
                              schoolModelAnalysis.model
                                .expectedManagementLabel
                            }
                          </strong>
                        </p>

                        {schoolModelAnalysis.warning && (
                          <p className="text-sm font-bold text-amber-800 mt-2 leading-6">
                            {schoolModelAnalysis.warning}
                          </p>
                        )}

                        <p className="text-xs text-slate-500 mt-2 leading-5">
                          Thông tin này chỉ dùng để kiểm tra và cảnh báo;
                          hệ thống không tự động thay đổi ô Cơ quan chủ quản.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div>

                <div>
                  <FieldLabel>Danh sách tổ/bộ phận</FieldLabel>
                  <TextInput
                    value={orgFormValues.departments || ''}
                    onChange={value =>
                      setOrgFormValues({
                        ...orgFormValues,
                        departments: value,
                      })
                    }
                    placeholder="VD: Tổ Toán - Tin học, Tổ Văn phòng"
                  />
                </div>
                <div className="space-y-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
                  <div>
                    <FieldLabel>Tổ chức Đảng tại trường</FieldLabel>
                    <select
                      value={orgFormValues.partyOrganizationKind || ''}
                      onChange={event => {
                        const partyOrganizationKind =
                          event.target.value as
                            | ''
                            | 'PARTY_CELL'
                            | 'SCHOOL_PARTY_COMMITTEE';

                        setOrgFormValues((previous: typeof orgFormValues) =>
                          transitionLicensePartyKind(previous, partyOrganizationKind)
                        );
                        resetLocalError();
                      }}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                    >
                      <option value="">Không khai báo</option>
                      <option value="PARTY_CELL">
                        Chi bộ trường
                      </option>
                      <option value="SCHOOL_PARTY_COMMITTEE">
                        Đảng bộ cơ sở (Đảng ủy trường)
                      </option>
                    </select>
                  </div>

                  {orgFormValues.partyOrganizationKind && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <FieldLabel required>Đảng bộ cấp trên trực tiếp</FieldLabel>
                        <TextInput
                          value={orgFormValues.partyUpper || ''}
                          onChange={value =>
                            setOrgFormValues({
                              ...orgFormValues,
                              partyUpper: value,
                            })
                          }
                          placeholder="VD: ĐẢNG BỘ XÃ EA KAR"
                        />
                      </div>

                      <div>
                        <FieldLabel required>
                          {orgFormValues.partyOrganizationKind ===
                          'SCHOOL_PARTY_COMMITTEE'
                            ? 'Tên Đảng bộ/Đảng ủy trường'
                            : 'Tên Chi bộ trường'}
                        </FieldLabel>
                        <TextInput
                          value={
                            orgFormValues.partyOrganizationName ||
                            orgFormValues.partyCell ||
                            ''
                          }
                          onChange={value =>
                            setOrgFormValues({
                              ...orgFormValues,
                              partyOrganizationName: value,
                              partyCell: value,
                            })
                          }
                          placeholder={
                            orgFormValues.partyOrganizationKind ===
                            'SCHOOL_PARTY_COMMITTEE'
                              ? 'VD: ĐẢNG ỦY TRƯỜNG TIỂU HỌC VÀ THCS ...'
                              : 'VD: CHI BỘ TRƯỜNG THCS ...'
                          }
                        />
                      </div>
                    </div>
                  )}

                  {orgFormValues.partyOrganizationKind ===
                    'SCHOOL_PARTY_COMMITTEE' && (
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <FieldLabel required>
                          Các chi bộ trực thuộc
                        </FieldLabel>
                        <span className="text-xs font-black text-indigo-700 bg-white border border-indigo-200 rounded-full px-3 py-1">
                          Số chi bộ:{' '}
                          {
                            parseSubPartyCellsText(
                              orgFormValues.subPartyCells || ''
                            ).length
                          }
                        </span>
                      </div>

                      <textarea
                        value={orgFormValues.subPartyCells || ''}
                        onChange={event =>
                          setOrgFormValues({
                            ...orgFormValues,
                            subPartyCells: event.target.value,
                          })
                        }
                        rows={4}
                        placeholder={'Mỗi dòng nhập 01 chi bộ\nVD:\nChi bộ Khối Tiểu học 1\nChi bộ Khối Tiểu học 2\nChi bộ THCS'}
                        className="w-full resize-y rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                      />

                      <p className="mt-2 text-xs text-slate-500">
                        Số lượng chi bộ được hệ thống tự đếm từ danh sách,
                        không nhập thủ công.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <p className="text-sm font-black text-slate-700 mb-3">
                    Thông tin thiết bị đầu tiên
                  </p>

                  <div className="space-y-4">
                    <div>
                      <FieldLabel required>Họ tên người đại diện / người sử dụng</FieldLabel>
                      <TextInput
                        value={userName}
                        onChange={setUserName}
                        placeholder="VD: Lại Cao Đằng"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <FieldLabel>Chức vụ / bộ phận</FieldLabel>
                        <TextInput
                          value={userRole}
                          onChange={setUserRole}
                          placeholder="VD: Quản trị, Văn phòng"
                        />
                      </div>

                      <div>
                        <FieldLabel required>Số điện thoại / Zalo</FieldLabel>
                        <TextInput
                          value={phone}
                          onChange={setPhone}
                          placeholder="VD: 0912 345 678 hoặc Zalo"
                        />
                      </div>
                    </div>

                    <div>
                      <FieldLabel required>Tên máy / ghi chú thiết bị</FieldLabel>
                      <TextInput
                        value={deviceName}
                        onChange={setDeviceName}
                        placeholder="VD: Máy quản trị đầu tiên"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={onSubmitNewSchool}
                  className="w-full py-3.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white rounded-2xl font-black shadow-lg shadow-indigo-200 transition-all mt-4"
                >
                  Gửi yêu cầu đăng ký đơn vị
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};