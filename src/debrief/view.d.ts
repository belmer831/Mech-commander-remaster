import type { battleReport } from './record';
export function renderReport(root: ShadowRoot, data: ReturnType<typeof battleReport>,
  portraits: Record<string, string>): () => void;
