// File: src/MainApp.tsx
// CẬP NHẬT GIAI ĐOẠN PDF-2:
// - Thay alert() lỗi PDF bằng PDFHelperErrorModal đẹp
// - Thêm HelperStatusBadge ở góc trên phải để user biết trạng thái Helper
// - Phân loại lỗi thông minh để hiển thị đúng modal
//
// CẬP NHẬT TRIAL:
// - Người dùng đã REGISTERED: dùng chính thức, không qua trial, không trừ lượt.
// - Người dùng chưa REGISTERED: dùng thử full chức năng 5 lần.
// - Mỗi lần chuẩn hóa DOCX thành công: trừ 1 lượt trial.
// - Hết 5 lượt: khóa và yêu cầu đăng ký bản quyền.

import React, { useState, useEffect } from 'react';
import './homepage.css';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { db } from './services/firebaseConfig';

import { Dropzone } from './components/Dropzone';
import { ProcessingLog } from './components/ProcessingLog';
import { processDocx } from './services/docxService';
import { getAccessStatus } from './services/accessService';
import {
  consumeTrialUse,
  getRemainingTrialUses,
  saveTrialState,
  syncTrialStatusFromMysql,
  TRIAL_LIMIT,
} from './services/trialService';
import { DocumentPreview } from './components/DocumentPreview';
import { UserGuide } from './components/UserGuide';
import { LicenseModal } from './components/LicenseModal';
import { SettingsPanel } from './components/SettingsPanel';
import { Header } from './components/Header';
import { useLicenseAuth } from './components/hooks/useLicenseAuth';
import { useStaffSearch } from './components/hooks/useStaffSearch';
import { ProcessingStatus, ProcessResult, HeaderType } from './types';
import {
  resolveLicensedPartyIssuer,
  createLicensedPartyDocumentOptions,
} from './services/partyOrganizationService';
import { validateRecipientRequirements } from './services/recipientPolicyService';

import { HelperStatusBadge } from './components/HelperStatusBadge';
import { PDFHelperErrorModal, PDFErrorType } from './components/PDFHelperErrorModal';

import {
  FileText,
  Download,
  RefreshCw,
  Sparkles,
  FileCheck,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  CloudUpload,
  Files,
  ShieldCheck,
  AlertTriangle,
  UploadCloud,
  X,
  PhoneCall,
  Copy,
  LockKeyhole,
  Clock,
FileDown,
Columns,
} from 'lucide-react';

/**
 * PDF Helper triển khai cùng ứng dụng Node.js trên hosting.
 * Khi chạy production tại https://docformatpro.com/VB/:
 * - GET  /VB/health
 * - POST /VB/convert-to-pdf
 *
 * Khi chạy development bằng Vite:
 * - Cần cấu hình proxy hoặc dùng Helper local riêng.
 */
const PDF_HELPER_BASE_URL = import.meta.env.PROD
  ? import.meta.env.BASE_URL
  : 'http://localhost:8787/';

const PDF_CONVERTER_URL = `${PDF_HELPER_BASE_URL}convert-to-pdf`;
const PDF_HEALTH_URL = `${PDF_HELPER_BASE_URL}health`;

const HeroSection = () => (
  <section className="df-home-intro">
    <div className="df-home-eyebrow">
      <Sparkles aria-hidden="true" />
      Nền tảng chuẩn hóa văn bản
    </div>

    <h1>
      Chuẩn hóa văn bản hành chính
      <span className="df-home-title-accent">
        nhanh chóng, chính xác và <span className="df-home-title-mark">bảo mật</span>
      </span>
    </h1>

    <p className="df-home-intro-description">
      DocFormat Pro giúp nhà trường chuẩn hóa thể thức, phông chữ, khoảng cách,
      trích yếu, chữ ký và văn bản kèm theo, đồng thời bảo toàn nội dung và
      cấu trúc tài liệu gốc.
    </p>

    <div className="df-home-benefits">
      <div>
        <span className="df-home-icon"><FileCheck aria-hidden="true" /></span>
        <p><strong>Đúng thể thức</strong><span>Theo quy định hiện hành</span></p>
      </div>
      <div>
        <span className="df-home-icon"><Files aria-hidden="true" /></span>
        <p><strong>Bảo toàn nội dung</strong><span>Giữ nguyên ý nghĩa văn bản</span></p>
      </div>
      <div>
        <span className="df-home-icon df-home-icon--safe"><LockKeyhole aria-hidden="true" /></span>
        <p><strong>Xử lý an toàn</strong><span>Dữ liệu được bảo vệ</span></p>
      </div>
    </div>

    <img
      className="df-home-education-art"
      src={`${import.meta.env.BASE_URL}homepage/education.webp`}
      alt=""
      width="960"
      height="300"
    />
  </section>
);

