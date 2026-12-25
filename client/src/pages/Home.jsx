import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Baby, Eye, HeartPulse, LayoutGrid, MapPin, Search, Smile, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Link, useSearchParams } from 'react-router';
import { isTaking } from '../components/Status.jsx';
import { DoctorPhoto, Problem, Rolling, Skeleton, spring } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { SLOW_REFRESH } from '../lib/live.js';
import { coverFor, photo } from '../lib/photos.js';
import { formatStart, formatWait, greeting } from '../lib/time.js';
import { LiveTokens } from './MyTokens.jsx';

const KINDS = [['', 'All', LayoutGrid], ['family', 'Family', HeartPulse], ['child', 'Children', Baby], ['dental', 'Teeth', Smile], ['eye', 'Eyes', Eye], ['skin', 'Skin', Sparkles]];

export function Home() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const query = useQuery({
    queryKey: ['clinics', q],
    queryFn: () => api.get(`/clinics?${new URLSearchParams({ q })}`),
    refetchInterval: SLOW_REFRESH,
    placeholderData: keepPreviousData,
  });
  const search = (text) => setParams(text ? { q: text } : {}, { replace: true, preventScrollReset: true });

  return (
    <div className="home">
      <section className="hero">
        <img src={photo('home')} alt="A woman at home on her sofa, looking at her phone" />
        <div className="hero-words">
          <p>{greeting()}</p>
          <h1>Skip the waiting room.</h1>
          <p>Take a token from your phone. We’ll tell you when to leave home.</p>
        </div>
        <HeroToken />
      </section>

      <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); search(new FormData(e.target).get('q').trim()); }}>
        <Search size={22} aria-hidden="true" />
        <input key={q} name="q" type="search" aria-label="Find a clinic or doctor" defaultValue={q} maxLength={60} placeholder="Doctor or clinic" />
        <button className="button">Search</button>
      </form>

      <LiveTokens />

      <div className="kinds" role="group" aria-label="Kind of care">
        {KINDS.map(([value, label, Icon]) => (
          <button key={label} type="button" aria-pressed={q === value} onClick={() => search(value)}>
            {q === value && <motion.span layoutId="kind" className="kinds-pill" transition={spring} />}
            <Icon size={26} aria-hidden="true" /><span>{label}</span>
          </button>
        ))}
      </div>

      <section>
        <h2>Clinics</h2>
        {query.data?.corrected && <p className="corrected">Nothing matches “{q}”. Showing <strong>{query.data.corrected}</strong> instead.</p>}
        {query.isPending && <Skeleton shapes={['card', 'card', 'card']} />}
        {query.isError && <Problem error={query.error} onRetry={query.refetch} />}
        {query.data?.clinics.length === 0 && (
          <div className="empty">
            <h3>No clinic matches that</h3>
            <p>Try a doctor’s name, an area, or something like “eye”.</p>
            <button type="button" className="button" onClick={() => search('')}>Show all clinics</button>
          </div>
        )}
        <ul className="clinic-cards">
          {query.data?.clinics.map((clinic, i) => <ClinicCard key={clinic.id} clinic={clinic} index={i} />)}
        </ul>
      </section>

      <HowItWorks />

      <section className="for-clinics">
        <img src={photo('desk')} alt="" loading="lazy" />
        <div>
          <h2>Run a clinic?</h2>
          <p>Give your patients their morning back. All you need is a phone at the desk and a poster on the door.</p>
          <Link to="/add-clinic" className="button button-amber" viewTransition>Add your clinic</Link>
        </div>
      </section>
    </div>
  );
}

/** A small token on the photo that counts down, to show the idea at a glance. */
function HeroToken() {
  const still = useReducedMotion();
  const [ahead, setAhead] = useState(3);
  useEffect(() => {
    if (still) return undefined;
    const timer = setInterval(() => setAhead((n) => (n === 0 ? 3 : n - 1)), 2400);
    return () => clearInterval(timer);
  }, [still]);
  return (
    <motion.div className={ahead === 0 ? 'hero-token hero-token-go' : 'hero-token'} aria-hidden="true"
      initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.35 }}>
      <b>15</b>
      <span>
        <strong>{ahead === 0 ? 'It’s your turn' : <><Rolling value={ahead} /> before you</>}</strong>
        <span>{ahead === 0 ? 'Go in now, room 1' : ahead === 1 ? 'Leave now' : 'Relax, we’ll tell you'}</span>
      </span>
    </motion.div>
  );
}

function ClinicCard({ clinic, index }) {
  // After a search, the card speaks only about the doctors that were searched for.
  const wanted = clinic.matches ? clinic.doctors.filter((doctor) => clinic.matches.includes(doctor.id)) : clinic.doctors;
  const open = wanted.filter(isTaking).sort((a, b) => a.line.wait - b.line.wait);
  const soonest = open[0];
  const first = wanted.filter((doctor) => !doctor.line || doctor.line.early).map((doctor) => doctor.startsAt).sort()[0];
  return (
    <motion.li initial={{ opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(index, 5) * 0.07 }}>
      <Link to={`/c/${clinic.slug}`} className="clinic-card" viewTransition>
        <div className="clinic-card-photo">
          <img src={coverFor(clinic.kind)} alt="" style={{ viewTransitionName: `cover-${clinic.slug}` }} />
          <span className={open.length ? 'pill pill-open' : 'pill'}>{open.length ? 'Open now' : first ? `Opens ${formatStart(first)}` : 'Closed today'}</span>
          {clinic.sample && <span className="pill pill-demo">Demo</span>}
        </div>
        <div className="clinic-card-words">
          <h3>{clinic.name}</h3>
          <p><MapPin size={16} aria-hidden="true" /> {clinic.area}, {clinic.city}</p>
          <div>
            <span className="faces">{wanted.slice(0, 4).map((doctor) => <DoctorPhoto key={doctor.id} doctor={doctor} />)}</span>
            {soonest && <span className="wait"><strong>{formatWait(soonest.line.wait)}</strong>{soonest.line.wait > 1 && ' wait'}{wanted.length < clinic.doctors.length && <span>{soonest.name}</span>}</span>}
          </div>
        </div>
      </Link>
    </motion.li>
  );
}

const STEPS = [
  ['porch', 'Take a token at home', 'Pick a doctor and enter your name. No app to install, no account.'],
  ['sofa', 'Carry on with your day', 'Your phone shows how many people are left and when to set off.'],
  ['visit', 'Walk straight in', 'Arrive as your number comes up. Your phone tells you which room.'],
];

function HowItWorks() {
  return (
    <section className="how">
      <h2>How it works</h2>
      {/* On a phone this scrolls sideways, so the keyboard must be able to reach it. */}
      <ol tabIndex={0} aria-label="How it works">
        {STEPS.map(([name, title, text], i) => (
          <motion.li key={name} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ ...spring, delay: i * 0.08 }}>
            <img src={photo(name)} alt="" loading="lazy" />
            <h3>{title}</h3>
            <p>{text}</p>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}
