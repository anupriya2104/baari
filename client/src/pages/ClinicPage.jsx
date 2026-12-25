import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FlaskConical, MapPin, Navigation, Phone, TriangleAlert } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Status } from '../components/Status.jsx';
import { TravelPicker } from '../components/TravelPicker.jsx';
import { DoctorPhoto, Field, FormError, Problem, Rolling, Sheet, Skeleton, spring } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { SLOW_REFRESH, useLive } from '../lib/live.js';
import { mapLink, telLink } from '../lib/links.js';
import { myTokens, rememberToken } from '../lib/myTokens.js';
import { coverFor } from '../lib/photos.js';
import { formatAbout, formatStart, formatWait } from '../lib/time.js';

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
          <div className="button-row">
            <a className="button button-soft" href={telLink(clinic.phone)}><Phone size={18} aria-hidden="true" />Call</a>
            <a className="button button-soft" href={mapLink(clinic)} target="_blank" rel="noreferrer"><Navigation size={18} aria-hidden="true" />Directions</a>
          </div>
        </header>
        {clinic.sample && <p className="demo-note"><FlaskConical size={20} aria-hidden="true" /> <span><strong>Demo clinic.</strong> It isn’t real, and other visitors use it too. Only the last two digits of your number are kept.</span></p>}
        <ul className="doctors">
          {clinic.doctors.map((doctor, i) => <DoctorCard key={doctor.id} doctor={doctor} index={i} onTake={() => choose(doctor.id)} />)}
        </ul>
        <p className="emergency"><TriangleAlert size={20} aria-hidden="true" /> <span><strong>Very ill or badly hurt?</strong> Don’t wait for a token. Call 112 or 108.</span></p>
      </div>
      <AnimatePresence>
        {chosen && <TakeSheet key={chosen.id} doctor={chosen} clinic={clinic} onClose={() => choose(null)} />}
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
          {line.early
            ? <div><dt>Your turn</dt><dd>{formatAbout(line.turnAt)}</dd></div>
            : <div><dt>Your wait</dt><dd>{formatWait(line.wait)}</dd></div>}
        </dl>
      ) : (
        <p className="doctor-note">{line ? 'See you tomorrow.' : `Tokens start when the clinic opens the line, usually at ${formatStart(doctor.startsAt)}.`}</p>
      )}
      {line?.accepting && <button type="button" className="button" onClick={onTake} aria-label={`Take a token for ${doctor.name}`}>Take a token</button>}
    </motion.li>
  );
}

/** Somebody who books twice on the same phone only needs the way back to their token. */
async function findMine(doctor, name) {
  const same = (other) => other.trim().toLowerCase() === name.trim().toLowerCase();
  const answers = await Promise.allSettled(myTokens().map((key) => api.get(`/tokens/${key}`)));
  const tokens = answers.filter((answer) => answer.status === 'fulfilled').map((answer) => answer.value.token);
  return tokens.find((token) => token.doctor.id === doctor.id && same(token.name) && ['waiting', 'called'].includes(token.status));
}

function TakeSheet({ doctor, clinic, onClose }) {
  const [travel, setTravel] = useState(20);
  const [mine, setMine] = useState(null);
  const navigate = useNavigate();
  const client = useQueryClient();
  const take = useMutation({
    mutationFn: (data) => api.post(`/doctors/${doctor.id}/tokens`, data),
    onSuccess: ({ token }) => {
      rememberToken(token.key);
      client.setQueryData(['token', token.key], { token });
      navigate(`/t/${token.key}`, { viewTransition: true });
    },
    onError: async (error, { name }) => {
      client.invalidateQueries({ queryKey: ['clinic', clinic.slug] });
      if (error.status === 409) setMine(await findMine(doctor, name));
    },
  });
  const fields = take.error?.fields ?? {};

  function submit(event) {
    event.preventDefault();
    setMine(null);
    take.mutate({ ...Object.fromEntries(new FormData(event.target)), travel });
  }

  return (
    <Sheet title="Take a token" onClose={onClose}>
      <div className="take-doctor">
        <DoctorPhoto doctor={doctor} />
        <p><strong>{doctor.name}</strong><span>{doctor.line.early ? `Starts at ${formatStart(doctor.startsAt)}` : doctor.line.wait <= 1 ? 'You can go straight in' : `About ${formatWait(doctor.line.wait)} from now`}</span></p>
      </div>
      <form onSubmit={submit} noValidate>
        <Field label="Patient’s name" error={fields.name}><input name="name" autoComplete="name" maxLength={40} data-first /></Field>
        <Field label="Mobile number" hint={clinic.sample ? 'This is a demo, so only the last two digits are kept.' : 'So the clinic can call you. Deleted after 7 days.'} error={fields.phone}>
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={16} />
        </Field>
        <TravelPicker label="How far are you from the clinic?" value={travel} onChange={setTravel} />
        {mine ? (
          <div className="have-token">
            <p><strong>{mine.name} already has token {mine.number}</strong></p>
            <Link className="button button-amber" to={`/t/${mine.key}`} viewTransition>Open token {mine.number}</Link>
          </div>
        ) : <FormError error={take.error} />}
        <button className="button button-big" disabled={take.isPending}>{take.isPending ? 'Getting your token' : 'Get my token'}</button>
      </form>
    </Sheet>
  );
}
