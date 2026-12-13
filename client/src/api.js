// Habla con Supabase usando solo las funciones públicas (RPC) definidas en supabase/schema.sql.
const URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_KEY || '';

export const isConfigured = Boolean(URL && KEY);

// WhatsApp queda apagado hasta tener un remitente aprobado por Meta. Se prende con la variable de Actions WHATSAPP_ENABLED=true.
export const whatsappEnabled = import.meta.env.VITE_WHATSAPP_ENABLED === 'true';

async function rpc(fn, args = {}) {
  const res = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: KEY },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.message || 'Algo salió mal, probá de nuevo.');
  return data;
}

export const api = {
  createGroup: (name) => rpc('create_group', { p_name: name }),
  getGroup: (id) => rpc('get_group', { p_id: id }),
  join: (id, f) =>
    rpc('join_group', {
      p_group: id,
      p_name: f.name,
      p_channel: f.channel,
      p_phone: f.phone,
      p_email: f.email,
      p_last_year: f.lastYearName,
    }),

  admin: (t) => rpc('admin_get', { p_admin: t }),
  removeParticipant: (t, pid) => rpc('admin_remove', { p_admin: t, p_pid: pid }),
  resend: (t, pid, channel, contact) =>
    rpc('admin_resend', { p_admin: t, p_pid: pid, p_channel: channel, p_contact: contact || null }),
  requestReroll: (t, pid) => rpc('admin_request_reroll', { p_admin: t, p_pid: pid }),
  requestDraw: (t) => rpc('admin_request_draw', { p_admin: t }),
  requestReminder: (t) => rpc('admin_request_reminder', { p_admin: t }),

  me: (t) => rpc('me_get', { p_token: t }),
  addWish: (t, w) => rpc('add_wish', { p_token: t, p_text: w.text, p_link: w.link }),
  removeWish: (t, wid) => rpc('remove_wish', { p_token: t, p_wid: wid }),
};

/** Link absoluto a una ruta de la app (usa # para que funcione en GitHub Pages). */
export const appLink = (route) => `${window.location.origin}${window.location.pathname}#${route}`;
