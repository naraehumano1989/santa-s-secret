import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, normalizeName } from './draw.js';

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
