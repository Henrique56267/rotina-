import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Square,
  Plus,
  Trash2,
  Mic,
  CheckCircle2,
  XCircle,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { apiRequest, streamChatMessage } from '../lib/api';
import { getDict } from '../lib/i18n';
import { AveniqOrb } from '../components/AveniqOrb';
import { MarkdownLite } from '../components/MarkdownLite';
import type {
  ActionRecord,
  AgentId,
  ChatMessage,
  Conversation,
  ProviderStatusInfo,
  SupportedLocale,
} from '../../shared/types';

interface ChatViewProps {
  locale: SupportedLocale;
  providers: ProviderStatusInfo[];
  onGoToVoice: () => void;
  onActionsChanged: () => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  locale,
  providers,
  onGoToVoice,
  onActionsChanged,
}) => {
  const dict = getDict(locale);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [activeAgents, setActiveAgents] = useState<AgentId[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [proposedActions, setProposedActions] = useState<ActionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeProvider = providers.find((p) => p.active);

  const loadConversations = async () => {
    const data = await apiRequest<{ conversations: Conversation[] }>('/api/chat/conversations');
    setConversations(data.conversations);
    return data.conversations;
  };

  const loadMessages = async (convId: string) => {
    const data = await apiRequest<{ messages: ChatMessage[] }>(
      `/api/chat/conversations/${convId}/messages`
    );
    setMessages(data.messages);
  };

  useEffect(() => {
    loadConversations()
      .then((list) => {
        if (list.length > 0 && !activeConvId) {
          setActiveConvId(list[0].id);
          loadMessages(list[0].id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const handleSelectConversation = async (id: string) => {
    setActiveConvId(id);
    setProposedActions([]);
    setError(null);
    await loadMessages(id);
  };

  const handleNewConversation = () => {
    setActiveConvId(undefined);
    setMessages([]);
    setProposedActions([]);
    setError(null);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await apiRequest(`/api/chat/conversations/${id}`, { method: 'DELETE' });
    const list = await loadConversations();
    if (activeConvId === id) {
      if (list.length > 0) {
        setActiveConvId(list[0].id);
        loadMessages(list[0].id);
      } else {
        handleNewConversation();
      }
    }
  };

  const handleStop = async () => {
    abortRef.current?.abort();
    if (activeRunId) {
      await apiRequest(`/api/automation/runs/${activeRunId}/cancel`, { method: 'POST' }).catch(() => {});
    }
    setStreaming(false);
    setStatusLabel('Execução interrompida pelo usuário.');
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || streaming) return;

    setError(null);
    setInput('');
    setStreaming(true);
    setStatusLabel('AVENIQ CORE analisando solicitação...');
    setActiveAgents(['core']);

    const tempUserId = `tmp-u-${Date.now()}`;
    const tempAsstId = `tmp-a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        conversationId: activeConvId || 'pending',
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      },
      {
        id: tempAsstId,
        conversationId: activeConvId || 'pending',
        role: 'assistant',
        content: '',
        agentsUsed: ['core'],
        sources: [],
        createdAt: new Date().toISOString(),
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let resolvedConvId = activeConvId;

      await streamChatMessage({
        conversationId: activeConvId,
        message: text,
        signal: controller.signal,
        onEvent: (ev) => {
          if (typeof ev.data.conversationId === 'string' && !resolvedConvId) {
            resolvedConvId = ev.data.conversationId;
            setActiveConvId(resolvedConvId);
          }
          if (ev.type === 'meta') {
            setActiveRunId(String(ev.data.runId || ''));
            if (Array.isArray(ev.data.agentsUsed)) {
              setActiveAgents(ev.data.agentsUsed as AgentId[]);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAsstId ? { ...m, agentsUsed: ev.data.agentsUsed as AgentId[] } : m
                )
              );
            }
          } else if (ev.type === 'status') {
            setStatusLabel(String(ev.data.label || ''));
          } else if (ev.type === 'sources' && Array.isArray(ev.data.sources)) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId ? { ...m, sources: ev.data.sources as ChatMessage['sources'] } : m
              )
            );
          } else if (ev.type === 'token' && typeof ev.data.text === 'string') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAsstId ? { ...m, content: m.content + String(ev.data.text) } : m
              )
            );
          } else if (ev.type === 'action_proposal' && ev.data.action) {
            setProposedActions((prev) => [ev.data.action as ActionRecord, ...prev]);
            onActionsChanged();
          } else if (ev.type === 'error') {
            setError(String(ev.data.message || 'Erro ao gerar resposta.'));
          }
        },
      });

      await loadConversations();
      if (resolvedConvId) {
        await loadMessages(resolvedConvId);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Falha na comunicação.');
      }
    } finally {
      setStreaming(false);
      setActiveRunId(null);
      abortRef.current = null;
    }
  };

  const handleActionDecision = async (actionId: string, decision: 'approve' | 'reject') => {
    try {
      const endpoint = `/api/automation/actions/${actionId}/${decision}`;
      const res = await apiRequest<{ action: ActionRecord }>(endpoint, { method: 'POST' });
      setProposedActions((prev) => prev.map((a) => (a.id === actionId ? res.action : a)));
      onActionsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao atualizar ação.');
    }
  };

  const quickPrompts =
    locale === 'en'
      ? [
          'Good morning, AVENIQ',
          'What do I have today?',
          "I'm running late",
          'Create task: Review weekly goals',
          'Search memory',
        ]
      : [
          'Bom dia, AVENIQ',
          'O que eu tenho para hoje?',
          'Estou atrasado',
          'Crie uma tarefa: Revisar metas da semana',
          'Prepare um rascunho para João sobre a reunião',
          'Pesquise na memória',
        ];

  return (
    <div className="chat-layout">
      <aside className="conv-panel" aria-label="Conversas">
        <button className="btn btn-primary btn-sm" onClick={handleNewConversation} style={{ width: '100%' }}>
          <Plus size={15} /> {dict.common.newChat}
        </button>
        <div className="conv-list">
          {conversations.length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '12px 6px' }}>
              {dict.common.empty}
            </p>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                role="button"
                tabIndex={0}
                className={`conv-item ${activeConvId === c.id ? 'active' : ''}`}
                onClick={() => handleSelectConversation(c.id)}
                onKeyDown={(e) => e.key === 'Enter' && handleSelectConversation(c.id)}
              >
                <span className="conv-item-title">{c.title}</span>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: 4, border: 'none' }}
                  onClick={(e) => handleDeleteConversation(c.id, e)}
                  aria-label="Excluir conversa"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      <section className="chat-main">
        <div className="chat-messages">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <AveniqOrb state={streaming ? 'processing' : 'idle'} size={90} />
              <h2 style={{ fontSize: '1.5rem' }}>AVENIQ CORE</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>
                {activeProvider?.id === 'local'
                  ? 'Motor local ativo: consulte sua agenda, tarefas e memórias, e crie propostas com aprovação. Configure GEMINI_API_KEY (Google AI Studio) ou GROQ_API_KEY (Groq Cloud) nos segredos do servidor para ativar a conversa generativa.'
                  : `Conectado ao provedor ${activeProvider?.label} (${activeProvider?.model}) com orquestração multiagente.`}
              </p>
              <div className="quick-prompts">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    className="btn btn-secondary btn-sm"
                    onClick={() => sendMessage(prompt)}
                  >
                    <Sparkles size={13} style={{ color: 'var(--cyan)' }} />
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <article key={m.id} className={`msg-row ${m.role}`}>
                <div className="msg-bubble">
                  {m.role === 'assistant' ? (
                    <MarkdownLite content={m.content || '...'} />
                  ) : (
                    <span>{m.content}</span>
                  )}
                </div>
                {m.role === 'assistant' && (
                  <div className="msg-meta">
                    {(m.agentsUsed || []).map((a) => (
                      <span key={a} className="badge badge-blue">
                        {a.toUpperCase()}
                      </span>
                    ))}
                    {m.provider && <span className="badge">{m.provider}</span>}
                    {m.sources && m.sources.length > 0 && (
                      <span className="badge badge-cyan">{m.sources.length} fonte(s)</span>
                    )}
                  </div>
                )}
              </article>
            ))
          )}

          {proposedActions.map((act) => (
            <div key={act.id} className="card" style={{ borderColor: 'rgba(245,158,11,0.45)', maxWidth: 640 }}>
              <div className="card-header" style={{ marginBottom: 8 }}>
                <div className="card-title">
                  <ShieldAlert size={18} style={{ color: 'var(--warning)' }} />
                  <span>Proposta de Ação (Categoria {act.category})</span>
                </div>
                <span className={`badge ${act.status === 'completed' ? 'badge-green' : act.status === 'rejected' ? 'badge-red' : 'badge-amber'}`}>
                  {act.status}
                </span>
              </div>
              <p style={{ fontWeight: 600, marginBottom: 4 }}>{act.objective}</p>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
                {act.impact}
              </p>
              {act.status === 'pending_approval' && (
                <div className="row-inline">
                  <button
                    className="btn btn-success btn-sm"
                    onClick={() => handleActionDecision(act.id, 'approve')}
                  >
                    <CheckCircle2 size={14} /> {dict.common.approve}
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => handleActionDecision(act.id, 'reject')}
                  >
                    <XCircle size={14} /> {dict.common.reject}
                  </button>
                </div>
              )}
              {act.status === 'completed' && act.verified && (
                <p style={{ fontSize: '0.8rem', color: 'var(--success)' }}>
                  Execução verificada no sistema.
                </p>
              )}
            </div>
          ))}

          {error && (
            <div className="alert-banner error" role="alert">
              <span>{error}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {streaming && (
          <div className="chat-status-bar">
            <div className="row-inline">
              <span>{statusLabel}</span>
              {activeAgents.map((a) => (
                <span key={a} className="badge badge-cyan">
                  {a.toUpperCase()}
                </span>
              ))}
            </div>
            <button className="btn btn-danger btn-sm" onClick={handleStop}>
              <Square size={12} /> {dict.common.stop}
            </button>
          </div>
        )}

        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
        >
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onGoToVoice}
            title="Abrir modo de voz natural"
            aria-label="Modo de voz"
          >
            <Mic size={17} style={{ color: 'var(--cyan)' }} />
          </button>
          <textarea
            className="textarea"
            style={{ minHeight: 44, maxHeight: 140 }}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              locale === 'en'
                ? 'Talk naturally to AVENIQ AI...'
                : 'Converse naturalmente com a AVENIQ AI...'
            }
          />
          <button type="submit" className="btn btn-primary" disabled={streaming || !input.trim()}>
            <Send size={16} />
            {dict.common.send}
          </button>
        </form>
      </section>
    </div>
  );
};
