import React, { useEffect, useState } from 'react';
import { Shield, Download, Trash2, Lock } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { AuditLogItem, PlanQuotaInfo, UserProfile } from '../../shared/types';

interface PrivacyDashboard {
  profile: UserProfile;
  dataInventory: Record<string, number>;
  connectedServices: Array<{ id: string; name: string; accountLabel: string | null; scopes: string[]; privacyDisclosure: string }>;
  quota: PlanQuotaInfo;
  recentAudit: AuditLogItem[];
}

export const PrivacyView: React.FC<{
  onUserUpdated: (user: UserProfile) => void;
  onAccountDeleted: () => void;
}> = ({ onUserUpdated, onAccountDeleted }) => {
  const [data, setData] = useState<PrivacyDashboard | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiRequest<PrivacyDashboard>('/api/privacy');
    setData(res);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const togglePerm = async (field: 'memoryEnabled' | 'autoMemoryEnabled' | 'proactiveEnabled' | 'voiceEnabled' | 'micConsentGranted', val: boolean) => {
    const res = await apiRequest<{ user: UserProfile }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ [field]: val }),
    });
    onUserUpdated(res.user);
    await load();
  };

  const exportJson = async () => {
    const payload = await apiRequest<Record<string, unknown>>('/api/privacy/export');
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aveniq-dados-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Exportação JSON gerada com sucesso (LGPD).');
    await load();
  };

  const wipeCategory = async (category: 'memories' | 'conversations' | 'voice' | 'alerts') => {
    const res = await apiRequest<{ deletedCount: number }>('/api/privacy/wipe', {
      method: 'POST',
      body: JSON.stringify({ category }),
    });
    setFeedback(`Limpeza concluída: ${res.deletedCount} registro(s) removido(s).`);
    await load();
  };

  const deleteAccount = async () => {
    setError(null);
    try {
      await apiRequest('/api/privacy/delete-account', {
        method: 'POST',
        body: JSON.stringify({ confirmPassword: deletePassword }),
      });
      onAccountDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir conta.');
    }
  };

  if (!data) return <div className="card">Carregando painel de privacidade...</div>;

  const p = data.profile;

  return (
    <>
      <div className="card-header">
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>Minha privacidade e meus acessos</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Controle total sobre seus dados, permissões, integrações, histórico e exclusão (alinhado à LGPD).
          </p>
        </div>
        <button className="btn btn-primary" onClick={exportJson}>
          <Download size={15} /> Exportar meus dados (JSON)
        </button>
      </div>

      {feedback && <div className="alert-banner info">{feedback}</div>}
      {error && <div className="alert-banner error">{error}</div>}

      <div className="grid-2">
        <section className="card">
          <div className="card-title" style={{ marginBottom: 8 }}>
            <Shield size={18} /> Permissões e Consentimento
          </div>
          <div className="toggle-row">
            <div>
              <strong>Memória contextual</strong>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Permitir consultar memórias autorizadas no chat.</p>
            </div>
            <button className={`switch ${p.memoryEnabled ? 'on' : ''}`} onClick={() => togglePerm('memoryEnabled', !p.memoryEnabled)} />
          </div>
          <div className="toggle-row">
            <div>
              <strong>Sugestão automática de memória</strong>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Dados sensíveis nunca são gravados automaticamente.</p>
            </div>
            <button className={`switch ${p.autoMemoryEnabled ? 'on' : ''}`} onClick={() => togglePerm('autoMemoryEnabled', !p.autoMemoryEnabled)} />
          </div>
          <div className="toggle-row">
            <div>
              <strong>Modo proativo</strong>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Gerar alertas sobre conflitos, prazos e sobrecarga.</p>
            </div>
            <button className={`switch ${p.proactiveEnabled ? 'on' : ''}`} onClick={() => togglePerm('proactiveEnabled', !p.proactiveEnabled)} />
          </div>
          <div className="toggle-row">
            <div>
              <strong>Consentimento de microfone</strong>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Obrigatório antes de ativar o reconhecimento de fala.</p>
            </div>
            <button className={`switch ${p.micConsentGranted ? 'on' : ''}`} onClick={() => togglePerm('micConsentGranted', !p.micConsentGranted)} />
          </div>
        </section>

        <section className="card">
          <div className="card-title" style={{ marginBottom: 10 }}>Inventário de dados armazenados</div>
          <div className="grid-2" style={{ gap: 8 }}>
            {Object.entries(data.dataInventory).map(([k, v]) => (
              <div key={k} className="item-row" style={{ padding: '8px 12px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-title" style={{ marginBottom: 10 }}>Serviços conectados ({data.connectedServices.length})</div>
        {data.connectedServices.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            Nenhum serviço externo conectado nesta conta.
          </p>
        ) : (
          <div className="item-list">
            {data.connectedServices.map((s) => (
              <div key={s.id} className="item-row">
                <div>
                  <strong>{s.name}</strong> {s.accountLabel && <span className="badge badge-cyan">{s.accountLabel}</span>}
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{s.privacyDisclosure}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid-2">
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-title"><Trash2 size={18} /> Limpeza seletiva</div>
          <div className="row-inline">
            <button className="btn btn-secondary btn-sm" onClick={() => wipeCategory('memories')}>Apagar memórias</button>
            <button className="btn btn-secondary btn-sm" onClick={() => wipeCategory('conversations')}>Apagar conversas</button>
            <button className="btn btn-secondary btn-sm" onClick={() => wipeCategory('voice')}>Apagar histórico de voz</button>
            <button className="btn btn-secondary btn-sm" onClick={() => wipeCategory('alerts')}>Limpar alertas</button>
          </div>
        </section>

        <section className="card" style={{ borderColor: 'rgba(239,68,68,0.38)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-title" style={{ color: '#fecaca' }}><Lock size={18} /> Excluir conta permanentemente</div>
          <div className="row-inline">
            <input
              type="password"
              className="input"
              style={{ flex: 1 }}
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Confirme sua senha atual"
            />
            <button className="btn btn-danger btn-sm" disabled={!deletePassword} onClick={deleteAccount}>
              Excluir conta
            </button>
          </div>
        </section>
      </div>
    </>
  );
};
