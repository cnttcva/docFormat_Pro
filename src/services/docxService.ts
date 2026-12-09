// File: src/services/docxService.ts
import { ProcessResult, DocxOptions } from '../types';
import { executeDocxProcessingPipeline } from './docx/docxProcessingPipeline';
import { createFailedDocxProcessResult, createSuccessfulDocxProcessResult } from './docx/docxProcessResultFactory';
import { resolveStrictDocxOptions } from './docx/strict/strictFormatContracts';
import { runStrictOptionGuard } from './docx/strict/strictOptionGuard';

export const processDocx = async (
  file: File,
  options: DocxOptions,
  dictionary: any[] = []
): Promise<ProcessResult> => {
  const logs: string[] = [];
  const finalOptions = resolveStrictDocxOptions(options);

  try {
    const strictGuard = runStrictOptionGuard(finalOptions);
    logs.push(`[STRICT_FORMAT][CONTRACT] v${strictGuard.contract.version} branch=${strictGuard.contract.branch} symbol=${strictGuard.contract.docSymbol} mode=${strictGuard.contract.specialMode}`);
    strictGuard.findings.forEach(finding => {
      logs.push(`[STRICT_FORMAT][${finding.severity}][${finding.code}] ${finding.message}` + (finding.expected ? ` expected=${finding.expected}` : '') + (finding.actual ? ` actual=${finding.actual}` : ''));
    });
    if (strictGuard.blockerCount > 0) {
      logs.push(`[STRICT_FORMAT] PRECHECK=FAIL BLOCKERS=${strictGuard.blockerCount}`);
      throw new Error(`STRICT_FORMAT_PRECHECK_FAILED (${strictGuard.blockerCount} blocker(s))`);
    }
    logs.push('[STRICT_FORMAT] PRECHECK=PASS');

    const generatedBlob = await executeDocxProcessingPipeline(file, finalOptions, dictionary, logs);
    return createSuccessfulDocxProcessResult(file, generatedBlob, logs);
  } catch (error) {
    return createFailedDocxProcessResult(error, logs);
  }
};