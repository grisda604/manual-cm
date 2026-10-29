/**
 * Tour definition format.
 * A tour runs against the REAL back office UI (1:1). Each step:
 *   1) waits for its target element
 *   2) highlights it with driver.js + popover
 *   3) takes a screenshot  -> public/tours/<tourId>/<theme>/<nn>.png
 *   4) removes the highlight and runs `then` (click / fill / ...) to move the UI to the next state
 */

/** How to find the element. Prefer role/text (survives class-name changes). */
export type Target =
  | { role: "button" | "link" | "tab" | "textbox" | "combobox" | "dialog" | "heading" | "table" | "row" | "radio" | "radiogroup" | "switch"; name?: string; exact?: boolean; within?: Scope }
  | { text: string; exact?: boolean; within?: Scope }
  | { label: string; within?: Scope } // form field by its <label>
  | { placeholder: string; within?: Scope }
  | { css: string; within?: Scope }
  | { page: true }; // no element: popover centred on screen

export type Scope = "dialog" | "main" | "sidebar" | "header";

export type Then =
  | { click: true }
  | { fill: string } // types into the target (never real customer data)
  | { press: string } // e.g. "Escape"
  | { hover: true }
  | { goto: string } // path, e.g. "/deposits"
  | { wait: number }; // ms

export type Step = {
  target: Target;
  title: string;
  description?: string;
  side?: "top" | "right" | "bottom" | "left" | "over";
  align?: "start" | "center" | "end";
  /** Action executed AFTER the screenshot, to reach the next step's state */
  then?: Then | Then[];
  /**
   * Extra guidance shown only in the docs (not in the screenshot popover): what the field accepts, limits, formats,
   * what to check before moving on. One line per tip. Only write what was observed on the real form
   * (see `npm run forms:probe`) or is printed on the screen — never guess validation rules.
   */
  tips?: string[];
  /** Skip the screenshot (use for pure setup steps) */
  noShot?: boolean;
};

export type Tour = {
  id: string; // folder name under public/tours
  title: string;
  /** Docs page this tour belongs to (informational) */
  docs?: string;
  start: string; // path to open first
  steps: Step[];
};
