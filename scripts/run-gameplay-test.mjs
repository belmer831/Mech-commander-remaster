import { rolldown } from 'rolldown';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir=await mkdtemp(join(tmpdir(),'gameplay-test-'));
try {
  const bundle=await rolldown({input:'scripts/hostile-collision-heat-missile-test.ts',platform:'node'});
  const file=join(dir,'test.mjs');
  await bundle.write({file,format:'esm'});
  await bundle.close();
  await import(pathToFileURL(file).href);
} finally { await rm(dir,{recursive:true,force:true}); }
