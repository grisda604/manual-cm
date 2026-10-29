"use client";

import { useEffect, useState } from "react";

/** Current docs-site theme ("dark" | "light"), follows the toggle in the header. */
export function useSiteTheme() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setDark(el.classList.contains("dark"));
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark ? "dark" : "light";
}
