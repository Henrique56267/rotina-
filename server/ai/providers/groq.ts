import { config } from '../../config.js';
import type { AIProviderAdapter, StreamRequest, StreamResult } from '../types.js';

/** Groq Cloud adapter using its OpenAI-compatible Chat Completions SSE API. */
export class GroqProvider implements AIProviderAdapter {
  readonly id = 'groq' as const;
  readonly label = 'Groq';
  readonly model = config.groq.model;

  isConfigured(): boolean {
    return Boolean(config.groq.apiKey);
  }

  async streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult> {
    if (!this.isConfigured()) throw new Error('GROQ_API_KEY is not configured');

    const response = await fetch(`${config.groq.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.groq.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        stream: true,
        messages: [
          { role: 'system', content: req.systemPrompt },
          ...req.messages.map((message) => ({ role: message.role, content: message.content })),
        ],
      }),
      signal: req.signal,
    });

    if (!response.ok || !response.body) {
      const details = await response.text().catch(() => '');
      throw new Error(`Groq API error HTTP ${response.status}: ${details.slice(0, 240)}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    const consumeLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try {
        const event = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string | null } }> };
        const chunk = event.choices?.[0]?.delta?.content;
        if (typeof chunk === 'string' && chunk.length > 0) {
          fullText += chunk;
          onToken(chunk);
        }
      } catch {
        // Ignore malformed SSE keepalives.
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) consumeLine(line);
    }
    if (buffer.trim()) consumeLine(buffer);

    return { provider: 'groq', model: this.model, text: fullText };
  }
}
