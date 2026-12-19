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
- `index.html` + `src/tree/`: the main page (opens at `/`), a neural tree of copper and gold filaments with travelling energy pulses, floating transaction symbols and LoanGuard sections.
- `sphere.html` + `src/components/`: the earlier blue holographic-sphere hero (open at `/sphere.html`).

Performance: scene is lazy-loaded, device pixel ratio capped at 1.75, fewer particles under 768px, and `prefers-reduced-motion` slows motion and disables parallax. If WebGL is unavailable the page still shows the copy.
