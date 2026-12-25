export { createApp } from './app';
export type { AppOptions } from './app';

// Run directly (npm run dev:api), this file starts the Node server; imported,
// it is only the app factory.
if (process.argv[1] !== undefined && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  await import('./node');
}
