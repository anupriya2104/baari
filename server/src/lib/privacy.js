// The sample clinics are open to every visitor of the demo, so what one
// visitor types must not be readable by the next.

/** '9876543210' becomes '•••••• ••10'. Safe to run twice. */
export const hidePhone = (phone) => phone && `•••••• ••${phone.slice(-2)}`;

/** 'Anu Priya' becomes 'Anu P.' */
export function shortName(name) {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest.at(-1)[0].toUpperCase()}.` : first;
}
