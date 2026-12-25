export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

async function send(method, path, { body, headers } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, { method, body, headers });
  } catch {
    throw new ApiError(0, "Can't reach Baari. Check your connection and try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'Something broke on our side. Try again in a moment.', data?.fields);
  }
  return data;
}

const withJson = (method) => (path, data = {}) =>
  send(method, path, { body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });

export const api = {
  get: (path) => send('GET', path),
  post: withJson('POST'),
  put: withJson('PUT'),
  delete: (path) => send('DELETE', path),
  upload: (path, blob) => send('POST', path, { body: blob, headers: { 'Content-Type': blob.type } }),
};
