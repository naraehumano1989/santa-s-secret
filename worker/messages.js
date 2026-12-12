import { generalSuggestions, withLink } from '../client/src/lib/suggestions.js';

const baseUrl = () => (process.env.BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
export const personalLink = (p) => `${baseUrl()}/#/p/${p.token}`;

export function assignmentMessage(group, santa, kid) {
  const link = personalLink(santa);
  return {
    kind: 'asignacion',
    subject: `🎁 Tu niñ@ bueno invisible de "${group.name}"`,
    templateSid: process.env.TWILIO_TPL_ASIGNACION || undefined,
    vars: { 1: santa.name, 2: kid.name, 3: link },
    text:
      `🎅 ¡Hola ${santa.name}!\n` +
      `Ya se hizo el sorteo de "${group.name}".\n\n` +
      `Tu niñ@ bueno invisible es: *${kid.name}* 🤫\n\n` +
      `Mirá lo que pidió y cargá tu propia lista de deseos acá:\n${link}\n\n` +
      `¡No se lo cuentes a nadie!`,
    sms: `${santa.name}: tu niñ@ invisible es ${kid.name}. Lista: ${link}`,
  };
}

export function changeMessage(group, santa, kid) {
  const link = personalLink(santa);
  return {
    kind: 'cambio',
    subject: `🔄 Cambio en tu niñ@ bueno invisible de "${group.name}"`,
    templateSid: process.env.TWILIO_TPL_ASIGNACION || undefined,
    vars: { 1: santa.name, 2: kid.name, 3: link },
    text:
      `🔄 ¡Hola ${santa.name}! Hubo un cambio en el sorteo de "${group.name}".\n\n` +
      `Tu nuevo niñ@ bueno invisible es: *${kid.name}* 🤫\n` +
      `(El anterior ya no vale.)\n\n` +
      `Mirá lo que pidió acá:\n${link}`,
    sms: `Cambio en el sorteo: tu nuevo niñ@ invisible es ${kid.name}. Lista: ${link}`,
  };
}

export function reminderMessage(group, santa, kid, kidWishes, date = new Date()) {
  const link = personalLink(santa);
  const wishes = kidWishes.map(withLink);
  const ideas = generalSuggestions(date);

  const wishLines = wishes.length
    ? wishes.map((w) => `• ${w.text}: ${w.link}`).join('\n')
    : '• Todavía no cargó deseos.';
  const ideaLines = ideas.map((i) => `• ${i.title}: ${i.link}`).join('\n');

  return {
    kind: 'recordatorio',
    subject: `🎄 Recordatorio: tu niñ@ bueno invisible es ${kid.name}`,
    templateSid: process.env.TWILIO_TPL_RECORDATORIO || undefined,
    vars: { 1: santa.name, 2: kid.name, 3: link },
    text:
      `🎄 ¡Hola ${santa.name}! Recordatorio de "${group.name}".\n` +
      `Tu niñ@ bueno invisible es *${kid.name}*.\n\n` +
      `🎁 Lo que pidió:\n${wishLines}\n\n` +
      `💡 Ideas generales:\n${ideaLines}\n\n` +
      `Todo actualizado en: ${link}`,
    sms: `Recordatorio: tu niñ@ invisible es ${kid.name}. Lista e ideas: ${link}`,
  };
}
