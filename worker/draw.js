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

/**
 * Sortea niñ@s para cada santa.
 * Reglas:
 *  - nadie se regala a sí mismo
 *  - cada niñ@ se asigna una sola vez
 *  - a nadie le toca la misma persona que el año pasado (last_year_name)
 * @param {{id:string,name:string,last_year_name?:string}[]} participants
 * @returns {Map<string,string>} santaId -> niñoId
 */
export function draw(participants) {
  if (participants.length < 3) {
    throw new Error('Se necesitan al menos 3 participantes para sortear.');
  }

  const allowed = (santa, kid) =>
    santa.id !== kid.id &&
    (!santa.last_year_name || normalizeName(santa.last_year_name) !== normalizeName(kid.name));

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
