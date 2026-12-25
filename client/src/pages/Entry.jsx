import { ArrowLeft } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { ClinicFields } from '../components/ClinicFields.jsx';
import { Field, FormError } from '../components/ui.jsx';
import { photo } from '../lib/photos.js';
import { useSession, useStartSession } from '../lib/session.js';

const formData = (event) => Object.fromEntries(new FormData(event.target));

function EntryFrame({ children }) {
  return (
    <div className="entry">
      <div className="entry-photo"><img src={photo('desk')} alt="" /></div>
      <main>
        <Link to="/" className="round-button" aria-label="Back to home" viewTransition><ArrowLeft size={22} /></Link>
        {children}
      </main>
    </div>
  );
}

export function SignIn() {
  const { user, demo } = useSession();
  const signIn = useStartSession('/auth/login');
  const tryDemo = useStartSession('/auth/demo');
  if (user) return <Navigate to="/desk" replace />;
  const fields = signIn.error?.fields ?? {};
  return (
    <EntryFrame>
      <h1>Clinic sign-in</h1>
      <p className="muted">Patients don’t need this. <Link to="/">Find a clinic</Link> and take a token.</p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); signIn.mutate(formData(e)); }}>
        <Field label="Email" error={fields.email}><input name="email" type="email" autoComplete="email" /></Field>
        <Field label="Password" error={fields.password}><input name="password" type="password" autoComplete="current-password" /></Field>
        <FormError error={signIn.error} />
        <button className="button button-big" disabled={signIn.isPending}>Sign in</button>
      </form>
      {demo && (
        <section className="demo card">
          <h2>Only looking around?</h2>
          <p>Sit at the desk of a sample clinic. Open the clinic’s page on your phone or in a second window to be a patient at the same time.</p>
          <button type="button" className="button button-amber" disabled={tryDemo.isPending} onClick={() => tryDemo.mutate()}>Try the reception desk</button>
          <FormError error={tryDemo.error} />
        </section>
      )}
      <p>New to Baari? <Link to="/add-clinic" viewTransition>Add your clinic</Link></p>
    </EntryFrame>
  );
}

export function AddClinic() {
  const { user } = useSession();
  const register = useStartSession('/auth/register');
  // Someone trying the shared demo may still add a clinic of their own.
  if (user && !user.clinic.sample) return <Navigate to="/desk/setup" replace />;
  const fields = register.error?.fields ?? {};
  return (
    <EntryFrame>
      <h1>Add your clinic</h1>
      <p className="muted">Next you’ll add your doctors, then print a poster for the door.</p>
      <form noValidate onSubmit={(e) => { e.preventDefault(); register.mutate(formData(e)); }}>
        <ClinicFields fields={fields} />
        <Field label="Your email" hint="For signing in. Patients never see it." error={fields.email}><input name="email" type="email" autoComplete="email" /></Field>
        <Field label="Password" hint="At least 8 characters." error={fields.password}><input name="password" type="password" autoComplete="new-password" /></Field>
        <FormError error={register.error} />
        <button className="button button-big" disabled={register.isPending}>Add clinic</button>
      </form>
      <p>Already added? <Link to="/sign-in" viewTransition>Sign in</Link></p>
    </EntryFrame>
  );
}
