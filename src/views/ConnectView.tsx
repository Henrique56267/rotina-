import React, { useEffect, useState } from 'react';
import { PlugZap, ShieldCheck, ExternalLink, Unlink } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ConnectorCatalogItem } from '../../shared/types';

export const ConnectView: React.FC = () => {
  const [connectors, setConnectors] = useState<ConnectorCatalogItem[]>([]);
  const [selected, setSelected] = useState<ConnectorCatalogItem | null>(null);
  const [token, setToken] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [latitude, setLatitude] = useState('-23.5505');
  const [longitude, setLongitude] = useState('-46.6333');
  const [feedback, setFeedback] = useState<{ type: 'info' | 'error'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await apiRequest<{ connectors: ConnectorCatalogItem[] }>('/api/connectors');
    setConnectors(data.connectors);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const connect = async (item: ConnectorCatalogItem) => {
    setBusy(true);
    setFeedback(null);
    try {
      const body =
        item.id === 'open_meteo'
          ? { latitude: Number(latitude), longitude: Number(longitude) }
          : { token, baseUrl };
      const res = await apiRequest<{ detail: string }>(`/api/connectors/${item.id}/connect`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setFeedback({ type: 'info', msg: res.detail });
      setToken('');
      setSelected(null);
      await load();
    } catch (err) {
      setFeedback({
        type: 'error',
        msg: err instanceof Error ? err.message : 'Falha na conexão.',
      });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async (id: string) => {
    await apiRequest(`/api/connectors/${id}/disconnect`, { method: 'POST' });
    setFeedback({ type: 'info', msg: 'Acesso revogado e credenciais removidas.' });
    await load();
  };

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>AVENIQ CONNECT — Central de Integrações</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          Nenhuma conexão é simulada. Cada conector só aparece como <strong>Conectado</strong> após verificação real via API oficial ou OAuth.
        </p>
      </div>

      {feedback && (
        <div className={`alert-banner ${feedback.type}`} role="status">
          <span>{feedback.msg}</span>
        </div>
      )}

      {selected && (
        <section className="card" style={{ borderColor: 'rgba(0,212,255,0.45)', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div className="card-title"><ShieldCheck size={18} /> Autorizar: {selected.name}</div>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Fechar</button>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            <strong>Divulgação de privacidade:</strong> {selected.privacyDisclosure}
          </p>
          <div className="row-inline">
            {selected.scopes.map((s) => (
              <span key={s} className="badge badge-violet">{s}</span>
            ))}
          </div>

          {selected.id === 'open_meteo' && (
            <div className="grid-2">
              <div className="field">
                <label>Latitude</label>
                <input className="input" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
              </div>
              <div className="field">
                <label>Longitude</label>
                <input className="input" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
              </div>
            </div>
          )}

          {selected.supportsUserToken && (
            <>
              {selected.id === 'home_assistant' && (
                <div className="field">
                  <label>URL da instância Home Assistant</label>
                  <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://sua-casa.exemplo.com" />
                </div>
              )}
              <div className="field">
                <label>Token oficial (criptografado com AES-256-GCM no servidor)</label>
                <input type="password" className="input" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Cole seu token de escopo mínimo" />
              </div>
            </>
          )}

          {!selected.supportsUserToken && selected.id !== 'open_meteo' && (
            <div className="alert-banner warning">
              <span>
                Este conector OAuth exige variáveis de ambiente no servidor:{' '}
                <code>{selected.envKeysRequired.join(', ')}</code>. Consulte <code>docs/INTEGRATIONS.md</code>.
              </span>
            </div>
          )}

          <div className="row-inline">
            {(selected.id === 'open_meteo' || selected.supportsUserToken) && (
              <button className="btn btn-primary" disabled={busy} onClick={() => connect(selected)}>
                {busy ? 'Verificando...' : 'Verificar e conectar'}
              </button>
            )}
            <a className="btn btn-secondary btn-sm" href={selected.docsUrl} target="_blank" rel="noreferrer">
              Documentação oficial <ExternalLink size={13} />
            </a>
          </div>
        </section>
      )}

      <div className="grid-3">
        {connectors.map((c) => (
          <div key={c.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div className="card-title" style={{ fontSize: '0.94rem' }}>
                <PlugZap size={16} /> {c.name}
              </div>
            </div>
            <div className="row-inline">
              <span
                className={`badge ${
                  c.status === 'connected'
                    ? 'badge-green'
                    : c.status === 'revoked'
                    ? 'badge-red'
                    : c.configuredOnServer
                    ? 'badge-cyan'
                    : 'badge-amber'
                }`}
              >
                {c.status === 'connected'
                  ? 'Conectado e verificado'
                  : c.status === 'revoked'
                  ? 'Revogado'
                  : c.configuredOnServer
                  ? 'Disponível'
                  : 'Requer OAuth/.env'}
              </span>
              <span className="badge">{c.category}</span>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', flex: 1 }}>
              {c.description}
            </p>
            {c.accountLabel && (
              <p style={{ fontSize: '0.78rem', color: 'var(--cyan)' }}>Conta: {c.accountLabel}</p>
            )}
            <div className="row-inline">
              {c.status === 'connected' ? (
                <button className="btn btn-danger btn-sm" onClick={() => disconnect(c.id)}>
                  <Unlink size={13} /> Desconectar
                </button>
              ) : (
                <button className="btn btn-secondary btn-sm" onClick={() => setSelected(c)}>
                  Configurar / Ver permissões
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
