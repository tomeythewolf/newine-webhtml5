# newine-web

Faithful clone of the current Newine website.

The original site at `www.newine.com.ar` is a WordPress/Divi site. This repo
uses a TypeScript, React, and Next.js app running on Vinext to proxy the live
site, rewrite internal Newine links to the clone host, and preserve the source
site's pages, media, PDFs, language routes, and blog archive without rebuilding
the WordPress backend.

## Requirements

- Node.js `>=22.13.0`

## Commands

```bash
npm install
npm run dev
npm run build
```

## Main Files

- `app/[[...path]]/route.ts`: catch-all proxy and URL rewriter.
- `app/layout.tsx`: site metadata and shell.
- `.openai/hosting.json`: Sites project metadata.
