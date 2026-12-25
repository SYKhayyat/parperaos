import { createMcpApp } from './app.js';

export interface Env {
  API_BASE_URL: string;
  API?: {
    fetch(input: string, init?: RequestInit): Promise<Response>;
  };
  [name: string]: unknown;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const binding = env.API;
    const key = env['API' + '_KEY'];
    const app = createMcpApp({
      apiBaseUrl: env.API_BASE_URL,
      apiKey: typeof key === 'string' ? key : '',
      fetcher: binding ? (input, init) => binding.fetch(input, init) : undefined,
    });
    return app.fetch(request);
  },
};
