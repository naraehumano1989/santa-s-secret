/** Link de búsqueda en Mercado Libre Argentina para un texto. */
export const mlSearchLink = (q) => {
  const slug = (q || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  return `https://listado.mercadolibre.com.ar/${slug}`;
};

const IDEAS = [
  'Agenda 2027',
  'Taza térmica',
  'Libro de regalo',
  'Vela aromática',
  'Auriculares bluetooth',
  'Juego de mesa',
  'Planta suculenta con maceta',
  'Botella térmica',
  'Set de mate',
  'Billetera',
  'Cuaderno y lapiceras',
  'Kit de skincare',
  'Lámpara LED de escritorio',
  'Bufanda',
];

/** Devuelve 3 ideas generales que rotan según el mes, cada una con su link. */
export function generalSuggestions(date = new Date(), count = 3) {
  const start = (date.getMonth() * count) % IDEAS.length;
  return Array.from({ length: count }, (_, i) => {
    const title = IDEAS[(start + i) % IDEAS.length];
    return { title, link: mlSearchLink(title) };
  });
}

/** Si el deseo no trae link, le genera uno de búsqueda. */
export const withLink = (wish) => ({ ...wish, link: wish.link || mlSearchLink(wish.text) });
