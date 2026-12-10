import { DocxOptions } from '../../types';
import { loadDocxPackage } from './docxPackageLoader';
import { finalizeDocxPackage } from './docxPackageWriter';
import { formatLoadedDocxDocument } from './docxDocumentFormattingOrchestrator';
import { createLockedDocumentBranch } from './docxDocumentBranch';

export const executeDocxProcessingPipeline = async (
  file: File,
  options: DocxOptions,
  dictionary: any[],
  logs: string[]
): Promise<Blob> => {
  logs.push(`Loading file: ${file.name}`);

  const { zip, parser, doc, body, docXmlPath } = await loadDocxPackage(file);
  const routing = createLockedDocumentBranch(options.headerType);
  logs.push(`[BRANCH] ${routing.branch}`);

  const structure = await formatLoadedDocxDocument(
    doc, body, zip, parser, options, routing, dictionary, logs
  );

  return finalizeDocxPackage(zip, doc, docXmlPath, options, logs, structure);
};
