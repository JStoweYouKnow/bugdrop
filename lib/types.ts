export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type ReportType = 'bug' | 'ux' | 'perf' | 'crash' | 'note' | 'security';
export type SubmissionMode = 'text' | 'voice';

export interface ReportFormData {
  type: ReportType;
  severity: Severity;
  component?: string;
  title?: string;
  description: string;
  steps?: string;
  environment?: string;
  screenshot?: string | null;
  voiceTranscript?: string;
  submissionMode: SubmissionMode;
}

export interface Report {
  id: string;
  project_id: string;
  tester_id?: string;
  type: ReportType;
  severity: Severity;
  component?: string;
  title?: string;
  description: string;
  steps?: string;
  environment?: string;
  device_info?: any;
  screenshot_url?: string;
  voice_transcript?: string;
  submission_mode: SubmissionMode;
  status: 'open' | 'in_progress' | 'resolved' | 'wont_fix';
  agent_response?: string;
  github_issue_url?: string;
  linear_issue_url?: string;
  created_at: string;
  updated_at: string;
}