const HomeInformationSections = () => (
  <>
    <ol className="df-home-steps" aria-label="Hướng dẫn sử dụng">
      <li>
        <span className="df-home-step-number" aria-hidden="true">1</span>
        <span className="df-home-icon"><UploadCloud aria-hidden="true" /></span>
        <p><strong>Tải văn bản</strong><span>Tải lên tệp .docx từ máy tính</span></p>
        <ChevronRight className="df-home-step-arrow" aria-hidden="true" />
      </li>
      <li>
        <span className="df-home-step-number" aria-hidden="true">2</span>
        <span className="df-home-icon"><FileText aria-hidden="true" /></span>
        <p><strong>Chọn loại văn bản</strong><span>Thiết lập mẫu và thông tin phù hợp</span></p>
        <ChevronRight className="df-home-step-arrow" aria-hidden="true" />
      </li>
      <li>
        <span className="df-home-step-number" aria-hidden="true">3</span>
        <span className="df-home-icon"><FileCheck aria-hidden="true" /></span>
        <p><strong>Chuẩn hóa và tải kết quả</strong><span>Nhận tệp đã chuẩn hóa theo quy chuẩn</span></p>
      </li>
    </ol>

    <section className="df-home-assurance">
      <h2><ShieldCheck aria-hidden="true" /> Cam kết an toàn</h2>
      <div>
        <CloudUpload aria-hidden="true" />
        <p><strong>Xử lý trực tiếp trên thiết bị</strong><span>Không gửi dữ liệu lên máy chủ</span></p>
      </div>
      <div>
        <LockKeyhole aria-hidden="true" />
        <p><strong>Không lưu nội dung tài liệu</strong><span>Không lưu trữ hoặc chia sẻ dữ liệu</span></p>
      </div>
      <div>
        <FileCheck aria-hidden="true" />
        <p><strong>Bảo toàn bảng biểu và định dạng</strong><span>Giữ nguyên cấu trúc và nội dung gốc</span></p>
      </div>
    </section>
  </>
);

const FooterSection = () => (
  <footer className="df-home-footer">
    <div className="df-home-footer-inner">
      <p className="text-sm font-bold text-slate-600">
        DocFormat <span className="text-blue-700">Pro</span> © 2026
      </p>

      <p className="text-xs font-medium text-slate-500">
        Thiết kế và phát triển bởi Lại Cao Đằng – Đắk Lắk
      </p>

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
        <span>Giới thiệu</span>
        <span>Điều khoản sử dụng</span>
        <span>Chính sách bảo mật</span>
      </div>
    </div>
  </footer>
);

