import { config } from '../../config.js';
import type { AIProviderAdapter, StreamRequest, StreamResult } from '../types.js';

/**
 * OpenAI-compatible Chat Completions streaming adapter.
 * Also supports compatible gateways (Azure OpenAI, OpenRouter, local vLLM/Ollama) via OPENAI_BASE_URL.
 * Docs: https://platform.openai.com/docs/api-reference/chat
 */
export class OpenAIProvider implements AIProviderAdapter {
  readonly id = 'openai' as const;
  readonly label = 'OpenAI (compatível)';
  readonly model = config.openai.model;

  isConfigured(): boolean {
    return Boolean(config.openai.apiKey);
  }

  async streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult> {
    if (!this.isConfigured()) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const res = await fetch(`${config.openai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openai.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        stream: true,
        messages: [
          { role: 'system', content: req.systemPrompt },
          ...req.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
      signal: req.signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw new Error(`OpenAI API error HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;

        try {
          const event = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const chunk = event.choices?.[0]?.delta?.content;
          if (chunk) {
            fullText += chunk;
            onToken(chunk);
          }
        } catch {
          // Ignore malformed keepalives
        }
      }
    }

    return {
      provider: 'openai',
      model: this.model,
      text: fullText,
    };
  }
}
