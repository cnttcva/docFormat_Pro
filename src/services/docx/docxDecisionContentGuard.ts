import { DocxOptions } from '../../types';
import { getNodes, getParagraphVisibleText } from './docxXmlUtils';

const direct = (el: Element) => Array.from(el.children);
const key = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').trim().toLocaleUpperCase('vi-VN');
const isArticle = (p: Element) => p.localName === 'p' && /^ĐIỀU\s+\d+\b/u.test(key(getParagraphVisibleText(p)));
const isReceiver = (p: Element) => /^NƠI NHẬN\s*:/u.test(key(getParagraphVisibleText(p)));
const isSignatureBoundary = (el: Element) => el.localName === 'p' ? isReceiver(el) :
  el.localName === 'tbl' && getNodes(el, 'p').some(isReceiver);

// Only establish a destructive-cleanup boundary when an explicit article and
// a real recipient block are both present. Do not use signer-name substrings.
export function decisionBodyBlocks(body: Element, options: DocxOptions): Element[] {
  if (!options.isDecision) return [];
  const children = direct(body);
  const first = children.findIndex(isArticle);
  if (first < 0) return [];
  const end = children.findIndex((el, index) => index > first && isSignatureBoundary(el));
  return end < 0 ? [] : children.slice(first, end).filter(el =>
    el.localName !== 'p' || !!getParagraphVisibleText(el) ||
    ['drawing','pict','object','fldChar','instrText','footnoteReference','endnoteReference','sectPr'].some(tag => getNodes(el, tag).length));
}

export function captureDecisionCleanupGuard(body: Element, options: DocxOptions) {
  const blocks = decisionBodyBlocks(body, options);
  return { blocks, text: blocks.map(el => key(getParagraphVisibleText(el))) };
}

export function assertDecisionCleanupGuard(body: Element, saved: ReturnType<typeof captureDecisionCleanupGuard>, logs: string[]) {
  const remaining = direct(body);
  let previous = -1;
  for (const [i, block] of saved.blocks.entries()) {
    const index = remaining.indexOf(block);
    if (index <= previous || key(getParagraphVisibleText(block)) !== saved.text[i]) {
      logs.push('[STRICT_FORMAT][BLOCKER][SF-DECISION-CONTENT-001] Nội dung thân quyết định bị mất hoặc thay đổi khi dọn phần đầu/cuối văn bản.');
      throw new Error('SF-DECISION-CONTENT-001: Không thể bảo toàn nội dung quyết định.');
    }
    previous = index;
  }
}

// Final word/number sequence check on ordinary manually-numbered decisions.
// Case, whitespace and punctuation normalization may be intentional; substantive
// word/number changes must be reviewed rather than silently exported. Automatic
// numbering and complex revision/field content are not covered by this final check.
function wordSequence(blocks: Element[]): string {
  return blocks.flatMap(block => getNodes(block, 'p').length && block.localName !== 'p'
    ? getNodes(block, 'p').map(getParagraphVisibleText) : [getParagraphVisibleText(block)])
    .join(' ').normalize('NFC').toLocaleLowerCase('vi-VN').match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ') || '';
}

export function captureDecisionBodyEvidence(body: Element, options: DocxOptions): string | undefined {
  const blocks = decisionBodyBlocks(body, options);
  if (!blocks.length || blocks.some(block => ['numPr','pStyle','fldChar','instrText','ins','del','sdt'].some(tag => getNodes(block, tag).length))) return undefined;
  return wordSequence(blocks);
}

export function validateDecisionBodyEvidence(body: Element, options: DocxOptions, expected: string | undefined): boolean {
  if (expected === undefined) return true;
  const actual = decisionBodyBlocks(body, options);
  return actual.length > 0 && wordSequence(actual) === expected;
}
