import { config } from '../../config.js';
import type { AIProviderAdapter, StreamRequest, StreamResult } from '../types.js';

/** Google Gemini Developer API adapter with server-side SSE streaming. */
export class GeminiProvider implements AIProviderAdapter {
  readonly id = 'gemini' as const;
  readonly label = 'Google Gemini';
  readonly model = config.gemini.model;

  isConfigured(): boolean {
    return Boolean(config.gemini.apiKey);
  }

  async streamChat(req: StreamRequest, onToken: (chunk: string) => void): Promise<StreamResult> {
    if (!this.isConfigured()) throw new Error('GEMINI_API_KEY is not configured');

    const url = `${config.gemini.baseUrl}/models/${encodeURIComponent(this.model)}:streamGenerateContent?alt=sse`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.gemini.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: req.messages.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.content }],
        })),
        generationConfig: { maxOutputTokens: req.maxTokens ?? 1500 },
      }),
      signal: req.signal,
    });

    if (!response.ok || !response.body) {
      const details = await response.text().catch(() => '');
      throw new Error(`Gemini API error HTTP ${response.status}: ${details.slice(0, 240)}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;

    const consumeLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try {
        const event = JSON.parse(payload) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };
        for (const part of event.candidates?.[0]?.content?.parts ?? []) {
          if (typeof part.text === 'string' && part.text.length > 0) {
            fullText += part.text;
            onToken(part.text);
          }
        }
        if (typeof event.usageMetadata?.promptTokenCount === 'number') inputTokens = event.usageMetadata.promptTokenCount;
        if (typeof event.usageMetadata?.candidatesTokenCount === 'number') outputTokens = event.usageMetadata.candidatesTokenCount;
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

    return { provider: 'gemini', model: this.model, text: fullText, inputTokens, outputTokens };
  }
}
