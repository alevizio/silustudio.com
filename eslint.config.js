import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	ts.configs.recommended,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		// The sheet's Apps Script (tools/sheet-publisher): one plain script whose top-level
		// functions are called by Google, from the sheet's menu and its triggers.
		files: ['tools/sheet-publisher/**/*.js'],
		rules: {
			'@typescript-eslint/no-unused-vars': [
				'error',
				{
					varsIgnorePattern:
						'^(onOpen|setUp|connectGitHub|newPagePassword|handleEdit|publishNow|publishIfChanged|checkDeploy|doPost|doGet)$'
				}
			]
		}
	},
	{
		rules: {
			// Internal links go through pageHref() in src/lib/i18n/href.ts, which calls resolve()
			// for every route. This rule cannot see through that helper, and it also flags the
			// external addresses kept in src/lib/content/site.ts (maps, WhatsApp, mailto).
			'svelte/no-navigation-without-resolve': 'off'
		}
	}
);
