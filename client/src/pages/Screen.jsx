import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Volume2 } from 'lucide-react';
import { useParams } from 'react-router';
import { QrCode } from '../components/QrCode.jsx';
import { DoctorPhoto, Problem, Rolling } from '../components/ui.jsx';
import { chime, unlockSound } from '../lib/alerts.js';
import { api } from '../lib/api.js';
import { SLOW_REFRESH, useLive } from '../lib/live.js';
import { formatClock, formatStart } from '../lib/time.js';

const FLASH_MS = 7000;

/** The board for a TV or tablet in the waiting room. Numbers only, never names. */
export function Screen() {
  const { slug } = useParams();
  const query = useQuery({ queryKey: ['clinic', slug], queryFn: () => api.get(`/clinics/${slug}`), refetchInterval: SLOW_REFRESH });
  const clinic = query.data?.clinic;
  useLive(clinic?.id, ['clinic', slug]);
  const [sound, setSound] = useState(false);

  if (query.isPending) return null;
  if (!clinic) return <Problem error={query.error} onRetry={query.refetch} />;

  const open = clinic.doctors.filter((doctor) => doctor.line?.open);
  return (
    <div className="screen">
      <header>
        <h1>{clinic.name}</h1>
        {!sound && (
          <button type="button" className="button button-glass" onClick={() => { unlockSound(); setSound(true); }}>
            <Volume2 size={20} aria-hidden="true" />Turn on announcements
          </button>
        )}
      </header>
      <main style={{ '--columns': Math.min(3, Math.max(1, open.length)) }}>
        {open.map((doctor) => <Panel key={doctor.id} doctor={doctor} sound={sound} />)}
        {open.length === 0 && (
          <p className="screen-empty">
            {clinic.doctors.length ? `Starts at ${formatStart(clinic.doctors.map((d) => d.startsAt).sort()[0])}` : 'Welcome'}
          </p>
        )}
      </main>
      <footer>
        <QrCode text={`${window.location.origin}/c/${slug}`} />
        <p><strong>Scan to take a token</strong><span>Then wait wherever you like</span></p>
      </footer>
    </div>
  );
}

function Panel({ doctor, sound }) {
  const { line } = doctor;
  const [shown, setShown] = useState({ number: line.now, flash: false });
  if (shown.number !== line.now) setShown({ number: line.now, flash: line.now !== null });
  const { number, flash } = shown;

  useEffect(() => {
    if (!flash) return undefined;
    if (sound) {
      chime();
      if ('speechSynthesis' in window) {
        const words = new SpeechSynthesisUtterance(`Token number ${number}. Room ${doctor.room}.`);
        words.lang = 'en-IN';
        words.rate = 0.9;
        window.speechSynthesis.speak(words);
      }
    }
    const timer = setTimeout(() => setShown((now) => ({ ...now, flash: false })), FLASH_MS);
    return () => clearTimeout(timer);
  }, [number, flash, doctor.room, sound]);

  return (
    <section className={flash ? 'panel panel-flash' : 'panel'}>
      <header>
        <DoctorPhoto doctor={doctor} />
        <div><h2>{doctor.name}</h2><p>{doctor.speciality}</p></div>
      </header>
      <div className="panel-number" aria-live="polite">
        <p>{doctor.runningLate ? `Running late, starts at ${formatStart(doctor.startsAt)}` : line.now === null ? 'Starting soon' : 'Now in room'} {line.now !== null && doctor.room}</p>
        <b><Rolling value={line.now ?? '–'} /></b>
      </div>
      <footer>
        {line.pausedUntil ? <p>Back at {formatClock(line.pausedUntil)}</p> : line.next.length ? <><p>Next</p>{line.next.slice(0, 4).map((next) => <span key={next}>{next}</span>)}</> : <p>Nobody waiting</p>}
      </footer>
    </section>
  );
}
