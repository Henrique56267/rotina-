# Arquitetura — AVENIQ AI

## Visão geral

shared/types.ts                  Tipos compartilhados Frontend ↔ Backend
server/
  config.ts                      Variáveis de ambiente seguras
  db/index.ts                    SQLite (node:sqlite) + migrações + WAL + foreign keys
  security/
    crypto.ts                    scrypt + timingSafeEqual + SHA-256 + AES-256-GCM
    auth.ts                      Sessões HttpOnly/Bearer + isolamento por user_id
    rateLimit.ts                 Limitador de taxa para auth e chat
    promptGuard.ts               Defesa contra prompt injection e dados sensíveis
  ai/
    types.ts                     Interface independente de provedor
    providers/anthropic.ts       Anthropic Claude Messages API (SSE)
    providers/openai.ts          OpenAI-compatível Chat Completions (SSE)
    providers/gemini.ts          Google Gemini Developer API (SSE)
    providers/groq.ts            Groq Chat Completions (SSE)
    router.ts                    Preferência, cadeia de fallback e status
  agents/
    registry.ts                  Definição dos 10 agentes especializados
    orchestrator.ts              AVENIQ CORE: contexto, limites, SSE e fallback seguro
  modules/
    rotinaMaisLeve/index.ts      Módulo independente de hábitos e carga leve
  services/
    memoryService.ts             6 camadas, busca semântica, deduplicação e expiração
    lifeService.ts               Tarefas, agenda, conflitos, projetos e contatos
    knowledgeService.ts          Notas/documentos com busca semântica e fontes
    automationService.ts         Categorias A–D, idempotência e verificação
    connectorService.ts          Catálogo e verificação por APIs oficiais
    proactiveService.ts          Alertas contextuais e horários silenciosos
    privacyService.ts            Painel LGPD, exportação, limpeza e exclusão
    auditService.ts              Trilha de auditoria
    planService.ts               Cotas e metering
src/
  components/                    AveniqOrb, MarkdownLite
  views/                          Telas funcionais conectadas às APIs reais
tests/
  aveniq.test.ts                Testes de fluxos principais
  ai-providers.test.ts           Testes de streaming Gemini/Groq e roteamento

## Roteamento de LLMs

O AVENIQ LLM Router suporta Gemini, Groq, Anthropic e endpoints compatíveis com OpenAI. A preferência é definida por AVENIQ_PRIMARY_PROVIDER. Os provedores alternativos configurados são tentados em sequência somente antes de qualquer token ser enviado ao usuário. Uma falha após o início do streaming não alterna para outro modelo, evitando respostas duplicadas ou misturadas.

Se todos os provedores em nuvem falharem antes do primeiro token, o motor determinístico local executa operações locais compatíveis e identifica explicitamente o modo utilizado. Ele não se apresenta como modelo generativo.

## Status por fase

- Núcleo: autenticação, chat SSE, agentes, histórico e motor local transparente.
- Memória: seis camadas, busca local, deduplicação e controles de privacidade.
- Voz e idiomas: Web Speech API com consentimento e oito idiomas.
- Organização pessoal: tarefas, agenda, conflitos, Rotina Mais Leve e alertas.
- Integrações: conectores verificáveis e base OAuth.
- LLMs em nuvem: adaptadores Gemini, Groq, Anthropic e OpenAI-compatível; disponibilidade real depende de credenciais e cotas válidas.
- Multiagente: orquestrador com dez agentes e governança de ações A–D.

## Regras de publicação

1. Nunca expor chaves de API no frontend ou no repositório.
2. Configurar segredos persistentes no ambiente de hospedagem.
3. Ativar HTTPS e cookies seguros em produção.
4. Aplicar limites de uso por usuário e por provedor.
5. Testar isolamento de usuários, fallback e cancelamento antes de cada publicação.
