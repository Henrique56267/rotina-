# Integrações e Credenciais — AVENIQ AI

A AVENIQ AI **nunca simula conexões externas**. Cada integração só é marcada como `connected` após uma chamada real de verificação à API oficial.

## 1. Provedores de IA

### Anthropic Claude (Principal)
Configure no `.env`:
```env
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-20250514
AVENIQ_PRIMARY_PROVIDER=anthropic
```
Documentação oficial: https://docs.anthropic.com/en/api/messages

### OpenAI (ou gateway compatível)
```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1
```
Documentação oficial: https://platform.openai.com/docs/api-reference/chat

> Sem nenhuma chave configurada, o servidor ativa automaticamente o **Motor Local Determinístico** e exibe o aviso correspondente na interface.

## 2. Conectores com verificação real imediata (pelo usuário na tela Integrações)

| Conector | Autenticação | Observação |
|----------|--------------|------------|
| **Open-Meteo** | Pública (sem chave) | Consulta real de clima por latitude/longitude. |
| **GitHub** | Personal Access Token | Validado em `api.github.com/user` e criptografado com AES-256-GCM. |
| **Notion** | Internal Integration Token | Validado em `api.notion.com/v1/users/me`. |
| **Telegram Bot API** | Token oficial `@BotFather` | Validado em `getMe` (não acessa conta pessoal). |
| **Home Assistant** | URL + Long-Lived Access Token | Validado em `/api/` da sua instância. |

## 3. Conectores OAuth (exigem app cadastrado e variáveis no servidor)

| Plataforma | Variáveis de ambiente necessárias | Escopos mínimos |
|------------|-----------------------------------|------------------|
| Google (Calendar, Gmail, Drive) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | `calendar.readonly`, `calendar.events`, `gmail.readonly`, `gmail.compose`, `drive.readonly` |
| Microsoft (Outlook, Teams, OneDrive) | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_REDIRECT_URI` | `Mail.Read`, `Calendars.ReadWrite`, `OnlineMeetings.Read`, `Files.Read` |
| Slack | `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` | `channels:read`, `chat:write` |
| Dropbox | `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` | `files.metadata.read`, `files.content.read` |
| WhatsApp Business Platform | `WHATSAPP_BUSINESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | `whatsapp_business_messaging` (apenas conta comercial oficial Meta; não acessa WhatsApp pessoal) |

## 4. Limitações respeitadas

- Não há acesso oculto ao WhatsApp pessoal, e-mail sem OAuth, microfone ou recursos do sistema operacional.
- O microfone só é acionado quando o usuário habilita explicitamente o consentimento em **Voz Natural** ou **Privacidade e Acessos**.
- Em produção, configure `AVENIQ_SESSION_SECRET` e `AVENIQ_ENCRYPTION_KEY` persistentes (`openssl rand -hex 32`).
