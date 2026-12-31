import copy from './firstContactText.json';

type Line = keyof typeof copy;
// Stable labels survive a pause, a skipped warning or a review rewind.
export const approachPin = (id:'coverBody'|'scannerBody'|'southBody'|'heavyInboundBody') => copy[id].pin;
const draft: Partial<Record<Line,string>> = {};
const tokens = (s:string) => (s.match(/\{[a-z]+\}/g) ?? []).sort().join('');

// Only the private editor's explicit Play draft link reads browser edits.
// Validate the fields once, before the tutorial builds its static labels.
if (import.meta.env.MODE === 'review' && typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('copy') === 'draft') {
  try {
    const saved = JSON.parse(localStorage.getItem('first-contact-copy-v1') ?? '{}');
    for (const id of Object.keys(copy) as Line[]) {
      const entry=copy[id], old=saved?.[id];
      // Earlier exported drafts used A in every scanner instruction.
      const value = typeof old==='string' && 'pin' in entry
        ? old.replace(/\b(from|Watch) A\b/g, '$1 '+entry.pin) : old;
      if (typeof value === 'string' && value.trim() && !/[<>]/.test(value) &&
          tokens(value) === tokens(copy[id].text) && !/[{}]/.test(value.replace(/\{[a-z]+\}/g,'')))
        draft[id] = value;
    }
  } catch { /* The default script also works when storage is blocked. */ }
}

export function firstLine(id:Line, values?:Record<string,string|number>):string {
  const text = draft[id] ?? copy[id].text;
  return values ? text.replace(/\{([a-z]+)\}/g, (match,key) => String(values[key] ?? match)) : text;
}
