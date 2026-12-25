export const telLink = (phone) => `tel:${phone.replace(/\s/g, '')}`;

export const mapLink = ({ name, address, area, city }) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: 1, query: [name, address, area, city].join(', ') })}`;
