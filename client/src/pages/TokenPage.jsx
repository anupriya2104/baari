import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bell, BellRing, Check, ChevronRight, Clock, ClockAlert, DoorOpen, Footprints, House, Phone, Share2, Undo2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Link, useParams } from 'react-router';
import { LineStrip } from '../components/LineStrip.jsx';
import { TravelPicker } from '../components/TravelPicker.jsx';
import { ConfirmSheet, DoctorPhoto, Problem, Rolling, Sheet, Skeleton, spring, useToast } from '../components/ui.jsx';
import { useAlerts } from '../lib/alerts.js';
import { api } from '../lib/api.js';
import { SLOW_REFRESH, useLive } from '../lib/live.js';
import { telLink } from '../lib/links.js';
import { rememberToken } from '../lib/myTokens.js';
import { formatAbout, formatClock, formatStart, formatWait, plural } from '../lib/time.js';
import { describe } from './MyTokens.jsx';

export function TokenPage() {
  const { key } = useParams();
  const query = useQuery({ queryKey: ['token', key], queryFn: () => api.get(`/tokens/${key}`), refetchInterval: SLOW_REFRESH });
  const token = query.data?.token;
  useLive(token?.clinic.id, ['token', key]);
  useEffect(() => { if (token?.key) rememberToken(token.key); }, [token?.key]);

  if (query.isPending) return <div className="token-page"><Skeleton shapes={['photo', 'card']} /></div>;
  if (!token) return <Problem error={query.error} onRetry={query.refetch} />;
  return <TokenView token={token} />;
}

function useTokenAction(token) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ action, data }) => api.post(`/tokens/${token.key}/${action}`, data),
    onSuccess: (result, { done }) => {
      client.setQueryData(['token', token.key], result);
      if (done) toast(done);
    },
    onError: (error) => {
      toast(error.message, { isError: true });
      client.invalidateQueries({ queryKey: ['token', token.key] });
    },
  });
}

function TokenView({ token }) {
  const act = useTokenAction(token);
  const { doctor, clinic, status } = token;
  const where = `${doctor.name}, room ${doctor.room}`;

  // The moments worth interrupting somebody for.
  const stage = status === 'waiting' ? (token.leaveNow ? 'leave' : token.ahead === 0 && !token.early ? 'next' : 'waiting') : status;
  const messages = {
    leave: { title: 'Leave now', body: token.late ? `You may be about ${formatWait(token.late)} late.` : `It takes you ${token.travel} minutes to reach ${clinic.name}.` },
    next: { title: 'You’re next', body: where },
    called: { title: 'Go in now', body: where },
    missed: { title: 'You were called', body: 'Tap to join the line again.' },
  };
  const alerts = useAlerts(stage, messages[stage]);

  const headline = describe(token);
  useEffect(() => {
    document.title = `${token.number}: ${headline}`;
    return () => { document.title = 'Baari'; };
  }, [token.number, headline]);

  return (
    <div className="token-page">
      <header className="token-top">
        <Link to={`/c/${clinic.slug}`} className="round-button" aria-label={`Back to ${clinic.name}`} viewTransition><ArrowLeft size={22} /></Link>
        <p>{clinic.name}</p>
        <ShareButton token={token} />
      </header>
      <main>
        {status === 'waiting' && <Waiting token={token} act={act} alerts={alerts} />}
        {!['waiting', 'called'].includes(status) && <Ended token={token} act={act} />}
      </main>
      <AnimatePresence>{status === 'called' && <YourTurn token={token} act={act} />}</AnimatePresence>
    </div>
  );
}

const RADIUS = 104;

/** The ring fills as the line moves. The number in the middle is the only one that matters. */
function Ring({ token }) {
  const total = token.aheadAtStart + 1;
  const progress = Math.max(0.04, (total - 1 - token.ahead) / total);
  return (
    <div className="ring">
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <circle cx="120" cy="120" r={RADIUS} />
        <motion.circle cx="120" cy="120" r={RADIUS} className="ring-fill" transform="rotate(-90 120 120)"
          initial={{ pathLength: 0 }} animate={{ pathLength: token.early ? 0.04 : token.ahead === 0 ? 0.96 : progress }} transition={{ type: 'spring', stiffness: 60, damping: 18 }} />
      </svg>
      <div>
        {token.ahead === 0 ? <strong className="ring-next">{token.early ? 'First' : 'Next'}</strong> : <strong><Rolling value={token.ahead} /></strong>}
        <span>{token.ahead === 0 ? (token.early ? 'in line' : 'It’s you') : token.ahead === 1 ? 'person before you' : 'people before you'}</span>
      </div>
    </div>
  );
}

