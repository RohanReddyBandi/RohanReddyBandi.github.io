# rohanreddybandi.github.io

My personal site. Live at **https://rohanreddybandi.github.io/**.

Vite + React + TypeScript, Tailwind CSS v4, GSAP (ScrollTrigger) and Lenis for scroll.

## Run it locally

Needs Node 22.12 or newer.

```sh
npm install
npm run dev
```

Then open http://localhost:5173.

The first `npm run dev` (or `npm run build`) downloads two fonts, Clash Display and General Sans, from [Fontshare](https://www.fontshare.com) into `public/fonts/`. Their license allows self-hosting them on this site but not redistributing them through a public repo, so they're git-ignored and fetched instead. JetBrains Mono is OFL and is committed.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds to `dist/` |
| `npm run preview` | Serves the built `dist/` locally |
| `npm run lint` | Lints with oxlint |
| `npm run fonts` | Re-fetches the Fontshare fonts (skips files already there) |
| `npm run og` | Re-renders `public/og.png` (the link preview: the name and the duck on its pond) and the PNG favicons. Needs Node 22.18+ |

## Deploy

Every push to `main` builds the site and publishes `dist/` to GitHub Pages through `.github/workflows/deploy.yml`. Watch it under the repo's **Actions** tab.

One-time setup (already done for this repo): **Settings → Pages → Build and deployment → Source: GitHub Actions**.

Still to fill in: see [CHECKLIST.md](CHECKLIST.md).

## Where things live

| Path | What |
| --- | --- |
| `src/content/site.ts` | All copy and links. Anything in `[BRACKETS]` is a placeholder. |
| `src/sections/` | One file per page section |
| `src/hero/Pond.tsx`, `pondScene.ts`, `pondShape.ts`, `pondBank.ts` | The little duck pond beside the name: the scene, the water, and the bank with what grows on it. Hover the duck, then press it or the water to feed it. The treat count under it is everyone's and updates live, kept by a free counter service, [Abacus](https://github.com/JasonLovesDoggo/abacus) (`src/lib/treats.ts`). It hides if that can't be reached, and `npm run dev` uses a separate test count |
| `src/hero/skyScene.ts`, `skyShape.ts` | The sky over the pond: a star for every treat the duck's been fed, as many as fit, and the moon. New treats float up and become stars, and the pointer pushes stars aside |
| `src/lib/burp.ts`, `src/assets/burp.mp3` | The duck's burp. To change it, swap the file |
| `src/components/WalkingDuck.tsx` | Easter egg: on about one visit in four, a duck crosses the bottom of the page, as the Duck Days Santa in December. Click it for breadcrumbs. Add `?duck` to the URL to see it right away |
| `404.html`, `src/not-found.tsx` | The "Page not found." page GitHub Pages serves for missing URLs |
| `src/assets/work/` | Project screenshots: `<name>-1600.webp` and `<name>-800.webp`, 16:10 |
| `public/resume.pdf` | Your resume. Resume links only appear once this file exists. |
| `src/styles/tokens.css` | Colors, type scale, easing |
| `src/lib/motion.ts` | Lenis + GSAP wiring, reduced-motion check |
| `public/` | Files served as-is (`favicon.svg`, `fonts/`, and later `resume.pdf`, `og.png`) |

## Font licenses

- Clash Display, General Sans: ITF Free Font License v2.0 (ships inside each Fontshare download)
- JetBrains Mono: SIL Open Font License 1.1, see `public/fonts/JetBrainsMono-OFL.txt`
- The name uses the visitor's own system font: San Francisco on Apple devices, which Apple doesn't license as a web font, and General Sans elsewhere
