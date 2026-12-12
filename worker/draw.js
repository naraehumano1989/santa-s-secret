/** Normaliza un nombre para compararlo: sin acentos, sin mayúsculas, sin espacios extra. */
export const normalizeName = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Regla base: nadie se regala a sí mismo ni repite el niñ@ del año pasado. */
export const isAllowed = (santa, kid) =>
  santa.id !== kid.id &&
  (!santa.last_year_name || normalizeName(santa.last_year_name) !== normalizeName(kid.name));

/**
 * Sortea niñ@s para cada santa.
 * Reglas:
 *  - nadie se regala a sí mismo
 *  - cada niñ@ se asigna una sola vez
 *  - a nadie le toca la misma persona que el año pasado (last_year_name)
 * @param {{id:string,name:string,last_year_name?:string}[]} participants
 * @returns {Map<string,string>} santaId -> niñoId
 */
export function draw(participants, forbid = new Set()) {
  if (participants.length < 3) {
    throw new Error('Se necesitan al menos 3 participantes para sortear.');
  }

  const allowed = (santa, kid) => isAllowed(santa, kid) && !forbid.has(`${santa.id}|${kid.id}`);

  // Primero los santas con menos opciones, así el backtracking resuelve rápido.
  const santas = shuffle(participants).sort(
    (a, b) =>
      participants.filter((k) => allowed(a, k)).length -
      participants.filter((k) => allowed(b, k)).length
  );

  const used = new Set();
  const result = new Map();

  const solve = (i) => {
    if (i === santas.length) return true;
    const santa = santas[i];
    for (const kid of shuffle(participants)) {
      if (used.has(kid.id) || !allowed(santa, kid)) continue;
      used.add(kid.id);
      result.set(santa.id, kid.id);
      if (solve(i + 1)) return true;
      used.delete(kid.id);
      result.delete(santa.id);
    }
    return false;
  };

  if (!solve(0)) {
    throw new Error('No hay una combinación posible con las restricciones del año pasado. Sumá más participantes.');
  }
  return result;
}

/**
 * Le cambia el niñ@ a un santa tocando lo menos posible el resto del sorteo:
 *  1. intercambio con otro santa (cambian 2 personas),
 *  2. rotación entre 3 santas,
 *  3. re-sorteo completo donde ese santa no repite su niñ@ actual.
 * @param {{id:string,name:string,last_year_name?:string}[]} participants
 * @param {Map<string,string>} current santaId -> niñoId
 * @param {string} santaId
 * @returns {Map<string,string>} nueva asignación completa
 */
export function reroll(participants, current, santaId) {
  const byId = new Map(participants.map((p) => [p.id, p]));
  const p = byId.get(santaId);
  const ok = (santa, kidId) => isAllowed(santa, byId.get(kidId));
  const others = shuffle(participants.filter((x) => x.id !== santaId && current.has(x.id)));

  for (const q of others) {
    const a = current.get(p.id), b = current.get(q.id);
    if (ok(p, b) && ok(q, a)) return new Map(current).set(p.id, b).set(q.id, a);
  }

  for (const q of others) {
    for (const r of others) {
      if (r.id === q.id) continue;
      const kp = current.get(q.id), kq = current.get(r.id), kr = current.get(p.id);
      if (ok(p, kp) && ok(q, kq) && ok(r, kr)) {
        return new Map(current).set(p.id, kp).set(q.id, kq).set(r.id, kr);
      }
    }
  }

  return draw(participants, new Set([`${p.id}|${current.get(p.id)}`]));
}
