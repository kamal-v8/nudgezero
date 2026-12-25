export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  short: string;
  isIndicGoal?: boolean;
}

export interface Diagnosis {
  blockerType: string;
  blockerLabel?: string;
  blockerProbability: number;
  blockerDistribution?: Record<string, number>;
  mode: 'gym' | 'books' | 'skill' | 'post' | 'general';
  modeProbability: number;
  shouldShrink: boolean;
  shrinkProbability: number;
  frictionScore: number;
  frictionLabel?: string;
}

export interface ExerciseItem {
  name: string;
  sets: number;
  reps: string;
  note?: string;
}

export interface StepItem {
  label: string;
  minutes: number;
}

export interface ExecutionArtifact {
  mode: string;
  title: string;
  durationMinutes?: number;
  firstPhysicalAction?: string;
  exercises?: ExerciseItem[];
  steps?: StepItem[];
  recapPoints?: string[];
  recallQuestion?: string;
  answerHint?: string;
  nextPageGoal?: string;
  platform?: string;
  hook?: string;
  draft?: string;
  hashtags?: string[];
  charCount?: number;
  timerSeconds?: number;
  spokenScript?: string;
  pagesProcessed?: number;
}

export interface AudioPayload {
  base64: string;
  mimeType: string;
  providerLabel: string;
}

export interface CreditSummary {
  budget: number;
  totalSpentInr: number;
  remainingEst: number;
  totalCalls: number;
  byService: Array<{
    service: string;
    calls: number;
    total_units: number;
    unit_type: string;
    spent_inr: number;
  }>;
}

export interface NudgeSession {
  id: number;
  createdAt: string;
  inputType: string;
  languageCode: string;
  detectedLanguage?: string | null;
  transcript: string;
  diagnosis: Diagnosis;
  artifact: ExecutionArtifact;
  spokenScript: string;
  hasAudio: boolean;
  estimatedCostInr: number;
  completed: boolean;
}

export interface NudgeResponse {
  session: NudgeSession;
  diagnosis: Diagnosis;
  artifact: ExecutionArtifact;
  spokenScript: string;
  audio: AudioPayload | null;
  estimatedCostInr: number;
  credits: CreditSummary;
}
