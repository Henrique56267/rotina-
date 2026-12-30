import React, { useEffect, useState } from 'react';
import { PlugZap, ShieldCheck, ExternalLink, Unlink, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { ConnectorCatalogItem } from '../../shared/types';

type Feedback = { type: 'info' | 'error'; msg: string };

export const ConnectView: React.FC = () => {
  const [connectors, setConnectors] = useState<ConnectorCatalogItem[]>([]);
  const [selected, setSelected] = useState<ConnectorCatalogItem | null>(null);
  const [token, setToken] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [latitude, setLatitude] = useState('-23.5505');
  const [longitude, setLongitude] = useState('-46.6333');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);

  const load = async () => {
    const data = await apiRequest<{ connectors: ConnectorCatalogItem[] }>('/api/connectors');
    setConnectors(data.connectors);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthResult = params.get('google_oauth');
    const service = params.get('service');
    if (oauthResult === 'success') {
      setFeedback({
        type: 'info',
        msg: `${service === 'gmail' ? 'Gmail' : 'Google Calendar'} autorizado e verificado. Use “Testar leitura” para confirmar o acesso aos dados.`,
      });
    } else if (oauthResult === 'error') {
      setFeedback({
        type: 'error',
        msg: 'A autorização Google não foi concluída. Confira as credenciais OAuth, a URL de redirecionamento e as APIs ativadas no Google Cloud.',
      });
    }
    if (oauthResult) {
      params.delete('google_oauth');
      params.delete('service');
      params.delete('view');
      const suffix = params.toString();
      window.history.replaceState({}, document.title, `${window.location.pathname}${suffix ? `?${suffix}` : ''}`);
    }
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

  const startGoogleOAuth = (item: ConnectorCatalogItem) => {
    const params = new URLSearchParams({
      service: item.id,
      returnOrigin: window.location.origin,
    });
    window.location.assign(`/api/connectors/oauth/google/start?${params.toString()}`);
  };

  const testRead = async (item: ConnectorCatalogItem) => {
    setTestingId(item.id);
    setFeedback(null);
    try {
      if (item.id === 'google_calendar') {
        const result = await apiRequest<{ events: Array<{ summary: string; start: string }>; count: number }>(
          '/api/connectors/google/calendar/events?maxResults=10'
        );
        const preview = result.events.slice(0, 3).map((event) => event.summary).join(', ');
        setFeedback({
          type: 'info',
          msg: `Google Calendar respondeu à API: ${result.count} evento(s) futuro(s) carregado(s).${preview ? ` Próximos: ${preview}.` : ''}`,
        });
      } else if (item.id === 'gmail') {
        const result = await apiRequest<{ messages: Array<{ subject: string; from: string }>; count: number }>(
          '/api/connectors/google/gmail/messages?maxResults=10'
        );
        const preview = result.messages.slice(0, 3).map((message) => message.subject).join(' • ');
        setFeedback({
          type: 'info',
          msg: `Gmail respondeu à API: ${result.count} mensagem(ns) recente(s) carregada(s).${preview ? ` Assuntos: ${preview}.` : ''}`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        msg: err instanceof Error ? err.message : 'A API não conseguiu concluir a leitura.',
      });
    } finally {
      setTestingId(null);
    }
  };

  const disconnect = async (id: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/connectors/${id}/disconnect`, { method: 'POST' });
      setFeedback({ type: 'info', msg: 'Acesso revogado no provedor e credenciais locais removidas.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', msg: err instanceof Error ? err.message : 'Falha ao desconectar.' });
    } finally {
      setBusy(false);
    }
  };

  const isGoogleOAuth = selected?.id === 'google_calendar' || selected?.id === 'gmail';

  return (
    <>
      <div>
        <h1 style={{ fontSize: '1.5rem' }}>AVENIQ CONNECT — Central de Integrações</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
          O catálogo diferencia serviços operacionais, parcialmente suportados e planejados. Um conector só aparece como conectado após verificação real.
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
            {selected.scopes.map((scope) => (
              <span key={scope} className="badge badge-violet">{scope}</span>
            ))}
          </div>

          {selected.implementationStatus === 'planned' && (
            <div className="alert-banner warning">
              Este conector está planejado, mas a integração ainda não foi implementada. Nenhuma credencial será solicitada nesta fase.
            </div>
          )}
          {selected.implementationStatus === 'partial' && (
            <div className="alert-banner warning">
              Este conector valida a credencial, mas a leitura e as ações externas ainda não estão integradas aos agentes AVENIQ.
            </div>
          )}

          {isGoogleOAuth && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Você será redirecionado ao Google para autorizar somente a leitura dos dados deste serviço. A AVENIQ armazena os tokens no servidor, criptografados; eles não são enviados ao navegador.
              </p>
              {!selected.configuredOnServer && (
                <div className="alert-banner warning">
                  Configure no ambiente do servidor: <code>{selected.envKeysRequired.join(', ')}</code>.
                </div>
              )}
              <div className="row-inline">
                <button
                  className="btn btn-primary"
                  disabled={!selected.configuredOnServer}
                  onClick={() => startGoogleOAuth(selected)}
                >
                  Continuar com Google
                </button>
              </div>
            </div>
          )}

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

          {!selected.supportsUserToken && selected.id !== 'open_meteo' && !isGoogleOAuth && selected.implementationStatus !== 'planned' && (
            <div className="alert-banner warning">
              Este conector ainda exige configuração OAuth no servidor: <code>{selected.envKeysRequired.join(', ')}</code>.
            </div>
          )}

          <div className="row-inline">
            {(selected.id === 'open_meteo' || selected.supportsUserToken) && selected.implementationStatus !== 'planned' && (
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
        {connectors.map((connector) => {
          const planned = connector.implementationStatus === 'planned';
          const partial = connector.implementationStatus === 'partial';
          const isGoogleService = connector.id === 'google_calendar' || connector.id === 'gmail';
          const statusLabel = connector.status === 'connected'
            ? (partial ? 'Credencial verificada · parcial' : 'Conectado e verificado')
            : connector.status === 'revoked'
              ? 'Revogado'
              : planned
                ? 'Em desenvolvimento'
                : partial
                  ? 'Implementação parcial · requer token'
                  : connector.configuredOnServer
                    ? (connector.authType === 'public_api' ? 'Disponível para verificar' : 'Pronto para autenticar')
                    : connector.supportsUserToken
                      ? 'Aguardando token'
                      : 'Credenciais pendentes';

          return (
            <div key={connector.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <div className="card-title" style={{ fontSize: '0.94rem' }}>
                  <PlugZap size={16} /> {connector.name}
                </div>
              </div>
              <div className="row-inline">
                <span className={`badge ${
                  connector.status === 'connected' && !partial
                    ? 'badge-green'
                    : connector.status === 'error' || connector.status === 'revoked'
                      ? 'badge-red'
                      : planned
                        ? 'badge-amber'
                        : 'badge-cyan'
                }`}>
                  {statusLabel}
                </span>
                <span className="badge">{connector.category}</span>
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', flex: 1 }}>
                {connector.description}
              </p>
              {connector.accountLabel && (
                <p style={{ fontSize: '0.78rem', color: 'var(--cyan)' }}>Conta: {connector.accountLabel}</p>
              )}
              {connector.lastError && (
                <p style={{ fontSize: '0.78rem', color: 'var(--danger)' }}>{connector.lastError}</p>
              )}
              <div className="row-inline">
                {connector.status === 'connected' ? (
                  <>
                    {(isGoogleService) && (
                      <button className="btn btn-secondary btn-sm" disabled={testingId === connector.id} onClick={() => testRead(connector)}>
                        <RefreshCw size={13} /> {testingId === connector.id ? 'Testando...' : 'Testar leitura'}
                      </button>
                    )}
                    <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => disconnect(connector.id)}>
                      <Unlink size={13} /> Desconectar
                    </button>
                  </>
                ) : planned ? (
                  <button className="btn btn-secondary btn-sm" disabled>Em desenvolvimento</button>
                ) : (
                  <button className="btn btn-secondary btn-sm" onClick={() => setSelected(connector)}>
                    Configurar / Ver permissões
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
