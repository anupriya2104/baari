import { formatClock, formatStart } from '../lib/time.js';

/** Whether a doctor can be seen right now, in a word or two. */
export function Status({ doctor }) {
  const { line, startsAt } = doctor;
  if (!line) return <span className="status">Opens {formatStart(startsAt)}</span>;
  if (!line.open) return <span className="status">Finished today</span>;
  if (line.pausedUntil) return <span className="status status-pause">Back at {formatClock(line.pausedUntil)}</span>;
  if (!line.accepting) return <span className="status">Tokens over</span>;
  return <span className="status status-open">Open now</span>;
}
