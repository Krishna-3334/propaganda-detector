/** Types mirroring the backend response models (backend/app/schemas.py and services/analysis.py). */

export type Verdict = "propaganda" | "not_propaganda" | "not_classified";
export type SourceType = "post" | "article" | "comment";

export interface User {
  id: number;
  email: string;
  full_name: string;
  organisation: string;
  job_title: string;
  role: "analyst" | "admin";
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
}

export interface TechniqueScore {
  name: string;
  label: string;
  score: number;
  sentences?: number[];
}

export interface Span {
  start: number;
  end: number;
  text: string;
}

export interface SentenceResult {
  index: number;
  text: string;
  start: number;
  end: number;
  propaganda: boolean;
  confidence: number;
  techniques: TechniqueScore[];
  spans: Span[];
}

export interface Indicator {
  key: string;
  label: string;
  description: string;
  count: number;
  examples: string[];
}

export interface ModelStamp {
  name: string;
  version: string;
  thresholds?: { binary: number; tech: number; span: number };
  max_len?: number;
  device?: string | null;
}

export interface TextResult {
  kind: "text";
  verdict: Verdict;
  confidence: number;
  text: string;
  sentences: SentenceResult[];
  spans: Span[];
  techniques: TechniqueScore[];
  stats: { characters: number; sentences: number; flagged: number };
  model: ModelStamp;
  duration_ms: number;
  indicators: { source: "rule_based"; note: string; items: Indicator[] };
  explanation: { source: "template"; note: string; lines: string[] };
  limitations: string[];
}

export interface MemeResult {
  kind: "meme";
  verdict: Verdict;
  confidence: number;
  caption: string;
  image: { width: number; height: number; format: string; bytes: number };
  techniques: TechniqueScore[];
  tasks: string[];
  model: ModelStamp;
  duration_ms: number;
  limitations: string[];
}

export type AnalysisResult = TextResult | MemeResult;

export interface AnalysisSummary {
  id: number;
  reference: string;
  kind: "text" | "meme";
  source_type: string;
  excerpt: string;
  verdict: Verdict;
  confidence: number;
  sentence_count: number;
  flagged_count: number;
  model_name: string;
  created_at: string;
}

export interface AnalysisDetail extends AnalysisSummary {
  model_version: string;
  duration_ms: number;
  result: AnalysisResult;
}

export interface AnalysisPage {
  items: AnalysisSummary[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface HistoryQuery {
  q?: string;
  kind?: "text" | "meme";
  verdict?: "propaganda" | "not_propaganda";
  sort?: "newest" | "oldest" | "confidence_desc" | "confidence_asc";
  page?: number;
  page_size?: number;
}

export interface Report {
  id: number;
  kind: "investigation" | "evaluation";
  title: string;
  summary: string;
  analysis_id: number | null;
  filename: string;
  size_bytes: number;
  created_at: string;
}

export interface BinaryScores {
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
}

export interface CurvePoint {
  x: number;
  y: number;
  threshold: number | null;
}

export interface TextPerformance {
  model: string;
  evaluated_at: string | null;
  dataset: { name: string; unit: string; split: string; sizes: { train: number; val: number; test: number } | null; test_positive: number | null };
  sentence: BinaryScores;
  techniques: { micro_f1: number; macro_f1: number };
  spans: { precision: number; recall: number; f1: number };
  per_technique: { name: string; label: string; f1: number; support: number; baseline_f1: number | null }[];
  thresholds: { binary: number; tech: number; span: number } | null;
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number } | null;
  roc: { auc: number; points: CurvePoint[] } | null;
  pr: { average_precision: number; points: CurvePoint[] } | null;
  history: { epoch: number; train_loss: number; val_sentence_f1: number; val_technique_micro_f1: number; val_span_f1: number }[];
}

/** Scores for one input variant of a meme model; which keys exist depends on the task. */
export interface MemeScores {
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  macro_f1?: number;
  micro_f1?: number;
}

export type MemeModality = "text" | "image" | "both";

/** Contents of ml/models/meme_{binary,techniques}/metrics.json. */
export type MemeMetrics = Partial<Record<MemeModality, MemeScores>> & {
  sizes?: { train: number; val: number; test: number };
  test_set?: string;
  dev?: MemeScores & { set: string; model: string; size: number };
};

export interface Performance {
  text: TextPerformance | null;
  baseline: { model: string; sentence: BinaryScores; techniques: { micro_f1: number; macro_f1: number }; evaluated_at: string | null } | null;
  meme: { available: boolean; binary: MemeMetrics | null; techniques: MemeMetrics | null };
  cross_domain: unknown;
}

export interface TextModelInfo {
  key: "text";
  available: boolean;
  reason?: string;
  name?: string;
  version?: string;
  trained_at?: string | null;
  thresholds?: { binary: number; tech: number; span: number };
  max_len?: number;
  techniques?: string[];
  loaded?: boolean;
  device?: string | null;
}

export interface MemeModelInfo {
  key: "meme";
  available: boolean;
  reason?: string;
  tasks: string[];
  name?: string;
  version?: string;
  trained_at?: string | null;
}

export interface ModelInformation {
  text: TextModelInfo;
  meme: MemeModelInfo;
}

export interface HeadlineMetrics {
  model: string;
  sentence_f1: number;
  sentence_precision: number;
  sentence_recall: number;
  technique_micro_f1: number;
  span_f1: number;
  test_sentences: number | null;
  baseline_sentence_f1: number | null;
  evaluated_at: string | null;
}

export interface Overview {
  counts: { analyses: number; flagged: number; clear: number; reports: number };
  activity: { date: string; total: number; flagged: number }[];
  technique_frequency: { label: string; count: number }[];
  recent: { id: number; reference: string; kind: "text" | "meme"; excerpt: string; verdict: Verdict; confidence: number; flagged_count: number; sentence_count: number; created_at: string }[];
  latest: { id: number; reference: string; kind: "text" | "meme"; created_at: string; result: AnalysisResult } | null;
  model: HeadlineMetrics | null;
  models: ModelInformation;
}
