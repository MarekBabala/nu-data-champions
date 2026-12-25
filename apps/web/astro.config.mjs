/**
 * The settings of the website.
 *
 * - Version: 1.3.0 (5 edits)
 * - Created by: Marek Babala
 * - Created: 2026-12-24 03:07 CST
 * - Created with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort max
 * - Last edited: 2026-12-25 02:35 CST by Marek Babala (until the typeface is there, a stand-in of our own)
 * - Last edited with: Claude Opus 5.6 (LLM version claude-opus-5-6), thinking effort xhigh
 *
 * Purpose: tells Astro where the site will live, and tells browsers what the page may load.
 *
 * Inputs: the environment variable SITE_BASE: "/" (the default) or "/nu-data-champions/" for GitHub Pages.
 *
 * Outputs: the settings object that Astro reads. Stops at an address that does not begin and end with a slash.
 *
 * Run: Astro reads it by itself with `bun run dev` and `bun run build`
 */
import { defineConfig, fontProviders } from 'astro/config';

const base = process.env.SITE_BASE ?? '/';
// Without the last slash the site would be built all the same, but without the Earth and the licences.
if (!/^\/(.*\/)?$/.test(base)) throw new Error(`SITE_BASE is "${base}". It has to begin and end with a slash`);

export default defineConfig({
  base,
  devToolbar: { enabled: false },
  // No page here shows code, and the usual way to color it breaks the security rules below.
  markdown: { syntaxHighlight: false },
  // The browser fetches our typeface early. Until it is there a stand-in takes its place, one of our own making (see
  // src/styles/page.css), because the one that Astro makes knows nothing of narrow letters.
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Archivo',
      cssVariable: '--typeface',
      fallbacks: ['Stand-in', 'sans-serif'],
      optimizedFallbacks: false,
      options: {
        variants: [
          {
            src: ['@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'],
            weight: '100 900',
            stretch: '62% 125%',
            style: 'normal',
          },
        ],
      },
    },
  ],
  security: {
    // Rule WEB-5: the browser itself refuses anything that does not come from our own address.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' blob: data:",
        "font-src 'self'",
        "connect-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
      ],
      // WebAssembly needs this permission. It does not allow any other generated code.
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] },
    },
  },
  vite: { build: { target: 'es2024', chunkSizeWarningLimit: 900 } },
});
