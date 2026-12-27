export function decode(id: string, data: ArrayBuffer): unknown;
type OrbitBounds = { x: number; z: number; width: number; height: number; distance?: number; pitch?: number };
export function orbitBounds(id: string, mode: 'solo' | 'pair' | 'mech'): OrbitBounds;
export function draw(canvas: HTMLCanvasElement, view: {
  id: string;
  mode: 'solo' | 'pair' | 'mech';
  yaw: number;
  pitch: number;
}, options: { px: number; py: number; wire: boolean;
  orbit?: { bounds: OrbitBounds; width: number; height: number } }): {
  project: (x: number, y: number, z: number) => [number, number];
  units: number;
};
export const pool: Record<string, {
  f:number; faces:Uint16Array; points:Float32Array; attr:Int8Array; rgb:Uint8Array;
}>;
