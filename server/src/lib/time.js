// Clinics are in India, so "today" and "opens at 10:00" always mean Indian time,
// wherever the server happens to run.
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
const clockFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });

/** The current day as 'YYYY-MM-DD'. */
export const today = () => dayFormat.format(new Date());

/** The moment a clock time such as '10:00' happens on a given day. India has no daylight saving. */
export const momentOf = (day, clock) => new Date(`${day}T${clock}:00+05:30`);

/** The clock time of a moment, such as '10:00'. The reverse of momentOf. */
export const clockOf = (moment) => clockFormat.format(moment);

export const minutesBetween = (from, to) => (to - from) / 60_000;
export const minutesFrom = (date, minutes) => new Date(date.getTime() + minutes * 60_000);
