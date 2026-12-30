import type { SupportedLocale } from '../../shared/types.js';

export type AIProviderId = 'anthropic' | 'openai' | 'gemini' | 'groq' | 'local';
export type ExternalAIProviderId = Exclude<AIProviderId, 'local'>;

export interface ProviderMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamRequest {
  systemPrompt: string;
  messages: ProviderMessage[];
  locale: SupportedLocale;
  signal?: AbortSignal;
  maxTokens?: number;
}

export interface StreamResult {
  provider: AIProviderId;
  model: string;
  text: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AIProviderAdapter {
  readonly id: ExternalAIProviderId;
  readonly label: string;
  readonly model: string;
  isConfigured(): boolean;
  streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult>;
}
