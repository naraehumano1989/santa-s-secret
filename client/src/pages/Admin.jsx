import { useCallback, useEffect, useState } from 'react';
import { api, appLink, whatsappEnabled } from '../api.js';

const CHANNEL_LABEL = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' };

function NotificationBadge({ n, pending, reroll }) {
  if (reroll) return <span className="badge wait">⏳ cambio de niñ@ en cola</span>;
  if (pending) return <span className="badge wait">⏳ envío en cola</span>;
  if (!n) return null;
  const what = { asignacion: 'aviso', cambio: 'cambio de niñ@', recordatorio: 'recordatorio' }[n.kind] || 'aviso';
  return n.status === 'ok' ? (
    <span className="badge ok">📨 {what} enviado</span>
  ) : (
    <span className="badge err">⚠️ {what} falló</span>
  );
}

/** Reenvía a una persona el mensaje con su niñ@. El organizador no ve el contenido. */
function ResendForm({ p, onSend, busy }) {
  const channels = Object.entries(CHANNEL_LABEL).filter(([id]) => whatsappEnabled || id !== 'whatsapp');
  const [channel, setChannel] = useState(channels.some(([id]) => id === p.channel) ? p.channel : 'sms');
  const [contact, setContact] = useState('');
  const known = channel === 'email' ? p.hasEmail : p.hasPhone;

  return (
    <form
      className="resend"
      onSubmit={(e) => {
        e.preventDefault();
        onSend(channel, contact);
      }}
    >
      <div className="segmented small-seg">
        {channels.map(([id, label]) => (
          <button type="button" key={id} className={channel === id ? 'on' : ''} onClick={() => setChannel(id)}>
            {label}
          </button>
        ))}
      </div>
      <input
        type={channel === 'email' ? 'email' : 'tel'}
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        required={!known}
        placeholder={
          known
            ? 'Dejalo vacío para usar el que dejó al anotarse'
            : channel === 'email'
              ? 'Email (no lo dejó al anotarse)'
              : 'Teléfono con código de país, ej: +5491123456789'
        }
      />
      <button disabled={busy}>Enviar su niñ@ a {p.name}</button>
      <small className="muted">Le llega solo a esa persona. Vos no ves a quién le tocó.</small>
    </form>
  );
}

export default function Admin({ adminToken }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const [openResend, setOpenResend] = useState(null);

  const load = useCallback(() => api.admin(adminToken).then(setData).catch((e) => setError(e.message)), [adminToken]);
  useEffect(() => {
    load();
  }, [load]);

  // Mientras el sorteo o un recordatorio está en cola, refresca cada 20 s.
  const pending =
    data && ((data.drawRequestedAt && !data.drawnAt) || data.reminderRequestedAt || data.participants.some((p) => p.pending));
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
            <li key={p.id} className="col">
              <div className="row-between">
                <div>
                  <strong>{p.name}</strong>
                  <div>
                    <NotificationBadge n={p.lastNotification} pending={p.pending} reroll={p.rerollPending} />
                  </div>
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
                {data.drawnAt && (
                  <div className="row actions-col">
                    <button className="ghost" onClick={() => setOpenResend(openResend === p.id ? null : p.id)}>
                      {openResend === p.id ? 'Cerrar' : 'Reenviar su niñ@'}
                    </button>
                    <button
                      className="ghost"
                      disabled={busy || p.rerollPending}
                      onClick={() =>
                        run(
                          () => api.requestReroll(adminToken, p.id),
                          `Se le va a asignar otro niñ@ a ${p.name}, sin que vos sepas cuál.\n\n` +
                            'Para que el sorteo siga cerrando, puede que también cambie el niñ@ de una o dos personas más. ' +
                            'A cada afectado le llega un aviso con su niñ@ nuevo. ¿Seguimos?',
                          `Listo: el cambio para ${p.name} quedó en cola.`
                        )
                      }
                    >
                      Cambiar su niñ@
                    </button>
                  </div>
                )}
              </div>
              {data.drawnAt && openResend === p.id && (
                <ResendForm
                  p={p}
                  busy={busy}
                  onSend={(channel, contact) =>
                    run(
                      () => api.resend(adminToken, p.id, channel, contact),
                      null,
                      `Listo: el mensaje para ${p.name} quedó en cola.`
                    ).then(() => setOpenResend(null))
                  }
                />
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
