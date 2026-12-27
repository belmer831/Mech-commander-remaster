// Render the real meshes at every 10 degrees, including the extremes of the
// pitch control. Check the projection in CSS pixels, independent of resolution.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, orbitBounds, pose, render } from '../src/discovery/forge.js';

for (const id of ['sentry', 'twin', 'bastion']) {
  const file = new URL('../src/discovery/' + id + '.mesh', import.meta.url);
  decode(id, Uint8Array.from(readFileSync(file)).buffer);
}

const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-6, `expected ${a} to match ${b}`);
for (const mode of ['solo', 'pair', 'mech']) {
  const id = mode === 'solo' ? 'sentry' : 'twin';
  const bounds = orbitBounds(id, mode);
  let frames = 0;
  for (const [width, height] of [[307.2, 178.625], [374.39, 362.5], [280.25, 435.1]]) {
    const orbit = { bounds, width, height };
    let fixed, floor;
    for (const pitch of [-.24, 0, .47, .8, 1.15]) {
      for (let i = 0; i < 36; i++) {
        const view = pose({ id, mode, yaw: i * Math.PI / 18, pitch });
        // Vary the pixel grid to catch a scale jump when touch input ends.
        const density = i % 2 ? 1.05 : 1.6;
        const w = Math.round(width * density), h = Math.round(height * density);
        const { project } = render(w, h, view, .025, .03, mode === 'pair', orbit);
        const [cx, cy] = project(bounds.x, 0, bounds.z);
        near(cx, w/2);
        near(cy, h/2);
        // Both the recovered gun and fitted chassis use a perspective lens.
        // The fitted camera ignores pitch input to respect the static floor.
        const a = Math.cos(view.yaw), b = Math.sin(view.yaw);
        const angle = bounds.pitch ?? pitch;
        const c = Math.cos(angle), e = Math.sin(angle);
        if (mode==='mech') {
          const ground = d => project(bounds.x + d*a,d*b,0)[1]*height/h;
          floor ??= ground(0);
          near(ground(0), floor);
          assert.ok(ground(1)>floor && floor>ground(-1), 'Near foot must be lower on the floor');
          near(bounds.z + bounds.distance * e, 1.45);
        }
        const right = d => (project(bounds.x-b+d*c*a, a+d*c*b, bounds.z+d*e)[0]-cx)*width/w;
        const sx = right(0);
        const sy = (project(bounds.x+e*a, e*b, bounds.z-c)[1]-cy)*height/h;
        if (mode === 'solo') {
          assert.ok(right(1) > 1.2*sx && right(-1) < .9*sx);
        }
        if (mode==='solo' || mode==='mech') {
          assert.ok(right(1)>sx && sx>right(-1));
          near(right(1)/right(-1), (bounds.distance+1)/(bounds.distance-1));
        } else {
          near(right(1), right(-1));
        }
        fixed ??= sx;
        near(sx, fixed);
        near(sy, fixed);
        for (const {r} of view.models) {
          for (let k=0; k<r.length; k+=3) {
            if (!(r[k]>=w*.0249 && r[k]<=w*.9751 && r[k+1]>=h*.0299 && r[k+1]<=h*.9701)) {
              assert.fail(`${mode} left its frame at ${i*10} degrees, pitch ${pitch}`);
            }
          }
        }
        frames++;
      }
    }
  }
  console.log(mode, frames, 'frames — scale and pivot fixed, all vertices inside padding');
}

// Verify each new weapon can be drawn at the same fixed pivot in both materials.
const { buildWeapon } = await import('../src/discovery/weapons.js');
for (const id of ['las','llas','plas','lac','ac','hac','srm4','srm6','lrm']) {
  buildWeapon(id);
  const bounds=orbitBounds(id,'solo');
  const width=202,height=160,orbit={bounds,width,height};
  for(const pitch of [-.24,.32,1.15]) for(let i=0;i<18;i++) {
    const view=pose({id,mode:'solo',yaw:i*Math.PI/9,pitch});
    const solid=render(width,height,view,.025,.03,false,orbit);
    const wire=render(width,height,view,.025,.03,true,orbit);
    near(solid.project(0,0,bounds.z)[0],width/2);
    let count=0;
    for(let j=3;j<solid.pixels.length;j+=4) {
      assert.equal(solid.pixels[j],wire.pixels[j]);
      if(solid.pixels[j]) {
        count++;
        const x=(j>>2)%width,y=Math.floor((j>>2)/width);
        assert.ok(x>0 && y>0 && x<width-1 && y<height-1);
      }
    }
    assert.ok(count>150);
  }
}
console.log('PASS: nine catalog models stay inside the frame and match their blueprints.');
