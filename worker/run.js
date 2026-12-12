/**
 * Worker que corre en GitHub Actions cada ~15 minutos. En cada pasada:
 *  1. Hace los sorteos que pidió el organizador desde la web.
 *  2. Manda el aviso de asignación a quien todavía no lo recibió.
 *  3. Manda los recordatorios que el organizador pidió a mano.
 *  4. Manda los recordatorios mensuales automáticos (por defecto: día 1, de junio a diciembre, desde las 10:00).
 */
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { draw, reroll } from './draw.js';
import { send, simulationInfo } from './notify.js';
import { assignmentMessage, changeMessage, reminderMessage } from './messages.js';

const TZ = process.env.TZ_REMINDERS || 'America/Argentina/Buenos_Aires';
const MONTHS = (process.env.REMINDER_MONTHS || '6-12').split(',').flatMap((part) => {
  const [a, b] = part.split('-').map(Number);
  return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
});
const DAY = Number(process.env.REMINDER_DAY || 1);
const HOUR = Number(process.env.REMINDER_HOUR || 10);

/** Fecha/hora local en la zona de los recordatorios. */
export function localParts(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  return { year: +parts.year, month: +parts.month, day: +parts.day, hour: +parts.hour };
}

async function doDraws(db) {
  const { rows: groups } = await db.query(
    'select * from groups where draw_requested_at is not null and drawn_at is null'
  );
  for (const g of groups) {
    const { rows: ps } = await db.query('select * from participants where group_id = $1', [g.id]);
    try {
      const result = draw(ps);
      await db.query('begin');
      for (const [santaId, kidId] of result) {
        await db.query('update participants set assigned_to_id = $1 where id = $2', [kidId, santaId]);
      }
      await db.query('update groups set drawn_at = now(), draw_error = null where id = $1', [g.id]);
      await db.query('commit');
      console.log(`🎲 Sorteo hecho: "${g.name}" (${ps.length} personas)`);
    } catch (err) {
      await db.query('rollback').catch(() => {});
      await db.query('update groups set draw_requested_at = null, draw_error = $1 where id = $2', [err.message, g.id]);
      console.log(`⚠️  No se pudo sortear "${g.name}": ${err.message}`);
    }
  }
}

async function doRerolls(db) {
  const { rows: requests } = await db.query(
    'select * from participants where reroll_requested_at is not null order by reroll_requested_at'
  );
  for (const req of requests) {
    const { rows: ps } = await db.query('select * from participants where group_id = $1', [req.group_id]);
    const current = new Map(ps.filter((p) => p.assigned_to_id).map((p) => [p.id, p.assigned_to_id]));
    try {
      const next = reroll(ps, current, req.id);
      await db.query('begin');
      let changed = 0;
      for (const [santaId, kidId] of next) {
        if (current.get(santaId) === kidId) continue;
        changed++;
        await db.query(
          `update participants set assigned_to_id = $1, notified_assignment_at = null, assignment_changed = true
           where id = $2`,
          [kidId, santaId]
        );
      }
      await db.query('update participants set reroll_requested_at = null where id = $1', [req.id]);
      await db.query('commit');
      console.log(`🔄 Cambio de niñ@ pedido para ${req.name}: ${changed} persona(s) con niñ@ nuevo`);
    } catch (err) {
      await db.query('rollback').catch(() => {});
      await db.query('update participants set reroll_requested_at = null where id = $1', [req.id]);
      await db.query('insert into notifications (participant_id, kind, status, detail) values ($1, $2, $3, $4)', [
        req.id, 'cambio', 'error', err.message,
      ]);
      console.log(`⚠️  No se pudo cambiar el niñ@ de ${req.name}: ${err.message}`);
    }
  }
}

async function sendAssignments(db) {
  const { rows } = await db.query(`
    select s.*, k.name as kid_name, g.name as group_name
    from participants s
    join participants k on k.id = s.assigned_to_id
    join groups g on g.id = s.group_id
    where s.notified_assignment_at is null`);
  for (const s of rows) {
    const build = s.assignment_changed ? changeMessage : assignmentMessage;
    await send(db, s, build({ name: s.group_name }, s, { name: s.kid_name }));
    // Se marca aunque falle para no reintentar en loop; el error queda visible en el panel del organizador.
    await db.query('update participants set notified_assignment_at = now(), assignment_changed = false where id = $1', [
      s.id,
    ]);
  }
  if (rows.length) console.log(`📨 Avisos de asignación: ${rows.length}`);
}

async function remindGroup(db, g, now) {
  const { rows: santas } = await db.query(
    `select s.*, k.id as kid_id, k.name as kid_name
     from participants s join participants k on k.id = s.assigned_to_id
     where s.group_id = $1`,
    [g.id]
  );
  for (const s of santas) {
    const { rows: wishes } = await db.query(
      'select text, link from wishes where participant_id = $1 order by created_at',
      [s.kid_id]
    );
    await send(db, s, reminderMessage(g, s, { name: s.kid_name }, wishes, now));
  }
  return santas.length;
}

async function manualReminders(db, now) {
  const { rows: groups } = await db.query(
    'select * from groups where reminder_requested_at is not null and drawn_at is not null'
  );
  for (const g of groups) {
    const n = await remindGroup(db, g, now);
    await db.query('update groups set reminder_requested_at = null where id = $1', [g.id]);
    console.log(`🔔 Recordatorio manual "${g.name}": ${n}`);
  }
}

async function monthlyReminders(db, now) {
  const t = localParts(now);
  const due = MONTHS.includes(t.month) && (t.day > DAY || (t.day === DAY && t.hour >= HOUR));
  if (!due) return;

  const period = `${t.year}-${String(t.month).padStart(2, '0')}`;
  const claimed = await db.query(
    'insert into reminder_runs (period) values ($1) on conflict do nothing returning period',
    [period]
  );
  if (!claimed.rowCount) return; // ya salieron este mes

  // Solo grupos sorteados antes de este mes (si el sorteo es de este mes, ya recibieron el aviso).
  const monthStart = new Date(Date.UTC(t.year, t.month - 1, DAY, 0, 0));
  const { rows: groups } = await db.query('select * from groups where drawn_at is not null and drawn_at < $1', [
    monthStart,
  ]);
  for (const g of groups) {
    const n = await remindGroup(db, g, now);
    console.log(`🎄 Recordatorio mensual ${period} "${g.name}": ${n}`);
  }
}

export async function runOnce(db, now = new Date()) {
  await doDraws(db);
  await doRerolls(db);
  await sendAssignments(db);
  await manualReminders(db, now);
  await monthlyReminders(db, now);
}

// ---------- Ejecución directa ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL) {
    // Salida sin error para que Actions no falle cada 15 min antes de configurar los secretos.
    console.log('::warning::Falta el secreto DATABASE_URL (cadena de conexión de Supabase). No se hace nada.');
    process.exit(0);
  }
  const sim = simulationInfo();
  if (sim.twilio || sim.email)
    console.log(`Modo simulación → WhatsApp/SMS: ${sim.twilio ? 'sí' : 'no'} · Email: ${sim.email ? 'sí' : 'no'}`);

  const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === 'off' ? false : { rejectUnauthorized: false } });
  await db.connect();
  try {
    await runOnce(db);
    console.log('✔ Listo');
  } finally {
    await db.end();
  }
}
