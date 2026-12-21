import { createServer } from 'vite';
import { createServer as createHttpServer } from 'node:http';

// Load the same TypeScript modules used by Vite without serving the project or opening a port.
const vite = await createServer({
  configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: { server: createHttpServer() }, watch: null },
  optimizeDeps: { noDiscovery: true },
});
export const [pricing, workflow, seed, recipe, data, ai, api, exporter, draft, insights, estimateSheet, conversation] = await Promise.all([
  '/src/services/pricing.ts', '/src/quotation/workflow.ts', '/src/quotation/seed.ts',
  '/src/quotation/recipe.ts', '/src/quotation/data.ts', '/src/services/ai.ts', '/server/api.mjs', '/src/quotation/export.ts',
  '/src/atelier/draft.ts', '/src/atelier/insights.ts',
  '/src/components/EstimateSheetEditor.tsx', '/src/quotation/conversation.ts',
].map(file => vite.ssrLoadModule(file)));
await vite.close();
export const now = Date.parse('2026-12-15T01:00:00+08:00');
export const fixture = (product = 'coupon') => {
  const db = seed.initialDatabase(now);
  const item = db.inquiries.find(q => q.request.spec.product === product);
  return { db, q: item, spec: item.request.spec, r: item.recipe, p: item.recipe.papers[0] };
};
export const act = (db, q, role, kind, fields = {}, at = now) =>
  workflow.transition(db, role, { kind, id: q.id, revision: q.revision, ...fields }, at);
export function publish(db, q) {
  act(db, q, 'pricer', 'price', { recipe:q.recipe, printNo:'TEST' });
  act(db, q, 'sales', 'confirm');
  act(db, q, 'sales', 'publish');
  return q.offer;
}
