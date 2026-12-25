import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router';
import { DoctorPhoto, Skeleton, spring } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { SLOW_REFRESH } from '../lib/live.js';
import { myTokens } from '../lib/myTokens.js';
import { formatAbout, plural } from '../lib/time.js';

const LIVE = ['waiting', 'called', 'missed'];

function useMyTokens() {
  const [keys] = useState(myTokens);
  const results = useQueries({
    queries: keys.map((key) => ({ queryKey: ['token', key], queryFn: () => api.get(`/tokens/${key}`), refetchInterval: SLOW_REFRESH })),
  });
  return { tokens: results.map((result) => result.data?.token).filter(Boolean), isPending: results.some((result) => result.isPending) };
}

export function describe(token) {
  switch (token.status) {
    case 'waiting': return token.ahead === 0 ? (token.early ? 'First in line' : 'You’re next') : `${plural(token.ahead, 'person', 'people')} before you`;
    case 'called': return `Go in now, room ${token.doctor.room}`;
    case 'missed': return 'You were called';
    case 'done': return 'Visit finished';
    case 'left': return 'You gave this up';
    default: return 'The line has closed';
  }
}

function TokenCard({ token }) {
  return (
    <motion.li layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
      <Link to={`/t/${token.key}`} className={`token-card token-card-${token.status}`} viewTransition>
        <DoctorPhoto doctor={token.doctor} />
        <span>
          <strong>{describe(token)}</strong>
          <span>{token.name}, {token.doctor.name}</span>
          {token.status === 'waiting' && <span>{token.leaveNow ? 'Leave now' : `Your turn at about ${formatAbout(token.turnAt)}`}</span>}
        </span>
        <b>{token.number}</b>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
    </motion.li>
  );
}

/** Tokens that still matter, shown at the top of the home page. */
export function LiveTokens() {
  const tokens = useMyTokens().tokens.filter((token) => LIVE.includes(token.status));
  if (tokens.length === 0) return null;
  return (
    <section>
      <h2 className="sr-only">Your tokens today</h2>
      <ul className="token-cards">{tokens.map((token) => <TokenCard key={token.key} token={token} />)}</ul>
    </section>
  );
}

export function MyTokens() {
  const { tokens, isPending } = useMyTokens();
  return (
    <div className="my-tokens">
      <h1>My tokens</h1>
      {isPending && <Skeleton shapes={['row', 'row']} />}
      {!isPending && tokens.length === 0 && (
        <div className="empty">
          <h2>No tokens today</h2>
          <p>When you take one, it stays here on this phone until midnight.</p>
          <Link to="/" className="button" viewTransition>Find a clinic</Link>
        </div>
      )}
      <ul className="token-cards">{tokens.map((token) => <TokenCard key={token.key} token={token} />)}</ul>
    </div>
  );
}
