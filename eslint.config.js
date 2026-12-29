import js from "@eslint/js";
import globals from "globals";

// The page's logic. These files may use the language and each other, nothing else.
// tests/repo/architecture.test.mjs fails if a pure file is missing from this list.
export const PURE_PAGE_MODULES = [
  "assets/js/aggregate.js",
  "assets/js/all-states.js",
  "assets/js/by-state.js",
  "assets/js/core.js",
  "assets/js/filtering.js",
  "assets/js/geo.js",
  "assets/js/last-night-text.js",
  "assets/js/local-roads.js",
  "assets/js/neighbors.js",
  "assets/js/outline.js",
  "assets/js/path-width.js",
  "assets/js/places.js",
  "assets/js/road-look.js",
  "assets/js/roads.js",
  "assets/js/route-numbers.js",
  "assets/js/scope-text.js",
  "assets/js/sorting.js",
  "assets/js/state-scope.js",
  "assets/js/state-share.js",
  "assets/js/states.js",
  "assets/js/street-map.js",
  "assets/js/street-names.js",
  "assets/js/validate.js",
];

// Data values come from outside, so markup is never built from strings: use
// document.createElement and textContent instead of these members.
const HTML_SINKS =
  "/^(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|srcdoc)$/";
const HTML_SINK_MESSAGE =
  "Do not build HTML from strings. Create elements and set textContent.";
const NO_HTML_SINKS = [
  { selector: `MemberExpression[computed=false][property.name=${HTML_SINKS}]`, message: HTML_SINK_MESSAGE },
  { selector: `MemberExpression[computed=true][property.value=${HTML_SINKS}]`, message: HTML_SINK_MESSAGE },
];

// Logic that looks at the clock or rolls dice gives different answers for the same
// data. Entry scripts and app.js read the time and pass it in.
const CLOCK_MESSAGE = "Take the time as an argument, so the same input always gives the same result.";
const NO_CLOCK = [
  { selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']", message: CLOCK_MESSAGE },
  { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: CLOCK_MESSAGE },
  { selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']", message: CLOCK_MESSAGE },
];

// Anything added to TornadoCore is logic, so only a listed pure module may add it.
const CORE_WRITE_MESSAGE = "Only the files in PURE_PAGE_MODULES may add to TornadoCore.";
const NO_CORE_WRITES = [
  { selector: "AssignmentExpression[left.property.name='TornadoCore']", message: CORE_WRITE_MESSAGE },
  { selector: "AssignmentExpression[left.object.name='Core']", message: CORE_WRITE_MESSAGE },
  { selector: "AssignmentExpression[left.object.property.name='TornadoCore']", message: CORE_WRITE_MESSAGE },
  { selector: "CallExpression[callee.object.name='Object'][arguments.0.name='Core']", message: CORE_WRITE_MESSAGE },
  { selector: "CallExpression[callee.object.name='Object'][arguments.0.property.name='TornadoCore']", message: CORE_WRITE_MESSAGE },
];

// A later no-restricted-syntax setting replaces an earlier one, so each block below
// that sets the rule repeats NO_HTML_SINKS.
export default [
  {
    // Only code nobody edits by hand: third-party, installed, cached, generated.
    ignores: ["vendor/", "node_modules/", ".cache/", "_site/", "data/tornado-data.js", "assets/data/", "assets/local-roads/"],
  },
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      eqeqeq: "error",
      "no-empty": ["error", { allowEmptyCatch: false }],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",
      "no-restricted-properties": [
        "error",
        { object: "document", property: "write", message: HTML_SINK_MESSAGE },
        { object: "document", property: "writeln", message: HTML_SINK_MESSAGE },
      ],
      "no-restricted-syntax": ["error", ...NO_HTML_SINKS],
    },
  },
  {
    // The page must open from file://, so these are classic scripts, not modules.
    files: ["assets/js/**/*.js"],
    languageOptions: { sourceType: "script" },
  },
  {
    files: ["assets/js/**/*.js"],
    ignores: PURE_PAGE_MODULES,
    languageOptions: { globals: globals.browser },
    rules: { "no-restricted-syntax": ["error", ...NO_HTML_SINKS, ...NO_CORE_WRITES] },
  },
  {
    // With no browser globals declared, using the document, the network or a timer
    // here is a no-undef error. This closes the way around it through globalThis,
    // and keeps the logic from depending on the interface. URL only parses text.
    files: PURE_PAGE_MODULES,
    languageOptions: { globals: { URL: "readonly" } },
    rules: {
      "no-restricted-syntax": [
        "error",
        ...NO_HTML_SINKS,
        ...NO_CLOCK,
        {
          selector: "MemberExpression[object.name='globalThis']:not([computed=false][property.name='TornadoCore'])",
          message: "Pure page modules may only reach TornadoCore through globalThis.",
        },
      ],
    },
  },
  {
    files: ["scripts/**/*.mjs", "tests/**/*.mjs", "eslint.config.js"],
    languageOptions: { sourceType: "module", globals: globals.node },
  },
  {
    // Data rules take their input as arguments, so they can be tested without a
    // disk or a network. files.mjs is the one place that reads and writes files.
    files: ["scripts/lib/**/*.mjs"],
    ignores: ["scripts/lib/files.mjs"],
    rules: {
      "no-restricted-syntax": ["error", ...NO_HTML_SINKS, ...NO_CLOCK],
      "no-restricted-globals": ["error", { name: "fetch", message: "Pass fetch in from the entry script." }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?:\\.\\./|(?:node:)?(?:fs|child_process|https?|http2|net|tls|dgram|dns)(?:/|$))",
              message: "File access belongs in scripts/lib/files.mjs, and libraries do not import entry scripts.",
            },
          ],
        },
      ],
    },
  },
  {
    // Pure functions: the hygiene rules over a path and its bytes, the site rules
    // over a request path.
    files: ["scripts/hygiene/**/*.mjs", "scripts/site/**/*.mjs"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\./)",
              message: "These rules may only import each other. Git, file and network access belong in the entry scripts.",
            },
          ],
        },
      ],
    },
  },
];
