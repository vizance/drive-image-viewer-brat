import obsidianmd from 'eslint-plugin-obsidianmd';
import { DEFAULT_ACRONYMS } from 'eslint-plugin-obsidianmd/dist/lib/rules/ui/acronyms.js';
import { DEFAULT_BRANDS } from 'eslint-plugin-obsidianmd/dist/lib/rules/ui/brands.js';
import globals from 'globals';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname },
    },
  },
  ...obsidianmd.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: {
      // The rule ships without these product names and would ask for "iphone" and "mac".
      'obsidianmd/ui/sentence-case': ['warn', {
        enforceCamelCaseLower: true,
        brands: [...DEFAULT_BRANDS, 'iPhone', 'iPad', 'Mac', 'Google Account', 'Google Cloud', 'OAuth'],
        acronyms: [...DEFAULT_ACRONYMS, 'QR'],
      }],
      // The directory review lists these on any document. The packaged rule only sees the global one.
      'no-restricted-syntax': ['warn', {
        selector: "CallExpression[callee.property.name=/^createElement(NS)?$/]",
        message: 'Use createEl, createDiv, createSpan or createSvg on the parent element.',
      }],
    },
  },
);
