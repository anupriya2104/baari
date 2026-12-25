import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MapPin, Phone, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Status } from '../components/Status.jsx';
import { TravelPicker } from '../components/TravelPicker.jsx';
import { DoctorPhoto, Field, FormError, Problem, Rolling, Sheet, Skeleton, spring } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { SLOW_REFRESH, useLive } from '../lib/live.js';
import { rememberToken } from '../lib/myTokens.js';
import { coverFor } from '../lib/photos.js';
import { formatStart, formatWait } from '../lib/time.js';

export function ClinicPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['clinic', slug],
    queryFn: () => api.get(`/clinics/${slug}`),
    refetchInterval: SLOW_REFRESH,
    // The home page has already loaded this clinic, so show it straight away.
    placeholderData: () => {
      const lists = client.getQueriesData({ queryKey: ['clinics'] }).flatMap(([, data]) => data?.clinics ?? []);
      const clinic = lists.find((other) => other.slug === slug);
      return clinic && { clinic };
    },
  });
  const clinic = query.data?.clinic;
  useLive(clinic?.id, ['clinic', slug]);

  if (query.isPending) return <Skeleton shapes={['photo', 'wide', 'card', 'card']} />;
  if (!clinic) return <Problem error={query.error} onRetry={query.refetch} />;

  const choose = (id) => setParams(id ? { doctor: id } : {}, { replace: true, preventScrollReset: true });
  const chosen = clinic.doctors.find((doctor) => doctor.id === params.get('doctor') && doctor.line?.accepting);
  return (
    <div className="clinic">
      <div className="clinic-cover">
        <img src={coverFor(clinic.kind)} alt="" style={{ viewTransitionName: `cover-${slug}` }} />
        <Link to="/" className="round-button" aria-label="Back to all clinics" viewTransition><ArrowLeft size={22} /></Link>
      </div>
      <div className="clinic-body">
        <header>
          <h1>{clinic.name}</h1>
          <p><MapPin size={18} aria-hidden="true" /> {clinic.address}, {clinic.area}, {clinic.city}</p>
          <a className="button button-soft" href={`tel:${clinic.phone.replace(/\s/g, '')}`}><Phone size={18} aria-hidden="true" />Call {clinic.phone}</a>
        </header>
        <ul className="doctors">
          {clinic.doctors.map((doctor, i) => <DoctorCard key={doctor.id} doctor={doctor} index={i} onTake={() => choose(doctor.id)} />)}
        </ul>
        <p className="emergency"><TriangleAlert size={20} aria-hidden="true" /> <span><strong>Very ill or badly hurt?</strong> Don’t wait for a token. Call 112 or 108.</span></p>
      </div>
      <AnimatePresence>
        {chosen && <TakeSheet key={chosen.id} doctor={chosen} slug={slug} onClose={() => choose(null)} />}
      </AnimatePresence>
    </div>
  );
}

function DoctorCard({ doctor, index, onTake }) {
  const { line } = doctor;
  return (
    <motion.li className="doctor" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.08 + index * 0.06 }}>
      <DoctorPhoto doctor={doctor} />
      <div className="doctor-words">
        <Status doctor={doctor} />
        <h2>{doctor.name}</h2>
        <p>{doctor.speciality}, room {doctor.room}</p>
      </div>
      {line?.open ? (
        <dl>
          <div><dt>Now inside</dt><dd><Rolling value={line.now ?? '–'} /></dd></div>
          <div><dt>Waiting</dt><dd><Rolling value={line.waiting} /></dd></div>
          <div><dt>Your wait</dt><dd>{formatWait(line.wait)}</dd></div>
        </dl>
      ) : (
        <p className="doctor-note">{line ? 'See you tomorrow.' : `Tokens start when the clinic opens the line, usually at ${formatStart(doctor.startsAt)}.`}</p>
      )}
      {line?.accepting && <button type="button" className="button" onClick={onTake} aria-label={`Take a token for ${doctor.name}`}>Take a token</button>}
    </motion.li>
  );
}

function TakeSheet({ doctor, slug, onClose }) {
  const [travel, setTravel] = useState(20);
  const navigate = useNavigate();
  const client = useQueryClient();
  const take = useMutation({
    mutationFn: (data) => api.post(`/doctors/${doctor.id}/tokens`, data),
    onSuccess: ({ token }) => {
      rememberToken(token.key);
      client.setQueryData(['token', token.key], { token });
      navigate(`/t/${token.key}`, { viewTransition: true });
    },
    onError: () => client.invalidateQueries({ queryKey: ['clinic', slug] }),
  });
  const fields = take.error?.fields ?? {};

  function submit(event) {
    event.preventDefault();
    take.mutate({ ...Object.fromEntries(new FormData(event.target)), travel });
  }

  return (
    <Sheet title="Take a token" onClose={onClose}>
      <div className="take-doctor">
        <DoctorPhoto doctor={doctor} />
        <p><strong>{doctor.name}</strong><span>{doctor.line.wait <= 1 ? 'You can go straight in' : `About ${formatWait(doctor.line.wait)} from now`}</span></p>
      </div>
      <form onSubmit={submit} noValidate>
        <Field label="Patient’s name" error={fields.name}><input name="name" autoComplete="name" maxLength={40} /></Field>
        <Field label="Mobile number" hint="So the clinic can call you. Deleted after 7 days." error={fields.phone}>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={16} />
        </Field>
        <TravelPicker label="How far are you from the clinic?" value={travel} onChange={setTravel} />
        <FormError error={take.error} />
        <button className="button button-big" disabled={take.isPending}>{take.isPending ? 'Getting your token' : 'Get my token'}</button>
      </form>
    </Sheet>
  );
}
