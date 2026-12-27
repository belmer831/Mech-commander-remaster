import { defineConfig, loadEnv } from 'vite';

// Builds 121–145 predate the inline launch recovery. Their cached HTML
// has no way to handle a 404. Serve a tiny redirect at each old entry URL
// instead of retaining entire game bundles. Build 135 never shipped.
const legacyEntries = [
  'DHNLZ8DS', '_zWR825y', 'DJbcE175', 'DPnvm811', 'BZo5s4Fp', 'Bpih0_h1',
  'BCdstdtS', 'CDFXwnWc', 'D_K5TJIv', 'BC13mcAN', 'BREOa5BQ', 'CM6ck-4H',
  'TNiGXjof', 'BKhUP5DE', 'DSU0I9sU', 'KRI1jzjs', 'DY5L2zp_', 'DlfE-ial',
  'CGpHbf2e', 'ppZJMk6I', 'DhrMw172', 'ZeLIRho4', 'BRnyQcf1', 'DBQSi3O1',
];
const recoverLegacyPage = `
const url = new URL(location.href);
function retry() {
  url.searchParams.set('launchRetry', String(Date.now()));
  location.replace(url.href);
}
if (!url.searchParams.has('launchRetry')) retry();
else {
  const button = document.createElement('button');
  button.textContent = 'Reload game';
  button.style.cssText = 'position:fixed;z-index:9999;top:50%;left:50%;transform:translate(-50%,-50%);padding:16px 24px;font:600 16px system-ui;background:#ffc36a;border:none';
  button.onclick = retry;
  document.body.appendChild(button);
}`;

export default defineConfig(({ mode }) => {
  // The Pages workflow increments its run number for each deployment.
  const env = loadEnv(mode, '.', 'GITHUB_RUN_');
  const run = mode === 'production' ? Number(env.GITHUB_RUN_NUMBER) : 0;
  const attempt = Number(env.GITHUB_RUN_ATTEMPT || 1);
  const build = run ? String(run) + (attempt > 1 ? '.' + attempt : '') : '';
  return {
    base: './',
    build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
    define: { 'import.meta.env.VITE_GAME_BUILD': JSON.stringify(build) },
    plugins: [{
      name: 'game-build',
      transformIndexHtml(html) {
        return html.replace('__LAUNCH_BUILD__', build ? 'Build ' + build : 'Local build');
      },
      generateBundle(_, bundle) {
        if (build) for (const hash of legacyEntries) {
          const fileName = 'assets/index-' + hash + '.js';
          if (!bundle[fileName]) this.emitFile({ type: 'asset', fileName, source: recoverLegacyPage });
        }
        if (build) this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build }) });
      },
    }],
  };
});
