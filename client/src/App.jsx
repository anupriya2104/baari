import { Building2, House, Ticket } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, ScrollRestoration, createBrowserRouter } from 'react-router';
import { Skeleton } from './components/ui.jsx';
import { useSession } from './lib/session.js';
import { ClinicPage } from './pages/ClinicPage.jsx';
import { Desk } from './pages/Desk.jsx';
import { AddClinic, SignIn } from './pages/Entry.jsx';
import { Home } from './pages/Home.jsx';
import { MyTokens } from './pages/MyTokens.jsx';
import { Poster } from './pages/Poster.jsx';
import { Screen } from './pages/Screen.jsx';
import { Setup } from './pages/Setup.jsx';
import { TokenPage } from './pages/TokenPage.jsx';

/** The frame around patient pages: a bar on top, and tabs at the bottom on a phone. */
function PatientFrame() {
  const { user } = useSession();
  const tabs = (
    <>
      <NavLink to="/" end viewTransition><House size={22} aria-hidden="true" /><span>Home</span></NavLink>
      <NavLink to="/tokens" viewTransition><Ticket size={22} aria-hidden="true" /><span>My tokens</span></NavLink>
      <NavLink to={user ? '/desk' : '/sign-in'} viewTransition><Building2 size={22} aria-hidden="true" /><span>{user ? 'My desk' : 'For clinics'}</span></NavLink>
    </>
  );
  return (
    <>
      <header className="top">
        <Link to="/" className="brand" viewTransition><img src="/favicon.svg" alt="" width="36" height="36" />Baari</Link>
        <nav className="top-tabs" aria-label="Main">{tabs}</nav>
      </header>
      <main className="page"><Outlet /></main>
      <nav className="bottom-tabs" aria-label="Main">{tabs}</nav>
    </>
  );
}

function StaffOnly() {
  const { user, isPending } = useSession();
  if (isPending) return <Skeleton />;
  if (!user) return <Navigate to="/sign-in" replace />;
  return <Outlet />;
}

const NotFound = () => (
  <div className="empty">
    <h1>This page isn’t here</h1>
    <p>The link may be old or mistyped.</p>
    <Link className="button" to="/">Find a clinic</Link>
  </div>
);

const Root = () => <><Outlet /><ScrollRestoration /></>;

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      {
        element: <PatientFrame />,
        children: [
          { index: true, element: <Home /> },
          { path: 'tokens', element: <MyTokens /> },
          { path: 'c/:slug', element: <ClinicPage /> },
          { path: '*', element: <NotFound /> },
        ],
      },
      { path: 't/:key', element: <TokenPage /> },
      { path: 'c/:slug/screen', element: <Screen /> },
      { path: 'sign-in', element: <SignIn /> },
      { path: 'add-clinic', element: <AddClinic /> },
      {
        element: <StaffOnly />,
        children: [
          { path: 'desk', element: <Desk /> },
          { path: 'desk/setup', element: <Setup /> },
          { path: 'desk/poster', element: <Poster /> },
        ],
      },
    ],
  },
]);
