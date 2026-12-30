import React, { useEffect, useState } from 'react';
import { Brain, Plus, Search, Trash2, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { MemoryItem, MemoryLayer } from '../../shared/types';

const LAYERS: Array<{ id: MemoryLayer; label: string }> = [
  { id: 'long_term', label: 'Longo prazo' },
  { id: 'preference', label: 'Preferências' },
  { id: 'activity', label: 'Atividades' },
  { id: 'temporal', label: 'Temporal' },
  { id: 'session', label: 'Sessões' },
  { id: 'conversation', label: 'Conversa' },
];

export const MemoryView: React.FC = () => {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [filterLayer, setFilterLayer] = useState<string>('');
  const [query, setQuery] = useState('');

  const [layer, setLayer] = useState<MemoryLayer>('long_term');
  const [key, setKey] = useState('');
  const [content, setContent] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');

  const loadMemories = async (q = query, l = filterLayer) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (l) params.set('layer', l);
    const data = await apiRequest<{ memories: MemoryItem[] }>(`/api/memories?${params.toString()}`);
    setMemories(data.memories);
  };

  useEffect(() => {
    loadMemories().catch(() => {});
  }, []);

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/memories', {
      method: 'POST',
      body: JSON.stringify({
        layer,
        key,
        content,
        isSensitive,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    });
    setKey('');
    setContent('');
    setIsSensitive(false);
    setExpiresAt('');
    await loadMemories();
  };

  const toggleEnabled = async (item: MemoryItem) => {
    await apiRequest(`/api/memories/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !item.enabled }),
    });
    await loadMemories();
  };

  const removeMemory = async (id: string) => {
    await apiRequest(`/api/memories/${id}`, { method: 'DELETE' });
    await loadMemories();
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>AVENIQ MEMORY — Memória Contextual (6 camadas)</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Memória transparente e controlada por você, com origem, confiança, validade temporal e deduplicação automática.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={addMemory} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-title"><Plus size={16} /> Preservar nova memória</div>
          <div className="field">
            <label>Camada</label>
            <select className="select" value={layer} onChange={(e) => setLayer(e.target.value as MemoryLayer)}>
              {LAYERS.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Chave / Assunto</label>
            <input className="input" required value={key} onChange={(e) => setKey(e.target.value)} placeholder="Ex.: Horário de foco" />
          </div>
          <div className="field">
            <label>Informação</label>
            <textarea className="textarea" required value={content} onChange={(e) => setContent(e.target.value)} placeholder="Ex.: Prefiro reuniões apenas após as 10h da manhã." />
          </div>
          <div className="field">
            <label>Validade opcional</label>
            <input type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
          </div>
          <label className="row-inline" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            <input type="checkbox" checked={isSensitive} onChange={(e) => setIsSensitive(e.target.checked)} />
            Marcar como dado sensível (controle adicional)
          </label>
          <button type="submit" className="btn btn-primary">Salvar memória</button>
        </form>

        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="row-inline">
            <input
              className="input"
              style={{ flex: 1 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca semântica nas memórias..."
            />
            <select
              className="select"
              style={{ width: 150 }}
              value={filterLayer}
              onChange={(e) => {
                setFilterLayer(e.target.value);
                loadMemories(query, e.target.value);
              }}
            >
              <option value="">Todas camadas</option>
              {LAYERS.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>
            <button className="btn btn-secondary" onClick={() => loadMemories(query, filterLayer)}>
              <Search size={15} />
            </button>
          </div>

          <div className="item-list">
            {memories.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                Nenhuma memória registrada.
              </p>
            ) : (
              memories.map((m) => (
                <div key={m.id} className="item-row" style={{ opacity: m.enabled ? 1 : 0.55 }}>
                  <div>
                    <div className="row-inline" style={{ marginBottom: 4 }}>
                      <Brain size={14} style={{ color: 'var(--cyan)' }} />
                      <strong>{m.key}</strong>
                      <span className="badge badge-violet">{m.layer}</span>
                      {m.isSensitive && (
                        <span className="badge badge-amber">
                          <ShieldAlert size={11} /> Sensível
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{m.content}</p>
                    <p style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      Origem: {m.source} · Confiança: {Math.round(m.confidence * 100)}%
                      {m.expiresAt ? ` · Expira: ${new Date(m.expiresAt).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <div className="row-inline">
                    <button
                      className={`switch ${m.enabled ? 'on' : ''}`}
                      onClick={() => toggleEnabled(m)}
                      aria-label="Ativar ou desativar memória"
                    />
                    <button className="btn btn-ghost btn-sm" onClick={() => removeMemory(m.id)} aria-label="Excluir memória">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
};
