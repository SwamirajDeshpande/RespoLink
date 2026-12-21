import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Data loading on mount (`useEffect(() => { void load() }, [load])`) and resetting UI state on
      // route changes are deliberate here; keep these visible as warnings instead of hard errors.
      'react-hooks/set-state-in-effect': 'warn',
      // Shared modules export small helpers (icons, colours) next to components; only affects HMR.
      'react-refresh/only-export-components': 'warn',
    },
  },
])
