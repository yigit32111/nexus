import type {ClipTimeline} from "../lib/core/clip-timeline";
import type {CompletionStatus} from "../lib/chat/completion-state";
import type {ResponseMetrics} from "../lib/core/response-metrics";
import type {WebSource} from "../lib/core/web-source";
export type AttachmentMeta = {
  name: string;
  type: string;
  size?: number;
};

export type UploadAttachment = AttachmentMeta & {
  dataUrl: string;
  clipTimeline?: ClipTimeline;
};

export type RagSource = {
  docId?: string;
  fileName: string;
  snippet: string;
};

export type Message = {
  workspaceArea?: "chat" | "work";
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  modelId?: string;
  completionStatus?: CompletionStatus;
  serverTurnId?: string;
  pendingTurn?: boolean;
  memoryExcluded?: boolean;
  turnNotice?: string;
  imageUrl?: string;
  imageAssetId?: string;
  ragSources?: RagSource[];
  webSources?: WebSource[];
  metrics?: ResponseMetrics;
  feedback?: "up" | "down";
  createdAt: number;
  attachments?: AttachmentMeta[];
};

export type Chat = {
  area?: "chat" | "work";
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
  cloudVersion?: string | null;
  pendingImport?: true;
  localReason?: "conflict" | "recovered";
  pinned?: boolean;
  archived?: boolean;
  gemId?: string;
  projectId?: string;
};

export type MemoryCategory = "Profil" | "Tercih" | "Hedef" | "Proje" | "Diğer";

export type MemoryItem = {
  id: string;
  text: string;
  category: MemoryCategory;
  createdAt: number;
  approved: boolean;
};

export type GemDocMeta = {
  id: string;
  name: string;
  size: number;
  chunkCount: number;
};

export type Gem = {
  id: string;
  name: string;
  description: string;
  instruction: string;
  icon: "code" | "search" | "pen" | "graduation" | "sparkles";
  model?: string;
  builtIn?: boolean;
  documents?: GemDocMeta[];
};

export type ModelInfo = {
  personal?:boolean;
  providerId?:string;
  id: string;
  name: string;
  description?: string;
  contextLength?: number;
  free?: boolean;
  available?: boolean;
  vision?: boolean;
  nativeVideo?: boolean;
  supportedParameters?: string[];
  costPerMillion?: {input: number; output: number};
};

export type CanvasVersion = {
  id: string;
  label: string;
  content: string;
  createdAt: number;
};

export type CanvasDoc = {
  title: string;
  language: string;
  content: string;
  versions?: CanvasVersion[];
  activeVersionIndex?: number;
  shareId?: string;
};

export type UsageStats = {
  totalMessages: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  totalImages: number;
  byModel: Record<string, { messages: number; tokens: number }>;
  daily: Record<string, number>;
};

import type {Appearance} from "../lib/core/appearance";
import type {ChatSpendingPreference} from "../lib/core/chat-spending";

export type Prefs = {
  memoryItems: MemoryItem[];
  memoryPins?: string[];
  memoryForgetBefore?: number;
  projectResearch?: boolean;
  memoryMode: "hybrid" | "manual" | "off";
  autoMemoryExtract: boolean;
  cloudMemory?: boolean;
  openaiMemory?: boolean;
  historyRecall: boolean;
  smartContext?: boolean;
  semanticEmbeddings?: boolean;
  style: "balanced" | "concise" | "detailed";
  tone: "natural" | "friendly" | "professional";
  thinkingMode: "fast" | "balanced" | "deep";
  chatSpendingPreference?: ChatSpendingPreference;
  temperature: number;
  model: string;
  favoriteModelIds?: string[];
  theme: "dark" | "light";
  appearance?:Appearance;
  voiceResponses: boolean;
  systemPrompt: string;
  webSearch: boolean;
  intelligenceMode?: "auto" | "manual";
  webAccess?: boolean;
  multiStepResearch?: boolean;
  compressWebContext?: boolean;
  searchCache?: boolean;
  responseCache?: boolean;
  promptVersions?: {id:string;text:string;createdAt:number}[];
  codeExecution: boolean;
  gems: Gem[];
  usageStats: UsageStats;
};

export const EMPTY_USAGE_STATS: UsageStats = {
  totalMessages: 0,
  totalPromptTokens: 0,
  totalCompletionTokens: 0,
  totalImages: 0,
  byModel: {},
  daily: {},
};

export const BUILTIN_GEMS: Gem[] = [
  {
    id: "gem-code-architect",
    name: "Kod Mimarı",
    description: "Temiz, ölçeklenebilir ve üretim seviyesinde kod yazar.",
    instruction:
      "Sen kıdemli bir yazılım mimarısın. Her zaman tip güvenli, modüler, performanslı ve kenar durumları (edge-case) düşünülmüş kod üret. Gereksiz açıklamalar yerine doğrudan uygulanabilir çözümler ve kısa mimari gerekçeler sun.",
    icon: "code",
    builtIn: true,
  },
  {
    id: "gem-deep-analyst",
    name: "Derin Analist",
    description: "Karşılaştırmalı tablolar ve yapılandırılmış raporlar hazırlar.",
    instruction:
      "Sen analitik bir araştırma uzmanısın. Konuları artıları, eksileri, riskleri ve alternatifleriyle birlikte yapılandırılmış başlıklar ve Markdown tabloları kullanarak derinlemesine analiz et.",
    icon: "search",
    builtIn: true,
  },
  {
    id: "gem-editor",
    name: "Yazım Editörü",
    description: "Metinleri akıcı, ikna edici ve kusursuz hale getirir.",
    instruction:
      "Sen profesyonel bir içerik editörüsün. Kullanıcının verdiği metinleri dilbilgisi, akıcılık, ton ve etki açısından iyileştir. Gerektiğinde farklı ton seçenekleri (resmi, samimi, kısa) sun.",
    icon: "pen",
    builtIn: true,
  },
  {
    id: "gem-tutor",
    name: "Öğrenme Koçu",
    description: "Karmaşık konuları sıfırdan, örneklerle öğretir.",
    instruction:
      "Sen sabırlı ve etkili bir eğitmensin. Karmaşık kavramları önce günlük hayattan bir benzetme ile açıkla, ardından teknik detaylara geç ve sonunda kullanıcının bilgisini pekiştirecek kısa bir soru sor.",
    icon: "graduation",
    builtIn: true,
  },
];

export const DEFAULT_PREFS: Prefs = {
  memoryItems: [],
  memoryMode: "hybrid",
  autoMemoryExtract: true,
  cloudMemory: false,
  openaiMemory: false,
  historyRecall: false,
  smartContext: true,
  semanticEmbeddings: false,
  style: "balanced",
  tone: "natural",
  thinkingMode: "balanced",
  temperature: 0.7,
  model: "auto",
  theme: "dark",
  appearance:{accent:"default",density:"comfortable",motion:"system"},
  voiceResponses: false,
  systemPrompt: "",
  webSearch: false,
  intelligenceMode: "auto",
  webAccess: true,
  codeExecution: false,
  gems: [],
  usageStats: EMPTY_USAGE_STATS,
};

export const INTRO_MESSAGE: Message = {
  id: "intro",
  role: "assistant",
  content:
    "Merhaba, ben NEXUS 6.3. Soru sorabilir, Gem bilgi bankana doküman yükleyebilir, Canvas 2.0 ile canlı React uygulamaları çalıştırabilir, yüklediğin görselleri analiz edebilir veya NEXUS Live ile sesli sohbet edebilirsin.",
  createdAt: Date.now(),
};
