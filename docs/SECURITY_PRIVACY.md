# Segurança e Privacidade — AVENIQ AI

A plataforma foi projetada com **privacy by design** alinhada à LGPD.

## Controles implementados

- **Senhas**: hash `crypto.scryptSync` com salt aleatório de 16 bytes por usuário e comparação `timingSafeEqual`.
- **Sessões**: token aleatório de 32 bytes armazenado apenas como hash SHA-256 no SQLite; enviado via cookie `HttpOnly` + `SameSite=Lax`.
- **Credenciais de conectores**: criptografadas em repouso com **AES-256-GCM** e nunca incluídas na exportação JSON.
- **Isolamento de usuários**: todas as consultas ao banco aplicam filtro explícito por `user_id` obtido da sessão verificada.
- **Defesa contra prompt injection**: heurísticas de detecção + encapsulamento de documentos do usuário em `<untrusted_data>`.
- **Dados sensíveis na memória**: padrões sensíveis são sinalizados e **bloqueados** de armazenamento automático inferido.
- **Governança de ações (Categorias A–D)**:
  - **A**: Consulta autorizada.
  - **B**: Ação interna reversível (exige confirmação na fila).
  - **C**: Ação externa (exige confirmação explícita).
  - **D**: Ação de alto impacto (exige confirmação + reautenticação de senha).
  - Nenhuma ação é marcada como concluída sem verificação pós-execução.
- **Auditoria**: logins, alterações de permissão, memórias, propostas/execuções, conectores, exportações e limpezas ficam registrados em `audit_logs`.
- **Direitos LGPD**: disponíveis no painel **"Minha privacidade e meus acessos"** (visualização, alteração de permissões, exportação JSON, limpeza seletiva e exclusão definitiva de conta).

## Recomendações para produção

1. Definir `NODE_ENV=production`, `AVENIQ_SESSION_SECRET` e `AVENIQ_ENCRYPTION_KEY` com 32+ bytes aleatórios.
2. Servir exclusivamente via HTTPS (ativa cookie `Secure`).
3. Para escala multi-instância, substituir SQLite por PostgreSQL preservando a camada de repositórios em `server/services/`.
