import { HeaderType } from '../types';

export type MinutesRecipientMode = 'ARCHIVE_ONLY' | 'ISSUED';

export interface RecipientRequirementResult {
  valid: boolean;
  message: string;
  requiresDirectRecipients: boolean;
  requiresAdditionalRecipients: boolean;
  requiresArchiveReceiver: boolean;
  minutesMode: MinutesRecipientMode;
}

const cleanList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.map(item => String(item || '').trim()).filter(Boolean)
    : [];

const hasText = (value: unknown): boolean =>
  String(value || '').trim().length > 0;

export const usesDirectRecipientBlock = (options: any): boolean => {
  const symbol = String(options?.docSymbol || '')
    .normalize('NFC')
    .trim()
    .toLocaleUpperCase('vi-VN');

  if (options?.headerType === HeaderType.PARTY) {
    return (
      options?.isCongVan === true ||
      options?.docTypeKey === 'PARTY_TO_TRINH'
    );
  }

  return (
    options?.isCongVan === true ||
    symbol === 'TTR' ||
    symbol === 'BC'
  );
};

export const validateRecipientRequirements = (
  options: any
): RecipientRequirementResult => {
  const branchReady = [
    HeaderType.SCHOOL,
    HeaderType.PARTY,
    HeaderType.DEPARTMENT,
  ].includes(options?.headerType);
  const symbolReady = hasText(options?.docSymbol);

  if (!branchReady || !symbolReady) {
    return {
      valid: true,
      message: '',
      requiresDirectRecipients: false,
      requiresAdditionalRecipients: false,
      requiresArchiveReceiver: false,
      minutesMode: 'ARCHIVE_ONLY',
    };
  }

  const directRecipients = cleanList(options?.directRecipients);
  const additionalReceivers = cleanList(options?.additionalReceivers);
  const archiveReady = hasText(options?.archiveReceiver);
  const isMinutes = options?.isMinutes === true;
  const minutesMode: MinutesRecipientMode =
    options?.minutesRecipientMode === 'ISSUED'
      ? 'ISSUED'
      : 'ARCHIVE_ONLY';

  if (isMinutes && minutesMode === 'ARCHIVE_ONLY') {
    return {
      valid: archiveReady,
      message: archiveReady
        ? ''
        : 'Chưa thể định dạng: Biên bản chỉ lưu hồ sơ vẫn phải khai báo Dòng lưu.',
      requiresDirectRecipients: false,
      requiresAdditionalRecipients: false,
      requiresArchiveReceiver: true,
      minutesMode,
    };
  }

  if (isMinutes && minutesMode === 'ISSUED') {
    const hasReceiver = additionalReceivers.length > 0;
    const valid = hasReceiver && archiveReady;
    const missing = [
      !hasReceiver ? 'ít nhất 01 Nơi nhận khác' : '',
      !archiveReady ? 'Dòng lưu' : '',
    ].filter(Boolean);

    return {
      valid,
      message: valid
        ? ''
        : `Chưa thể định dạng: Vui lòng nhập ${missing.join(' và ')} cho Biên bản phát hành.`,
      requiresDirectRecipients: false,
      requiresAdditionalRecipients: true,
      requiresArchiveReceiver: true,
      minutesMode,
    };
  }

  const requiresDirectRecipients = usesDirectRecipientBlock(options);

  if (requiresDirectRecipients) {
    const directReady = directRecipients.length > 0;
    const valid = directReady && archiveReady;
    const directLabel =
      options?.headerType === HeaderType.PARTY &&
      options?.docTypeKey === 'PARTY_TO_TRINH'
        ? 'Kính trình'
        : 'Kính gửi';
    const missing = [
      !directReady ? directLabel : '',
      !archiveReady ? 'Dòng lưu' : '',
    ].filter(Boolean);

    return {
      valid,
      message: valid
        ? ''
        : `Chưa thể định dạng: Vui lòng khai báo ${missing.join(' và ')}.`,
      requiresDirectRecipients: true,
      requiresAdditionalRecipients: false,
      requiresArchiveReceiver: true,
      minutesMode,
    };
  }

  const additionalReady = additionalReceivers.length > 0;
  const valid = additionalReady && archiveReady;
  const missing = [
    !additionalReady ? 'ít nhất 01 Nơi nhận khác' : '',
    !archiveReady ? 'Dòng lưu' : '',
  ].filter(Boolean);

  return {
    valid,
    message: valid
      ? ''
      : `Chưa thể định dạng: Vui lòng nhập ${missing.join(' và ')}.`,
    requiresDirectRecipients: false,
    requiresAdditionalRecipients: true,
    requiresArchiveReceiver: true,
    minutesMode,
  };
};
