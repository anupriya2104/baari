const TIME_ZONE = 'Asia/Kolkata';
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIME_ZONE });
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });
const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: TIME_ZONE });

export const today = () => dayFormat.format(new Date());

/** '11:40 am' */
export const formatClock = (moment) => clock.format(new Date(moment)).toLowerCase();

/** An estimate shown to the minute looks like a promise, so it is rounded to 5 minutes. */
export function formatAbout(moment) {
  const FIVE = 5 * 60_000;
  return formatClock(Math.ceil(new Date(moment).getTime() / FIVE) * FIVE);
}

/** '17:00' becomes '5:00 pm' */
export function formatStart(startsAt) {
  const [hours, minutes] = startsAt.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`;
}

/** 83 becomes '1 hr 25 min' */
export function formatWait(minutes) {
  if (minutes <= 1) return 'No wait';
  const rounded = Math.ceil(minutes / 5) * 5;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return [hours && `${hours} hr`, rest && `${rest} min`].filter(Boolean).join(' ');
}

export function greeting(now = new Date()) {
  const hour = Number(hourFormat.format(now));
  if (hour < 4 || hour >= 17) return 'Good evening';
  return hour < 12 ? 'Good morning' : 'Good afternoon';
}

export const plural = (count, word, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;
