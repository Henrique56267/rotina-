import { config } from '../config.js';
import type { ProviderStatusInfo } from '../../shared/types.js';
import type { AIProviderAdapter } from './types.js';
import { AnthropicProvider } from './providers/anthropic.js';
import { OpenAIProvider } from './providers/openai.js';

export function getExternalProviders(): AIProviderAdapter[] {
  return [new AnthropicProvider(), new OpenAIProvider()];
}

export function selectActiveProvider(): AIProviderAdapter | null {
  const anthropic = new AnthropicProvider();
  const openai = new OpenAIProvider();

  if (config.primaryProvider === 'local') return null;
  if (config.primaryProvider === 'openai') {
    if (openai.isConfigured()) return openai;
    if (anthropic.isConfigured()) return anthropic;
    return null;
  }
  if (anthropic.isConfigured()) return anthropic;
  if (openai.isConfigured()) return openai;
  return null;
}

export function getProviderStatuses(): ProviderStatusInfo[] {
  const anthropic = new AnthropicProvider();
  const openai = new OpenAIProvider();
  const active = selectActiveProvider();

  return [
    {
      id: 'anthropic',
      label: anthropic.label,
      model: anthropic.model,
      configured: anthropic.isConfigured(),
      active: active?.id === 'anthropic',
      supportsStreaming: true,
      note: anthropic.isConfigured()
        ? 'Pronto para conversação generativa em streaming via Messages API.'
        : 'Defina ANTHROPIC_API_KEY no ambiente para ativar o Claude como provedor principal.',
    },
    {
      id: 'openai',
      label: openai.label,
      model: openai.model,
      configured: openai.isConfigured(),
      active: active?.id === 'openai',
      supportsStreaming: true,
      note: openai.isConfigured()
        ? 'Pronto para uso ou fallback via API compatível com OpenAI.'
        : 'Opcional: defina OPENAI_API_KEY (e OPENAI_BASE_URL se usar gateway compatível).',
    },
    {
      id: 'local',
      label: 'Motor Local Determinístico AVENIQ',
      model: 'local-rules-v1',
      configured: true,
      active: active === null,
      supportsStreaming: true,
      note:
        active === null
          ? 'Ativo porque nenhuma chave de LLM externa está configurada. Executa comandos reais no banco local sem simular inteligência generativa.'
          : 'Disponível como fallback transparente caso o provedor externo esteja indisponível.',
    },
  ];
}
