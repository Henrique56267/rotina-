import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'test-gemini-key';
process.env.GEMINI_MODEL = 'gemini-3.8-flash';
process.env.GROQ_API_KEY = 'test-groq-key';
process.env.GROQ_MODEL = 'openai/gpt-oss-20b';
process.env.AVENIQ_PRIMARY_PROVIDER = 'gemini';
process.env.ANTHROPIC_API_KEY = '';
process.env.OPENAI_API_KEY = '';

const originalFetch = globalThis.fetch;
after(() => {
  globalThis.fetch = originalFetch;
});

describe('Cloud LLM provider adapters', () => {
  it('streams Gemini text and reports token usage', async () => {
    let requestUrl = '';
    let requestInit: RequestInit | undefined;
    const event = {
      candidates: [{ content: { parts: [{ text: 'Olá da Gemini' }] } }],
      usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3 },
    };
    globalThis.fetch = (async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response('data: ' + JSON.stringify(event) + '\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof fetch;

    const { GeminiProvider } = await import('../server/ai/providers/gemini.js');
    const chunks: string[] = [];
    const result = await new GeminiProvider().streamChat({
      systemPrompt: 'Você é a AVENIQ.',
      messages: [{ role: 'user', content: 'Olá' }],
      locale: 'pt-BR',
    }, (chunk) => chunks.push(chunk));

    assert.match(requestUrl, /models\/gemini-3\.8-flash:streamGenerateContent/);
    assert.equal(new Headers(requestInit?.headers).get('x-goog-api-key'), 'test-gemini-key');
    assert.equal(result.provider, 'gemini');
    assert.equal(result.text, 'Olá da Gemini');
    assert.deepEqual(chunks, ['Olá da Gemini']);
    assert.equal(result.inputTokens, 5);
    assert.equal(result.outputTokens, 3);
  });

  it('streams Groq Chat Completions responses', async () => {
    let requestUrl = '';
    let requestInit: RequestInit | undefined;
    const event = { choices: [{ delta: { content: 'Olá da Groq' } }] };
    globalThis.fetch = (async (input, init) => {
      requestUrl = String(input);
      requestInit = init;
      return new Response('data: ' + JSON.stringify(event) + '\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }) as typeof fetch;

    const { GroqProvider } = await import('../server/ai/providers/groq.js');
    const chunks: string[] = [];
    const result = await new GroqProvider().streamChat({
      systemPrompt: 'Você é a AVENIQ.',
      messages: [{ role: 'user', content: 'Olá' }],
      locale: 'pt-BR',
    }, (chunk) => chunks.push(chunk));

    assert.equal(requestUrl, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(new Headers(requestInit?.headers).get('authorization'), 'Bearer test-groq-key');
    assert.equal(result.provider, 'groq');
    assert.equal(result.text, 'Olá da Groq');
    assert.deepEqual(chunks, ['Olá da Groq']);
  });

  it('places the configured preferred provider first in the fallback chain', async () => {
    const { selectProviderChain } = await import('../server/ai/router.js');
    const providers = selectProviderChain();
    assert.deepEqual(providers.map((provider) => provider.id), ['gemini', 'groq']);
  });
});
