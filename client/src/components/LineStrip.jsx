import { AnimatePresence, motion } from 'motion/react';
import { spring } from './ui.jsx';

const SHOWN = 4;

/**
 * The people in front of you, left to right. When someone is called they move
 * into the room and everyone else slides forward one place.
 */
export function LineStrip({ now, ahead, you }) {
  const shown = ahead.slice(0, SHOWN);
  const hidden = ahead.length - shown.length;
  return (
    <div className="line-strip" role="img" aria-label={`Number ${now ?? 'none'} is inside. ${ahead.length} before you.`}>
      <div className="line-room">
        <span>Inside</span>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.b key={now ?? 'none'} initial={{ x: 44, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -30, opacity: 0 }} transition={spring}>{now ?? '–'}</motion.b>
        </AnimatePresence>
      </div>
      <div className="line-people">
        <AnimatePresence mode="popLayout" initial={false}>
          {shown.map((number) => (
            <motion.b key={number} layout exit={{ x: -50, opacity: 0, scale: 0.8 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={spring}>{number}</motion.b>
          ))}
          {hidden > 0 && <motion.i key="more" layout transition={spring}>+{hidden}</motion.i>}
          {you && <motion.b key="you" layout className="line-you" transition={spring}>{you}<span>You</span></motion.b>}
        </AnimatePresence>
      </div>
    </div>
  );
}
