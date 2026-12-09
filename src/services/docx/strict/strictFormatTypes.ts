import { HeaderType } from '../../../types';

export type StrictFormatSeverity = 'BLOCKER' | 'WARNING';
export type StrictSpecialMode = 'STANDARD' | 'MINUTES' | 'CONG_VAN' | 'DECISION';
export type StrictFormatErrorCode =
  | 'SF-OPT-001' | 'SF-OPT-002' | 'SF-OPT-003'
  | 'SF-OPT-004' | 'SF-OPT-005' | 'SF-OPT-006'
  | 'SF-LEGAL-001' | 'SF-LEGAL-002' | 'SF-LEGAL-003' | 'SF-LEGAL-004'
  | 'SF-LEGAL-005' | 'SF-LEGAL-006';

export interface StrictFormatFinding {
  code: StrictFormatErrorCode;
  severity: StrictFormatSeverity;
  branch: HeaderType;
  component: 'OPTIONS';
  message: string;
  expected?: string;
  actual?: string;
}

export interface StrictFormatContract {
  version: '2.0';
  branch: HeaderType;
  docTypeKey?: string;
  docSymbol: string;
  specialMode: StrictSpecialMode;
  layout: {
    margins: { top: number; bottom: number; left: number; right: number; };
    font: { family: string; sizeNormal: number; sizeTable: number; };
    paragraph: { lineSpacing: number; after: number; indent: number; };
    table: { rowHeight: number; };
  };
}
