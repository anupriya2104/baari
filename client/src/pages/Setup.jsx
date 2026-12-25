import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { ClinicFields } from '../components/ClinicFields.jsx';
import { AnimatePresence } from 'motion/react';
import { DeskFrame } from '../components/DeskFrame.jsx';
import { ConfirmSheet, DoctorPhoto, Field, FormError, Problem, Sheet, Skeleton, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { formatStart } from '../lib/time.js';

const NEW_DOCTOR = { name: 'Dr. ', speciality: '', room: '1', startsAt: '10:00', usualMinutes: 10, dailyLimit: 40 };

export function Setup() {
  const query = useQuery({ queryKey: ['desk'], queryFn: () => api.get('/desk') });
  const [editing, setEditing] = useState(null); // a doctor's id, or 'new'
  if (query.isPending) return <DeskFrame><Skeleton /></DeskFrame>;
  if (!query.data) return <DeskFrame><Problem error={query.error} onRetry={query.refetch} /></DeskFrame>;

  const { clinic, doctors } = query.data;
  const locked = clinic.sample; // the server refuses changes too
  const close = () => setEditing(null);
  const chosen = doctors.find((doctor) => doctor.id === editing);
  return (
    <DeskFrame>
      <div className="setup">
        {locked && (
          <p className="demo-note"><Lock size={20} aria-hidden="true" /> <span><strong>You’re looking at a shared demo.</strong> Its setup can’t be changed. <Link to="/add-clinic" viewTransition>Add your own clinic</Link> to try everything here.</span></p>
        )}
        <section>
          <h1>Doctors</h1>
          <ul className="setup-doctors">
            {doctors.map((doctor) => (
              <li key={doctor.id} className="card">
                <DoctorPhoto doctor={doctor} />
                <div>
                  <strong>{doctor.name}</strong>
                  <span>{doctor.speciality}, room {doctor.room}</span>
                  <span>From {formatStart(doctor.startsAt)}, about {doctor.usualMinutes} min each, {doctor.dailyLimit} tokens a day</span>
                </div>
                {!locked && <button type="button" className="button button-soft" aria-label={`Edit ${doctor.name}`} onClick={() => setEditing(doctor.id)}>Edit</button>}
              </li>
            ))}
          </ul>
          {!locked && <button type="button" className="button" onClick={() => setEditing('new')}>Add a doctor</button>}
        </section>

        <section className="card setup-poster">
          <div>
            <h2>For your patients</h2>
            <p>Stick the poster on your door. People scan it and take a token from their own phone.</p>
            <div className="button-row">
              <Link className="button" to="/desk/poster" viewTransition>Poster with QR code</Link>
              <Link className="button button-soft" to={`/c/${clinic.slug}`} viewTransition>See your clinic’s page</Link>
            </div>
          </div>
        </section>

        {!locked && <ClinicForm clinic={clinic} />}
      </div>
      <AnimatePresence>
        {(chosen || editing === 'new') && <DoctorSheet key={editing} doctor={chosen ?? NEW_DOCTOR} onClose={close} />}
      </AnimatePresence>
    </DeskFrame>
  );
}

function useSave(run, message, onDone) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: run,
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries({ queryKey: ['desk'] }), client.invalidateQueries({ queryKey: ['me'] })]);
      toast(message);
      onDone?.();
    },
  });
}

function DoctorSheet({ doctor, onClose }) {
  const [removing, setRemoving] = useState(false);
  const save = useSave(
    (data) => (doctor.id ? api.put(`/desk/doctors/${doctor.id}`, data) : api.post('/desk/doctors', data)),
    doctor.id ? 'Doctor saved' : 'Doctor added',
    onClose,
  );
  const remove = useSave(() => api.delete(`/desk/doctors/${doctor.id}`), 'Doctor removed', onClose);
  const fields = save.error?.fields ?? {};

  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    save.mutate({ ...data, usualMinutes: Number(data.usualMinutes), dailyLimit: Number(data.dailyLimit) });
  }

  if (removing) {
    return (
      <ConfirmSheet title={`Remove ${doctor.name}?`} text="Patients won’t see this doctor any more." yes="Remove" no="Keep" disabled={remove.isPending}
        onClose={() => setRemoving(false)} onConfirm={() => remove.mutate()} />
    );
  }
  return (
    <Sheet title={doctor.id ? 'Edit doctor' : 'Add a doctor'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
      <Field label="Doctor’s name" error={fields.name}><input name="name" maxLength={50} defaultValue={doctor.name} data-first /></Field>
      <Field label="Speciality" error={fields.speciality}><input name="speciality" maxLength={50} placeholder="Family doctor" defaultValue={doctor.speciality} /></Field>
      <div className="field-pair">
        <Field label="Room" error={fields.room}><input name="room" maxLength={20} defaultValue={doctor.room} /></Field>
        <Field label="Usually starts at" error={fields.startsAt}><input name="startsAt" type="time" defaultValue={doctor.startsAt} /></Field>
        <Field label="Minutes per patient" hint="A first guess. Baari learns the real pace each day." error={fields.usualMinutes}><input name="usualMinutes" type="number" min={1} max={45} defaultValue={doctor.usualMinutes} /></Field>
        <Field label="Tokens per day" error={fields.dailyLimit}><input name="dailyLimit" type="number" min={1} max={300} defaultValue={doctor.dailyLimit} /></Field>
      </div>
      <FormError error={save.error ?? remove.error} />
      <button className="button button-big" disabled={save.isPending}>{doctor.id ? 'Save doctor' : 'Add doctor'}</button>
      {doctor.id && <button type="button" className="text-button" onClick={() => setRemoving(true)}>Remove this doctor</button>}
    </form>
    </Sheet>
  );
}

function ClinicForm({ clinic }) {
  const save = useSave((data) => api.put('/desk/clinic', data), 'Clinic saved');
  return (
    <section className="card">
      <h2>Clinic details</h2>
      <form noValidate onSubmit={(e) => { e.preventDefault(); save.mutate(Object.fromEntries(new FormData(e.target))); }}>
        <ClinicFields fields={save.error?.fields ?? {}} clinic={clinic} />
        <FormError error={save.error} />
        <button className="button" disabled={save.isPending}>Save clinic</button>
      </form>
    </section>
  );
}
