import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [...nextCoreWebVitals, ...nextTypescript, {
  rules: {
    // TypeScript rules
    "@typescript-eslint/no-explicit-any": "off",
    // Kode bersih: variabel/import/parameter tak terpakai dilaporkan sebagai
    // warning (bukan error agar tidak memblokir tooling), penamaan berawalan
    // "_" disengaja untuk parameter/convention yang memang harus ada.
    "@typescript-eslint/no-unused-vars": ["warn", {
      "args": "after-used",
      "caughtErrors": "all",
      "varsIgnorePattern": "^_",
      "argsIgnorePattern": "^_",
      "caughtErrorsIgnorePattern": "^_"
    }],
    "@typescript-eslint/no-non-null-assertion": "off",
    "@typescript-eslint/ban-ts-comment": "off",
    "@typescript-eslint/prefer-as-const": "off",
    "@typescript-eslint/no-unused-disable-directive": "off",
    
    // React rules
    "react-hooks/exhaustive-deps": "off",
    "react-hooks/purity": "off",
    // Aturan era React Compiler (eslint-plugin-react-hooks v6): effect "sinkron
    // nilai turunan / terapkan override eksternal" di worksheet sengaja memakai
    // setState dalam effect — pola lama yang valid, refactor berisiko mengubah
    // perilaku kalkulasi. Konsisten dengan opt-out react-compiler di bawah.
    "react-hooks/set-state-in-effect": "off",
    "react/no-unescaped-entities": "off",
    "react/display-name": "off",
    "react/prop-types": "off",
    "react-compiler/react-compiler": "off",
    
    // Next.js rules
    "@next/next/no-img-element": "off",
    "@next/next/no-html-link-for-pages": "off",
    
    // General JavaScript rules
    "prefer-const": "warn",
    "no-unused-vars": "off",
    "no-console": "off",
    "no-debugger": "off",
    "no-empty": "off",
    "no-irregular-whitespace": "off",
    "no-case-declarations": "off",
    "no-fallthrough": "off",
    "no-mixed-spaces-and-tabs": "off",
    "no-redeclare": "off",
    "no-undef": "off",
    "no-unreachable": "off",
    "no-useless-escape": "off",
  },
}, {
  // Skrip Node CommonJS (helper cetak/diagnosa) — require() sah di luar bundel TS.
  files: ["scripts/**/*.js"],
  rules: {
    "@typescript-eslint/no-require-imports": "off",
  },
}, {
  ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "examples/**", "skills", "public/**"]
}];

export default eslintConfig;
