import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { config } from '../config.js';

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const notFound = (what) => new HttpError(404, `We couldn't find that ${what}.`);

/** Turns every kind of failure into the same JSON shape: { error, fields? } */
// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their four arguments
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const fields = {};
    for (const issue of err.issues) fields[issue.path.join('.') || 'form'] ??= issue.message;
    return res.status(400).json({ error: Object.values(fields)[0], fields });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, fields: err.fields });
  }
  if (err instanceof mongoose.Error.CastError) {
    return res.status(404).json({ error: "We couldn't find that." });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'That is too large to upload.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request was not valid JSON.' });
  }
  if (!config.isTest) console.error(err);
  return res.status(500).json({ error: 'Something broke on our side. Try again in a moment.' });
}
