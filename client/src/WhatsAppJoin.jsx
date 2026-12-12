import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// Sandbox de WhatsApp de Twilio: cada número tiene que mandar el código una vez para poder recibir mensajes.
// Se pueden cambiar con las variables de Actions WA_SANDBOX_NUMBER y WA_SANDBOX_CODE.
const NUMBER = (import.meta.env.VITE_WA_SANDBOX_NUMBER || '+14155238886').replace(/[^\d]/g, '');
const CODE = import.meta.env.VITE_WA_SANDBOX_CODE || 'join more-species';

export const sandboxLink = `https://wa.me/${NUMBER}?text=${encodeURIComponent(CODE)}`;

export default function WhatsAppJoin({ confirmed, onConfirm }) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    QRCode.toDataURL(sandboxLink, { width: 220, margin: 1, color: { dark: '#2b1d1a', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(''));
  }, []);

  return (
    <div className="wa-join">
      <p className="wa-title">📲 Paso obligatorio para recibir por WhatsApp</p>
      <p className="small muted">
        Desde el celular donde querés recibir el aviso, mandá el mensaje <code>{CODE}</code>. Se hace una sola vez y
        el mensaje ya sale escrito.
      </p>
      <div className="wa-row">
        {qr && <img src={qr} alt="QR para activar WhatsApp" className="wa-qr" />}
        <div className="wa-actions">
          <span className="small muted">Escaneá el QR con la cámara o, si estás en el celular:</span>
          <a className="btn wa-btn" href={sandboxLink} target="_blank" rel="noreferrer">
            Abrir WhatsApp
          </a>
        </div>
      </div>
      <label className="check">
        <input type="checkbox" checked={confirmed} onChange={(e) => onConfirm(e.target.checked)} />
        <span>Ya mandé el mensaje y WhatsApp me contestó</span>
      </label>
    </div>
  );
}
