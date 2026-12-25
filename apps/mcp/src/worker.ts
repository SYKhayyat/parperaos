import { createMcpApp } from './app.js';

export interface Env {
  API_BASE_URL: string;
  API_KEY?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const app = createMcpApp({
      apiBaseUrl: env.API_BASE_URL,
      apiKey: env.API_KEY ?? '',
    });
    return app.fetch(request);
  },
};