export default function MainApp() {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<ProcessingStatus>(ProcessingStatus.IDLE);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showOrgSettings, setShowOrgSettings] = useState(false);
  const [showRenewToast, setShowRenewToast] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [dictionaryData, setDictionaryData] = useState<any[]>([]);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [showComparison, setShowComparison] = useState(false);

  const [trialRemaining, setTrialRemaining] = useState<number>(() => getRemainingTrialUses());
  
  const [trialNotice, setTrialNotice] = useState<string>('');

  const [pdfErrorModal, setPdfErrorModal] = useState<{
    isOpen: boolean;
    errorType: PDFErrorType;
    errorDetail: string;
  }>({
    isOpen: false,
    errorType: 'unknown',
    errorDetail: '',
  });

  useEffect(() => {
  if (!showComparison) return;

  const previousOverflow = document.body.style.overflow;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setShowComparison(false);
    }
  };

  document.body.style.overflow = 'hidden';
  window.addEventListener('keydown', handleKeyDown);

  return () => {
    document.body.style.overflow = previousOverflow;
    window.removeEventListener('keydown', handleKeyDown);
  };
}, [showComparison]);

  const {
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
    handleActivate: handleActivateLicense,
    handleCancelRegistration,
    handleRemoveLicense,
  } = useLicenseAuth();

  const isLicensed = authStatus === 'REGISTERED';
  const accessStatus = getAccessStatus(isLicensed);
  const effectiveOrgInfo = orgInfo;
  const canUseApp = accessStatus.canUse;
  const isTrialMode = accessStatus.mode === 'trial';
  const isLockedByTrial = accessStatus.mode === 'locked';

  useEffect(() => {
  let cancelled = false;

  const loadTrialStatus = async () => {
    if (isLicensed) {
      setTrialNotice('');
      return;
    }

    try {
      const state = await syncTrialStatusFromMysql();

      if (cancelled) return;

      setTrialRemaining(state.remaining);

      if (state.remaining <= 0) {
        setTrialNotice('Bạn đã dùng hết 5 lượt dùng thử. Vui lòng đăng ký bản quyền chính thức để tiếp tục sử dụng.');
      } else {
        setTrialNotice('');
      }
    } catch (error) {
      console.warn('[TRIAL_SYNC_FAILED]', error);

      if (cancelled) return;

      setTrialRemaining(getRemainingTrialUses());
    }
  };

  loadTrialStatus();

  return () => {
    cancelled = true;
  };
}, [isLicensed, authStatus]);

  const todayStr = new Date().toISOString().split('T')[0];
  const savedSigs = JSON.parse(localStorage.getItem('docFormat_Signatures') || '{}');

  const [options, setOptions] = useState<any>({
    headerType: HeaderType.NONE,
    departmentName: effectiveOrgInfo?.departments?.[0] || 'TỔ CHUYÊN MÔN',
    documentDate: todayStr,
    removeNumbering: true,
    margins: { top: 2, bottom: 2, left: 3, right: 1.5 },
    font: { family: 'Times New Roman', sizeNormal: 14, sizeTable: 13 },
    lineSpacing: 1.0,
    paragraph: { lineSpacing: 1.0, after: 6, indent: 1.27 },
    docTypeKey: '',
    docSymbol: '',
    docSuffix: savedSigs.docSuffix || 'THCSCVA',
    partyOrganizationKind: undefined,
    partySuperiorName: '',
    partyIssuerProfileKey: '',
    partySubCell: '',
    directRecipients: [],
    additionalReceivers: [],
    archiveReceiver: '',
    minutesRecipientMode: 'ARCHIVE_ONLY',
    isCongVan: false,
    congVanSummary: '',
    isMinutes: false,
    isDecision: false,
    signerTitle: savedSigs.signerTitle || '',
    signerName: savedSigs.signerName || '',
    presiderName: savedSigs.presiderName || '',
    secretaryName: savedSigs.secretaryName || '',
    approverTitle: savedSigs.approverTitle || 'HIỆU TRƯỞNG',
    approverName: savedSigs.approverName || '',
  });

  const currentSchoolId = effectiveOrgInfo?.schoolId || 'THCS_CVA';

  const {
    suggestions,
    showDropdown,
    activeField,
    isSearching,
    firebaseError,
    dropdownRef,
    handleNameInput,
    handleSelectStaff,
  } = useStaffSearch(setOptions, currentSchoolId);

  const [tenantIdentities, setTenantIdentities] = useState<any[]>([]);

  useEffect(() => {
    const fetchCloudData = async () => {
      try {
        const docRef = doc(db, 'system_settings', 'general');
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data.tenantIdentities) setTenantIdentities(data.tenantIdentities);
        }

        const dictSnap = await getDocs(collection(db, 'dictionaries'));
        const dictList = dictSnap.docs.map(d => d.data());
        setDictionaryData(dictList);
      } catch (e) {
        console.error('Lỗi truy xuất dữ liệu đám mây:', e);
      }
    };

    fetchCloudData();
  }, []);

  const currentHeaderType = options.headerType;

  useEffect(() => {
    if (tenantIdentities.length > 0 && currentSchoolId) {
      const tenant = tenantIdentities.find((t: any) => t.tenantCode === currentSchoolId);

      if (tenant) {
        if (currentHeaderType === HeaderType.SCHOOL) {
          setOptions((prev: any) => ({ ...prev, docSuffix: tenant.schoolSuffix || '' }));
        }
      }
    }
  }, [currentHeaderType, tenantIdentities, currentSchoolId]);

  const partyIssuer = resolveLicensedPartyIssuer(effectiveOrgInfo, options);
  const isPartySuperiorMissing = options.headerType === HeaderType.PARTY && !partyIssuer.valid;

  const recipientValidation =
    validateRecipientRequirements(options);

  const isUploadDisabled =
    isPartySuperiorMissing ||
    (
      options.isMinutes
        ? !options.presiderName?.trim() || !options.secretaryName?.trim()
        : options.isCongVan
          ? !options.congVanSummary?.trim() || !options.signerTitle?.trim() || !options.signerName?.trim()
          : options.headerType === HeaderType.DEPARTMENT
            ? !options.signerTitle?.trim() ||
              !options.signerName?.trim() ||
              !options.approverTitle?.trim() ||
              !options.approverName?.trim()
            : options.headerType !== HeaderType.NONE &&
              (!options.signerTitle?.trim() || !options.signerName?.trim())
    );

  const handleFileSelect = (selectedFile: File) => {
  setFile(selectedFile);
  setResult(null);
  setStatus(ProcessingStatus.IDLE);
  setShowComparison(false);
};

  const handleProcess = async () => {
    if (!file) return;
    if (options.headerType === HeaderType.PARTY && !resolveLicensedPartyIssuer(effectiveOrgInfo, options).valid) {
      setShowSettings(true);
      return;
    }

    const latestRecipientValidation =
      validateRecipientRequirements(options);

    if (!latestRecipientValidation.valid) {
      setShowSettings(true);
      return;
    }

    const latestAccess = getAccessStatus(authStatus === 'REGISTERED');

    if (!latestAccess.canUse) {
      setTrialNotice(
        latestAccess.message ||
          'Bạn đã hết lượt dùng thử. Vui lòng đăng ký bản quyền chính thức để tiếp tục sử dụng docFormat Pro.'
      );
      setShowOrgSettings(true);
      return;
    }

    const signatureData = {
      signerTitle: options.signerTitle,
      signerName: options.signerName,
      presiderName: options.presiderName,
      secretaryName: options.secretaryName,
      approverTitle: options.approverTitle,
      approverName: options.approverName,
      docSuffix: options.headerType === HeaderType.PARTY ? (savedSigs.docSuffix || '') : options.docSuffix,
    };

    localStorage.setItem('docFormat_Signatures', JSON.stringify(signatureData));
setStatus(ProcessingStatus.PROCESSING);
setShowComparison(false);
setTrialNotice('');

    const finalOptions = {
      ...options,
      ...(options.headerType === HeaderType.PARTY
        ? createLicensedPartyDocumentOptions(effectiveOrgInfo, options)
        : { orgInfo: effectiveOrgInfo ? { ...effectiveOrgInfo, departmentName: options.departmentName } : undefined }),
      keepOriginalReceivers: false,
    };

    const res = await processDocx(file, finalOptions, dictionaryData);

    setResult(res);
setStatus(res.success ? ProcessingStatus.SUCCESS : ProcessingStatus.ERROR);

if (res.success) {
  setShowComparison(true);
}

    if (
      res.success &&
      latestAccess.mode === 'trial'
    ) {
      const trialResult = await consumeTrialUse();

const nextRemaining = Math.max(0, trialResult.remaining);
const nextTrialState: typeof trialResult.state = {
  ...trialResult.state,
  used: TRIAL_LIMIT - nextRemaining,
  remaining: nextRemaining,
  status: nextRemaining > 0 ? 'ACTIVE' : 'EXHAUSTED',
  lastUsedAt: new Date().toISOString(),
};

saveTrialState(nextTrialState);
setTrialRemaining(nextRemaining);

      if (!trialResult.ok || trialResult.remaining <= 0) {
        setTrialNotice(
  `Bạn đã dùng hết ${TRIAL_LIMIT} lượt dùng thử. Vui lòng đăng ký bản quyền chính thức để tiếp tục sử dụng docFormat Pro.`
);
      } else {
        setTrialNotice('');
      }
    }
  };

  const handleDownload = () => {
    if (result?.blob && result.fileName) {
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');

      a.href = url;
      a.download = result.fileName;

      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      URL.revokeObjectURL(url);
    }
  };

  const showPDFErrorModal = (errorType: PDFErrorType, errorDetail: string = '') => {
    setPdfErrorModal({
      isOpen: true,
      errorType,
      errorDetail,
    });
  };

  const closePDFErrorModal = () => {
    setPdfErrorModal({ ...pdfErrorModal, isOpen: false });
  };

  const handleDownloadPDF = async () => {
    if (!result?.blob) {
      showPDFErrorModal('unknown', 'Chưa có tài liệu đã chuẩn hóa để xuất PDF.');
      return;
    }

    if (isExportingPDF) return;

    setIsExportingPDF(true);

    try {
      let healthData: any = null;

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000);

        const healthResponse = await fetch(PDF_HEALTH_URL, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!healthResponse.ok) {
          showPDFErrorModal(
            'helper_not_running',
            `Helper phản hồi với mã lỗi ${healthResponse.status}.`
          );
          return;
        }

        healthData = await healthResponse.json();
      } catch (healthError: any) {
        const errorMsg = String(healthError?.message || healthError);

        if (errorMsg.includes('Mixed Content') || errorMsg.includes('mixed content')) {
          showPDFErrorModal('mixed_content_blocked', errorMsg);
        } else if (errorMsg.includes('aborted') || errorMsg.includes('timeout')) {
          showPDFErrorModal(
            'helper_not_running',
            'Helper không phản hồi trong 5 giây.'
          );
        } else {
          showPDFErrorModal(
            'helper_not_running',
            `Không kết nối được tại ${PDF_HEALTH_URL}.`
          );
        }
        return;
      }

      if (!healthData?.ok) {
        showPDFErrorModal(
          'helper_not_running',
          'Helper phản hồi không đúng định dạng.'
        );
        return;
      }

      const hasLibreOffice = healthData.libreOfficeDetected || healthData.libreOfficeFound;
      if (hasLibreOffice === false) {
        showPDFErrorModal(
          'libreoffice_missing',
          'Helper đang chạy nhưng chưa tìm thấy LibreOffice trên máy.'
        );
        return;
      }

      const formData = new FormData();
      const docxName = result.fileName?.toLowerCase().endsWith('.docx')
        ? result.fileName
        : 'formatted_document.docx';

      formData.append('file', result.blob, docxName);

      const response = await fetch(PDF_CONVERTER_URL, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const rawMessage = await response.text();
        let errorDetail = rawMessage || 'Helper trả về lỗi khi chuyển đổi.';

        if (rawMessage.trim().startsWith('<!DOCTYPE') || rawMessage.includes('<html')) {
          errorDetail = 'Helper trả về phản hồi HTML thay vì PDF. Có thể endpoint sai.';
        }

        showPDFErrorModal('conversion_failed', errorDetail);
        return;
      }

      const pdfBlob = await response.blob();

      if (!pdfBlob || pdfBlob.size === 0) {
        showPDFErrorModal('conversion_failed', 'File PDF trả về bị rỗng.');
        return;
      }

      const pdfUrl = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      const pdfName = docxName.replace(/\.docx$/i, '.pdf');

      a.href = pdfUrl;
      a.download = pdfName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(pdfUrl);
    } catch (error: any) {
      console.error('Lỗi xuất PDF:', error);
      const message = error instanceof Error ? error.message : String(error);
      showPDFErrorModal('unknown', message);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setStatus(ProcessingStatus.IDLE);
    setResult(null);
    setShowSettings(false);
    setShowComparison(false);

    setOptions((prev: any) => {
      const docSymbol = String(prev.docSymbol || '').toUpperCase();
      const docTypeKey = String(prev.docTypeKey || '');

      return {
        ...prev,
        headerType: HeaderType.NONE,
        isCongVan: docSymbol === 'CV',
        isMinutes: docSymbol === 'BB',
        isDecision:
          docTypeKey
            ? docTypeKey === 'PARTY_QUYET_DINH'
            : docSymbol === 'QĐ' || docSymbol === 'QD',
        directRecipients: [],
        directRecipientsText: '',
        additionalReceivers: [],
        additionalReceiversText: '',
        archiveReceiver: '',
        minutesRecipientMode: 'ARCHIVE_ONLY',
      };
    });
  };
  const handleActivate = async () => {
    const isSuccess = await handleActivateLicense(setOptions, options);
    if (isSuccess) setShowOrgSettings(false);
  };

  const closeModal = () => {
    setShowOrgSettings(false);
    setUnlockCode('');
    setConfirmRemove(false);
  };

  const handleBadgeClickWhenOffline = () => {
    showPDFErrorModal('helper_not_running', '');
  };

  const hasSelectedHeaderType =
  options.headerType === HeaderType.SCHOOL ||
  options.headerType === HeaderType.PARTY ||
  options.headerType === HeaderType.DEPARTMENT;
  const hasSelectedDocSymbol = Boolean(options.docSymbol);
  return (
    <div className="df-home selection:bg-blue-100 selection:text-blue-900">
      <Header
        orgInfo={orgInfo}
        authStatus={authStatus}
        setShowOrgSettings={setShowOrgSettings}
        setShowGuide={setShowGuide}
      />

<main className="df-home-main">
          <div className="df-home-workflow">
          <HeroSection />

        {!canUseApp && (
          <div className="df-home-notice flex w-full flex-col items-center justify-center rounded-3xl border border-rose-100 bg-white/90 p-6 text-center shadow-xl shadow-rose-100/50 backdrop-blur-xl">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 ${
                authStatus === 'PENDING' ? 'bg-amber-50' : 'bg-rose-50'
              }`}
            >
              {authStatus === 'PENDING' ? (
                <Clock className="w-8 h-8 text-amber-500" />
              ) : (
                <LockKeyhole className="w-8 h-8 text-rose-500" />
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-800">
  {authStatus === 'PENDING'
    ? 'Hệ Thống Đang Chờ Kích Hoạt'
    : accessStatus.message?.includes('đăng ký dùng thử')
      ? 'Bạn Hãy Đăng Ký Dùng Thử / Bản Quyền'
      : isLockedByTrial
        ? 'Đã Hết Lượt Dùng Thử'
        : 'Hệ Thống Đang Bị Khóa'}
</h3>

<p className="text-slate-500 mt-2 mb-6 max-w-md">
  {authStatus === 'PENDING'
    ? 'Yêu cầu bản quyền của thiết bị này đang chờ Admin duyệt. Sau khi được duyệt, bấm kiểm tra trạng thái trong hộp thoại bản quyền.'
    : accessStatus.message ||
      'Vui lòng đăng ký bản quyền sử dụng để mở khóa toàn bộ sức mạnh của AI Document Engine.'}
</p>

            <button
              onClick={() => setShowOrgSettings(true)}
              className={`px-8 py-3 text-white rounded-full text-sm font-bold shadow-lg transition-all hover:scale-105 ${
                authStatus === 'PENDING'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 shadow-amber-500/20'
                  : 'bg-gradient-to-r from-slate-800 to-slate-900 shadow-slate-900/20'
              }`}
            >
              {authStatus === 'PENDING' ? 'Kiểm tra trạng thái cấp phép' : 'Đăng ký dùng thử / bản quyền'}
            </button>
          </div>
        )}
        {licenseNotice?.status === 'EXPIRED' && (
          <div className="df-home-notice flex w-full flex-col items-center justify-between gap-4 rounded-3xl border border-rose-200 bg-rose-50/90 p-5 shadow-lg shadow-rose-500/10 backdrop-blur-xl sm:flex-row">
    <div className="text-center sm:text-left">
      <h3 className="text-base font-black text-rose-800">
        Bản quyền của bạn đã hết hạn sử dụng chính thức
      </h3>
      <p className="text-sm font-semibold text-rose-700 mt-1">
        Muốn sử dụng tiếp, vui lòng chọn “Gia hạn bản quyền”.
      </p>
    </div>

    <button
  onClick={() => setShowRenewToast(true)}
  className="px-6 py-3 bg-gradient-to-r from-rose-600 to-red-600 text-white rounded-full text-sm font-bold shadow-lg shadow-rose-500/20 hover:scale-105 transition-all"
>
  Gia hạn bản quyền
</button>
  </div>
)}
        {canUseApp && isTrialMode && licenseNotice?.status !== 'EXPIRED' && (
          <div className="df-home-notice flex w-full flex-col items-center justify-between gap-4 rounded-3xl border border-amber-200 bg-amber-50/90 p-5 shadow-lg shadow-amber-100/50 backdrop-blur-xl sm:flex-row">
            <div className="text-center sm:text-left">
              <h3 className="text-base font-black text-amber-800">
                Đang sử dụng bản dùng thử
              </h3>
              <p className="text-sm font-semibold text-amber-700 mt-1">
                Bạn còn {trialRemaining}/{TRIAL_LIMIT} lượt chuẩn hóa tài liệu. Sau khi hết lượt, vui lòng đăng ký bản quyền chính thức.
              </p>
              {trialNotice && (
                <p className="text-xs font-bold text-amber-600 mt-2">
                  {trialNotice}
                </p>
              )}
            </div>

            <button
              onClick={() => setShowOrgSettings(true)}
              className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-full text-sm font-bold shadow-lg shadow-amber-500/20 transition-all hover:scale-105"
            >
              Đăng ký dùng thử / bản quyền
            </button>
          </div>
        )}

        <div
          className={`df-home-upload-card ${
            !canUseApp ? 'opacity-50 pointer-events-none grayscale' : ''
          }`}
        >
  <div className="df-home-card-accent"></div>

  <div className="df-home-upload-inner">
            {!file && (
              <div className="df-home-upload-idle">
                <div className="df-home-upload-heading">
                  <div className="flex items-start gap-3">
                    <div className="df-home-icon">
                      <UploadCloud className="h-5 w-5" />
                    </div>

                    <div>
                      <h2 className="df-home-upload-title">
                        Tải lên văn bản cần chuẩn hóa
                      </h2>

                      <p className="df-home-upload-subtitle">
                        Hỗ trợ tệp Microsoft Word (.docx)
                      </p>
                    </div>
                  </div>

                  <HelperStatusBadge
                    onClickWhenOffline={handleBadgeClickWhenOffline}
                  />
                </div>

<div className="df-home-upload-dropzone">
                  <Dropzone
                    onFileSelect={handleFileSelect}
                    disabled={isUploadDisabled || !canUseApp || !hasSelectedHeaderType || !hasSelectedDocSymbol}
                  />
                </div>
<div className="df-home-upload-privacy">
                  <LockKeyhole className="h-4 w-4" />
                  Dữ liệu được xử lý trực tiếp trên thiết bị
                </div>
              </div>
            )}
            
            {file && status !== ProcessingStatus.SUCCESS && (
              <div className="space-y-8 animate-fadeIn max-w-2xl mx-auto">
                <div className="flex items-center justify-between p-6 bg-white border border-slate-100 rounded-3xl shadow-xl shadow-slate-200/40 relative overflow-hidden group/file">
                  <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-gradient-to-b from-violet-500 to-indigo-500 rounded-l-3xl"></div>

                  <div className="flex items-center gap-5 relative z-10 pl-2">
                    <div className="bg-gradient-to-br from-violet-100 to-indigo-50 p-4 rounded-2xl group-hover/file:scale-110 transition-transform duration-500">
                      <FileText className="w-8 h-8 text-violet-600" />
                    </div>

                    <div>
                      <p className="font-bold text-slate-800 text-lg sm:text-xl line-clamp-1">{file.name}</p>
                      <div className="flex items-center gap-3 mt-1.5">
                        <span className="text-[11px] font-bold text-violet-700 bg-violet-100 px-2.5 py-1 rounded-md uppercase tracking-wider">
                          DOCX
                        </span>
                        <span className="text-[12px] text-slate-500 font-semibold bg-slate-100 px-2.5 py-1 rounded-md">
                          {(file.size / 1024).toFixed(1)} KB
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleReset}
                    className="p-3 rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-500 transition-all duration-300"
                    title="Hủy bỏ file này"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                {status === ProcessingStatus.IDLE && (
                  <div className="space-y-3">
                    {!recipientValidation.valid && (
                      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm font-bold text-amber-900">
                        <div className="flex items-start gap-3">
                          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                          <span>{recipientValidation.message}</span>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={handleProcess}
                      disabled={isUploadDisabled || !hasSelectedHeaderType || !hasSelectedDocSymbol || !recipientValidation.valid}
                      className={`group relative mx-auto flex w-fit max-w-full items-center justify-center gap-3 overflow-hidden whitespace-nowrap rounded-2xl px-8 py-5 text-base font-black text-white shadow-xl transition-all duration-300 sm:px-10 sm:text-lg ${
                        isUploadDisabled || !hasSelectedHeaderType || !hasSelectedDocSymbol || !recipientValidation.valid
                          ? 'cursor-not-allowed bg-slate-400 shadow-slate-300/30 opacity-70'
                          : 'bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 shadow-indigo-500/30 hover:-translate-y-1 hover:from-violet-700 hover:via-indigo-700 hover:to-blue-700 hover:shadow-indigo-500/40'
                      }`}
                    >
                    <div className="absolute inset-0 w-full h-full bg-white/20 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000 skew-x-12"></div>
                    <Sparkles className="w-6 h-6 text-cyan-300 group-hover:animate-spin" />
                    <span className="tracking-wide">
  Thực hiện chuẩn hóa văn bản
</span>
                    </button>
                  </div>
                )}

                {status === ProcessingStatus.PROCESSING && (
                  <button
                    disabled
                    className="w-full py-5 bg-white border border-indigo-100 shadow-inner text-indigo-800 rounded-2xl font-bold text-lg flex items-center justify-center gap-4 cursor-wait relative overflow-hidden"
                  >
                    <div className="absolute inset-0 bg-indigo-50/50"></div>
                    <div className="relative flex items-center gap-4 z-10">
                      <div className="w-6 h-6 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
                      <span className="tracking-wide animate-pulse">Hệ thống đang tái cấu trúc tài liệu...</span>
                    </div>
                  </button>
                )}
              </div>
            )}

            {status === ProcessingStatus.SUCCESS && result && (
              <div className="text-center space-y-10 animate-fadeIn py-4">
                <div className="relative w-28 h-28 mx-auto">
                  <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-20"></div>
                  <div className="relative w-28 h-28 bg-gradient-to-br from-emerald-100 to-white text-emerald-600 rounded-full flex items-center justify-center border-[6px] border-white shadow-xl">
                    <FileCheck className="w-12 h-12 drop-shadow-sm" />
                  </div>
                </div>

                <div className="max-w-md mx-auto">
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-800 mb-3 tracking-tight">
                    Xử lý hoàn tất!
                  </h3>
                  <p className="text-slate-500 font-medium">
                    Tài liệu của bạn đã được thuật toán AI căn chỉnh đạt chuẩn 100% quy định thể thức hành chính.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                  <button
                    onClick={handleDownload}
                    className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white rounded-2xl font-bold text-lg shadow-xl shadow-emerald-500/30 flex items-center justify-center gap-3 transform hover:-translate-y-1 transition-all duration-300"
                  >
                    <Download className="w-6 h-6" /> Tải DOCX
                  </button>

                  <button
                    onClick={() => alert('Chức năng đang xây dựng')}
                    disabled={isExportingPDF}
                    className={`w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white rounded-2xl font-bold text-lg shadow-xl shadow-rose-500/30 flex items-center justify-center gap-3 transform hover:-translate-y-1 transition-all duration-300 ${
                      isExportingPDF ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
                  >
                    {isExportingPDF ? (
                      <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    ) : (
                      <FileDown className="w-6 h-6" />
                    )}
                    {isExportingPDF ? 'Đang chuyển PDF...' : 'Tải PDF'}
                  </button>

                  <button
                    onClick={handleReset}
                    className="w-full sm:w-auto px-8 py-4 bg-white hover:bg-slate-50 text-slate-600 border-2 border-slate-200 hover:border-slate-300 rounded-2xl font-bold text-lg transition-all shadow-sm flex items-center justify-center gap-2 hover:text-slate-800"
                  >
                    <RefreshCw className="w-5 h-5" /> Xử lý file khác
                  </button>
                </div>

                <button
  type="button"
  onClick={() => setShowComparison(true)}
  className="mx-auto flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-extrabold text-indigo-700 transition-colors hover:bg-indigo-100"
>
  <Columns className="h-5 w-5" />
  Mở soi chiếu toàn màn hình
</button>
              </div>
            )}

            {result?.logs && result.logs.length > 0 && (
              <div className="pt-8 border-t border-slate-100">
                <ProcessingLog logs={result.logs} />
              </div>
            )}

            {status === ProcessingStatus.ERROR && (
              <div className="p-6 bg-rose-50/80 text-rose-800 rounded-3xl border border-rose-100 text-center flex flex-col items-center max-w-lg mx-auto shadow-lg shadow-rose-100/50">
                <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mb-3">
                  <AlertTriangle className="w-6 h-6 text-rose-600" />
                </div>

                <p className="font-black text-lg">Đã xảy ra sự cố thuật toán</p>
                <p className="text-sm font-medium opacity-90 mt-2 mb-5">{result?.error}</p>

                <button
                  onClick={handleReset}
                  className="px-6 py-2 bg-white border border-rose-200 rounded-xl text-sm font-bold shadow-sm hover:bg-rose-600 hover:text-white hover:border-rose-600 transition-colors"
                >
                  Thử lại với file khác
                </button>
              </div>
            )}
          </div>
        </div>
        {canUseApp && (
          <div className="df-home-settings">
            <button
              onClick={() => setShowSettings(!showSettings)}
                  className="df-home-settings-button"
              aria-expanded={showSettings}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="whitespace-nowrap">
              Thiết lập thông số văn bản
              </span>
              {showSettings ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        )}
        {canUseApp && showSettings && (
          <div className="df-home-settings-panel">
              <SettingsPanel
                options={options}
                setOptions={setOptions}
                orgInfo={effectiveOrgInfo}
                activeField={activeField}
                isSearching={isSearching}
                showDropdown={showDropdown}
                suggestions={suggestions}
                firebaseError={firebaseError}
                dropdownRef={dropdownRef}
                handleNameInput={handleNameInput}
                handleSelectStaff={handleSelectStaff}
              />
          </div>
        )}
        </div>
      <HomeInformationSections />
</main>

{showComparison && file && result?.blob && (
  <div className="fixed inset-0 z-[10000] bg-slate-950/90 p-2 backdrop-blur-sm sm:p-4">
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[1900px] flex-col">
      <div className="mb-2 flex shrink-0 items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xl sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <Columns className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-base font-black text-slate-900 sm:text-lg">
              Soi chiếu văn bản trước và sau chuẩn hóa
            </h2>

            <p className="mt-0.5 hidden text-xs font-medium text-slate-500 sm:block">
              Hai tài liệu được đồng bộ vị trí cuộn để thuận tiện đối chiếu.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowComparison(false)}
          className="flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
          aria-label="Đóng màn hình soi chiếu"
        >
          <X className="h-5 w-5" />
          <span className="hidden sm:inline">Đóng</span>
        </button>
      </div>

      <div className="min-h-0 flex-1">
        <DocumentPreview
          originalFile={file}
          processedBlob={result.blob}
          isFullscreen
        />
      </div>
    </div>
  </div>
)}

<FooterSection />
      {showRenewToast && (
  <div className="fixed bottom-6 right-6 z-[9999] w-[calc(100vw-24px)] max-w-md">
    <div className="rounded-3xl border border-rose-200 bg-white shadow-2xl overflow-hidden">
      <div className="bg-gradient-to-r from-rose-600 via-red-500 to-orange-500 px-5 py-4 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-2xl bg-white/15 p-2 backdrop-blur">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-base font-extrabold leading-6">
                Bản quyền đã hết hạn
              </h4>
              <p className="text-sm text-white/90 mt-1 leading-5">
                Vui lòng liên hệ để được hướng dẫn gia hạn bản quyền.
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowRenewToast(false)}
            className="rounded-full p-2 hover:bg-white/15 transition"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-5">
        <div className="rounded-2xl bg-rose-50 border border-rose-100 p-4">
          <p className="text-sm font-semibold text-slate-800 leading-6">
            Bạn vui lòng liên hệ Quản trị hệ thống DocFormat Pro qua số điện thoại/Zalo để được hướng dẫn gia hạn bản quyền.
          </p>

          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-3">
            <div className="rounded-xl bg-rose-100 p-2">
              <PhoneCall className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Số điện thoại / Zalo
              </p>
              <p className="text-lg font-extrabold text-slate-900">
                0973225722
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => window.open('https://zalo.me/0973225722', '_blank')}
            className="flex-1 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-3 text-sm font-bold text-white shadow-md hover:scale-[1.02] transition"
          >
            Liên hệ Zalo
          </button>

          <button
            onClick={() => navigator.clipboard.writeText('0973225722')}
            className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 transition inline-flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4" />
            Sao chép số
          </button>
        </div>

        <button
          onClick={() => setShowRenewToast(false)}
          className="mt-3 w-full rounded-2xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-200 transition"
        >
          Đóng
        </button>
      </div>
    </div>
  </div>
)}
      <LicenseModal
        isOpen={showOrgSettings}
        onClose={closeModal}
        authStatus={authStatus}
        orgInfo={orgInfo}
        pendingAuth={pendingAuth}
        orgFormValues={orgFormValues}
        setOrgFormValues={setOrgFormValues}
        unlockCode={unlockCode}
        setUnlockCode={setUnlockCode}
        confirmRemove={confirmRemove}
        setConfirmRemove={setConfirmRemove}
        handleRemoveLicense={handleRemoveLicense}
        handleCancelRegistration={handleCancelRegistration}
        handleActivate={handleActivate}
        handleRegisterRequest={handleRegisterRequest}
        handleRestoreLicense={handleRestoreLicense}
        isCheckingLicense={isCheckingLicense}
        licenseNotice={licenseNotice}
      />

      <UserGuide isOpen={showGuide} onClose={() => setShowGuide(false)} />

      <PDFHelperErrorModal
        isOpen={pdfErrorModal.isOpen}
        errorType={pdfErrorModal.errorType}
        errorDetail={pdfErrorModal.errorDetail}
        onClose={closePDFErrorModal}
        onRetry={handleDownloadPDF}
      />
    </div>
  );
}
