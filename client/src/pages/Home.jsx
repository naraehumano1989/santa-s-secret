import { useState } from 'react';
import { api } from '../api.js';
import { navigate } from '../App.jsx';

export default function Home() {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { adminToken } = await api.createGroup(name);
      navigate(`/admin/${adminToken}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="card">
      <h1>Armá tu sorteo</h1>
      <p className="muted">
        Cada santa sabe quién es su niñ@, pero el niñ@ no sabe quién es su santa. Creá el grupo, compartí el link
        y cuando estén todos, sorteá.
      </p>
      <form onSubmit={submit} className="stack">
        <label>
          Nombre del grupo
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Familia 2027" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button disabled={busy}>{busy ? 'Creando…' : 'Crear grupo'}</button>
      </form>
    </main>
  );
}
