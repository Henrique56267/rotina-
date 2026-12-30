import React, { useEffect, useState } from 'react';
import { Bell, Check, Moon } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ProactiveAlert } from '../../shared/types';

export const ProactiveView: React.FC<{ onNavigate: (route: string) => void }> = ({ onNavigate }) => {
  const [alerts, setAlerts] = useState<ProactiveAlert[]>([]);
  const [quietActive, setQuietActive] = useState(false);
  const [quietRange, setQuietRange] = useState('');
  const [enabled, setEnabled] = useState(true);

  const load = async () => {
    const data = await apiRequest<{
      alerts: ProactiveAlert[];
      quietHoursActive: boolean;
      quietHoursStart: string;
      quietHoursEnd: string;
      proactiveEnabled: boolean;
    }>('/api/proactive');
    setAlerts(data.alerts);
    setQuietActive(data.quietHoursActive);
    setQuietRange(`${data.quietHoursStart} – ${data.quietHoursEnd}`);
    setEnabled(data.proactiveEnabled);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const dismiss = async (id: string) => {
    await apiRequest(`/api/proactive/${id}/dismiss`, { method: 'POST' });
    await load();
  };

  return (
    <>
      <div className="card-header">
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>AVENIQ PROACTIVE — Antecipação &amp; Alertas</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Sugestões calculadas a partir dos seus compromissos, tarefas, prazos e aprovações reais.
          </p>
        </div>
        <div className="row-inline">
          <span className={`badge ${enabled ? 'badge-green' : 'badge-amber'}`}>
            {enabled ? 'Proativo ativo' : 'Proativo desativado'}
          </span>
          <span className={`badge ${quietActive ? 'badge-violet' : ''}`}>
            <Moon size={12} /> Silencioso: {quietRange}
          </span>
        </div>
      </div>

      <section className="card">
        <div className="item-list">
          {alerts.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-secondary)' }}>
              <Bell size={26} style={{ marginBottom: 8, opacity: 0.6 }} />
              <p>Nenhum alerta pendente no momento.</p>
            </div>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className="item-row">
                <div>
                  <div className="row-inline" style={{ marginBottom: 4 }}>
                    <span className={`badge ${a.severity === 'urgent' ? 'badge-red' : a.severity === 'warning' ? 'badge-amber' : 'badge-cyan'}`}>
                      {a.severity}
                    </span>
                    <strong>{a.title}</strong>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{a.message}</p>
                </div>
                <div className="row-inline">
                  {a.actionRoute && a.actionLabel && (
                    <button className="btn btn-secondary btn-sm" onClick={() => onNavigate(a.actionRoute!)}>
                      {a.actionLabel}
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => dismiss(a.id)} aria-label="Dispensar alerta">
                    <Check size={15} /> Dispensar
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </>
  );
};
