export const SIGNATURE_TABLE_CAPTION = 'Khối chữ ký';

export const cleanSignerName = (name?: string): string =>
  (name || '').replace(/[\s.,;]+$/u, '').trimStart();

export const cleanSignerTitle = (title?: string): string =>
  (title || '').normalize('NFC').toLocaleUpperCase('vi-VN')
    .split(/\r\n?|\n/u)
    .map(line => line.trim())
    .map(line => /^(?:KT|TL|TUQ|T\/M|TM|Q)\.$/u.test(line)
      ? line
      : line.replace(/[\s.,;]+$/u, ''))
    .filter(Boolean)
    .join('\n');

/** Use the template's deputy authority line only when the role was entered on its own. */
export const schoolSignerTitleLines = (title: string): string[] =>
  /^PHÓ [^\n]+$/u.test(title)
    ? [`KT. ${title.slice('PHÓ '.length)}`, title]
    : title.split('\n');

export const partySignerTitleLines = (authority: string, title: string): string[] => {
  const lines = title.split('\n');
  // A declaration can already contain the template's T/M authority line.
  const firstLine = lines[0].replace(/^T\/M\./u, 'T/M');
  if (firstLine === authority) return lines;
  if (firstLine.startsWith(authority + ' ')) {
    const role = firstLine.slice(authority.length).trimStart();
    const declaredAuthority = lines[0].slice(0, -role.length).trimEnd();
    return [declaredAuthority, role, ...lines.slice(1)];
  }
  return [authority, ...lines];
};
