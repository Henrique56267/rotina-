import { config } from '../../config.js';
import type { AIProviderAdapter, StreamRequest, StreamResult } from '../types.js';

/**
 * Official Anthropic Claude Messages API adapter (streaming SSE).
 * Docs: https://docs.anthropic.com/en/api/messages
 */
export class AnthropicProvider implements AIProviderAdapter {
  readonly id = 'anthropic' as const;
  readonly label = 'Anthropic Claude';
  readonly model = config.anthropic.model;

  isConfigured(): boolean {
    return Boolean(config.anthropic.apiKey);
  }

  async streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult> {
    if (!this.isConfigured()) {
      throw new Error('ANTHROPIC_API_KEY is not configured');
    }

    const res = await fetch(`${config.anthropic.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.anthropic.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        system: req.systemPrompt,
        stream: true,
        messages: req.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
      signal: req.signal,
    });

    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic API error HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let inputTokens = 0;
    let outputTokens = 0;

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
            type?: string;
            delta?: { type?: string; text?: string };
            message?: { usage?: { input_tokens?: number } };
            usage?: { output_tokens?: number };
          };

          if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
            fullText += event.delta.text;
            onToken(event.delta.text);
          } else if (event.type === 'message_start' && event.message?.usage?.input_tokens) {
            inputTokens = event.message.usage.input_tokens;
          } else if (event.type === 'message_delta' && event.usage?.output_tokens) {
            outputTokens = event.usage.output_tokens;
          }
        } catch {
          // Ignore non-JSON keepalive lines
        }
      }
    }

    return {
      provider: 'anthropic',
      model: this.model,
      text: fullText,
      inputTokens,
      outputTokens,
    };
  }
}
