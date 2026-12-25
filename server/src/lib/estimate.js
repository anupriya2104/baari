// How long will somebody wait? Plain functions with no database in sight,
// so every rule here can be tested with plain numbers.

const GUESS_WEIGHT = 3; // the doctor's usual time counts like three real visits
const SHORTEST = 1;
const LONGEST = 45;
const SPARE_MINUTES = 5; // so that people arrive a little early

/**
 * Minutes per patient. Starts from the doctor's usual time and leans towards
 * what is really happening today as visits are finished. One very long visit is
 * capped, so it can't ruin the estimate for everyone else.
 */
export function pace(usual, recent = []) {
  const real = recent.map((minutes) => Math.min(LONGEST, Math.max(SHORTEST, minutes)));
  const sum = real.reduce((total, minutes) => total + minutes, 0);
  return (usual * GUESS_WEIGHT + sum) / (GUESS_WEIGHT + real.length);
}

/**
 * @param ahead     people waiting in front, not counting the one inside
 * @param inside    minutes the current patient has been inside, or null if nobody is
 * @param opensIn   minutes until the doctor starts, 0 once started
 * @param pauseLeft minutes left of the doctor's break
 */
export function waitMinutes({ ahead, perPatient, inside = null, opensIn = 0, pauseLeft = 0 }) {
  const current = inside === null ? 0 : Math.max(perPatient - inside, 1);
  return Math.max(0, opensIn) + Math.max(0, pauseLeft) + current + ahead * perPatient;
}

/** Minutes somebody arrives after their turn, even if they leave now. A few minutes are nothing to worry about. */
export function lateBy(wait, travel) {
  const late = Math.round(travel - wait);
  return late >= SPARE_MINUTES ? late : 0;
}

/** Minutes until it's time to set off. Zero means leave now. */
export const leaveIn = (wait, travel) => Math.max(0, wait - travel - SPARE_MINUTES);
