# LoanGuard landing hero

Single-page hero section: React Three Fiber (Three.js) scene plus Framer Motion copy animation.

```bash
cd landing
npm install
npm run dev      # http://localhost:5173
npm run build    # output in dist/
```

- `src/components/Hero.jsx`: headline, description, CTAs, nav (Framer Motion).
- `src/components/HeroScene.jsx`: holographic sphere, network nodes, orbital rings, data streams, floating UPI/bank/GST/currency badges, bloom, mouse parallax.
- `src/components/textures.js`: icon badges drawn on canvas (no image assets).
- `index.html` + `src/tree/`: the main page (opens at `/`). A neural tree that grows on load, with copper and gold filaments, travelling energy pulses, real 3D gold coins and floating transaction symbols. Interactive: the cursor bends and lights the branches, clicks send shockwaves, drag rotates, coins and symbols dodge the cursor, cards tilt in 3D and buttons are magnetic.
- `sphere.html` + `src/components/`: the earlier blue holographic-sphere hero (open at `/sphere.html`).

Performance: scene is lazy-loaded, device pixel ratio capped at 1.75, fewer particles under 768px, and `prefers-reduced-motion` slows motion and disables parallax. If WebGL is unavailable the page still shows the copy.
- `app.html` + `src/app/`: the LoanGuard console (sign in, request access for a company, borrowers and adding borrowers, data, transactions, analysis, report, evidence, decide, team, NBFC approvals, responsibilities). It talks to the backend in `../supabase` (an Edge Function on Supabase, or the same code on your computer with `cd ../supabase/dev && node server.mjs`). `npm run dev` forwards `/api` to `localhost:8787`. Open `http://localhost:5173/app.html`. After `npm run build` the dev backend serves the site itself at `http://localhost:8787/app.html`. For a hosted site, build with `VITE_API_URL=https://YOUR_REF.supabase.co/functions/v1` (see `../supabase/README.md`).
- Theme: the whole site uses the light finance theme in `src/theme/light.css` and the 3D scene in `src/scene/FinanceScene.jsx` (gold coins, rising bar chart, shield, orbit rings, floating bubbles; reacts to the pointer, scrolling and clicks). The older dark forest scene (`src/tree/TreeScene.jsx`) is no longer used.
