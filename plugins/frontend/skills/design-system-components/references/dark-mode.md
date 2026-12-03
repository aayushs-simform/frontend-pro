# Dark mode (only when the design system has a dark theme)

The design system's generated theme and the bridge both switch on `data-theme="dark"` on `<html>` (not shadcn's default `.dark` class). The bridge already redefines the `dark:` variant that way.

## React (Vite) and Next.js: next-themes

`next-themes` is already installed by the shadcn Sonner component; it works in Vite too.

```tsx
// src/components/theme-provider.tsx
'use client';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ComponentProps } from 'react';

export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange {...props} />;
}
```

Wrap the app (`main.tsx`, or `app/layout.tsx` through a client wrapper, with `suppressHydrationWarning` on `<html>`). A toggle:

```tsx
'use client';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';

export function ModeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="outline" size="icon" aria-label="Toggle dark mode" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
      {resolvedTheme === 'dark' ? 'Light' : 'Dark'}
    </Button>
  );
}
```

(Use a Sun and Moon icon from `lucide-react` instead of the text if the design calls for icons; keep the `aria-label`.) Sonner reads the theme from `next-themes`, so toasts follow it.

## Vue: a small composable (no extra dependency)

```ts
// src/composables/use-theme.ts
import { ref, watchEffect } from 'vue';

type Theme = 'light' | 'dark';
const read = (): Theme => {
  try {
    const s = localStorage.getItem('theme');
    if (s === 'light' || s === 'dark') return s;
  } catch { /* storage unavailable */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};
const theme = ref<Theme>(read());
watchEffect(() => {
  document.documentElement.dataset.theme = theme.value;
  try { localStorage.setItem('theme', theme.value); } catch { /* storage unavailable */ }
});

export const useTheme = () => ({ theme, toggle: () => (theme.value = theme.value === 'dark' ? 'light' : 'dark') });
```

A toggle button uses `useTheme().toggle()` with `Button` from `@/components/ui/button` and an `aria-label`. If the project uses `vue-sonner`, pass `:theme="theme"` to its `Toaster`.

## No flash of the wrong theme

For Vite apps without next-themes' own script, put this in `index.html` before the app script:

```html
<script>
  try {
    var t = localStorage.getItem('theme');
    if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
  } catch (e) {}
</script>
```

next-themes stores its choice under the key `theme` by default, so the same snippet works with it.
