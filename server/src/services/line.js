import { announce } from '../lib/live.js';
import { HttpError, notFound } from '../lib/errors.js';
import { lateBy, leaveIn, pace, waitMinutes } from '../lib/estimate.js';
import { hidePhone, shortName } from '../lib/privacy.js';
import { clockOf, minutesBetween, minutesFrom, momentOf, today } from '../lib/time.js';
import { Clinic } from '../models/Clinic.js';
import { Line } from '../models/Line.js';
import { Token } from '../models/Token.js';

/*
 * The life of a token:
 *
 *   waiting --called in--> called --> done
 *      |                      |
 *      +--gives up--> left    +--didn't come--> missed --comes back--> waiting
 */

const DUPLICATE_KEY = 11000;
const MAX_PER_PHONE = 4;
const MAX_LET_PAST = 5;
const inOrder = { rank: 1, number: 1 };

export const todaysLine = (doctorId) => Line.findOne({ doctor: doctorId, day: today() });

const waitingIn = (line) => Token.find({ line: line._id, status: 'waiting' }).sort(inOrder);

async function requireLine(doctor) {
  const line = await todaysLine(doctor._id);
  if (!line?.open) throw new HttpError(409, `${doctor.name}'s line is not open.`);
  return line;
}

const isSample = (doctor) => Clinic.exists({ _id: doctor.clinic, sample: true });

// ---------- Opening and closing ----------

/** Opens today's line, or opens it again if it was closed by mistake. */
export async function openLine(doctor) {
  const line = await Line.findOneAndUpdate(
    { doctor: doctor._id, day: today() },
    { $set: { open: true, accepting: true, limit: doctor.dailyLimit }, $setOnInsert: { clinic: doctor.clinic } },
    { upsert: true, returnDocument: 'after' },
  );
  announce(doctor.clinic);
  return line;
}

async function setOnLine(doctor, change) {
  const line = await requireLine(doctor);
  await Line.updateOne({ _id: line._id }, { $set: change });
  announce(doctor.clinic);
}

export const pauseLine = (doctor, minutes) => setOnLine(doctor, { pausedUntil: minutesFrom(new Date(), minutes) });
export const resumeLine = (doctor) => setOnLine(doctor, { pausedUntil: null });
export const setAccepting = (doctor, accepting) => setOnLine(doctor, { accepting });

/** Moves today's start, counted from the usual start or from now if that has passed. Zero minutes takes it back. */
export async function startLate(doctor, minutes) {
  const line = await requireLine(doctor);
  if (line.turn > 0) throw new HttpError(409, `${doctor.name} has already started.`);
  const from = new Date(Math.max(momentOf(line.day, doctor.startsAt), new Date()));
  await setOnLine(doctor, { startsLateAt: minutes ? minutesFrom(from, minutes) : null });
}

export async function closeLine(doctor) {
  const line = await requireLine(doctor);
  await finishCurrent(line, 'done');
  await setOnLine(doctor, { open: false, accepting: false, pausedUntil: null, startsLateAt: null });
}

// ---------- Getting a token ----------

export async function takeToken(doctor, { name, phone: given = null, travel = 0 }, { walkIn = false } = {}) {
  const open = await requireLine(doctor);
  // Reception may still add somebody standing at the desk after online tokens stop.
  if (!open.accepting && !walkIn) throw new HttpError(409, `${doctor.name} is not taking new tokens today.`);

  // A sample clinic never keeps a real number, because every demo visitor can sit at its desk.
  const phone = (await isSample(doctor)) ? hidePhone(given) : given;
  const person = walkIn ? undefined : `${phone}|${name.toLowerCase().replace(/\s+/g, ' ')}`;
  const already = new HttpError(409, `${name} is already in this line. Open the link you got earlier, or ask at the desk.`);
  if (!walkIn) {
    if (await Token.exists({ line: open._id, person })) throw already;
    if ((await Token.countDocuments({ line: open._id, phone, status: 'waiting' })) >= MAX_PER_PHONE) {
      throw new HttpError(409, `This number already has ${MAX_PER_PHONE} tokens here. Ask at the desk for more.`);
    }
  }

  // Checking the limit and taking the number is one atomic step. Two people who
  // tap together get different numbers, and nobody gets one past the limit.
  const line = await Line.findOneAndUpdate(
    { _id: open._id, open: true, $expr: { $lt: ['$lastNumber', '$limit'] } },
    { $inc: { lastNumber: 1 } },
    { returnDocument: 'after' },
  );
  if (!line) throw new HttpError(409, `All of today's tokens for ${doctor.name} are taken.`);

  const waiting = await waitingIn(line);
  const last = waiting.at(-1);
  let token;
  try {
    token = await Token.create({
      line: line._id,
      doctor: doctor._id,
      clinic: doctor.clinic,
      number: line.lastNumber,
      rank: Math.max(line.lastNumber, (last?.rank ?? 0) + 0.5),
      aheadAtStart: waiting.length,
      name,
      phone,
      person,
      travel,
      walkIn,
      here: walkIn || travel === 0,
    });
  } catch (err) {
    if (err.code === DUPLICATE_KEY) throw already;
    throw err;
  }
  announce(doctor.clinic);
  return token;
}

