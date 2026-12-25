// Words people type, and the part of a word that clinics actually use.
const MEANS = {
  teeth: 'dent', tooth: 'dent', dental: 'dent', dentist: 'dent', gums: 'dent',
  eyes: 'eye', vision: 'eye', glasses: 'eye',
  kid: 'child', kids: 'child', baby: 'child', children: 'child', pediatrician: 'child', paediatrician: 'child',
  fever: 'family', general: 'family', physician: 'family',
  rash: 'skin', acne: 'skin', dermatologist: 'skin',
  bones: 'bone', ortho: 'bone', orthopaedic: 'bone', orthopedic: 'bone',
  ear: 'ent', nose: 'ent', throat: 'ent',
};

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const splitWords = (text) => String(text ?? '').trim().slice(0, 60).toLowerCase().split(/\s+/).filter(Boolean);

/** Finds the word itself or what it means, anywhere in a text. */
export const patternFor = (word) =>
  new RegExp([word, MEANS[word]].filter(Boolean).map(escapeRegex).join('|'), 'i');

/** How many letters must change to turn one word into the other. */
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/** The known word that was probably meant, or the word as typed when nothing is close. */
export function correct(word, known) {
  if (word.length < 4) return word; // short words are close to everything
  let best = word;
  let least = word.length >= 7 ? 3 : 2; // so at most 2 wrong letters, or 1 in a short word
  for (const other of known) {
    const wrong = distance(word, other);
    if (wrong < least) [best, least] = [other, wrong];
  }
  return best;
}

/** The doctors a search is about: those matching the most words, or all when none do. */
export function matchingDoctors(doctors, words) {
  const patterns = words.map(patternFor);
  const scores = doctors.map((doctor) => patterns.filter((pattern) => pattern.test(`${doctor.name} ${doctor.speciality}`)).length);
  const best = Math.max(0, ...scores);
  return doctors.filter((_, i) => scores[i] === best);
}
