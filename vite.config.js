import { defineConfig } from 'vite';
export default defineConfig(({ command }) => ({
  base: './', esbuild: { jsx: 'automatic' }, build: { target: 'es2022' },
  // Vite injects style elements during development. Production retains the strict external-only policy.
  html: command === 'serve' ? { cspNonce: 'a-casa-local-development' } : undefined,
  plugins: [{ name: 'local-development-csp', apply: 'serve', transformIndexHtml(html) {
    return html.replace("style-src 'self'", "style-src 'self' 'nonce-a-casa-local-development'").replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:*");
  } }],
}));
