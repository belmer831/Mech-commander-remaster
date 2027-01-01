import Phaser from 'phaser';

export const wallOpacity = .25;
export const clearRadius = .30;
const name = 'FortressReveal';
const limit = 4;
export type Reveal = { x: number; y: number; rx: number; ry: number; amount: number };

// Work in strip texture coordinates, including the sampling gutter. Camera
// motion, zoom and screen density then need no separate mask transforms.
const fragment = `
  precision mediump float;
  uniform sampler2D uMainSampler;
  uniform vec4 uEllipse[${limit}];
  uniform vec4 uWeight;
  varying vec2 outTexCoord;
  varying vec4 outTint;
  void main() {
    float remaining = 1.0;
    for (int i = 0; i < ${limit}; ++i) {
      if (uWeight[i] > 0.0) {
        vec4 e = uEllipse[i];
        float d = length((outTexCoord - e.xy) * e.zw);
        remaining *= mix(1.0, smoothstep(${clearRadius}, 1.0, d), uWeight[i]);
      }
    }
    // Combine reveals before applying the opacity floor. The texture is
    // premultiplied, so all four channels must fade together.
    vec4 texel = texture2D(uMainSampler, outTexCoord);
    gl_FragColor = texel * outTint.a * mix(${wallOpacity}, 1.0, remaining);
  }
`;

type Uniforms = { ellipses: Float32Array; weights: Float32Array };

class WallPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  private current?: Float32Array;
  onBind(object?: Phaser.GameObjects.GameObject) {
    if (!object) return;
    const fade = (object as Phaser.GameObjects.Image).pipelineData as Uniforms;
    // The two depth-sorted halves of a strip share uniforms. Finish any
    // queued vertices before switching to a different strip's ellipse data.
    if (this.vertexCount && this.current === fade.ellipses) return;
    if (this.vertexCount) this.flush();
    this.current = fade.ellipses;
    this.set4fv('uEllipse', fade.ellipses);
    this.set4fv('uWeight', fade.weights);
  }
}

export function wallPipeline(game: Phaser.Game) {
  const renderer = game.renderer;
  if (!('pipelines' in renderer)) return;
  const manager = renderer.pipelines;
  if (!manager.has(name)) manager.add(name, new WallPipeline({ game, fragShader: fragment, batchSize: 8 }));
  return manager.get(name);
}

export class StripFade {
  private readonly uniforms = { ellipses: new Float32Array(4 * limit), weights: new Float32Array(limit) };
  private active = false;

  constructor(private pipeline: Phaser.Renderer.WebGL.WebGLPipeline, private images: Phaser.GameObjects.Image[]) {}

  // A crowded strip can use the same uncapped mask as the Canvas renderer.
  update(spots: Reveal[], x: number, y: number, width: number, height: number) {
    const active = spots.length > 0 && spots.length <= limit;
    if (active !== this.active) {
      for (const image of this.images) {
        if (active) image.setPipeline(this.pipeline, this.uniforms, false);
        else image.resetPipeline(true);
      }
      this.active = active;
    }
    if (!active) return false;
    const { ellipses, weights } = this.uniforms;
    weights.fill(0);
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i], j = i * 4;
      ellipses[j] = (s.x - x) / width;
      ellipses[j + 1] = (s.y - y) / height;
      ellipses[j + 2] = width / s.rx;
      ellipses[j + 3] = height / s.ry;
      weights[i] = s.amount;
    }
    return true;
  }
}
