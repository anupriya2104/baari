import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpToLine, ChevronsDown, ClockAlert, Coffee, DoorClosed, FlaskConical, Phone, TicketX, UserCheck, UserPlus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useSearchParams } from 'react-router';
import { DeskFrame } from '../components/DeskFrame.jsx';
import { ConfirmSheet, DoctorPhoto, Field, FormError, Problem, Sheet, Skeleton, spring, useToast } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { telLink } from '../lib/links.js';
import { SLOW_REFRESH, useLive } from '../lib/live.js';
import { formatClock, formatStart, plural } from '../lib/time.js';

export function Desk() {
  const query = useQuery({ queryKey: ['desk'], queryFn: () => api.get('/desk'), refetchInterval: SLOW_REFRESH });
  useLive(query.data?.clinic._id, ['desk']);
  const [params, setParams] = useSearchParams();

  if (query.isPending) return <DeskFrame><Skeleton /></DeskFrame>;
  if (!query.data) return <DeskFrame><Problem error={query.error} onRetry={query.refetch} /></DeskFrame>;

  const { clinic, doctors } = query.data;
  if (doctors.length === 0) {
    return (
      <DeskFrame>
        <div className="empty">
          <h1>Add your first doctor</h1>
          <p>Then you can open the line and start giving tokens.</p>
          <Link className="button" to="/desk/setup" viewTransition>Add a doctor</Link>
        </div>
      </DeskFrame>
    );
  }
  const doctor = doctors.find((other) => other.id === params.get('doctor')) ?? doctors[0];
  return (
    <DeskFrame>
      {clinic.sample && <p className="demo-note"><FlaskConical size={20} aria-hidden="true" /> <span><strong>Shared demo.</strong> Other visitors may be calling patients too. Names are shortened and numbers hidden.</span></p>}
      {doctors.length > 1 && (
        <nav className="desk-tabs" aria-label="Doctors">
          {doctors.map((other) => (
            <button key={other.id} type="button" aria-pressed={other === doctor} onClick={() => setParams({ doctor: other.id }, { replace: true })}>
              {other === doctor && <motion.span layoutId="desk-tab" className="desk-tab-pill" transition={spring} />}
              <DoctorPhoto doctor={other} />
              <span><strong>{other.name}</strong><span>{other.line?.open ? `${other.line.waiting.length} waiting` : other.line ? 'Finished' : `From ${formatStart(other.startsAt)}`}</span></span>
            </button>
          ))}
        </nav>
      )}
      <motion.div key={doctor.id} className="desk" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
        {doctor.line?.open ? <OpenLine doctor={doctor} /> : <ClosedLine doctor={doctor} />}
      </motion.div>
    </DeskFrame>
  );
}

function useDeskAction() {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ path, data }) => api.post(`/desk/${path}`, data),
    onSuccess: ({ doctor }) => {
      // The answer holds the doctor's new line, so the screen changes without a second request.
      client.setQueryData(['desk'], (desk) => desk && { ...desk, doctors: desk.doctors.map((other) => (other.id === doctor.id ? doctor : other)) });
    },
    onError: (error) => {
      if (!Object.keys(error.fields ?? {}).length) toast(error.message, { isError: true });
      client.invalidateQueries({ queryKey: ['desk'] });
    },
  });
}

function ClosedLine({ doctor }) {
  const act = useDeskAction();
  const { line } = doctor;
  const open = () => act.mutate({ path: `doctors/${doctor.id}/open` });
  return (
    <section className="desk-closed card">
      <DoctorPhoto doctor={doctor} />
      <h1>{doctor.name}</h1>
      {line ? (
        <>
          <p>Finished for today. {line.seenCount} seen{line.averageMinutes !== null && `, about ${plural(line.averageMinutes, 'minute')} each`}{line.missedCount > 0 && `, ${line.missedCount} didn’t come`}.</p>
          <button type="button" className="button button-soft" disabled={act.isPending} onClick={open}>Open the line again</button>
        </>
      ) : (
        <>
          <p>Open the line and patients can take tokens from home. Nobody is called until you tap “Call next”.</p>
          <button type="button" className="button button-big" disabled={act.isPending} onClick={open}>Open today’s line</button>
        </>
      )}
    </section>
  );
}

