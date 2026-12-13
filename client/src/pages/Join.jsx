import { useEffect, useState } from 'react';
import { api, whatsappEnabled } from '../api.js';
import { navigate } from '../App.jsx';
import WhatsAppJoin from '../WhatsAppJoin.jsx';

const CHANNELS = [
  ...(whatsappEnabled ? [{ id: 'whatsapp', label: 'WhatsApp' }] : []),
  { id: 'sms', label: 'SMS' },
  { id: 'email', label: 'Email' },
];

export default function Join({ groupId }) {
  const [group, setGroup] = useState(null);
  const [form, setForm] = useState({ name: '', channel: CHANNELS[0].id, phone: '', email: '', lastYearName: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [waConfirmed, setWaConfirmed] = useState(false);

  useEffect(() => {
    api.getGroup(groupId).then(setGroup).catch((e) => setError(e.message));
  }, [groupId]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (form.channel === 'whatsapp' && !waConfirmed) {
      setError('Antes de anotarte, mandá el mensaje de WhatsApp del recuadro y marcá la casilla.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { token } = await api.join(groupId, form);
      navigate(`/p/${token}/nuevo`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!group) return <main className="card">{error ? <p className="error">{error}</p> : 'Cargando…'}</main>;
  if (group.drawn)
    return (
      <main className="card">
        <h1>{group.name}</h1>
        <p>El sorteo ya se hizo. Si estás anotad@, revisá el mensaje que te llegó.</p>
      </main>
    );

  return (
    <main className="card">
      <p className="eyebrow">Te invitaron a</p>
      <h1>{group.name}</h1>
      <p className="muted">{group.count} persona(s) anotada(s) hasta ahora.</p>

      <form onSubmit={submit} className="stack">
        <label>
          Tu nombre
          <input value={form.name} onChange={set('name')} placeholder="Nombre y apellido" required />
        </label>

        <fieldset>
          <legend>¿Por dónde querés recibir a tu niñ@ y los recordatorios?</legend>
          <div className="segmented">
            {CHANNELS.map((c) => (
              <button
                type="button"
                key={c.id}
                className={form.channel === c.id ? 'on' : ''}
                onClick={() => setForm({ ...form, channel: c.id })}
              >
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>

        {form.channel === 'email' ? (
          <label>
            Email
            <input type="email" value={form.email} onChange={set('email')} placeholder="vos@ejemplo.com" required />
          </label>
        ) : (
          <label>
            Teléfono con código de país
            <input
              type="tel"
              value={form.phone}
              onChange={set('phone')}
              placeholder="+5491123456789"
              required
            />
            <small className="muted">Argentina: +549 + código de área sin 0 + número sin 15.</small>
          </label>
        )}

        {form.channel === 'whatsapp' && <WhatsAppJoin confirmed={waConfirmed} onConfirm={setWaConfirmed} />}

        <label>
          ¿Quién fue tu niñ@ el año pasado? <span className="muted">(opcional)</span>
          <input value={form.lastYearName} onChange={set('lastYearName')} placeholder="Solo el nombre" />
          <small className="muted">Así el sorteo no te vuelve a asignar a la misma persona.</small>
        </label>

        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Anotando…' : 'Anotarme'}</button>
      </form>
    </main>
  );
}
