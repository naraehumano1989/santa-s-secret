import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, normalizeName, reroll } from './draw.js';

const people = (names, lastYear = {}) =>
  names.map((name, i) => ({ id: String(i), name, last_year_name: lastYear[name] || '' }));

test('asigna a todos, sin repetir y sin autoasignación', () => {
  for (let run = 0; run < 200; run++) {
    const ps = people(['Ana', 'Beto', 'Caro', 'Dani', 'Eli', 'Fede']);
    const r = draw(ps);
    assert.equal(r.size, ps.length);
    assert.equal(new Set(r.values()).size, ps.length);
    for (const [s, k] of r) assert.notEqual(s, k);
  }
});

test('respeta el niñ@ del año pasado (sin importar acentos/mayúsculas)', () => {
  const lastYear = { Ana: 'beto', Beto: 'CARO', Caro: 'Dani', Dani: 'ána' };
  for (let run = 0; run < 200; run++) {
    const ps = people(['Ana', 'Beto', 'Caro', 'Dani'], lastYear);
    const r = draw(ps);
    for (const p of ps) {
      const kid = ps.find((x) => x.id === r.get(p.id));
      assert.notEqual(normalizeName(kid.name), normalizeName(p.last_year_name));
    }
  }
});

test('falla con menos de 3', () => {
  assert.throws(() => draw(people(['Ana', 'Beto'])));
});

test('falla si es imposible', () => {
  // con 3 personas solo hay 2 ciclos posibles; bloqueamos ambos
  assert.throws(() => draw(people(['A', 'B', 'C'], { A: 'B', B: 'A' })));
});

const valid = (ps, m) => {
  assert.equal(m.size, ps.length);
  assert.equal(new Set(m.values()).size, ps.length);
  for (const p of ps) {
    const kid = ps.find((x) => x.id === m.get(p.id));
    assert.notEqual(kid.id, p.id);
    if (p.last_year_name) assert.notEqual(normalizeName(kid.name), normalizeName(p.last_year_name));
  }
};

test('reroll cambia el niñ@ y mantiene el sorteo válido (3 a 8 personas)', () => {
  for (let n = 3; n <= 8; n++) {
    for (let run = 0; run < 100; run++) {
      const ps = people(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].slice(0, n));
      const cur = draw(ps);
      const target = ps[run % n].id;
      const next = reroll(ps, cur, target);
      valid(ps, next);
      assert.notEqual(next.get(target), cur.get(target));
    }
  }
});

test('reroll con 4+ personas suele tocar solo a 2', () => {
  const ps = people(['A', 'B', 'C', 'D', 'E', 'F']);
  let twos = 0;
  for (let run = 0; run < 100; run++) {
    const cur = draw(ps);
    const next = reroll(ps, cur, 'A' === ps[0].name ? ps[0].id : ps[0].id);
    const changed = [...cur].filter(([s, k]) => next.get(s) !== k).length;
    if (changed === 2) twos++;
  }
  assert.ok(twos > 80, `cambios de a 2: ${twos}/100`);
});
