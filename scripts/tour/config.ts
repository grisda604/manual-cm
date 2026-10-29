export const CONFIG = {
  /** Back office to capture from — demo by default, override with TOUR_BASE_URL */
  baseURL: process.env.TOUR_BASE_URL ?? "https://demo-cosmic.live",
  authFile: ".auth/state.json",
  outDir: "public/tours",
  viewport: { width: 1440, height: 900 },
  /** 2 = retina-sharp images for docs */
  deviceScaleFactor: 2,
  /** Pause after each UI change so animations finish before the shot */
  settleMs: 600,
  /** Block POST/PUT/PATCH/DELETE to these paths so a tour can never change data */
  blockMutations: [/\/api\//],
};
