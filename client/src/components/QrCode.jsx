import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCode({ text }) {
  const [source, setSource] = useState(null);
  useEffect(() => {
    let current = true;
    QRCode.toDataURL(text, { margin: 2, width: 800, errorCorrectionLevel: 'M' }).then((url) => { if (current) setSource(url); });
    return () => { current = false; };
  }, [text]);
  return <span className="qr">{source && <img src={source} alt={`QR code for ${text}`} />}</span>;
}
