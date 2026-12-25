import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { Link } from 'react-router';
import { QrCode } from '../components/QrCode.jsx';
import { Problem, Skeleton } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { photo } from '../lib/photos.js';

/** A sheet to print and stick on the clinic door. */
export function Poster() {
  const query = useQuery({ queryKey: ['desk'], queryFn: () => api.get('/desk') });
  if (query.isPending) return <Skeleton />;
  if (query.isError) return <Problem error={query.error} onRetry={query.refetch} />;
  const { clinic } = query.data;
  const link = `${window.location.origin}/c/${clinic.slug}`;
  return (
    <div className="poster-page">
      <header className="poster-tools">
        <Link className="button button-soft" to="/desk/setup" viewTransition><ArrowLeft size={18} aria-hidden="true" />Back to setup</Link>
        <button type="button" className="button" onClick={() => window.print()}><Printer size={18} aria-hidden="true" />Print</button>
      </header>
      <main className="poster">
        <img className="poster-photo" src={photo('home')} alt="" />
        <p>{clinic.name}</p>
        <h1>Don’t wait here. Wait at home.</h1>
        <QrCode text={link} />
        <p>Scan with your phone camera to take a token</p>
        <p className="poster-foot">No phone? Ask at the desk and they’ll add you.</p>
      </main>
    </div>
  );
}