function OpenLine({ doctor }) {
  const act = useDeskAction();
  const toast = useToast();
  const [sheet, setSheet] = useState(null); // 'add', 'late', 'break', 'close', or { away: 'done' | 'missed' }
  const { line } = doctor;
  const { current, waiting } = line;
  const next = waiting[0];
  const closeSheet = () => setSheet(null);
  const run = (action, data) => act.mutate({ path: `doctors/${doctor.id}/${action}`, data });
  const readyNow = waiting.find((token) => token.here);

  function callNext(outcome) {
    closeSheet();
    const missed = outcome === 'missed' && current;
    act.mutate({ path: `doctors/${doctor.id}/next`, data: { turn: line.turn, outcome } }, {
      onSuccess: (result) => missed && toast(`${missed.name} didn’t come`, {
        undo: () => run('undo-missed', { turn: result.doctor.line.turn, token: missed.id }),
      }),
    });
  }
  // Calling somebody who is still on the way would leave the doctor waiting.
  const askNext = (outcome) => (next && !next.here ? setSheet({ away: outcome }) : callNext(outcome));
  const callReady = (outcome) => act.mutate({ path: `tokens/${readyNow.id}/first` }, { onSuccess: () => callNext(outcome) });

  return (
    <>
      <section className="desk-now">
        <div className="desk-current">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={current?.id ?? 'nobody'} initial={{ x: 70, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -70, opacity: 0 }} transition={spring}>
              {current ? (
                <>
                  <p>Inside now, room {doctor.room}</p>
                  <b>{current.number}</b>
                  <h1>{current.name}</h1>
                  <p><Minutes since={current.calledAt} />{current.phone && <> <PhoneNumber number={current.phone} /></>}</p>
                </>
              ) : (
                <>
                  <p>Room {doctor.room}</p>
                  <b>–</b>
                  <h1>Nobody inside</h1>
                  <p>{next ? 'Ready when you are.' : 'New tokens appear here by themselves.'}</p>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <motion.button type="button" className={current || next ? 'call-next' : 'call-next call-next-empty'} whileTap={{ scale: 0.97 }} disabled={act.isPending || (!current && !next)} onClick={() => askNext('done')}>
          {next ? <><strong>Call next</strong><span>{next.number}, {next.name}</span></> : <strong>{current ? 'Finish this visit' : 'Nobody is waiting'}</strong>}
        </motion.button>
        {current && <button type="button" className="button button-glass" disabled={act.isPending} onClick={() => askNext('missed')}>{current.name.split(' ')[0]} didn’t come</button>}
        {line.startsLateAt && <p className="desk-paused">Running late, starts at {formatClock(line.startsLateAt)} <button type="button" onClick={() => run('late', { minutes: 0 })}>Cancel</button></p>}
        {line.pausedUntil && <p className="desk-paused">On a break until {formatClock(line.pausedUntil)} <button type="button" onClick={() => run('resume')}>End the break</button></p>}
      </section>

      <section className="desk-line card">
        <header>
          <h2>{waiting.length ? `${waiting.length} waiting` : 'Nobody waiting'}</h2>
          <button type="button" className="button" onClick={() => setSheet('add')}><UserPlus size={19} aria-hidden="true" />Add a patient</button>
        </header>
        <ol>
          <AnimatePresence initial={false} mode="popLayout">
            {waiting.map((token, i) => <Patient key={token.id} token={token} isFirst={i === 0} isLast={i === waiting.length - 1} act={act} />)}
          </AnimatePresence>
        </ol>
        {line.missed.length > 0 && <Past title="Didn’t come" tokens={line.missed} act={act} open />}
        {line.left.length > 0 && <Past title="Left the line" tokens={line.left} act={act} canRestore />}
        {line.done.length > 0 && <Past title={`Seen today (${line.seenCount})`} tokens={line.done} act={act} />}
        {line.full && <p className="muted">All {doctor.dailyLimit} tokens are taken. You can raise the limit in Setup.</p>}
        <footer>
          {line.turn === 0 && <button type="button" className="button button-soft" onClick={() => setSheet('late')}><ClockAlert size={19} aria-hidden="true" />Doctor is running late</button>}
          <button type="button" className="button button-soft" onClick={() => setSheet('break')}><Coffee size={19} aria-hidden="true" />Take a break</button>
          <button type="button" className="button button-soft" disabled={act.isPending} onClick={() => run(line.accepting ? 'stop-tokens' : 'allow-tokens')}>
            <TicketX size={19} aria-hidden="true" />{line.accepting ? 'Stop new tokens' : 'Take new tokens again'}
          </button>
          <button type="button" className="button button-soft" onClick={() => setSheet('close')}><DoorClosed size={19} aria-hidden="true" />Close for today</button>
        </footer>
      </section>

      <AnimatePresence>
        {sheet === 'add' && <AddPatient key="add" doctor={doctor} onClose={closeSheet} />}
        {sheet?.away && next && (
          <Sheet key="away" title={`${next.name} isn’t here yet`} onClose={closeSheet}>
            <p>{next.travel ? `They said they are ${next.travel} minutes away.` : 'They haven’t said that they arrived.'} Token {next.number} is next in line.</p>
            <div className="stack">
              {readyNow && <button type="button" className="button button-big" onClick={() => callReady(sheet.away)}>Call {readyNow.number}, {readyNow.name}, who is here</button>}
              <button type="button" className="button button-soft" onClick={() => callNext(sheet.away)}>Call {next.name} anyway</button>
            </div>
          </Sheet>
        )}
        {sheet === 'late' && (
          <Sheet key="late" title="Doctor is running late" onClose={closeSheet}>
            <p>Counted from {formatStart(doctor.startsAt)}, or from now if that has passed. Everyone waiting sees the new start, and their times move with it.</p>
            <div className="stack">
              {[15, 30, 45, 60].map((minutes) => <button key={minutes} type="button" className="button button-soft" onClick={() => { run('late', { minutes }); closeSheet(); }}>{minutes} minutes</button>)}
            </div>
          </Sheet>
        )}
        {sheet === 'break' && (
          <Sheet key="break" title="Take a break" onClose={closeSheet}>
            <p>Everyone waiting sees when {doctor.name} is back, and their times move with it.</p>
            <div className="stack">
              {[10, 20, 30, 60].map((minutes) => <button key={minutes} type="button" className="button button-soft" onClick={() => { run('pause', { minutes }); closeSheet(); }}>{minutes} minutes</button>)}
            </div>
          </Sheet>
        )}
        {sheet === 'close' && (
          <ConfirmSheet key="close" title="Close for today?" yes="Close the line" no="Keep it open" onClose={closeSheet} onConfirm={() => run('close')}
            text={waiting.length ? `${plural(waiting.length, 'person is', 'people are')} still waiting. They will be told the doctor has finished.` : 'Nobody is waiting. You can open it again if you need to.'} />
        )}
      </AnimatePresence>
    </>
  );
}

/** Tap to call, except in the shared demo, where the number is hidden. */
function PhoneNumber({ number, icon }) {
  if (!/^\d+$/.test(number)) return <span>Number hidden</span>;
  return <a href={telLink(number)}>{icon && <Phone size={15} aria-hidden="true" />}{number}</a>;
}

function Minutes({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const minutes = Math.max(0, Math.floor((now - new Date(since)) / 60_000));
  return minutes < 1 ? 'Just went in.' : `${minutes} min so far.`;
}

function AddPatient({ doctor, onClose }) {
  const act = useDeskAction();
  const fields = act.error?.fields ?? {};
  function submit(event) {
    event.preventDefault();
    act.mutate({ path: `doctors/${doctor.id}/walk-in`, data: Object.fromEntries(new FormData(event.target)) }, { onSuccess: onClose });
  }
  return (
    <Sheet title="Add a patient" onClose={onClose}>
      <p>For someone at the desk who has no phone.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Name" error={fields.name}><input name="name" maxLength={40} autoComplete="off" data-first /></Field>
        <Field label="Mobile (optional)" error={fields.phone}><input name="phone" type="tel" maxLength={16} autoComplete="off" /></Field>
        <FormError error={act.error} />
        <button className="button button-big" disabled={act.isPending}>Give a token</button>
      </form>
    </Sheet>
  );
}

function Patient({ token, isFirst, isLast, act }) {
  const toast = useToast();
  const run = (action, data) => act.mutate({ path: `tokens/${token.id}/${action}`, data });
  const first = token.name.split(' ')[0];
  // These act at once, to keep the desk fast, and can be taken back for a few seconds.
  const runWithUndo = (action, done) => act.mutate({ path: `tokens/${token.id}/${action}` }, {
    onSuccess: () => toast(done, { undo: () => run('restore', { rank: token.rank }) }),
  });
  return (
    <motion.li layout className="patient" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60 }} transition={spring}>
      <b>{token.number}</b>
      <div>
        <strong>{token.name}</strong>
        <span>
          <span className={token.here ? 'is-here' : undefined}>{token.here ? 'Here' : `${token.travel} min away`}</span>
          {token.phone && <PhoneNumber number={token.phone} icon />}
        </span>
      </div>
      <div className="patient-actions">
        {!token.here && <button type="button" aria-label={`Arrived: ${first}`} disabled={act.isPending} onClick={() => run('here')}><UserCheck size={18} aria-hidden="true" />Arrived</button>}
        {!isFirst && <button type="button" aria-label={`Put first: ${first}`} disabled={act.isPending} onClick={() => runWithUndo('first', `${token.name} is first now`)}><ArrowUpToLine size={18} aria-hidden="true" />Put first</button>}
        {!isLast && <button type="button" aria-label={`Back 2: ${first}`} disabled={act.isPending} onClick={() => run('later', { behind: 2 })}><ChevronsDown size={18} aria-hidden="true" />Back 2</button>}
        <button type="button" aria-label={`Remove: ${first}`} disabled={act.isPending} onClick={() => runWithUndo('remove', `${token.name} removed`)}><X size={18} aria-hidden="true" />Remove</button>
      </div>
    </motion.li>
  );
}

function Past({ title, tokens, act, open, canRestore }) {
  return (
    <details className="past" open={open}>
      <summary>{title}</summary>
      <ul>
        {tokens.map((token) => (
          <li key={token.id}>
            <span>{token.number}, {token.name}</span>
            <div>
              {canRestore && <button type="button" className="text-button" disabled={act.isPending} onClick={() => act.mutate({ path: `tokens/${token.id}/restore` })}>Put back</button>}
              <button type="button" className="text-button" disabled={act.isPending} onClick={() => act.mutate({ path: `tokens/${token.id}/first` })}>Put first in line</button>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