function Waiting({ token, act, alerts }) {
  const [sheet, setSheet] = useState(null); // 'late', 'travel' or 'leave'
  const close = () => setSheet(null);
  const { doctor } = token;
  const headline = token.early ? `Starts at ${formatStart(doctor.startsAt)}` : token.ahead === 0 ? 'You’re next' : `About ${formatWait(token.wait)} to go`;
  return (
    <>
      <section className="token-main">
        <p className="token-number">Token <b>{token.number}</b> for {token.name}</p>
        <Ring token={token} />
        <div aria-live="polite">
          <h1>{headline}</h1>
          {doctor.runningLate && <p>The doctor is running late.</p>}
          <p>{token.pausedUntil ? `The doctor is on a break until ${formatClock(token.pausedUntil)}` : `Your turn at about ${formatAbout(token.turnAt)}`}</p>
        </div>
      </section>

      <section className="token-side">
        <AnimatePresence initial={false}>
          {token.leaveNow && (
            <motion.div key="leave" className="leave-now" role="status" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <Footprints size={28} aria-hidden="true" />
              <p><strong>Leave now</strong>It takes you {token.travel} minutes to get there.</p>
            </motion.div>
          )}
          {token.late > 0 && (
            <motion.div key="late" className="arrive-late card" role="status" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <div>
                <p><ClockAlert size={22} aria-hidden="true" /><strong>You may be {formatWait(token.late)} late</strong></p>
                {token.letPast > 0
                  ? <button type="button" className="button" disabled={act.isPending} onClick={() => act.mutate({ action: 'later', data: { behind: token.letPast }, done: 'You have a later place now' })}>Let {plural(token.letPast, 'person', 'people')} go first</button>
                  : <p>If you miss your call, you can join again when you arrive.</p>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="card">
          <div className="with-doctor">
            <DoctorPhoto doctor={doctor} />
            <p><strong>{doctor.name}</strong><span>{doctor.speciality}, room {doctor.room}</span></p>
          </div>
          <LineStrip now={token.now} ahead={token.aheadNumbers} you={token.number} />
        </div>

        <Journey token={token} />

        {!token.here && <button type="button" className="button button-big" disabled={act.isPending} onClick={() => act.mutate({ action: 'here', done: 'The desk knows you’re here' })}>I’ve reached the clinic</button>}

        <div className="card rows">
          <button type="button" onClick={alerts.turnOn} disabled={alerts.on}>
            {alerts.on ? <BellRing size={22} aria-hidden="true" /> : <Bell size={22} aria-hidden="true" />}
            <span><strong>{alerts.on ? 'Alerts are on' : 'Alert me on this phone'}</strong>
              <span>{!alerts.on ? 'When to leave, and when it’s your turn' : alerts.soundOnly ? 'Sound only, because notifications are off. Keep this page open.' : 'Keep this page open'}</span></span>
            {!alerts.on && <ChevronRight size={20} aria-hidden="true" />}
          </button>
          {!token.here && <Row icon={Clock} title={`${token.travel} minutes away`} text="Change how far you are" onClick={() => setSheet('travel')} />}
          {token.behind > 0 && <Row icon={Undo2} title="Running late?" text="Let others go first" onClick={() => setSheet('late')} />}
          <a href={telLink(token.clinic.phone)}><Phone size={22} aria-hidden="true" /><span><strong>Call the clinic</strong><span>{token.clinic.phone}</span></span><ChevronRight size={20} aria-hidden="true" /></a>
          <Row icon={X} title="I’m not coming" text={`Give up token ${token.number}`} onClick={() => setSheet('leave')} />
        </div>
      </section>

      <AnimatePresence>
        {sheet === 'travel' && (
          <Sheet key="travel" title="How far are you?" onClose={close}>
            <TravelPicker label="Time to reach the clinic" value={token.travel} disabled={act.isPending}
              onChange={(travel) => { act.mutate(travel ? { action: 'travel', data: { travel } } : { action: 'here' }); close(); }} />
          </Sheet>
        )}
        {sheet === 'late' && (
          <Sheet key="late" title="Running late?" onClose={close}>
            <p>Let a few people go in before you. You keep your token.</p>
            <div className="stack">
              {[1, 2, 3].filter((count) => count <= token.behind).map((behind) => (
                <button key={behind} type="button" className="button button-soft" onClick={() => { act.mutate({ action: 'later', data: { behind }, done: 'You’ve moved back a little' }); close(); }}>
                  Let {plural(behind, 'person', 'people')} go first
                </button>
              ))}
            </div>
          </Sheet>
        )}
        {sheet === 'leave' && (
          <ConfirmSheet key="leave" title={`Give up token ${token.number}?`} text="Your place goes to the next person. You can take a new token later." yes="Give it up" no="Keep it"
            onClose={close} onConfirm={() => act.mutate({ action: 'leave' })} />
        )}
      </AnimatePresence>
    </>
  );
}

function Row({ icon: Icon, title, text, onClick }) {
  return (
    <button type="button" onClick={onClick}>
      <Icon size={22} aria-hidden="true" /><span><strong>{title}</strong><span>{text}</span></span><ChevronRight size={20} aria-hidden="true" />
    </button>
  );
}

/** The whole visit in four steps, with times that move as the estimate changes. */
function Journey({ token }) {
  const step = token.here ? (token.ahead === 0 ? 3 : 2) : 1;
  const steps = [
    [Check, 'Token taken', `Number ${token.number}`],
    [House, 'Leave home', token.here ? 'Done' : token.leaveNow ? 'Now' : `About ${formatAbout(token.leaveAt)}`],
    [Footprints, 'Be at the clinic', token.here ? 'You’re here' : token.clinic.area],
    [DoorOpen, 'Go in', token.early ? `About ${formatAbout(token.turnAt)}` : token.wait <= 1 ? 'Any moment' : `In about ${formatWait(token.wait)}`],
  ];
  return (
    <ol className="journey card">
      {steps.map(([Icon, title, text], i) => (
        <li key={title} className={i < step ? 'step-done' : i === step ? 'step-now' : undefined} aria-current={i === step ? 'step' : undefined}>
          <span>{i < step ? <Check size={18} aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />}</span>
          <strong>{title}</strong>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** Takes over the whole screen. This is the moment everyone has been waiting for. */
function YourTurn({ token, act }) {
  const [asking, setAsking] = useState(false);
  const { doctor } = token;
  return (
    <motion.section className="your-turn" aria-live="assertive"
      initial={{ clipPath: 'circle(0% at 50% 40%)' }} animate={{ clipPath: 'circle(150% at 50% 40%)' }} exit={{ opacity: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
      <div className="ripples"><span /><span /><span /><DoctorPhoto doctor={doctor} /></div>
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.3 }}>
        <p>Token {token.number}, {token.name}</p>
        <h1>Go in now</h1>
        <p className="your-room">Room {doctor.room}</p>
        <p>{doctor.name} is ready for you</p>
        <div className="your-turn-help">
          <button type="button" className="button" onClick={() => setAsking(true)}><Clock size={19} aria-hidden="true" />I need more time</button>
          <a className="button" href={telLink(token.clinic.phone)}><Phone size={19} aria-hidden="true" />Call the clinic</a>
        </div>
      </motion.div>
      <AnimatePresence>
        {asking && (
          <ConfirmSheet key="more-time" title="Not there yet?" text="The next two people go in before you, and the desk is told. You keep your token." yes="Let two go first" no="I’m going in now"
            onClose={() => setAsking(false)} onConfirm={() => act.mutate({ action: 'more-time', done: 'The desk knows you need more time' })} />
        )}
      </AnimatePresence>
    </motion.section>
  );
}

const ENDINGS = {
  done: ['Visit finished', 'We hope you feel better soon.'],
  left: ['You gave up this token', 'Someone else will be seen sooner. Thank you.'],
  closed: ['The line has closed', 'The doctor has finished for today. Call the clinic to ask about tomorrow.'],
  missed: ['You were called', 'You weren’t there, so the next person went in. You haven’t lost your visit.'],
};

function Ended({ token, act }) {
  const [title, text] = ENDINGS[token.status];
  return (
    <motion.section className="ended" key={token.status} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
      <DoctorPhoto doctor={token.doctor} />
      <p className="token-number">Token <b>{token.number}</b></p>
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="stack">
        {token.status === 'missed' && (
          <>
            <button type="button" className="button button-big" disabled={act.isPending} onClick={() => act.mutate({ action: 'back' })}>I’m here now</button>
            <p>You’ll go in after the next two people.</p>
          </>
        )}
        {token.status === 'closed' && <a className="button" href={telLink(token.clinic.phone)}><Phone size={19} aria-hidden="true" />Call {token.clinic.phone}</a>}
        <Link className="button button-soft" to={`/c/${token.clinic.slug}`} viewTransition>Back to {token.clinic.name}</Link>
      </div>
    </motion.section>
  );
}

function ShareButton({ token }) {
  const toast = useToast();
  async function share() {
    try {
      if (navigator.share) await navigator.share({ text: `Follow ${token.name}’s place in the line at ${token.clinic.name}`, url: window.location.href });
      else {
        await navigator.clipboard.writeText(window.location.href);
        toast('Link copied. Send it to your family.');
      }
    } catch { /* they closed the share menu */ }
  }
  return <button type="button" className="round-button" aria-label="Share with family" onClick={share}><Share2 size={20} /></button>;
}
