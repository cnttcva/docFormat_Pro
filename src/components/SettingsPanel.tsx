// File: src/components/SettingsPanel.tsx
import React from 'react';
import {
  HeaderType,
  OrgInfo,
  Staff,
  PartyOrganizationKind,
} from '../types';
import {
  getPartyDefaultSuffix,
  resolveLicensedPartyIssuer,
  selectLicensedPartyIssuer,
} from '../services/partyOrganizationService';
import {
  getPartyDocumentDefinitionByKey,
  getPartyDocumentDefinitionsForKind,
} from '../services/compliance/legalCompliancePolicy';
import { validateRecipientRequirements } from '../services/recipientPolicyService';
import {
  LayoutTemplate,
  CheckSquare,
  ListX,
  ShieldCheck,
  Loader2,
  Settings2,
  FileText,
  ScrollText,
  PenLine,
} from 'lucide-react';

const hanhChinhSymbols = [
  { name: "Nghị quyết", value: "NQ" }, { name: "Quyết định", value: "QĐ" },
  { name: "Quy chế", value: "QC" }, { name: "Quy định", value: "QyĐ" },
  { name: "Thông báo", value: "TB" }, { name: "Hướng dẫn", value: "HD" },
  { name: "Chương trình", value: "CTr" }, { name: "Kế hoạch", value: "KH" },
  { name: "Phương án", value: "PA" }, { name: "Đề án", value: "ĐA" },
  { name: "Dự án", value: "DA" }, { name: "Báo cáo", value: "BC" },
  { name: "Biên bản", value: "BB" }, { name: "Tờ trình", value: "TTr" },
  { name: "Hợp đồng", value: "HĐ" }, { name: "Bản thỏa thuận", value: "BTT" },
  { name: "Giấy ủy quyền", value: "GUQ" }, { name: "Giấy mời", value: "GM" },
  { name: "Giấy giới thiệu", value: "GGT" }, { name: "Giấy nghỉ phép", value: "GNP" },
  { name: "Công văn", value: "CV" }
];

const departmentSymbols = hanhChinhSymbols.filter(
  item => item.value !== 'CV'
);

export const parseRecipientLines = (value: string): string[] =>
  value
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

export const recipientLinesToText = (value: unknown): string =>
  Array.isArray(value)
    ? value.map(item => String(item || '').trim()).filter(Boolean).join('\n')
    : '';

export const buildRecipientInputDraft = (
  value: string
): {
  rawText: string;
  recipients: string[];
} => ({
  rawText: value,
  recipients: parseRecipientLines(value),
});

const recipientTextareaValue = (
  rawValue: unknown,
  recipients: unknown
): string =>
  typeof rawValue === 'string'
    ? rawValue
    : recipientLinesToText(recipients);

