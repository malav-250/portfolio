import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

// ESLint 9 flat config. The project already declared `eslint` and
// `eslint-config-next` as devDependencies and shipped a `lint` script, but no
// config file existed — so `npm run lint` had nothing to apply. This wires the
// declared packages up; it adds no dependency and introduces no new rules
// beyond what eslint-config-next already defines.
const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  {
    ignores: [".next/**", "node_modules/**", "out/**", "next-env.d.ts"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default config;
