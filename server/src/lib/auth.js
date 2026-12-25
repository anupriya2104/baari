import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { HttpError } from './errors.js';

const COOKIE = 'baari_session';
const WEEK_MS = 7 * 86_400_000;

// httpOnly keeps the token away from page scripts (XSS). sameSite=lax stops
// other sites from sending it with their POST requests (CSRF).
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProduction,
  path: '/',
};

export function startSession(res, user) {
  const session = jwt.sign({}, config.jwtSecret, { subject: user.id, expiresIn: '7d' });
  res.cookie(COOKIE, session, { ...cookieOptions, maxAge: WEEK_MS });
}

export const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

/** Sets req.user when there is a valid session. Never blocks the request. */
export async function loadUser(req, res, next) {
  const session = req.cookies[COOKIE];
  if (session) {
    try {
      const { sub } = jwt.verify(session, config.jwtSecret, { algorithms: ['HS256'] });
      req.user = await User.findById(sub);
    } catch (err) {
      // Only a bad or expired session means "signed out". A database failure is a real error.
      if (!(err instanceof jwt.JsonWebTokenError)) throw err;
      endSession(res);
    }
  }
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Sign in to do that.');
  next();
}
