import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import { builtinModules } from "node:module";
import { defineConfig } from "eslint/config";

const nodeBuiltins = [...builtinModules, ...builtinModules.map((m) => `node:${m}`)];
const ENGINE_FREE = "packages/shared must stay engine-free (ADR-03).";

export default defineConfig(
  { ignores: ["**/dist/**", "**/node_modules/**", "_bmad/**", "_bmad-output/**", ".claude/**", "docs/art/**", "docs/audio/**", "tools/gallery/out/**"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ["apps/client/src/**/*.{ts,tsx}"], languageOptions: { globals: globals.browser } },
  {
    files: ["apps/server/**/*.ts", "tools/**/*.{ts,mjs}", "*.config.{js,ts}", "apps/client/vite.config.ts", "apps/client/vite.feedback.config.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    // ADR-03: the shared simulation is engine-free.
    files: ["packages/shared/**/*.ts"],
    languageOptions: { globals: {} },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: ["phaser", "colyseus", "preact", ...nodeBuiltins].map((name) => ({
            name,
            message: ENGINE_FREE,
          })),
          patterns: [{ group: ["@colyseus/*", "phaser/*", "preact/*", "node:*"], message: ENGINE_FREE }],
        },
      ],
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "navigator",
          "location",
          "localStorage",
          "sessionStorage",
          "requestAnimationFrame",
          "cancelAnimationFrame",
          "performance",
          "fetch",
          "WebSocket",
          // Simulation timers count ticks (architecture › Networking › Time and determinism).
          "setTimeout",
          "setInterval",
          "process",
          "Buffer",
          "require",
          "global",
          "__dirname",
          "__filename",
        ].map((name) => ({ name, message: "No DOM/Node globals in packages/shared (ADR-03)." })),
      ],
      // Determinism (NFR10) — Story 1.2 relies on this rule existing.
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the seeded RNG (no Math.random in shared)." },
        { object: "Date", property: "now", message: "Use tick counters (no Date.now in shared)." },
      ],
    },
  },
  {
    // Story 11.1: V8 and JavaScriptCore must build the same city from a seed, so nothing engines may round differently.
    files: ["packages/shared/src/map/gen/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the city PRNG (no Math.random in shared)." },
        { object: "Date", property: "now", message: "Use tick counters (no Date.now in shared)." },
        ...["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "exp", "log", "log2", "log10", "pow", "hypot", "sqrt", "cbrt"].map((property) => ({
          object: "Math",
          property,
          message: "Integer maths only in map/gen: engines may round this differently (Story 11.1).",
        })),
      ],
      "no-restricted-syntax": ["error", { selector: "BinaryExpression[operator='**']", message: "Integer maths only in map/gen (Story 11.1): multiply instead of **." }],
    },
  },
);
