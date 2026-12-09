import { ProcessResult } from '../../types';

/**
 * Tạo kết quả xử lý DOCX thành công.
 */
export const createSuccessfulDocxProcessResult = (
  sourceFile: File,
  generatedBlob: Blob,
  logs: string[]
): ProcessResult => ({
  success: true,
  blob: generatedBlob,
  fileName: `formatted_${sourceFile.name}`,
  logs
});

/**
 * Tạo kết quả xử lý DOCX thất bại.
 */
export const createFailedDocxProcessResult = (
  error: unknown,
  logs: string[]
): ProcessResult => ({
  success: false,
  error: String(error),
  logs
});