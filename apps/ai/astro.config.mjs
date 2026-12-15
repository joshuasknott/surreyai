// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import vercel from '@astrojs/vercel';
import { loadEnv } from 'vite';

// Supply local server variables only during development. Production reads runtime env.
if (process.env.NODE_ENV === 'development') {
  const local = loadEnv('development', process.cwd(), '');
  for (const name of ['GEMINI_API_KEY', 'ASSISTANT_RATE_LIMIT_SECRET', 'AGENT_BUILDS_SERVER_SECRET',
    'PLANNER_SIGN_IN_SECRET', 'CLERK_SECRET_KEY', 'RESEND_API_KEY', 'CONTACT_FROM_EMAIL',
    'AI_MODEL', 'AI_FEATURES_ENABLED', 'AI_FALLBACK_MODEL', 'AI_TIMEOUT_MS', 'AI_MAX_OUTPUT_TOKENS',
    'AI_THINKING_LEVEL', 'CONVEX_URL']) {
    if (local[name] !== undefined) process.env[name] ??= local[name];
  }
}
const imageSizes = [360, 600, 640, 750, 828, 960, 1080, 1200, 1440, 1800, 1920, 2048, 3840];

export default defineConfig({
  devToolbar: { enabled: false },
  compressHTML: true,
  site: 'https://surreyaisociety.org',
  output: 'server',
  adapter: vercel({
    imageService: true,
    imagesConfig: {
      sizes: imageSizes,
    },
  }),
  security: {
    checkOrigin: true,
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
