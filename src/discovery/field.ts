import { firstLine as fc } from '../firstContactText';
import './field.css';
import mark from './mark.svg?raw';

// A world pickup can coincide with the coach's damage report. Keep the cue out of
// the coach, above the pause flag, and expire it even while simulation time stops.
export function announceSentry(root: HTMLElement | undefined) {
  const status = root?.querySelector('.battle-status');
  if (!status || status.querySelector('.s3-pickup')) return;
  const cue = document.createElement('div');
  cue.className = 's3-pickup';
  cue.setAttribute('role', 'status');
  cue.setAttribute('aria-live', 'polite');
  status.prepend(cue);
  cue.innerHTML = `${mark}<div><small>${fc('researchHeading')}</small><strong>${fc('researchItem')}</strong></div>`;
  window.setTimeout(() => cue.remove(), 3400);
}
