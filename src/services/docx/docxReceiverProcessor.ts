import { DocxOptions, HeaderType } from '../../types';
import { usesDirectRecipientBlock } from '../recipientPolicyService';
import { coreSmartFormat } from '../docTextProcessor';
import { autoCorrectText } from '../textCorrector';

const cleanReceiver = (value: unknown): string =>
  String(value ?? '').normalize('NFC').trim().replace(/^[\s\-+*•–—]+/, '').replace(/[.,;\s]+$/, '');

const archiveLabel = /^(?:lưu|luu)(?:\s*:\s*|\s+|$)/iu;

export const formatArchiveLine = (value?: string): string => {
  const code = cleanReceiver(value).replace(archiveLabel, '').trim();
  return code ? `- Lưu: ${code}.` : '';
};

// Format the declared fields before creating Word paragraphs. The archive never
// enters the ordinary recipient or spelling/dictionary rules.
export const formatDeclaredReceiverLines = (
  options: DocxOptions,
  applyCloudDictionary: (text: string) => string = text => text
): string[] => {
  const receivers = Array.isArray(options.additionalReceivers)
    ? options.additionalReceivers.map(cleanReceiver).filter(Boolean)
    : [];
  if (usesDirectRecipientBlock(options) && Array.isArray(options.directRecipients)
      && options.directRecipients.some(value => cleanReceiver(value))) {
    receivers.unshift('Như trên');
  }

  const archive = formatArchiveLine(options.archiveReceiver);
  const lines = receivers.map((value, index) => {
    let text = value.replace(/\btpt\b/ig, 'TPT').replace(/\bhscb\b/ig, 'HSCB').replace(/\bbt\b/ig, 'BT');
    if (options.headerType === HeaderType.DEPARTMENT && text.length + 3 < 150) {
      text = applyCloudDictionary(autoCorrectText(coreSmartFormat(text.toLowerCase())));
    } else if (options.headerType === HeaderType.PARTY) {
      text = text.replace(/\s+/g, ' ');
      if (/^(?:như trên|nhu tren)$/i.test(text)) text = 'Như trên';
    }

    const lastSchoolRecipient = options.headerType === HeaderType.SCHOOL && !archive && index === receivers.length - 1;
    return `- ${text.replace(/[.,;]+$/, '')}${lastSchoolRecipient ? '.' : ';'}`;
  });
  if (archive) lines.push(archive);
  return lines;
};

// Older decision callers supplied an explicit combined recipient list.
export const formatDecisionReceiverLines = (
  options: DocxOptions & { receivers?: string[] }
): string[] => {
  if (options.additionalReceivers !== undefined || options.archiveReceiver !== undefined || !Array.isArray(options.receivers)) {
    return formatDeclaredReceiverLines(options);
  }

  return options.receivers.map((line, index, all) => {
    const text = cleanReceiver(line);
    if (!text) return '';
    if (archiveLabel.test(text)) return formatArchiveLine(text);
    const lastSchoolRecipient = options.headerType === HeaderType.SCHOOL && index === all.length - 1;
    return `- ${text}${lastSchoolRecipient ? '.' : ';'}`;
  }).filter(Boolean);
};
