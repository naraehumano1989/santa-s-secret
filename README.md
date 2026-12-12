# 🎁 Niñ@ Bueno Invisible

Sorteo de amigo invisible: cada santa sabe quién es su niñ@, pero el niñ@ no sabe quién es su santa.

- Cada persona se anota con el link del grupo (nombre, WhatsApp/SMS/email y quién le tocó el año pasado).
- El sorteo evita autoasignarse, repetir niñ@s y repetir la persona del año pasado.
- A cada uno le llega su niñ@ por WhatsApp, SMS o email, con un link personal.
- Cada uno arma su lista de deseos. Si un deseo no tiene link, se arma una búsqueda en Mercado Libre.
- Recordatorio mensual (día 1, de junio a diciembre, desde las 10:00 de Argentina) con el nombre del niñ@, lo que pidió y 3 ideas generales con links.

## Panel del organizador
- Ve solo los **nombres** y si el aviso llegó o falló. No ve contactos, listas de deseos ni a quién le tocó quién.
- **Reenviar su niñ@**: le vuelve a mandar a esa persona su niñ@ por WhatsApp, SMS o email (puede cargar un contacto nuevo). El organizador no ve el contenido.
- **Cambiar su niñ@**: le asigna otro niñ@ a esa persona. Para que el sorteo siga cerrando intenta un intercambio con otro santa; si no se puede, rota entre tres o re-sortea. A cada afectado le llega un aviso de cambio.
- Los envíos quedan "en cola" hasta que corre el worker (Actions → "Sorteos y recordatorios" → Run workflow).

## Cómo está armado (todo gratis)

| Pieza | Dónde corre | Qué hace |
|---|---|---|
| `client/` | **GitHub Pages** | La web (React + Vite) |
| `supabase/schema.sql` | **Supabase** | Base de datos y funciones que usa la web |
| `worker/` | **GitHub Actions**, cada 15 min | Sortea, manda los avisos y los recordatorios (Twilio / SMTP) |

La web no puede guardar secretos, así que el sorteo y los envíos los hace el worker. Por eso, al tocar **Sortear**, los mensajes llegan en hasta ~15 minutos.

---

## Puesta en marcha (una sola vez)

### 1. Supabase
1. Creá un proyecto gratis en https://supabase.com.
2. **SQL Editor → New query**, pegá todo `supabase/schema.sql` y tocá **Run**.
3. Anotá estos tres datos:
   - **Project URL**: Project Settings → Data API (algo como `https://abcd.supabase.co`).
   - **Publishable key** (o *anon key*): Project Settings → API Keys. Es pública, va en la web.
   - **Connection string**: botón **Connect** arriba → *Session pooler* → URI. Reemplazá `[YOUR-PASSWORD]` por la contraseña de la base. Usá la de *Session pooler*: la directa no anda desde GitHub Actions porque es solo IPv6.

### 2. GitHub Pages
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

### 3. Variables y secretos
En **Settings → Secrets and variables → Actions**:

**Pestaña Variables** (no son secretas):

| Nombre | Valor |
|---|---|
| `SUPABASE_URL` | Project URL de Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable / anon key |
| `BASE_URL` | `https://naraehumano1989.github.io/santa-s-secret` |

**Pestaña Secrets**:

| Nombre | Valor |
|---|---|
| `DATABASE_URL` | Connection string (Session pooler) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | De la consola de Twilio |
| `TWILIO_WHATSAPP_FROM` | Número de WhatsApp en Twilio, ej. `+14155238886` (sandbox) |
| `TWILIO_SMS_FROM` | Número de Twilio para SMS |
| `TWILIO_TPL_ASIGNACION`, `TWILIO_TPL_RECORDATORIO` | Content SID de las plantillas de WhatsApp (ver abajo) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Opcional, para email |

Sin Twilio ni SMTP, el worker corre en **modo simulación**: los mensajes aparecen en el log de Actions y no se envían. Sirve para probar.

### 4. Publicar
**Actions → "Publicar web en GitHub Pages" → Run workflow**. Cuando termine, la web queda en `https://naraehumano1989.github.io/santa-s-secret/`.

El worker arranca solo. Para probarlo sin esperar: **Actions → "Sorteos y recordatorios" → Run workflow**.

---

## WhatsApp con Twilio

- **Pruebas**: usá el *Sandbox* de WhatsApp. Cada participante tiene que mandar primero `join <código>` al número del sandbox. La página de inscripción lo pide con un QR y un botón que abren WhatsApp con el mensaje escrito. Si cambia el código, cargá las variables `WA_SANDBOX_CODE` (ej. `join more-species`) y `WA_SANDBOX_NUMBER` y volvé a publicar.
- **Producción**: registrá un remitente de WhatsApp Business y creá **dos plantillas** (Content Templates) con estas variables: `{{1}}` santa, `{{2}}` niñ@, `{{3}}` link.
  - Asignación: `🎅 ¡Hola {{1}}! Tu niñ@ bueno invisible es {{2}}. Mirá su lista de deseos: {{3}}`
  - Recordatorio: `🎄 {{1}}, te recordamos que tu niñ@ es {{2}}. Su lista actualizada e ideas: {{3}}`

> ⚠️ WhatsApp no deja mandar texto libre a quien no te escribió en las últimas 24 h. Por eso los mensajes automáticos necesitan plantillas aprobadas, y con plantilla la lista de deseos va en el link. SMS y email mandan el texto completo.

Twilio cobra por cada WhatsApp con plantilla y cada SMS. Email por SMTP (Gmail con contraseña de aplicación, Brevo, Resend) es gratis o casi.

## Ajustar los recordatorios
Con variables de Actions (opcionales):
- `REMINDER_MONTHS`: `6-12` por defecto. Ej: `7-12`, o `6,9,12`.
- `REMINDER_DAY`: `1` por defecto.
- `REMINDER_HOUR`: `10` por defecto (hora de Argentina).

## Desarrollo local

```bash
# web
cd client && cp .env.example .env.local   # completá URL y key de Supabase
npm install && npm run dev

# worker
cd worker && cp .env.example .env         # completá DATABASE_URL
npm install && node --env-file=.env run.js
npm test                                  # tests del sorteo
```

## A tener en cuenta
- **Supabase gratis pausa el proyecto tras 7 días sin uso.** El worker se conecta cada 15 minutos y eso lo mantiene activo.
- **GitHub apaga los workflows programados de repos públicos tras 60 días sin actividad.** El último paso del worker vuelve a habilitar el workflow por la API y así reinicia ese contador.
- Los links (`#/admin/...`, `#/p/...`) funcionan como contraseña: quien tiene el link entra. El del organizador no se comparte.
- Las tablas tienen RLS sin políticas. La clave pública solo puede usar las funciones de `schema.sql`, y cada una valida el token.

## Estructura
```
client/src/
  App.jsx              router por hash
  api.js               llamadas RPC a Supabase
  lib/suggestions.js   ideas generales y links de Mercado Libre (lo usa también el worker)
  pages/               Home, Join, Admin, Me
supabase/schema.sql    tablas, RLS y funciones
worker/
  run.js               sorteos, avisos, recordatorios
  draw.js              algoritmo de sorteo (+ draw.test.js)
  notify.js            Twilio / SMTP / simulación
  messages.js          textos
.github/workflows/
  pages.yml            publica la web
  worker.yml           corre el worker cada 15 min
```
