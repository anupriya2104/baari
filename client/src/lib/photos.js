// Which photo stands for each kind of clinic. All photos are listed in docs/PHOTOS.md.
const COVERS = { Family: 'clinic-family', Dental: 'clinic-dental', Eye: 'clinic-eye' };

export const photo = (name) => `/photos/${name}.webp`;
export const coverFor = (kind) => photo(COVERS[kind] ?? 'clinic-other');