// ---------- Calling people in ----------

async function finishCurrent(line, outcome) {
  const now = new Date();
  const token = await Token.findOneAndUpdate(
    { line: line._id, status: 'called' },
    { $set: { status: outcome, finishedAt: now, person: null } },
    { returnDocument: 'after' },
  );
  if (!token) return;
  if (outcome === 'missed') {
    await Line.updateOne({ _id: line._id }, { $inc: { missedCount: 1 } });
    return;
  }
  const minutes = Math.round(minutesBetween(token.calledAt, now) * 10) / 10;
  await Line.updateOne(
    { _id: line._id },
    {
      $inc: { seenCount: 1, seenMinutes: minutes },
      $push: { recentMinutes: { $each: [minutes], $slice: -10 } },
    },
  );
}

/**
 * Finishes the current patient and calls the next one.
 *
 * The doctor and the receptionist may both tap "call next" for the same
 * patient. Without a guard the second tap would skip somebody. So each screen
 * sends the turn it was looking at, and only the first tap matches it.
 */
export async function callNext(doctor, { turn, outcome }) {
  const open = await requireLine(doctor);
  if (!(await Token.exists({ line: open._id, status: { $in: ['waiting', 'called'] } }))) {
    throw new HttpError(409, 'Nobody is waiting.');
  }
  const line = await Line.findOneAndUpdate(
    { _id: open._id, open: true, turn },
    { $inc: { turn: 1 }, $set: { pausedUntil: null } },
    { returnDocument: 'after' },
  );
  if (!line) throw new HttpError(409, 'Someone else has just called the next patient.');

  await finishCurrent(line, outcome);
  await Token.findOneAndUpdate(
    { line: line._id, status: 'waiting' },
    { $set: { status: 'called', calledAt: new Date(), here: true } },
    { sort: inOrder },
  );
  announce(doctor.clinic);
}

/**
 * Takes back "didn't come": that patient is inside again and the one called
 * instead returns to the front. Only possible until the next call, which the
 * turn makes sure of.
 */
export async function undoMissed(doctor, { turn, token }) {
  const open = await requireLine(doctor);
  const missed = await Token.findOne({ _id: token, line: open._id, status: 'missed' });
  const line = missed && (await Line.findOneAndUpdate(
    { _id: open._id, open: true, turn },
    { $inc: { turn: 1, missedCount: -1 } },
  ));
  if (!line) throw new HttpError(409, 'The line has moved on, so this can’t be undone.');
  await Token.updateOne({ line: line._id, status: 'called' }, { $set: { status: 'waiting', calledAt: null } });
  await Token.updateOne({ _id: missed._id }, { $set: { status: 'called', finishedAt: null } });
  announce(doctor.clinic);
}

// ---------- Moving within the line ----------

/** A rank that puts somebody behind the first `count` people of an ordered list. */
function rankBehind(others, count) {
  if (others.length === 0) return 1;
  const before = others[Math.min(count, others.length) - 1];
  const after = others[count];
  return after ? (before.rank + after.rank) / 2 : before.rank + 0.5;
}

async function place(token, from, change) {
  const moved = await Token.updateOne({ _id: token._id, status: { $in: from } }, { $set: change });
  if (!moved.matchedCount) throw new HttpError(409, 'The line has just moved on. Look again.');
  announce(token.clinic);
}

