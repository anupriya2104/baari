import { useState } from 'react';
import { LogOut, MonitorPlay, Settings2, UsersRound } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router';
import { useSession, useSignOut } from '../lib/session.js';

export function DeskFrame({ children }) {
  const { user } = useSession();
  const signOut = useSignOut();
  const navigate = useNavigate();
  // Remembered from the start, because signing out clears it before this screen has gone.
  const [clinic] = useState(user?.clinic);
  return (
    <div className="desk-frame">
      <header className="desk-side">
        <p className="brand"><img src="/favicon.svg" alt="" width="36" height="36" /><span>{user?.clinic.name ?? clinic?.name}</span></p>
        <nav aria-label="Desk">
          <NavLink to="/desk" end viewTransition><UsersRound size={21} aria-hidden="true" />The line</NavLink>
          <NavLink to="/desk/setup" viewTransition><Settings2 size={21} aria-hidden="true" />Setup</NavLink>
          <a href={`/c/${clinic?.slug}/screen`} target="_blank" rel="noreferrer"><MonitorPlay size={21} aria-hidden="true" />TV screen</a>
          <button type="button" onClick={() => signOut.mutate(undefined, { onSuccess: () => navigate('/', { viewTransition: true }) })}><LogOut size={21} aria-hidden="true" />Sign out</button>
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}
