import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { Link } from 'react-router';
import { photo } from '../lib/photos.js';

export const spring = { type: 'spring', stiffness: 380, damping: 34 };

/** Label, hint and error around one input, wired up for screen readers. */
export function Field({ label, hint, error, children }) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': note ? noteId : undefined,
      })}
      {note && <p id={noteId} className={error ? 'field-error' : 'field-hint'}>{note}</p>}
    </div>
  );
}

/** Shows an error that isn't about one particular field. */
export function FormError({ error }) {
  if (!error || Object.keys(error.fields ?? {}).length > 0) return null;
  return <p className="form-error" role="alert">{error.message}</p>;
}

/** A doctor's portrait, or their initials when there is no photo. */
export function DoctorPhoto({ doctor, className = '' }) {
  if (doctor.photo) return <img className={`doctor-photo ${className}`} src={photo(doctor.photo)} alt="" />;
  const initials = doctor.name.replace(/^dr\.?\s+/i, '').split(/\s+/).slice(0, 2).map((word) => word[0]).join('');
  return <span className={`doctor-photo doctor-initials tint-${doctor.color} ${className}`} aria-hidden="true"><span>{initials.toUpperCase()}</span></span>;
}

/** A number that rolls to its new value, so a change is noticed. */
export function Rolling({ value }) {
  return (
    <span className="rolling">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: '-70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '70%', opacity: 0 }} transition={spring}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * A panel that slides up from the bottom on a phone and appears in the middle
 * on a computer. Built on <dialog>, so the browser itself keeps the keyboard
 * inside and closes it with Escape. Render it inside <AnimatePresence>.
 */
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  const drag = useDragControls();
  const titleId = useId();
  useEffect(() => {
    if (ref.current.open) return;
    ref.current.showModal();
    // Otherwise the browser starts at the Close button.
    ref.current.querySelector('[data-first]')?.focus({ preventScroll: true });
  }, []);

  return (
    <dialog ref={ref} className="sheet-dialog" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <motion.div className="sheet-shade" aria-hidden="true" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div className="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '110%' }} transition={spring}
        drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.7 }}
        onDragEnd={(_, { offset, velocity }) => { if (offset.y > 120 || velocity.y > 600) onClose(); }}>
        <div className="sheet-grip" aria-hidden="true" onPointerDown={(event) => drag.start(event)}><span /></div>
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="round-button" aria-label="Close" onClick={onClose}><X size={20} /></button>
        </header>
        {children}
      </motion.div>
    </dialog>
  );
}

/** Asks before doing something that can't be undone. */
export function ConfirmSheet({ title, text, yes, no, onConfirm, onClose, disabled }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="stack">
        <button type="button" className="button button-danger" disabled={disabled} onClick={() => { onClose(); onConfirm(); }}>{yes}</button>
        <button type="button" className="button button-soft" onClick={onClose}>{no}</button>
      </div>
    </Sheet>
  );
}

/** Grey shapes in the layout of what is coming, so nothing jumps when it arrives. */
export function Skeleton({ shapes = ['wide', 'card', 'card'] }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">Loading</span>
      {shapes.map((shape, i) => <span key={i} className={`bone bone-${shape}`} aria-hidden="true" />)}
    </div>
  );
}

export function Problem({ error, onRetry }) {
  const missing = error.status === 404;
  return (
    <div className="empty" role="alert">
      <h1>{missing ? 'This page isn’t here' : 'This didn’t load'}</h1>
      <p>{missing ? 'The link may be old or mistyped. Tokens are deleted after a week.' : error.message}</p>
      {missing
        ? <Link className="button" to="/">Find a clinic</Link>
        : <button type="button" className="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((text, { isError = false, undo } = {}) => {
    const next = { text, isError, undo, id: Date.now() };
    setToast(next);
    setTimeout(() => setToast((current) => (current === next ? null : current)), undo ? 8000 : 4000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-area" role="status">
        <AnimatePresence mode="wait">
          {toast && (
            <motion.p key={toast.id} className={toast.isError ? 'toast toast-error' : 'toast'}
              initial={{ y: 40, opacity: 0, scale: 0.92 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={spring}>
              {toast.text}
              {toast.undo && <button type="button" onClick={() => { setToast(null); toast.undo(); }}>Undo</button>}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </ToastContext>
  );
}
