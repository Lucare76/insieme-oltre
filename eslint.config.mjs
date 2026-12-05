import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    // Build alternative (test e2e, anteprime: vedi NEXT_DIST_DIR in next.config.ts): codice generato, non sorgente.
    ".next-*/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Video e file temporanei: non fanno parte del sito.
    "reels/**",
    "supabase/.temp/**",
  ]),
  {
    rules: {
      // Testi in italiano: gli apostrofi nel JSX sono corretti e innocui.
      "react/no-unescaped-entities": "off",
      // Regole React Compiler sulle prestazioni: da correggere gradualmente, non bloccanti.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
]);

export default eslintConfig;
