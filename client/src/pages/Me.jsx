import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { generalSuggestions, withLink } from '../lib/suggestions.js';

export default function Me({ token, isNew }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [wish, setWish] = useState({ text: '', link: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.me(token).then(setData).catch((e) => setError(e.message)), [token]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.addWish(token, wish);
      setWish({ text: '', link: '' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    await api.removeWish(token, id);
    load();
  };

  const suggestions = generalSuggestions();
  const kidWishes = data?.kid ? data.kid.wishes.map(withLink) : [];

  if (!data) return <main className="card">{error ? <p className="error">{error}</p> : 'Cargando…'}</main>;

  return (
    <main className="stack-lg">
      <section className="card">
        <p className="eyebrow">{data.group.name}</p>
        <h1>Hola, {data.me.name} 👋</h1>
        {isNew && (
          <p className="notice">
            ¡Ya estás anotad@! Guardá este link: es tu panel personal para editar tu lista de deseos y ver a tu niñ@
            cuando se haga el sorteo.
          </p>
        )}
      </section>

      <section className="card secret">
        <h2>🤫 Tu niñ@ bueno invisible</h2>
        {data.kid ? (
          <>
            <p className="kid">{data.kid.name}</p>
            <h3>Lo que pidió</h3>
            {kidWishes.length ? (
              <ul className="list">
                {kidWishes.map((w) => (
                  <li key={w.id}>
                    <span>{w.text}</span>
                    <a href={w.link} target="_blank" rel="noreferrer">
                      Ver dónde comprar →
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Todavía no cargó deseos. Mientras tanto, algunas ideas:</p>
            )}
            <h3>Ideas generales</h3>
            <ul className="list">
              {suggestions.map((s) => (
                <li key={s.title}>
                  <span>{s.title}</span>
                  <a href={s.link} target="_blank" rel="noreferrer">
                    Buscar en Mercado Libre →
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">
            {data.group.drawPending
              ? '⏳ El sorteo está en curso. En unos minutos te llega el mensaje.'
              : 'El sorteo todavía no se hizo. Cuando el organizador sortee, te llega un mensaje.'}
          </p>
        )}
      </section>

      <section className="card">
        <h2>🎁 Mi lista de deseos</h2>
        <p className="muted small">Lo que pongas acá lo ve tu santa, y le llega en cada recordatorio.</p>
        {data.me.wishes.length > 0 && (
          <ul className="list">
            {data.me.wishes.map((w) => (
              <li key={w.id}>
                <span>
                  {w.text}
                  {w.link && (
                    <>
                      {' · '}
                      <a href={w.link} target="_blank" rel="noreferrer">
                        link
                      </a>
                    </>
                  )}
                </span>
                <button className="ghost danger" onClick={() => remove(w.id)}>
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={add} className="stack">
          <label>
            ¿Qué te gustaría?
            <input
              value={wish.text}
              onChange={(e) => setWish({ ...wish, text: e.target.value })}
              placeholder="Ej: Agenda 2027 tapa dura"
              required
            />
          </label>
          <label>
            Link de dónde comprarlo <span className="muted">(opcional)</span>
            <input
              type="url"
              value={wish.link}
              onChange={(e) => setWish({ ...wish, link: e.target.value })}
              placeholder="https://…"
            />
            <small className="muted">Si no ponés link, se arma una búsqueda en Mercado Libre.</small>
          </label>
          {error && <p className="error">{error}</p>}
          <button disabled={busy}>{busy ? 'Guardando…' : 'Agregar deseo'}</button>
        </form>
      </section>
    </main>
  );
}
