import { defineConfig, loadEnv } from 'vite';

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
      generateBundle() {
        if (build) this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build }) });
      },
    }],
  };
});