/** Lets a few people go first, for somebody who is running late. */
export async function moveLater(token, behind) {
  const waiting = await waitingIn({ _id: token.line });
  const index = waiting.findIndex((other) => other._id.equals(token._id));
  if (index === -1) throw new HttpError(409, 'Only someone who is waiting can let others go first.');
  if (index === waiting.length - 1) throw new HttpError(409, 'There is nobody behind to let through.');
  const others = waiting.filter((other) => other !== waiting[index]);
  await place(token, ['waiting'], { rank: rankBehind(others, index + behind) });
}

/** Puts somebody at the very front: an emergency, or a patient called past or removed by mistake. */
export async function moveFirst(token) {
  const [first] = await waitingIn({ _id: token.line });
  await place(token, ['waiting', 'missed', 'done', 'left'], { status: 'waiting', rank: (first?.rank ?? 1) - 1, finishedAt: null });
}

/** Puts somebody back where they were. A removed patient still has their rank; after "put first" the desk sends the old one. */
export const restore = (token, { rank = token.rank }) =>
  place(token, ['waiting', 'missed', 'left'], { status: 'waiting', rank, finishedAt: null });

/** Called in but not there yet: the next two go first, and the desk sees that nobody is inside. */
export async function needMoreTime(token) {
  const waiting = await waitingIn({ _id: token.line });
  if (waiting.length === 0) throw new HttpError(409, 'Nobody is behind you, so the doctor will wait. Call the clinic if you need longer.');
  await place(token, ['called'], { status: 'waiting', calledAt: null, here: token.travel === 0, rank: rankBehind(waiting, 2) });
}

/** Someone who missed their call rejoins behind the next two, so nobody about to go in loses out. */
export async function comeBack(token) {
  const line = await Line.findById(token.line);
  if (!line?.open || line.day !== today()) throw new HttpError(409, 'This line has closed for the day.');
  const waiting = await waitingIn(line);
  await place(token, ['missed'], { status: 'waiting', here: true, rank: rankBehind(waiting, 2), finishedAt: null });
}

export const markHere = (token) => place(token, ['waiting'], { here: true });
export const setTravel = (token, travel) => place(token, ['waiting'], { travel, here: false });
export const giveUp = (token) => place(token, ['waiting', 'missed'], { status: 'left', finishedAt: new Date(), person: null });

// ---------- What people see ----------

/** Today's later start, until it passes or the first patient is called. */
const lateStart = (line) => (line?.turn === 0 && line.startsLateAt > new Date() ? line.startsLateAt : null);

/** Everything the estimate needs to know about a line right now. */
function situation(doctor, line, current) {
  const now = new Date();
  const started = line.turn > 0;
  return {
    perPatient: pace(doctor.usualMinutes, line.recentMinutes),
    inside: current ? minutesBetween(current.calledAt, now) : null,
    opensIn: started ? 0 : minutesBetween(now, lateStart(line) ?? momentOf(line.day, doctor.startsAt)),
    pauseLeft: line.pausedUntil ? minutesBetween(now, line.pausedUntil) : 0,
  };
}

/** The line is open for tokens but the doctor hasn't come yet. */
const isEarly = ({ opensIn }) => opensIn > 0;

/** With a line, the start time is today's. Without one, it is the usual time. */
function presentDoctor(doctor, line = null) {
  const late = lateStart(line);
  return {
    id: doctor.id,
    name: doctor.name,
    speciality: doctor.speciality,
    room: doctor.room,
    startsAt: late ? clockOf(late) : doctor.startsAt,
    runningLate: Boolean(late),
    color: doctor.color,
    photo: doctor.photo,
  };
}

/** A doctor's line as anyone may see it: numbers, never names. */
export async function presentPublic(doctor) {
  const line = await todaysLine(doctor._id);
  if (!line) return { ...presentDoctor(doctor), line: null };
  const [current, waiting] = await Promise.all([
    Token.findOne({ line: line._id, status: 'called' }),
    waitingIn(line),
  ]);
  const now = situation(doctor, line, current);
  const wait = waitMinutes({ ahead: waiting.length, ...now });
  return {
    ...presentDoctor(doctor, line),
    line: {
      open: line.open,
      accepting: line.open && line.accepting && line.lastNumber < line.limit,
      started: line.turn > 0,
      early: isEarly(now),
      now: current?.number ?? null,
      next: waiting.slice(0, 5).map((token) => token.number),
      waiting: waiting.length,
      wait: Math.round(wait),
      turnAt: minutesFrom(new Date(), wait),
      pausedUntil: line.pausedUntil > new Date() ? line.pausedUntil : null,
    },
  };
}

