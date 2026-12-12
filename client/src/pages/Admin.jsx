import { useCallback, useEffect, useState } from 'react';
import { api, appLink } from '../api.js';

const CHANNEL_LABEL = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' };

function NotificationBadge({ n }) {
  if (!n) return null;
  const what = n.kind === 'asignacion' ? 'aviso' : 'recordatorio';
  return n.status === 'ok' ? (
    <span className="badge ok">📨 {what} enviado</span>
  ) : (
    <span className="badge err" title={n.detail}>
      ⚠️ {what} falló
    </span>
  );
}

export default function Admin({ adminToken }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');

  const load = useCallback(() => api.admin(adminToken).then(setData).catch((e) => setError(e.message)), [adminToken]);
  useEffect(() => {
    load();
  }, [load]);

  // Mientras el sorteo o un recordatorio está en cola, refresca cada 20 s.
  const pending = data && ((data.drawRequestedAt && !data.drawnAt) || data.reminderRequestedAt);
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, [pending, load]);

  const run = async (fn, confirmText, okText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await fn();
      if (okText) setInfo(okText);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const copy = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  if (!data) return <main className="card">{error ? <p className="error">{error}</p> : 'Cargando…'}</main>;

  const joinLink = appLink(`/g/${data.id}`);
  const adminLink = appLink(`/admin/${adminToken}`);
  const waShare = `https://wa.me/?text=${encodeURIComponent(`🎁 Anotate al Niñ@ Bueno Invisible "${data.name}": ${joinLink}`)}`;
  const drawQueued = data.drawRequestedAt && !data.drawnAt;
  const locked = data.drawRequestedAt || data.drawnAt;

  return (
    <main className="stack-lg">
      <section className="card">
        <p className="eyebrow">Panel de organizador</p>
        <h1>{data.name}</h1>

        <div className="linkrow">
          <span>Link para inscribirse</span>
          <code>{joinLink}</code>
          <div className="row">
            <button className="ghost" onClick={() => copy(joinLink, 'join')}>
              {copied === 'join' ? '¡Copiado!' : 'Copiar'}
            </button>
            <a className="btn ghost" href={waShare} target="_blank" rel="noreferrer">
              Compartir por WhatsApp
            </a>
          </div>
        </div>
        <div className="linkrow">
          <span>Tu link de organizador (guardalo, es privado)</span>
          <code>{adminLink}</code>
          <button className="ghost" onClick={() => copy(adminLink, 'admin')}>
            {copied === 'admin' ? '¡Copiado!' : 'Copiar'}
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Participantes ({data.participants.length})</h2>
        {data.participants.length === 0 && <p className="muted">Todavía no se anotó nadie.</p>}
        <ul className="list">
          {data.participants.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{p.name}</strong>
                <div className="muted small">
                  {CHANNEL_LABEL[p.channel]} · {p.contact}
                  {p.lastYearName && ` · año pasado: ${p.lastYearName}`}
                </div>
                <NotificationBadge n={p.lastNotification} />
              </div>
              {!locked && (
                <button
                  className="ghost danger"
                  disabled={busy}
                  onClick={() => run(() => api.removeParticipant(adminToken, p.id), `¿Quitar a ${p.name}?`)}
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>

        {data.drawError && <p className="error">No se pudo sortear: {data.drawError}</p>}

        {!data.drawnAt && !drawQueued && (
          <button
            className="big"
            disabled={busy || data.participants.length < 3}
            onClick={() =>
              run(
                () => api.requestDraw(adminToken),
                `Se cierra la inscripción y se sortea entre ${data.participants.length} personas. No se puede deshacer. ¿Seguimos?`
              )
            }
          >
            {data.participants.length < 3 ? 'Se necesitan al menos 3' : '🎲 Sortear y enviar'}
          </button>
        )}

        {drawQueued && (
          <p className="notice">
            ⏳ Sorteo en cola. En los próximos 15 minutos se sortea y le llega el mensaje a cada uno. Esta página se
            actualiza sola.
          </p>
        )}

        {data.drawnAt && (
          <div className="stack">
            <p className="ok">✅ Sorteo realizado el {new Date(data.drawnAt).toLocaleString('es-AR')}.</p>
            {data.reminderRequestedAt ? (
              <p className="notice">⏳ Recordatorio en cola, sale en los próximos 15 minutos.</p>
            ) : (
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  run(() => api.requestReminder(adminToken), null, 'Listo, el recordatorio sale en unos minutos.')
                }
              >
                Enviar recordatorio ahora
              </button>
            )}
            <p className="muted small">Los recordatorios automáticos salen el día 1 de cada mes, de junio a diciembre.</p>
          </div>
        )}

        {info && <p className="ok">{info}</p>}
        {error && <p className="error">{error}</p>}
      </section>
    </main>
  );
}
