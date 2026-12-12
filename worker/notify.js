import twilio from 'twilio';
import nodemailer from 'nodemailer';

const env = process.env;

const twilioClient =
  env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN ? twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN) : null;

const mailer = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: Number(env.SMTP_PORT || 587),
      secure: Number(env.SMTP_PORT) === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER.trim(), pass: (env.SMTP_PASS || '').replace(/\s+/g, '') } : undefined,
    })
  : null;

/** En Argentina los SMS a celulares van sin el 9 (+54 11...), aunque WhatsApp sí lo usa (+54 9 11...). */
export const smsNumber = (phone) => (phone || '').replace(/^\+549(\d{10})$/, '+54$1');

/** Deja el texto en el alfabeto GSM-7 (160 caracteres por parte) para que el SMS salga más barato. */
export const gsmText = (t) =>
  (t || '')
    .replace(/ñ/g, '\u0001').replace(/Ñ/g, '\u0002')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'ñ').replace(/\u0002/g, 'Ñ')
    .replace(/[¡¿]/g, '')
    .replace(/[^\x0A\x0D\x20-\x7EñÑ]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

export const simulationInfo = () => ({ twilio: !twilioClient, email: !mailer });

/**
 * Envía un mensaje a un participante por su canal y lo registra en notifications.
 * Sin credenciales, imprime el mensaje en el log (modo simulación).
 */
export async function send(db, p, msg) {
  let status = 'ok';
  let detail;
  try {
    if (p.channel === 'email') {
      if (!mailer) {
        console.log(`\n[SIMULACIÓN email → ${p.email}] ${msg.subject}\n${msg.text}\n`);
        detail = 'simulado';
      } else {
        detail = (await mailer.sendMail({ from: env.SMTP_FROM, to: p.email, subject: msg.subject, text: msg.text }))
          .messageId;
      }
    } else if (!twilioClient) {
      console.log(`\n[SIMULACIÓN ${p.channel} → ${p.phone}]\n${p.channel === 'sms' ? gsmText(msg.sms || msg.text) : msg.text}\n`);
      detail = 'simulado';
    } else if (p.channel === 'whatsapp') {
      const params = { from: `whatsapp:${env.TWILIO_WHATSAPP_FROM}`, to: `whatsapp:${p.phone}` };
      if (msg.templateSid) {
        params.contentSid = msg.templateSid;
        params.contentVariables = JSON.stringify(msg.vars || {});
      } else {
        params.body = msg.text;
      }
      detail = (await twilioClient.messages.create(params)).sid;
    } else {
      detail = (await twilioClient.messages.create({ from: env.TWILIO_SMS_FROM, to: smsNumber(p.phone), body: gsmText(msg.sms || msg.text) })).sid;
    }
  } catch (err) {
    status = 'error';
    detail = err.message;
    console.error(`⚠️  Error enviando a ${p.name}: ${err.message}`);
  }

  await db.query('insert into notifications (participant_id, kind, status, detail) values ($1, $2, $3, $4)', [
    p.id,
    msg.kind,
    status,
    detail,
  ]);
  return status === 'ok';
}