/** One patient's own view of the line. */
export async function presentToken(token) {
  await token.populate(['doctor', 'clinic', 'line']);
  const { doctor, clinic, line } = token;
  const [current, waiting] = await Promise.all([
    Token.findOne({ line: line._id, status: 'called' }),
    waitingIn(line),
  ]);
  const index = waiting.findIndex((other) => other._id.equals(token._id));
  const isWaiting = index !== -1;
  const state = situation(doctor, line, current);
  const wait = isWaiting ? waitMinutes({ ahead: index, ...state }) : 0;
  const now = new Date();
  const behind = isWaiting ? waiting.length - 1 - index : 0;
  const late = isWaiting && !token.here ? lateBy(wait, token.travel) : 0;
  return {
    key: token.key,
    number: token.number,
    name: token.name,
    // Yesterday's unfinished token must not look like it is still waiting.
    status: token.status === 'waiting' && (!line.open || line.day !== today()) ? 'closed' : token.status,
    here: token.here,
    travel: token.travel,
    ahead: isWaiting ? index : 0,
    aheadAtStart: Math.max(token.aheadAtStart, isWaiting ? index : 0),
    behind,
    late,
    // How many people to let past so that they arrive in time.
    letPast: late ? Math.min(behind, MAX_LET_PAST, Math.ceil(late / state.perPatient)) : 0,
    now: current?.number ?? null,
    aheadNumbers: isWaiting ? waiting.slice(0, index).map((other) => other.number) : [],
    started: line.turn > 0,
    early: isEarly(state),
    pausedUntil: line.pausedUntil > now ? line.pausedUntil : null,
    wait: Math.round(wait),
    turnAt: minutesFrom(now, wait),
    leaveAt: minutesFrom(now, leaveIn(wait, token.travel)),
    leaveNow: isWaiting && !token.here && leaveIn(wait, token.travel) === 0,
    doctor: presentDoctor(doctor, line),
    clinic: { id: clinic.id, name: clinic.name, slug: clinic.slug, address: clinic.address, area: clinic.area, phone: clinic.phone },
  };
}

const presentPatient = (token, sample) => ({
  id: token.id,
  number: token.number,
  rank: token.rank,
  name: sample ? shortName(token.name) : token.name,
  phone: sample ? hidePhone(token.phone) : token.phone,
  status: token.status,
  here: token.here,
  travel: token.travel,
  walkIn: token.walkIn,
  calledAt: token.calledAt,
});

/** The reception desk's view, with names and phone numbers. */
export async function presentDesk(doctor) {
  const settings = { usualMinutes: doctor.usualMinutes, dailyLimit: doctor.dailyLimit };
  const line = await todaysLine(doctor._id);
  if (!line) return { ...presentDoctor(doctor), ...settings, line: null };
  const [tokens, sample] = await Promise.all([Token.find({ line: line._id }).sort(inOrder), isSample(doctor)]);
  const withStatus = (...statuses) => tokens.filter((token) => statuses.includes(token.status)).map((token) => presentPatient(token, sample));
  return {
    ...presentDoctor(doctor), // the usual start time, because Setup fills its form from this
    ...settings,
    line: {
      open: line.open,
      accepting: line.accepting,
      full: line.lastNumber >= line.limit,
      turn: line.turn,
      pausedUntil: line.pausedUntil > new Date() ? line.pausedUntil : null,
      startsLateAt: lateStart(line),
      current: withStatus('called')[0] ?? null,
      waiting: withStatus('waiting'),
      missed: withStatus('missed'),
      left: withStatus('left'),
      done: withStatus('done').reverse(),
      seenCount: line.seenCount,
      missedCount: line.missedCount,
      averageMinutes: line.seenCount ? Math.round(line.seenMinutes / line.seenCount) : null,
    },
  };
}

export async function findToken(filter) {
  const token = await Token.findOne(filter);
  if (!token) throw notFound('token');
  return token;
}