interface SettingsPanelProps {
  options: any;
  setOptions: (val: any) => void;
  orgInfo?: OrgInfo;
  activeField: string | null;
  isSearching: boolean;
  showDropdown: boolean;
  suggestions: Staff[];
  firebaseError: string | null;
  dropdownRef: React.RefObject<HTMLDivElement>;
  handleNameInput: (val: string, field: string, isFocus?: boolean) => void;
  handleSelectStaff: (staff: Staff, targetName: string) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  options,
  setOptions,
  orgInfo,
  activeField,
  isSearching,
  showDropdown,
  suggestions,
  firebaseError,
  dropdownRef,
  handleNameInput,
  handleSelectStaff
}) => {
  const [showFormatStandards, setShowFormatStandards] = React.useState(false);
  const isDecisionEligible =
    options.headerType === HeaderType.SCHOOL || options.headerType === HeaderType.PARTY;

  const isCongVanEligible =
    options.headerType !== HeaderType.DEPARTMENT;

  const recipientValidation =
    validateRecipientRequirements(options);

  const usesDirectRecipientBlock =
    recipientValidation.requiresDirectRecipients;

  const minutesRecipientMode =
    recipientValidation.minutesMode;

  const isMinutesArchiveOnly =
    options.isMinutes === true &&
    minutesRecipientMode === 'ARCHIVE_ONLY';

  const partyIssuer = resolveLicensedPartyIssuer(orgInfo, options);
  const effectivePartyOrganizationKind = partyIssuer.kind || 'PARTY_CELL';
  const visiblePartyDocumentTypes = partyIssuer.kind
    ? getPartyDocumentDefinitionsForKind(effectivePartyOrganizationKind)
    : [];

  const handlePartyOrganizationKindChange = (
    nextKind: PartyOrganizationKind
  ) => {
    const currentDefinition =
      getPartyDocumentDefinitionByKey(
        options.docTypeKey
      );

    const keepCurrentType =
      Boolean(
        currentDefinition &&
        currentDefinition.allowedFor.includes(nextKind)
      );

    setOptions({
      ...options,
      ...selectLicensedPartyIssuer(orgInfo, nextKind),
      partySuperiorName: '',
      signerName: '',
      presiderName: '',
      secretaryName: '',
      signerTitle: '',
      docSuffix:
        getPartyDefaultSuffix(
          nextKind
        ),
      docTypeKey:
        keepCurrentType
          ? options.docTypeKey
          : '',
      docSymbol:
        keepCurrentType
          ? currentDefinition?.symbol || ''
          : '',
      isMinutes:
        keepCurrentType &&
        currentDefinition?.specialMode === 'MINUTES',
      isCongVan:
        keepCurrentType &&
        currentDefinition?.specialMode === 'CONG_VAN',
      isDecision:
        keepCurrentType &&
        currentDefinition?.specialMode === 'DECISION',
    });
  };

  const handleHeaderTypeChange = (nextHeaderType: HeaderType) => {
    setOptions({
      ...options,
      headerType: nextHeaderType,
      docTypeKey: '',
      docSymbol: '',
      isMinutes: false,
      isCongVan: false,
      isDecision: false,
      docSuffix:
        nextHeaderType === HeaderType.PARTY
          ? partyIssuer.suffix
          : options.headerType === HeaderType.PARTY ? '' : options.docSuffix,
      ...(nextHeaderType !== options.headerType && (nextHeaderType === HeaderType.PARTY || options.headerType === HeaderType.PARTY)
        ? { partyIssuerProfileKey: '', partySubCell: '', partySuperiorName: '', partyOrganizationKind: undefined,
            signerName: '', signerTitle: '', presiderName: '', secretaryName: '' }
        : {}),
    });
  };

  const handleSpecialTypeChange = (
    type: 'minutes' | 'congVan' | 'decision',
    checked: boolean
  ) => {
    if (type === 'decision' && checked && !isDecisionEligible) {
      alert('Quyết định chỉ áp dụng khi chọn Mẫu Văn bản Hành chính hoặc Mẫu Văn bản Công tác Đảng.');
      return;
    }

    if (
      type === 'congVan' &&
      checked &&
      options.headerType === HeaderType.DEPARTMENT
    ) {
      alert('Cấp Tổ chuyên môn không sử dụng loại văn bản Công văn.');
      return;
    }

    if (type === 'minutes') {
      setOptions({
        ...options,
        isMinutes: checked,
        isCongVan: checked ? false : options.isCongVan,
        isDecision: checked ? false : options.isDecision,
        docTypeKey:
          checked && options.headerType === HeaderType.PARTY
            ? 'PARTY_BIEN_BAN'
            : '',
        docSymbol: checked ? 'BB' : '',
        minutesRecipientMode:
          checked
            ? (options.minutesRecipientMode || 'ARCHIVE_ONLY')
            : options.minutesRecipientMode,
      });
      return;
    }

    if (type === 'congVan') {
      setOptions({
        ...options,
        isCongVan: checked,
        isMinutes: checked ? false : options.isMinutes,
        isDecision: checked ? false : options.isDecision,
        docTypeKey:
          checked && options.headerType === HeaderType.PARTY
            ? 'PARTY_CONG_VAN'
            : '',
        docSymbol: checked ? 'CV' : '',
      });
      return;
    }

    setOptions({
      ...options,
      isDecision: checked,
      isMinutes: checked ? false : options.isMinutes,
      isCongVan: checked ? false : options.isCongVan,
      docTypeKey:
        checked && options.headerType === HeaderType.PARTY
          ? 'PARTY_QUYET_DINH'
          : '',
      docSymbol: checked ? 'QĐ' : '',
      signerTitle:
        checked && options.headerType === HeaderType.PARTY
          ? (options.signerTitle || 'BÍ THƯ')
          : checked && options.headerType === HeaderType.SCHOOL
            ? (options.signerTitle || 'HIỆU TRƯỞNG')
            : options.signerTitle,
    });
  };

  const SpecialTypeBox = ({
    checked,
    disabled,
    icon,
    title,
    description,
    onChange,
  }: {
    checked: boolean;
    disabled?: boolean;
    icon: React.ReactNode;
    title: string;
    description: string;
    onChange: (checked: boolean) => void;
  }) => {
    return (
      <label
        className={`flex items-start gap-3 cursor-pointer group p-4 rounded-2xl border transition-all min-h-[112px] ${
          checked
            ? 'bg-violet-50 border-violet-200 shadow-sm'
            : 'bg-slate-50/60 border-slate-100 hover:bg-white hover:border-violet-200'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''}`}
      >
        <div
          className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
            checked
              ? 'bg-violet-600 border-violet-600 text-white shadow-md shadow-violet-200'
              : 'bg-white border-slate-300 group-hover:border-violet-400'
          }`}
        >
          {checked && <CheckSquare className="w-3.5 h-3.5" />}
        </div>

        <input
          type="checkbox"
          className="hidden"
          disabled={disabled}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />

        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className={`${checked ? 'text-violet-700' : 'text-slate-500'}`}>
              {icon}
            </span>
            <span className="text-sm font-black text-slate-800 group-hover:text-violet-700 transition-colors">
              {title}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1.5 leading-4">
            {description}
          </p>
        </div>
      </label>
    );
  };

  return (
    <div className="mt-6 bg-white/90 backdrop-blur-xl p-6 sm:p-8 rounded-3xl shadow-2xl shadow-indigo-100/40 border border-white relative overflow-visible animate-fadeIn">
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-violet-500 via-indigo-500 to-cyan-500"></div>

      <h3 className="text-sm font-bold text-indigo-900 uppercase tracking-widest mb-6 flex items-center gap-2">
        <Settings2 className="w-5 h-5 text-indigo-600" /> Bảng điều khiển Định dạng
      </h3>

      <div className="mb-6 pb-6 border-b border-slate-100">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="w-4 h-4 text-violet-600" />
            <span className="text-sm font-bold text-slate-800">Chèn khung Quốc hiệu / Tiêu ngữ</span>
          </div>

          <select
            value={options.headerType}
            onChange={(e) => handleHeaderTypeChange(e.target.value as HeaderType)}
            className="w-full px-4 py-3.5 bg-slate-50/50 hover:bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-violet-500 cursor-pointer text-slate-700 transition-all"
          >
            <option value={HeaderType.NONE} disabled>-- Chọn loại văn bản --</option>
            <option value={HeaderType.SCHOOL}>🏫 Mẫu Văn bản Hành chính (Nhà trường / Cơ quan)</option>
            <option value={HeaderType.PARTY}>⭐ Mẫu Văn bản Công tác Đảng (Chi bộ / Đảng ủy)</option>
            <option value={HeaderType.DEPARTMENT}>📚 Mẫu Văn bản Nội bộ (Tổ chuyên môn)</option>
          </select>

          {options.headerType === HeaderType.PARTY && (
            <div className="mt-4 animate-fadeIn bg-amber-50/60 p-4 rounded-2xl border border-amber-100">
              <label className="block text-[11px] font-bold text-amber-800 uppercase tracking-wider mb-2">
                Tổ chức Đảng ban hành văn bản
              </label>
              <select
                data-testid="party-issuer-kind"
                value={partyIssuer.kind}
                disabled={partyIssuer.choices.kind !== 'SCHOOL_PARTY_COMMITTEE'}
                onChange={(e) =>
                  handlePartyOrganizationKindChange(
                    e.target.value as PartyOrganizationKind
                  )
                }
                className="w-full px-4 py-3 bg-white border border-amber-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-800 shadow-sm"
              >
                {!partyIssuer.choices.kind && <option value="">Chưa khai báo tổ chức Đảng</option>}
                {partyIssuer.choices.kind && <option value="PARTY_CELL">{partyIssuer.choices.kind === 'SCHOOL_PARTY_COMMITTEE' ? 'Chi bộ trực thuộc' : 'Chi bộ trường'}</option>}
                {partyIssuer.choices.kind === 'SCHOOL_PARTY_COMMITTEE' && <option value="SCHOOL_PARTY_COMMITTEE">Đảng ủy trường</option>}
              </select>
              {partyIssuer.childMode && (
                <div className="mt-3">
                  <label htmlFor="party-issuer-cell" className="block text-[11px] font-bold text-amber-800 uppercase mb-2">Chọn chi bộ trực thuộc <span className="text-rose-600">*</span></label>
                  <select id="party-issuer-cell" data-testid="party-issuer-cell" value={partyIssuer.cell}
                    onChange={e => setOptions({ ...options, ...selectLicensedPartyIssuer(orgInfo, 'PARTY_CELL', e.target.value), docSuffix: 'CB', signerName: '', signerTitle: '', presiderName: '', secretaryName: '' })}
                    className="w-full px-4 py-3 bg-white border border-amber-200 rounded-xl text-sm font-bold text-slate-800">
                    <option value="">-- Chọn chi bộ ban hành văn bản --</option>
                    {partyIssuer.choices.cells.map(cell => <option key={cell} value={cell}>{cell}</option>)}
                  </select>
                  <p className="text-xs text-amber-700 mt-2">Danh sách lấy từ hồ sơ bản quyền của đơn vị.</p>
                </div>
              )}
              <p className="text-[11px] text-amber-700 mt-2 font-medium leading-4">
                Hệ thống tự áp dụng thẩm quyền ban hành, ký hiệu CB/ĐU và thể thức theo Quy định 399-QĐ/TW, Hướng dẫn 05-HD/VPTW.
              </p>
            </div>
          )}

          {options.headerType === HeaderType.PARTY && (
            <div className="mt-3 animate-fadeIn bg-violet-50/70 p-4 rounded-2xl border border-violet-200">
              <label className="block text-[11px] font-black text-violet-800 uppercase tracking-wider mb-2">
                Đảng bộ cấp trên trực tiếp <span className="text-rose-600">*</span>
              </label>

              <input
                type="text"
                data-testid="party-issuer-superior"
                value={partyIssuer.superior}
                readOnly
                className="w-full px-4 py-3 bg-slate-100 border border-violet-200 rounded-xl text-sm font-bold text-violet-950"
              />
              <label className="block mt-3 text-[11px] font-black text-violet-800 uppercase mb-2">Tên tổ chức ban hành văn bản</label>
              <input type="text" data-testid="party-issuer-name" value={partyIssuer.issuer} readOnly
                className="w-full px-4 py-3 bg-slate-100 border border-violet-200 rounded-xl text-sm font-bold text-violet-950" />
              <p className="text-xs text-violet-700 mt-2">Tự động xác định theo hồ sơ bản quyền; không nhập lại thủ công.</p>
              {!partyIssuer.valid && <p role="alert" data-testid="party-issuer-error" className="mt-2 text-sm font-bold text-rose-700">{partyIssuer.message}</p>}
            </div>
          )}

          {(options.headerType === HeaderType.SCHOOL ||
          options.headerType === HeaderType.PARTY ||
          options.headerType === HeaderType.DEPARTMENT) && (
            <div className="mt-4 animate-fadeIn bg-slate-50/50 p-4 rounded-2xl border border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Loại văn bản / Ký hiệu
                </label>

                <select
                  value={
                    options.headerType === HeaderType.PARTY
                      ? options.docTypeKey || ''
                      : options.docSymbol || ''
                  }
                  onChange={(e) => {
                    if (options.headerType === HeaderType.PARTY) {
                      const definition =
                        getPartyDocumentDefinitionByKey(
                          e.target.value
                        );

                      if (!definition) return;

                      setOptions({
                        ...options,
                        docTypeKey: definition.key,
                        docSymbol: definition.symbol,
                        isMinutes:
                          definition.specialMode === 'MINUTES',
                        isCongVan:
                          definition.specialMode === 'CONG_VAN',
                        isDecision:
                          definition.specialMode === 'DECISION',
                      });
                      return;
                    }

                    const docSymbol = e.target.value;
                    setOptions({
                      ...options,
                      docTypeKey: '',
                      docSymbol,
                      isMinutes: docSymbol === 'BB',
                      isCongVan: docSymbol === 'CV',
                      isDecision:
                        docSymbol === 'QĐ' || docSymbol === 'QD',
                    });
                  }}
                  className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-700 transition-all"
                >
                  <option value="" disabled>-- Chọn loại văn bản cần định dạng --</option>
                  {options.headerType === HeaderType.PARTY
                    ? visiblePartyDocumentTypes.map(definition => (
                        <option key={definition.key} value={definition.key}>
                          {definition.name} ({definition.symbol})
                        </option>
                      ))
                    : (
                        options.headerType === HeaderType.DEPARTMENT
                          ? departmentSymbols
                          : hanhChinhSymbols
                      ).map(sym => (
                        <option key={sym.value} value={sym.value}>{sym.name}</option>
                      ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                  Hậu tố cơ quan
                </label>

                <input
                  type="text"
                  placeholder={
                    options.headerType === HeaderType.SCHOOL
                      ? "VD: THCSCVA"
                      : options.headerType === HeaderType.PARTY
                        ? (effectivePartyOrganizationKind === 'SCHOOL_PARTY_COMMITTEE' ? "ĐU" : "CB")
                        : "VD: TCM"
                  }
                  data-testid="document-issuer-suffix"
                  value={options.headerType === HeaderType.PARTY ? partyIssuer.suffix : options.docSuffix || ""}
                  readOnly={options.headerType === HeaderType.PARTY}
                  onChange={(e) => setOptions({ ...options, docSuffix: e.target.value.toUpperCase() })}
                  className={`w-full px-4 py-3 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-700 transition-all uppercase placeholder:normal-case ${
                    options.headerType === HeaderType.PARTY
                      ? 'bg-slate-100 cursor-not-allowed'
                      : 'bg-white'
                  }`}
                />
              </div>
            </div>
          )}

          {options.headerType === HeaderType.DEPARTMENT && (
            <div className="mt-4 animate-fadeIn bg-slate-50/50 p-4 rounded-2xl border border-slate-100">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                Chọn Tổ / Phòng ban
              </label>

              <select
                value={options.departmentName || ""}
                onChange={(e) => setOptions({ ...options, departmentName: e.target.value })}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500 text-indigo-800 transition-all"
              >
                {orgInfo?.departments && orgInfo.departments.length > 0 ? (
                  orgInfo.departments.map((dept, index) => (
                    <option key={index} value={dept.toUpperCase()}>{dept.toUpperCase()}</option>
                  ))
                ) : (
                  <option value="TỔ CHUYÊN MÔN">TỔ CHUYÊN MÔN</option>
                )}
              </select>
            </div>
          )}

          {options.headerType !== HeaderType.NONE && (
            <div className="mt-2 animate-fadeIn">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                Ngày ban hành văn bản
              </label>

              <input
                type="date"
                value={options.documentDate || ""}
                onChange={(e) => setOptions({ ...options, documentDate: e.target.value })}
                className="w-full sm:w-1/2 px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-700 transition-all shadow-sm"
              />
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest mb-3">
              Chọn loại văn bản đặc biệt
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <SpecialTypeBox
                checked={!!options.isMinutes}
                icon={<ScrollText className="w-4 h-4" />}
                title="BIÊN BẢN"
                description="Hiện ô Chủ tọa và Thư ký; chữ ký Chủ tọa nằm bên phải văn bản."
                onChange={(checked) => handleSpecialTypeChange('minutes', checked)}
              />

              <SpecialTypeBox
                checked={!!options.isCongVan}
                disabled={!isCongVanEligible}
                icon={<FileText className="w-4 h-4" />}
                title="CÔNG VĂN"
                description={
                  isCongVanEligible
                    ? "Hiện ô Trích yếu công văn và cấu hình chuẩn dòng V/v."
                    : "Cấp Tổ chuyên môn không sử dụng loại văn bản Công văn."
                }
                onChange={(checked) => handleSpecialTypeChange('congVan', checked)}
              />

              <SpecialTypeBox
                checked={!!options.isDecision}
                disabled={!isDecisionEligible}
                icon={<PenLine className="w-4 h-4" />}
                title="QUYẾT ĐỊNH"
                description="Hành chính nếu chọn Nhà trường; Quyết định Đảng nếu chọn Chi bộ hoặc Đảng ủy."
                onChange={(checked) => handleSpecialTypeChange('decision', checked)}
              />
            </div>

            {!isDecisionEligible && (
              <p className="mt-2 text-[11px] text-amber-600 font-bold">
                Lưu ý: Quyết định chỉ áp dụng cho Mẫu Văn bản Hành chính hoặc Mẫu Văn bản Công tác Đảng.
              </p>
            )}

            {!isCongVanEligible && (
              <p className="mt-2 text-[11px] text-amber-600 font-bold">
                Lưu ý: Tổ chuyên môn không phát hành Công văn; hãy chọn Báo cáo, Kế hoạch, Biên bản hoặc loại văn bản nội bộ phù hợp.
              </p>
            )}
          </div>

          {options.isDecision && (
            <div className="mt-2 animate-fadeIn bg-amber-50/70 p-4 rounded-2xl border border-amber-100">
              <p className="text-xs font-black text-amber-800 uppercase tracking-widest">
                {options.headerType === HeaderType.PARTY
                  ? (
                    effectivePartyOrganizationKind === 'SCHOOL_PARTY_COMMITTEE'
                      ? 'Đang bật: Quyết định của Đảng ủy trường'
                      : 'Đang bật: Quyết định của Cấp ủy Chi bộ'
                  )
                  : 'Đang bật: Quyết định hành chính nhà trường'}
              </p>
              <p className="text-[12px] text-amber-700 font-medium mt-1 leading-5">
                Khi xuất DOCX, hệ thống sẽ áp dụng mẫu trình bày Quyết định tương ứng với loại khung văn bản đang chọn.
              </p>
            </div>
          )}

          {options.isCongVan && (
            <div className="mt-2 animate-fadeIn bg-indigo-50/50 p-4 rounded-2xl border border-indigo-100">
              <label className="block text-[11px] font-bold text-indigo-800 uppercase tracking-wider mb-2">
                Nội dung trích yếu công văn
              </label>

              <textarea
                rows={2}
                placeholder="VD: tiếp tục triển khai thực hiện nhiệm vụ năm học 2025 - 2026"
                value={options.congVanSummary || ""}
                onChange={(e) => setOptions({ ...options, congVanSummary: e.target.value })}
                className="w-full px-4 py-3 bg-white border border-indigo-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 text-indigo-900 resize-none shadow-sm"
              />

              <p className="text-[11px] text-indigo-600 mt-2 font-medium">
                Không cần nhập “V/v:”. Hệ thống sẽ tự chèn tiền tố này khi xuất văn bản.
              </p>
            </div>
          )}

          {options.headerType === HeaderType.DEPARTMENT && !options.isMinutes && (
            <div className="mt-4 animate-fadeIn border border-indigo-100 bg-gradient-to-br from-indigo-50/80 to-white p-5 rounded-2xl shadow-sm relative">
              <p className="text-xs font-black text-indigo-800 uppercase tracking-widest flex items-center gap-1.5 mb-4">
                <ShieldCheck className="w-4 h-4" /> Ban Giám Hiệu Duyệt
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 relative" ref={activeField === 'approverName' ? dropdownRef : null}>
                <div>
                  <label className="block text-[11px] font-bold text-indigo-600 uppercase tracking-wider mb-2">
                    Chức vụ duyệt
                  </label>

                  <select
                    value={options.approverTitle || ""}
                    onChange={(e) => setOptions({ ...options, approverTitle: e.target.value })}
                    className="w-full px-4 py-3 bg-white border border-indigo-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 shadow-sm"
                  >
                    <option value="">-- Chọn chức vụ --</option>
                    <option value="HIỆU TRƯỞNG">HIỆU TRƯỞNG</option>
                    <option value="PHÓ HIỆU TRƯỞNG">PHÓ HIỆU TRƯỞNG</option>
                  </select>
                </div>

                <div className="relative">
                  <label className="block text-[11px] font-bold text-indigo-600 uppercase tracking-wider mb-2">
                    Họ và tên
                  </label>

                  <input
                    type="text"
                    autoComplete="off"
                    placeholder="VD: Nguyễn Văn A"
                    value={options.approverName || ""}
                    onChange={e => handleNameInput(e.target.value, 'approverName')}
                    onFocus={() => handleNameInput(options.approverName || "", 'approverName', true)}
                    className="w-full px-4 py-3 bg-white border border-indigo-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-800 shadow-sm placeholder:font-normal pr-10"
                  />

                  {isSearching && activeField === 'approverName' && (
                    <div className="absolute right-3 top-9">
                      <Loader2 className="w-5 h-5 text-indigo-500 animate-spin" />
                    </div>
                  )}

                  {showDropdown && activeField === 'approverName' && suggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-[105%] bg-white border-2 border-indigo-200 rounded-xl shadow-2xl z-[9999] overflow-hidden max-h-48 overflow-y-auto">
                      {suggestions.map(s => (
                        <div
                          key={s.id}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectStaff(s, 'approverName');
                          }}
                          className="p-3 hover:bg-indigo-50 cursor-pointer border-b font-bold text-sm text-slate-800"
                        >
                          {s.fullName}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 animate-fadeIn border border-slate-200 bg-slate-50/50 p-5 rounded-2xl relative">
            <p className="text-xs font-black text-slate-700 uppercase tracking-widest mb-4">
              {options.isMinutes
                ? "Thông tin Chủ tọa / Thư ký"
                : (options.headerType === HeaderType.DEPARTMENT ? "Thông tin Tổ trưởng Ký" : "Thông tin Người ký")}
            </p>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-5 relative"
              ref={(activeField === 'signerName' || activeField === 'presiderName' || activeField === 'secretaryName') ? dropdownRef : null}
            >
              {!options.isMinutes ? (
                <>
                  <div className="relative">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Họ tên người ký
                    </label>

                    <input
                      type="text"
                      autoComplete="off"
                      value={options.signerName || ""}
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-800 shadow-sm pr-10"
                      placeholder="Gõ tên để tìm từ DB..."
                      onChange={(e) => handleNameInput(e.target.value, 'signerName')}
                      onFocus={() => handleNameInput(options.signerName || "", 'signerName', true)}
                    />

                    {isSearching && activeField === 'signerName' && (
                      <div className="absolute right-3.5 top-9">
                        <Loader2 className="w-5 h-5 text-violet-400 animate-spin" />
                      </div>
                    )}

                    {showDropdown && suggestions.length > 0 && activeField === 'signerName' && (
                      <div className="absolute left-0 right-0 top-[105%] bg-white text-slate-900 border-2 border-violet-400 rounded-2xl shadow-2xl z-[9999] overflow-y-auto max-h-64">
                        {suggestions.map(s => (
                          <div
                            key={s.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectStaff(s, 'signerName');
                            }}
                            className="p-4 hover:bg-violet-50 cursor-pointer border-b flex flex-col"
                          >
                            <span className="text-sm font-black text-slate-900">{s.fullName}</span>
                            <p className="text-[10px] font-bold text-slate-500 uppercase mt-1">
                              {options.headerType === HeaderType.PARTY ? (s.partyPosition || s.position) : s.position}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="relative">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      {options.headerType === HeaderType.DEPARTMENT ? "Chức danh (Mặc định: TỔ TRƯỞNG)" : "Chức vụ người ký"}
                    </label>

                    <input
                      type="text"
                      value={options.signerTitle || ""}
                      placeholder={options.headerType === HeaderType.DEPARTMENT ? "TỔ TRƯỞNG" : "VD: PHÓ HIỆU TRƯỞNG"}
                      onChange={e => setOptions({ ...options, signerTitle: e.target.value.toUpperCase() })}
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-800 shadow-sm uppercase"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="relative">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Họ và tên Chủ tọa
                    </label>

                    <input
                      type="text"
                      autoComplete="off"
                      value={options.presiderName || ""}
                      placeholder="Gõ tên chủ tọa..."
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-800 shadow-sm pr-10"
                      onChange={e => handleNameInput(e.target.value, 'presiderName')}
                      onFocus={() => handleNameInput(options.presiderName || "", 'presiderName', true)}
                    />

                    {isSearching && activeField === 'presiderName' && (
                      <div className="absolute right-3.5 top-9">
                        <Loader2 className="w-5 h-5 text-violet-400 animate-spin" />
                      </div>
                    )}

                    {showDropdown && suggestions.length > 0 && activeField === 'presiderName' && (
                      <div className="absolute left-0 right-0 top-[105%] bg-white text-slate-900 border-2 border-violet-400 rounded-2xl shadow-2xl z-[9999] overflow-y-auto max-h-60">
                        {suggestions.map(s => (
                          <div
                            key={s.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectStaff(s, 'presiderName');
                            }}
                            className="p-4 hover:bg-violet-50 cursor-pointer border-b font-bold text-sm"
                          >
                            {s.fullName}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="relative">
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Họ và tên Thư ký
                    </label>

                    <input
                      type="text"
                      autoComplete="off"
                      value={options.secretaryName || ""}
                      placeholder="Gõ tên thư ký..."
                      className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500 text-slate-800 shadow-sm pr-10"
                      onChange={e => handleNameInput(e.target.value, 'secretaryName')}
                      onFocus={() => handleNameInput(options.secretaryName || "", 'secretaryName', true)}
                    />

                    {isSearching && activeField === 'secretaryName' && (
                      <div className="absolute right-3.5 top-9">
                        <Loader2 className="w-5 h-5 text-violet-400 animate-spin" />
                      </div>
                    )}

                    {showDropdown && suggestions.length > 0 && activeField === 'secretaryName' && (
                      <div className="absolute left-0 right-0 top-[105%] bg-white text-slate-900 border-2 border-violet-400 rounded-2xl shadow-2xl z-[9999] overflow-y-auto max-h-60">
                        {suggestions.map(s => (
                          <div
                            key={s.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectStaff(s, 'secretaryName');
                            }}
                            className="p-4 hover:bg-violet-50 cursor-pointer border-b font-bold text-sm"
                          >
                            {s.fullName}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {firebaseError && (
              <div className="mt-4 p-4 bg-rose-900/50 border border-rose-500 rounded-xl text-rose-200 text-sm font-bold shadow-inner">
                🚨 {firebaseError}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mb-6 pb-6 border-b border-slate-100">
        <div className="flex items-center gap-2 mb-2">
          <FileText className="w-4 h-4 text-emerald-600" />
          <span className="text-sm font-bold text-slate-800">Nơi nhận văn bản</span>
        </div>

        <p className="mb-4 text-[11px] font-medium leading-5 text-slate-500">
          Nơi nhận của văn bản không được lấy lại từ tệp gốc và không được hệ thống tự đoán. Người dùng phải khai báo cho từng văn bản.
        </p>

        {options.isMinutes && (
          <div className="mb-4 rounded-2xl border border-violet-200 bg-violet-50/60 p-4">
            <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-violet-700">
              Chế độ lưu / phát hành Biên bản
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  setOptions({
                    ...options,
                    minutesRecipientMode: 'ARCHIVE_ONLY',
                    additionalReceivers: [],
                    additionalReceiversText: '',
                  })
                }
                className={`rounded-xl border px-4 py-3 text-left text-sm font-bold transition-all ${
                  minutesRecipientMode === 'ARCHIVE_ONLY'
                    ? 'border-violet-500 bg-violet-600 text-white shadow-md'
                    : 'border-violet-200 bg-white text-slate-700 hover:border-violet-400'
                }`}
              >
                Chỉ lưu hồ sơ
                <span className="mt-1 block text-[11px] font-medium opacity-80">
                  Chỉ bắt buộc khai báo Dòng lưu.
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setOptions({
                    ...options,
                    minutesRecipientMode: 'ISSUED',
                  })
                }
                className={`rounded-xl border px-4 py-3 text-left text-sm font-bold transition-all ${
                  minutesRecipientMode === 'ISSUED'
                    ? 'border-violet-500 bg-violet-600 text-white shadow-md'
                    : 'border-violet-200 bg-white text-slate-700 hover:border-violet-400'
                }`}
              >
                Phát hành / gửi đi
                <span className="mt-1 block text-[11px] font-medium opacity-80">
                  Bắt buộc ít nhất 01 nơi nhận và Dòng lưu.
                </span>
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {!isMinutesArchiveOnly && usesDirectRecipientBlock && (
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                {options.headerType === HeaderType.PARTY &&
                options.docTypeKey === 'PARTY_TO_TRINH'
                  ? 'Đối tượng trực tiếp (Kính trình) *'
                  : 'Đối tượng trực tiếp (Kính gửi) *'}
              </label>

              <textarea
                rows={3}
                placeholder={"Mỗi dòng một cơ quan, tổ chức hoặc cá nhân trực tiếp giải quyết"}
                value={recipientTextareaValue(
                  options.directRecipientsText,
                  options.directRecipients
                )}
                onChange={(e) => {
                  const draft =
                    buildRecipientInputDraft(
                      e.target.value
                    );

                  setOptions({
                    ...options,
                    directRecipientsText:
                      draft.rawText,
                    directRecipients:
                      draft.recipients,
                  });
                }}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 resize-y"
              />

              <p className="text-[11px] text-slate-500 mt-1.5 font-medium">
                Khi có Kính gửi/Kính trình, phần Nơi nhận cuối văn bản sẽ tự tạo “Như trên”; ứng dụng không tự thêm cơ quan nhận khác.
              </p>
            </div>
          )}

          {!isMinutesArchiveOnly && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                Nơi nhận khác
                {recipientValidation.requiresAdditionalRecipients ? ' *' : ' (không bắt buộc)'}
              </label>

              <textarea
                rows={4}
                placeholder={"Mỗi dòng một nơi nhận; không cần gõ dấu '-'"}
                value={recipientTextareaValue(
                  options.additionalReceiversText,
                  options.additionalReceivers
                )}
                onChange={(e) => {
                  const draft =
                    buildRecipientInputDraft(
                      e.target.value
                    );

                  setOptions({
                    ...options,
                    additionalReceiversText:
                      draft.rawText,
                    additionalReceivers:
                      draft.recipients,
                  });
                }}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 resize-y"
              />
            </div>
          )}

          <div className={isMinutesArchiveOnly ? 'lg:col-span-2' : ''}>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Dòng lưu *
            </label>

            <input
              type="text"
              placeholder="VD: Lưu: VT. / Lưu: VPĐU. / Lưu: HSTCM."
              value={options.archiveReceiver || ''}
              onChange={(e) =>
                setOptions({
                  ...options,
                  archiveReceiver: e.target.value,
                })
              }
              className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
            />

            <p className="text-[11px] text-slate-500 mt-2 font-medium leading-5">
              Ứng dụng chỉ chuẩn hóa dấu câu và thể thức; không tự tạo Dòng lưu.
            </p>
          </div>
        </div>

        {!recipientValidation.valid && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
            {recipientValidation.message}
          </div>
        )}
      </div>

      <div className="mb-6 pb-6 border-b border-slate-100">
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-1 items-center gap-3 cursor-pointer group bg-slate-50/50 p-4 rounded-2xl border border-slate-100 hover:bg-white transition-all">
            <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${options.removeNumbering ? 'bg-rose-500 border-rose-500 text-white shadow-md shadow-rose-200' : 'bg-white border-slate-300 group-hover:border-rose-400'}`}>
              {options.removeNumbering && <ListX className="w-3.5 h-3.5" />}
            </div>

            <input
              type="checkbox"
              className="hidden"
              checked={options.removeNumbering}
              onChange={(e) => setOptions({ ...options, removeNumbering: e.target.checked })}
            />

            <div>
              <span className="text-sm font-bold text-slate-800 group-hover:text-rose-600 transition-colors">
                Tẩy sạch Bullets/Numbering
              </span>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                Chuyển đổi danh sách tự động thành văn bản thường
              </p>
            </div>
          </label>

        </div>
      </div>
      <div className="mb-4">
  <button
    type="button"
    onClick={() => setShowFormatStandards(!showFormatStandards)}
    className={`w-full flex items-center justify-between gap-4 p-5 rounded-2xl border shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl ${
      showFormatStandards
        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 border-indigo-500 text-white shadow-indigo-200'
        : 'bg-gradient-to-r from-amber-50 via-white to-indigo-50 border-amber-300 text-slate-900 shadow-amber-100 hover:border-indigo-300'
    }`}
  >
    <span className="flex items-center gap-3">
      <span
        className={`flex h-9 w-9 items-center justify-center rounded-xl text-base shadow-sm ${
          showFormatStandards
            ? 'bg-white/20 text-white'
            : 'bg-amber-100 text-amber-700'
        }`}
      >
        ⚙
      </span>
      <span className="text-base font-black uppercase tracking-widest">
        THIẾT LẬP CHUẨN TRÌNH BÀY VĂN BẢN
      </span>
    </span>

    <span
      className={`rounded-full px-4 py-2 text-xs font-black uppercase tracking-wide shadow-sm ${
        showFormatStandards
          ? 'bg-white text-indigo-700'
          : 'bg-indigo-600 text-white'
      }`}
    >
      {showFormatStandards ? 'Ẩn thiết lập' : 'Hiện thiết lập'}
    </span>
  </button>
</div>

      {showFormatStandards && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <span className="w-8 h-px bg-slate-200"></span> Quy chuẩn Lề trang (cm)
          </label>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Trên (Top)</span>
              <input
                type="number"
                step="0.1"
                value={options.margins.top}
                onChange={(e) => setOptions({ ...options, margins: { ...options.margins, top: parseFloat(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Dưới (Bottom)</span>
              <input
                type="number"
                step="0.1"
                value={options.margins.bottom}
                onChange={(e) => setOptions({ ...options, margins: { ...options.margins, bottom: parseFloat(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Trái (Left)</span>
              <input
                type="number"
                step="0.1"
                value={options.margins.left}
                onChange={(e) => setOptions({ ...options, margins: { ...options.margins, left: parseFloat(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Phải (Right)</span>
              <input
                type="number"
                step="0.1"
                value={options.margins.right}
                onChange={(e) => setOptions({ ...options, margins: { ...options.margins, right: parseFloat(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
            <span className="w-8 h-px bg-slate-200"></span> Quy chuẩn Đoạn văn
          </label>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Cỡ chữ (pt)</span>
              <input
                type="number"
                value={options.font.sizeNormal}
                onChange={(e) => setOptions({ ...options, font: { ...options.font, sizeNormal: parseInt(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Cỡ chữ Bảng (pt)</span>
              <input
                type="number"
                value={options.font.sizeTable}
                onChange={(e) => setOptions({ ...options, font: { ...options.font, sizeTable: parseInt(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Dãn dòng (Lines)</span>
              <input
                type="number"
                step="0.05"
                value={options.paragraph.lineSpacing}
                onChange={(e) => {
                  const lineSpacing = parseFloat(e.target.value);
                  setOptions({
                    ...options,
                    lineSpacing,
                    paragraph: {
                      ...options.paragraph,
                      lineSpacing,
                    },
                  });
                }}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Thụt đầu dòng (cm)</span>
              <input
                type="number"
                step="0.01"
                value={options.paragraph.indent}
                onChange={(e) => setOptions({ ...options, paragraph: { ...options.paragraph, indent: parseFloat(e.target.value) } })}
                className="w-full mt-1.5 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  );
};