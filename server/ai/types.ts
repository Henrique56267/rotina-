import type { SupportedLocale } from '../../shared/types.js';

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
  provider: 'anthropic' | 'openai' | 'local';
  model: string;
  text: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AIProviderAdapter {
  readonly id: 'anthropic' | 'openai' | 'local';
  readonly label: string;
  readonly model: string;
  isConfigured(): boolean;
  streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult>;
}
