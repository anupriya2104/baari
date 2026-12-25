import { useEffect, useRef, useState } from 'react';

let audio;
/** Browsers only allow sound after a tap, so this must be called from a click. */
export function unlockSound() {
  if (!('AudioContext' in window)) return;
  audio ??= new AudioContext();
  audio.resume();
}

export function chime() {
  if (audio?.state !== 'running') return;
  [660, 880].forEach((pitch, i) => {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + i * 0.28;
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.4, start + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.55);
  });
}

async function notify(title, body) {
  chime();
  navigator.vibrate?.([300, 150, 300]);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const worker = await navigator.serviceWorker?.getRegistration();
  await worker?.showNotification(title, { body, tag: 'baari-turn', renotify: true, icon: '/favicon.svg', data: window.location.href });
}

/** Alerts once each time `stage` changes to one that has a message. */
export function useAlerts(stage, message) {
  const [status, setStatus] = useState(() => ('Notification' in window ? Notification.permission : 'denied'));
  const [asked, setAsked] = useState(false);
  const last = useRef(null);

  useEffect(() => {
    // The first stage seen is what the person is already looking at.
    if (last.current !== null && last.current !== stage && message) notify(message.title, message.body).catch(() => {});
    last.current = stage;
  }, [stage, message]);

  async function turnOn() {
    unlockSound();
    setAsked(true);
    if (!('Notification' in window)) return;
    // Not waited for: the question must follow the tap directly, or some browsers don't show it.
    navigator.serviceWorker?.register('/sw.js').catch(() => { /* sound and vibration still work */ });
    setStatus(await Notification.requestPermission());
  }

  // The sound works from the first tap, whatever is answered about notifications.
  return { on: asked, soundOnly: status !== 'granted', turnOn };
}
