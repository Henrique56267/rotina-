# Integrações e Credenciais — AVENIQ AI

A AVENIQ AI nunca simula conexões externas. Cada integração só é marcada como conectada após uma chamada real à API oficial.

## 1. Provedores de IA em nuvem

As chaves devem existir somente no ambiente do servidor. Nunca as coloque em variáveis VITE_*, código do navegador ou arquivos versionados.

### Google Gemini Developer API
Variáveis:
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta

Crie a chave no https://aistudio.google.com/.
Documentação: https://ai.google.dev/gemini-api/docs

### Groq Cloud
Variáveis:
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-20b
GROQ_BASE_URL=https://api.groq.com/openai/v1

Crie a chave em https://console.groq.com/.
Modelos ativos e limites: https://console.groq.com/docs/models
Documentação: https://console.groq.com/docs/text-chat

### Anthropic Claude
Variáveis:
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-4-20250514
ANTHROPIC_BASE_URL=https://api.anthropic.com

Documentação: https://docs.anthropic.com/en/api/messages

### OpenAI ou gateway compatível
Variáveis:
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1

Documentação: https://platform.openai.com/docs/api-reference/chat

### Roteamento e fallback
AVENIQ_PRIMARY_PROVIDER aceita gemini, groq, anthropic, openai ou local. O provedor preferido é tentado primeiro, seguido pelos demais provedores configurados.

O fallback para outro LLM só acontece antes do primeiro token. Se a transmissão já começou e falhar, a execução é interrompida explicitamente para evitar concatenar respostas de modelos diferentes. Se todos os LLMs falharem antes de produzir texto, o motor determinístico local assume e a interface identifica esse modo.

Gratuidade não é garantida pelo código: cotas, preços, modelos disponíveis e condições de uso dependem da conta e podem mudar. Consulte os painéis e as páginas oficiais de cada provedor.

## 2. Conectores com verificação real imediata

| Conector | Autenticação | Observação |
|---|---|---|
| Open-Meteo | Pública (sem chave) | Consulta real de clima por latitude/longitude. |
| GitHub | Personal Access Token | Validado em api.github.com/user e criptografado com AES-256-GCM. |
| Notion | Internal Integration Token | Validado em api.notion.com/v1/users/me. |
| Telegram Bot API | Token oficial @BotFather | Validado em getMe; não acessa conta pessoal. |
| Home Assistant | URL + Long-Lived Access Token | Validado em /api/ da instância. |

## 3. Conectores OAuth

| Plataforma | Variáveis de ambiente necessárias | Escopos mínimos |
|---|---|---|
| Google (Calendar, Gmail, Drive) | GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI | calendar.readonly, calendar.events, gmail.readonly, gmail.compose, drive.readonly |
| Microsoft (Outlook, Teams, OneDrive) | MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_REDIRECT_URI | Mail.Read, Calendars.ReadWrite, OnlineMeetings.Read, Files.Read |
| Slack | SLACK_CLIENT_ID, SLACK_CLIENT_SECRET | channels:read, chat:write |
| Dropbox | DROPBOX_CLIENT_ID, DROPBOX_CLIENT_SECRET | files.metadata.read, files.content.read |
| WhatsApp Business Platform | WHATSAPP_BUSINESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID | whatsapp_business_messaging; apenas conta comercial oficial Meta |

## 4. Limitações e segurança

- Não há acesso oculto ao WhatsApp pessoal, e-mail sem OAuth, microfone ou recursos do sistema operacional.
- O microfone só é acionado quando o usuário habilita explicitamente o consentimento em Voz Natural ou Privacidade e Acessos.
- Em produção, configure AVENIQ_SESSION_SECRET e AVENIQ_ENCRYPTION_KEY persistentes (gere com openssl rand -hex 32).
- Use limites de uso e orçamento nos provedores de LLM; nunca presuma disponibilidade ilimitada.
