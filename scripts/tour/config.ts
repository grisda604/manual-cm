export const CONFIG = {
  /** Back office to capture from — override with TOUR_BASE_URL */
  baseURL: process.env.TOUR_BASE_URL ?? "https://cm-staging.dev",
  /** Page opened by `npm run tour:login` (and captured as the "login" page) */
  loginPath: process.env.TOUR_LOGIN_PATH ?? "/auth/login",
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
