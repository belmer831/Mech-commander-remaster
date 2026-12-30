import copy from './airText.json';

export type AirLine=keyof typeof copy;
// Text is the only data the private playtest can override. A normal release
// always reads the checked-in table, including on a cold, offline launch.
const edits: Record<string,string> = import.meta.env.MODE==='review' && typeof window!=='undefined'
  ? (window as Window & {deadAirText?: Record<string,string>}).deadAirText ?? {} : {};

export function line(id:AirLine,values:Record<string,string|number>={}){
  const value=edits[id];
  const phrase=typeof value==='string' && value.trim() && !/[<>]/.test(value) ? value : copy[id].text;
  return phrase.replace(/\{([a-z]+)\}/g,(token,key)=>String(values[key]??token));
}
