import { useId } from 'react';
import { motion } from 'motion/react';
import { spring } from './ui.jsx';

const CHOICES = [[0, 'I’m here'], [10, '10 min'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '1 hour']];

export function TravelPicker({ label, value, onChange, disabled }) {
  const name = useId();
  return (
    <fieldset className="travel" disabled={disabled}>
      <legend>{label}</legend>
      <div>
        {CHOICES.map(([minutes, text]) => (
          <label key={minutes}>
            <input type="radio" name={name} className="sr-only" checked={value === minutes} onChange={() => onChange(minutes)} />
            {value === minutes && <motion.span layoutId={name} className="travel-pill" transition={spring} />}
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
