# Warden recovery review

From the repository root, build a disposable review next to the standard garage.

```sh
npx vite build --mode review
mv dist/index.html dist/garage.html
npx vite build tools/warden/review --base ./ --outDir "$PWD/dist" --emptyOutDir=false
```

Serve the resulting dist directory. The viewer opens on the actual Crossing armor values. Original reproduces the earlier arm-only damage presentation. In garage opens the game's existing beat 47 review, which keeps the demonstration roster in memory. The regular build has no comparison controls.

Run `node tests/warden-recovery.mjs` after exporting a new Warden rig. The test checks the casting ranges against the skinning joints and paint tiles. It also walks all 5,040 individual repair orders from the Crossing and compares the pose, shadows and damage effects whenever two paths reach the same armor values.

The One arm preset at `?stage=arm` uses the game's 30% patch fraction for the rebuild step. Partial shows the torso repaired, both arms and the left leg rebuilt, and the surviving right leg untouched. Each part cycles through its rescue value, a rebuild if destroyed, and full armor. The viewer can display all 108 combinations without changing the saved campaign. The garage link always starts the original rescue scenario.
