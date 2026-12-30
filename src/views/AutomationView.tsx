import React, { useEffect, useState } from 'react';
import {
  Cpu,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Square,
  History,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ActionRecord, AgentRun, AuditLogItem } from '../../shared/types';

interface AgentDef {
  id: string;
  name: string;
  role: string;
  description: string;
  allowedCategories: string[];
}

export const AutomationView: React.FC<{ onActionsChanged: () => void }> = ({ onActionsChanged }) => {
  const [tab, setTab] = useState<'actions' | 'runs' | 'agents' | 'audit'>('actions');
  const [actions, setActions] = useState<ActionRecord[]>([]);
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [agents, setAgents] = useState<AgentDef[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [reauthPassword, setReauthPassword] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const [a, r, ag, l] = await Promise.all([
      apiRequest<{ actions: ActionRecord[] }>('/api/automation/actions'),
      apiRequest<{ runs: AgentRun[] }>('/api/automation/runs'),
      apiRequest<{ agents: AgentDef[] }>('/api/automation/agents'),
      apiRequest<{ logs: AuditLogItem[] }>('/api/automation/audit'),
    ]);
    setActions(a.actions);
    setRuns(r.runs);
    setAgents(ag.agents);
    setLogs(l.logs);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const approve = async (act: ActionRecord) => {
    setError(null);
    try {
      await apiRequest(`/api/automation/actions/${act.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ confirmPassword: reauthPassword[act.id] }),
      });
      await loadAll();
      onActionsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao aprovar.');
    }
  };

  const reject = async (id: string) => {
    await apiRequest(`/api/automation/actions/${id}/reject`, { method: 'POST' });
    await loadAll();
    onActionsChanged();
  };

  const cancelRun = async (id: string) => {
    await apiRequest(`/api/automation/runs/${id}/cancel`, { method: 'POST' });
    await loadAll();
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>Agentes &amp; Automações Supervisionadas</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Governança por categorias (A consulta, B interna reversível, C externa, D alto impacto com reautenticação) e verificação real pós-execução.
        </p>
      </div>

      {error && (
        <div className="alert-banner error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="tabs-bar">
        <button className={`tab-btn ${tab === 'actions' ? 'active' : ''}`} onClick={() => setTab('actions')}>
          <ShieldAlert size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Fila de Ações ({actions.length})
        </button>
        <button className={`tab-btn ${tab === 'runs' ? 'active' : ''}`} onClick={() => setTab('runs')}>
          Execuções ({runs.length})
        </button>
        <button className={`tab-btn ${tab === 'agents' ? 'active' : ''}`} onClick={() => setTab('agents')}>
          <Cpu size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          10 Agentes
        </button>
        <button className={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onClick={() => setTab('audit')}>
          <History size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
          Auditoria ({logs.length})
        </button>
      </div>

      {tab === 'actions' && (
        <section className="card">
          <div className="item-list">
            {actions.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>Nenhuma ação registrada ainda.</p>
            ) : (
              actions.map((act) => (
                <div key={act.id} className="item-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div className="row-inline" style={{ justifyContent: 'space-between' }}>
                    <div className="row-inline">
                      <span className={`badge ${act.category === 'D' ? 'badge-red' : act.category === 'C' ? 'badge-amber' : 'badge-blue'}`}>
                        Cat. {act.category}
                      </span>
                      <strong>{act.objective}</strong>
                    </div>
                    <span className={`badge ${act.status === 'completed' ? 'badge-green' : act.status === 'failed' || act.status === 'rejected' ? 'badge-red' : 'badge-amber'}`}>
                      {act.status}{act.verified ? ' · verificado' : ''}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Ferramenta: <code>{act.toolName}</code> — {act.impact}
                  </p>
                  {act.error && <p style={{ fontSize: '0.8rem', color: '#fecaca' }}>Erro: {act.error}</p>}
                  {act.status === 'pending_approval' && (
                    <div className="row-inline">
                      {act.requiresReauth && (
                        <input
                          type="password"
                          className="input"
                          style={{ width: 220, padding: '6px 10px' }}
                          placeholder="Confirme sua senha (Cat. D)"
                          value={reauthPassword[act.id] || ''}
                          onChange={(e) =>
                            setReauthPassword((prev) => ({ ...prev, [act.id]: e.target.value }))
                          }
                        />
                      )}
                      <button className="btn btn-success btn-sm" onClick={() => approve(act)}>
                        <CheckCircle2 size={14} /> Aprovar e executar
                      </button>
                      <button className="btn btn-danger btn-sm" onClick={() => reject(act.id)}>
                        <XCircle size={14} /> Recusar
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'runs' && (
        <section className="card">
          <div className="item-list">
            {runs.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)' }}>Nenhuma execução registrada.</p>
            ) : (
              runs.map((r) => (
                <div key={r.id} className="item-row">
                  <div>
                    <strong>{r.objective}</strong>
                    <div className="row-inline" style={{ marginTop: 6 }}>
                      <span className={`badge ${r.state === 'completed' ? 'badge-green' : r.state === 'failed' ? 'badge-red' : r.state === 'cancelled' ? 'badge-amber' : 'badge-cyan'}`}>
                        {r.state}
                      </span>
                      {r.agentsInvolved.map((ag) => (
                        <span key={ag} className="badge badge-blue">{ag.toUpperCase()}</span>
                      ))}
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {new Date(r.startedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  {(r.state === 'planning' || r.state === 'executing') && (
                    <button className="btn btn-danger btn-sm" onClick={() => cancelRun(r.id)}>
                      <Square size={12} /> Cancelar
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {tab === 'agents' && (
        <div className="grid-2">
          {agents.map((ag) => (
            <div key={ag.id} className="card">
              <div className="card-header" style={{ marginBottom: 6 }}>
                <div className="card-title"><Cpu size={16} /> {ag.name}</div>
                <span className="badge badge-violet">{ag.role}</span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: 8 }}>
                {ag.description}
              </p>
              <div className="row-inline">
                {ag.allowedCategories.map((c) => (
                  <span key={c} className="badge">Cat. {c}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'audit' && (
        <section className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Evento</th>
                <th>Ator</th>
                <th>Resumo</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td><code>{l.eventType}</code></td>
                  <td>{l.actor}</td>
                  <td>{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
};
