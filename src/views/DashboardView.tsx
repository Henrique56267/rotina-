import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  AlertTriangle,
  ShieldCheck,
  Leaf,
  PlugZap,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  ActionRecord,
  CalendarEvent,
  ConnectorCatalogItem,
  ProactiveAlert,
  RotinaHabit,
  TaskItem,
} from '../../shared/types';

interface SnapshotResponse {
  tasks: TaskItem[];
  events: CalendarEvent[];
  summary: {
    activeTaskCount: number;
    overdueTaskCount: number;
    highPriorityCount: number;
    upcomingEventCount: number;
    conflictCount: number;
    activeProjectCount: number;
    totalEstimatedMinutes: number;
  };
  rotina: {
    habits: RotinaHabit[];
    completedToday: number;
    totalActiveHabits: number;
    overloadLevel: 'light' | 'balanced' | 'heavy';
    suggestion: string;
  };
}

interface DashboardViewProps {
  displayName: string;
  onNavigate: (route: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ displayName, onNavigate }) => {
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(null);
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [pendingActions, setPendingActions] = useState<ActionRecord[]>([]);
  const [connectedCount, setConnectedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiRequest<SnapshotResponse>('/api/life/snapshot'),
      apiRequest<{ alerts: ProactiveAlert[] }>('/api/proactive'),
      apiRequest<{ actions: ActionRecord[] }>('/api/automation/actions'),
      apiRequest<{ connectors: ConnectorCatalogItem[] }>('/api/connectors'),
    ])
      .then(([snap, alt, act, con]) => {
        setSnapshot(snap);
        setAlerts(alt.alerts);
        setPendingActions(act.actions.filter((a) => a.status === 'pending_approval'));
        setConnectedCount(con.connectors.filter((c) => c.status === 'connected').length);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !snapshot) {
    return <div className="card">Carregando panorama da sua vida digital...</div>;
  }

  return (
    <>
      <div className="card-header" style={{ marginBottom: 4 }}>
        <div>
          <h1 style={{ fontSize: '1.65rem' }}>Olá, {displayName}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Central unificada baseada exclusivamente nos seus dados reais e serviços verificados.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => onNavigate('chat')}>
          <MessageSquare size={16} /> Abrir Central AVENIQ
        </button>
      </div>

      <div className="grid-4">
        <div className="stat-card">
          <div className="stat-label">
            <span>Tarefas ativas</span>
            <CheckSquare size={16} style={{ color: 'var(--cyan)' }} />
          </div>
          <div className="stat-value">{snapshot.summary.activeTaskCount}</div>
          <div className="stat-hint">{snapshot.summary.overdueTaskCount} atrasada(s)</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Compromissos futuros</span>
            <Calendar size={16} style={{ color: 'var(--primary)' }} />
          </div>
          <div className="stat-value">{snapshot.summary.upcomingEventCount}</div>
          <div className="stat-hint">{snapshot.summary.conflictCount} conflito(s)</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Aprovações pendentes</span>
            <ShieldCheck size={16} style={{ color: 'var(--warning)' }} />
          </div>
          <div className="stat-value">{pendingActions.length}</div>
          <div className="stat-hint">Ações aguardando confirmação</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            <span>Serviços verificados</span>
            <PlugZap size={16} style={{ color: 'var(--success)' }} />
          </div>
          <div className="stat-value">{connectedCount}</div>
          <div className="stat-hint">Integrações ativas via API real</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Leaf size={18} /> Rotina Mais Leve
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('life')}>
              Abrir <ArrowRight size={14} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row-inline">
              <span className={`badge ${snapshot.rotina.overloadLevel === 'heavy' ? 'badge-amber' : snapshot.rotina.overloadLevel === 'balanced' ? 'badge-blue' : 'badge-green'}`}>
                Carga: {snapshot.rotina.overloadLevel === 'heavy' ? 'Alta' : snapshot.rotina.overloadLevel === 'balanced' ? 'Equilibrada' : 'Leve'}
              </span>
              <span className="badge">
                {snapshot.rotina.completedToday}/{snapshot.rotina.totalActiveHabits} hábitos hoje
              </span>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              {snapshot.rotina.suggestion}
            </p>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <AlertTriangle size={18} /> Alertas Proativos
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('proactive')}>
              Ver todos <ArrowRight size={14} />
            </button>
          </div>
          {alerts.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
              Nenhum alerta pendente no momento.
            </p>
          ) : (
            <div className="item-list">
              {alerts.slice(0, 3).map((a) => (
                <div key={a.id} className="item-row">
                  <div>
                    <strong style={{ fontSize: '0.88rem' }}>{a.title}</strong>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{a.message}</p>
                  </div>
                  <span className={`badge ${a.severity === 'urgent' ? 'badge-red' : a.severity === 'warning' ? 'badge-amber' : 'badge-cyan'}`}>
                    {a.severity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <CheckSquare size={18} /> Tarefas Prioritárias
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('life')}>
              Gerenciar <ArrowRight size={14} />
            </button>
          </div>
          <div className="item-list">
            {snapshot.tasks.filter((t) => t.status !== 'done').slice(0, 5).length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                Nenhuma tarefa pendente. Adicione em Rotina &amp; Agenda ou peça à AVENIQ no chat.
              </p>
            ) : (
              snapshot.tasks
                .filter((t) => t.status !== 'done')
                .slice(0, 5)
                .map((t) => (
                  <div key={t.id} className="item-row">
                    <div>
                      <strong style={{ fontSize: '0.88rem' }}>{t.title}</strong>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {t.estimatedMinutes} min
                        {t.dueDate ? ` · Prazo: ${new Date(t.dueDate).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <span className={`badge ${t.priority === 'urgent' ? 'badge-red' : t.priority === 'high' ? 'badge-amber' : 'badge-blue'}`}>
                      {t.priority}
                    </span>
                  </div>
                ))
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Calendar size={18} /> Próximos Compromissos
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('life')}>
              Ver agenda <ArrowRight size={14} />
            </button>
          </div>
          <div className="item-list">
            {snapshot.events.slice(0, 5).length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                Nenhum compromisso cadastrado ainda.
              </p>
            ) : (
              snapshot.events.slice(0, 5).map((e) => (
                <div key={e.id} className="item-row">
                  <div>
                    <strong style={{ fontSize: '0.88rem' }}>{e.title}</strong>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {new Date(e.startTime).toLocaleString()}
                      {e.location ? ` · ${e.location}` : ''}
                    </p>
                  </div>
                  <span className="badge badge-violet">{e.category}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
};
