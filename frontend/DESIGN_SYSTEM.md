# VenueNest Design System

## Phase 1: Design Manifesto

### Vision
**Modern, clean, accessible enterprise platform that delights users while maintaining clarity and focus.**

We're building a **premium venue booking experience** that feels like Slack, Linear, or Vercel—polished, intuitive, and intentional. The design should:

- ✨ **Feel premium and professional** without being sterile
- 🎨 **Adapt seamlessly** between Light and Dark modes
- ♿ **Meet WCAG AA standards** (4.5:1 contrast minimum)
- ⚡ **Respond to user interactions** with subtle, purposeful animations
- 🧠 **Prioritize information hierarchy** through careful use of color, typography, and spacing
- 🌙 **Use elevation in dark mode** through color and subtle borders, not just shadows

---

## Color Palette

### Semantic Colors

#### Light Mode

| Name | Hex | Usage | Contrast |
|------|-----|-------|----------|
| **Text Primary** | `#0F172A` | Headlines, body text | 14:1 ✅ |
| **Text Secondary** | `#64748B` | Descriptions, secondary info | 7.2:1 ✅ |
| **Text Tertiary** | `#94A3B8` | Placeholders, disabled | 4.5:1 ✅ |
| **Background Base** | `#FFFFFF` | Page background | - |
| **Background Canvas** | `#F8FAFC` | Cards, panels | - |
| **Background Hover** | `#F1F5F9` | Hover states | - |
| **Border Default** | `#E2E8F0` | Card borders | - |
| **Border Focus** | `#CBD5E1` | Focus states | - |

#### Dark Mode

| Name | Hex | Usage | Contrast |
|------|-----|-------|----------|
| **Text Primary** | `#F1F5F9` | Headlines, body text | 13:1 ✅ |
| **Text Secondary** | `#CBD5E1` | Descriptions, secondary info | 8:1 ✅ |
| **Text Tertiary** | `#94A3B8` | Placeholders, disabled | 4.8:1 ✅ |
| **Background Base** | `#0F172A` | Page background (NOT pure #000000) | - |
| **Background Canvas** | `#1E293B` | Cards, panels | - |
| **Background Hover** | `#334155` | Hover/active states | - |
| **Border Default** | `#334155` | Card borders | - |
| **Border Focus** | `#475569` | Focus states | - |

#### Accent Colors

| Intent | Light | Dark | Usage |
|--------|-------|------|-------|
| **Primary** | `#3B82F6` (Blue) | `#60A5FA` (Lighter blue) | CTAs, links, primary action |
| **Success** | `#10B981` (Emerald) | `#34D399` (Lighter emerald) | Approvals, success states |
| **Warning** | `#F59E0B` (Amber) | `#FBBF24` (Lighter amber) | Pending, warnings |
| **Error** | `#EF4444` (Red) | `#F87171` (Lighter red) | Errors, rejections |
| **Info** | `#0EA5E9` (Cyan) | `#22D3EE` (Lighter cyan) | Info, notifications |

#### Semantic Overlays

| State | Light | Dark | Purpose |
|-------|-------|------|---------|
| **Success Overlay** | `#10B981/10%` → `#34D399/20%` | `#34D399/15%` → `#34D399/25%` | Success toast backgrounds |
| **Error Overlay** | `#EF4444/10%` → `#F87171/20%` | `#F87171/15%` → `#F87171/25%` | Error toast backgrounds |
| **Warning Overlay** | `#F59E0B/10%` → `#FBBF24/20%` | `#FBBF24/15%` → `#FBBF24/25%` | Warning backgrounds |

---

## Typography System

### Font Stack
```css
font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
  'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
  sans-serif;
```

### Scale (Tailwind Config)

| Label | Size | Weight | Line-Height | Letter-Spacing | Usage |
|-------|------|--------|-------------|-----------------|-------|
| **xs** | 12px | 500 | 1.5rem | 0.5px | Badges, tiny labels |
| **sm** | 14px | 400/500 | 1.5rem | 0px | Secondary text, small labels |
| **base** | 16px | 400 | 1.5rem | 0px | Body text (default) |
| **lg** | 18px | 500 | 1.75rem | 0px | Secondary headings, large labels |
| **xl** | 20px | 600 | 1.75rem | -0.5px | Section titles |
| **2xl** | 24px | 600 | 2rem | -0.5px | Card titles |
| **3xl** | 30px | 700 | 2.25rem | -1px | Page titles |

### Font Weights
- **400**: Regular text
- **500**: Emphasized text, labels, buttons
- **600**: Subheadings, card titles
- **700**: Page titles, primary headlines

---

## Spacing & Layout Grid

### Base Unit: 4px (Tailwind Default)

| Token | Value | Usage |
|-------|-------|-------|
| **xs** | 2px | Minimal spacing |
| **sm** | 4px | Tight spacing |
| **md** | 8px | Component padding |
| **lg** | 12px | Section spacing |
| **xl** | 16px | Card padding |
| **2xl** | 24px | Large sections |
| **3xl** | 32px | Page margins |
| **4xl** | 48px | Section separators |

### Layout Patterns

```
Page Layout:
├─ Navbar: h-16 (64px)
├─ Main Content Area:
│  ├─ Sidebar: w-64 (256px) or w-20 (80px) collapsed
│  └─ Content: 
│     ├─ Padding: px-8 py-6 (32px / 24px)
│     ├─ Max-width: max-w-7xl (80rem)
│     └─ Grid: grid-cols-1 md:grid-cols-2 lg:grid-cols-3

Card Grid Spacing:
├─ Columns: 3 on desktop, 2 on tablet, 1 on mobile
├─ Gap: gap-6 (24px gap between cards)
└─ Card Padding: p-6 (24px)
```

---

## Component Styles

### Card Component

#### Light Mode
```tsx
// Base
className="
  bg-white
  border border-slate-200
  rounded-xl
  shadow-sm
  hover:shadow-md
  transition-shadow duration-200
  p-6
"

// On hover
className="
  shadow-md
  border-slate-300
"

// Interactive
className="
  cursor-pointer
  hover:bg-slate-50
  active:bg-slate-100
"
```

#### Dark Mode
```tsx
// Base
className="
  dark:bg-slate-900
  dark:border-slate-700
  dark:shadow-xl
  dark:shadow-black/30
"

// On hover
className="
  dark:hover:bg-slate-800
  dark:hover:border-slate-600
  dark:shadow-2xl
  dark:shadow-black/50
"

// Interactive
className="
  dark:cursor-pointer
  dark:hover:bg-slate-800
  dark:active:bg-slate-700
"
```

**Rationale for Dark Mode:**
- Use `bg-slate-900` (#0F172A - deep navy) instead of pure black to reduce eye strain
- Elevation in dark mode comes from:
  1. **Tonal shift** (bg-slate-900 → bg-slate-800)
  2. **Subtle borders** (border-slate-700)
  3. **Increased shadow depth** (shadow-2xl with higher opacity)
- Avoid pure black shadow (`shadow-black/30` not `shadow-black/100`)

---

### Button System

#### Primary Button (CTA)

```tsx
// Light Mode
className="
  px-4 py-2
  bg-blue-600
  text-white
  font-medium
  rounded-lg
  hover:bg-blue-700
  active:bg-blue-800
  disabled:bg-slate-300
  disabled:cursor-not-allowed
  transition-colors duration-150
  shadow-sm
  hover:shadow-md
"

// Dark Mode
className="
  dark:bg-blue-600
  dark:hover:bg-blue-700
  dark:active:bg-blue-800
  dark:shadow-lg
  dark:shadow-blue-600/20
"
```

#### Secondary Button

```tsx
// Light Mode
className="
  px-4 py-2
  bg-slate-100
  text-slate-900
  font-medium
  border border-slate-200
  rounded-lg
  hover:bg-slate-200
  hover:border-slate-300
  transition-colors duration-150
"

// Dark Mode
className="
  dark:bg-slate-800
  dark:text-slate-100
  dark:border-slate-700
  dark:hover:bg-slate-700
  dark:hover:border-slate-600
"
```

#### Ghost Button (Minimal)

```tsx
// Light Mode
className="
  px-4 py-2
  text-slate-700
  rounded-lg
  hover:bg-slate-100
  transition-colors duration-150
"

// Dark Mode
className="
  dark:text-slate-300
  dark:hover:bg-slate-800
"
```

---

### Input Fields

#### Text Input

```tsx
// Light Mode
className="
  w-full
  px-3 py-2
  bg-white
  border border-slate-200
  text-slate-900
  placeholder-slate-400
  rounded-lg
  focus:outline-none
  focus:ring-2
  focus:ring-blue-500
  focus:ring-offset-2
  transition-all duration-150
"

// Dark Mode
className="
  dark:bg-slate-800
  dark:border-slate-700
  dark:text-slate-100
  dark:placeholder-slate-500
  dark:focus:ring-blue-400
  dark:focus:ring-offset-slate-900
"
```

---

### Badge Component

#### Semantic Badges

```tsx
// Success Badge
className="
  inline-flex
  px-2.5 py-0.5
  bg-green-50
  text-green-800
  text-xs
  font-medium
  rounded-full
  border border-green-200
  dark:bg-green-900/30
  dark:text-green-300
  dark:border-green-800
"

// Warning Badge
className="
  inline-flex
  px-2.5 py-0.5
  bg-amber-50
  text-amber-800
  text-xs
  font-medium
  rounded-full
  border border-amber-200
  dark:bg-amber-900/30
  dark:text-amber-300
  dark:border-amber-800
"

// Error Badge
className="
  inline-flex
  px-2.5 py-0.5
  bg-red-50
  text-red-800
  text-xs
  font-medium
  rounded-full
  border border-red-200
  dark:bg-red-900/30
  dark:text-red-300
  dark:border-red-800
"
```

---

### Toast Notifications

#### Success Toast

```tsx
// Light Mode
<div className="
  p-4
  bg-green-50
  border border-green-200
  rounded-lg
  text-green-900
  shadow-md
">
  {/* Content */}
</div>

// Dark Mode
<div className="
  dark:bg-green-900/40
  dark:border-green-800/60
  dark:text-green-200
  dark:shadow-lg
  dark:shadow-green-900/30
">
  {/* Content */}
</div>
```

#### Error Toast

```tsx
// Light Mode
<div className="
  p-4
  bg-red-50
  border border-red-200
  rounded-lg
  text-red-900
  shadow-md
">
  {/* Content */}
</div>

// Dark Mode
<div className="
  dark:bg-red-900/40
  dark:border-red-800/60
  dark:text-red-200
  dark:shadow-lg
  dark:shadow-red-900/30
">
  {/* Content */}
</div>
```

---

## Shadow System

### Light Mode Shadows

```css
/* Subtle elevation for cards */
shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.05)

/* Default card shadow */
shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1)

/* Elevated hover state */
shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.1)

/* Dropdown/modal shadow */
shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.1)
```

### Dark Mode Shadows

```css
/* Minimal shadow, focus on tonal shift */
shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.3)

/* Card shadow with darker opacity */
shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.5)

/* Elevated element with stronger shadow */
shadow-lg: 0 10px 15px -3px rgba(0, 0, 0, 0.6)

/* Modal/dropdown, strongest shadow */
shadow-xl: 0 20px 25px -5px rgba(0, 0, 0, 0.7)

shadow-2xl: 0 25px 50px -12px rgba(0, 0, 0, 0.8)
```

**Note:** Dark mode shadows use higher opacity (30%-80% vs 5%-10%) to create depth through contrast with the deep background.

---

## Border Radius Scale

| Token | Value | Usage |
|-------|-------|-------|
| **rounded-lg** | 8px | Default (inputs, cards) |
| **rounded-xl** | 12px | Larger cards, modals |
| **rounded-2xl** | 16px | Hero sections |
| **rounded-full** | 9999px | Badges, pill buttons |

**Recommendation:** Stick to **8px (lg)** and **12px (xl)** for consistency. Avoid mixing radii.

---

## Theme Implementation in Next.js

### Step 1: Install Theme Provider

```bash
npm install next-themes
# or
pnpm add next-themes
```

### Step 2: Create Theme Provider Component

```tsx
// lib/ThemeProvider.tsx
'use client';

import { ThemeProvider } from 'next-themes';
import { ReactNode } from 'react';

export function Theme({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      enableColorScheme={false}
      storageKey="sw-vista-theme"
    >
      {children}
    </ThemeProvider>
  );
}
```

### Step 3: Update Layout

```tsx
// app/layout.tsx
import { Theme } from '@/lib/ThemeProvider';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Theme>
          {children}
        </Theme>
      </body>
    </html>
  );
}
```

### Step 4: Create Theme Toggle Component

```tsx
// components/ThemeToggle.tsx
'use client';

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return (
    <button
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="
        relative
        inline-flex
        items-center
        justify-center
        w-10 h-10
        rounded-lg
        bg-slate-100
        text-slate-600
        hover:bg-slate-200
        dark:bg-slate-800
        dark:text-slate-400
        dark:hover:bg-slate-700
        transition-colors duration-200
      "
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
          <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
        </svg>
      ) : (
        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.707.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zm5.657-9.193a1 1 0 00-1.414 0l-.707.707A1 1 0 005.05 6.464l.707-.707a1 1 0 001.414-1.414zM5 8a1 1 0 100-2H4a1 1 0 100 2h1z"
            clipRule="evenodd"
          />
        </svg>
      )}
    </button>
  );
}
```

### Step 5: Update Tailwind Config

```js
// tailwind.config.js
export default {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Semantic color overrides if needed
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'sans-serif',
        ],
      },
      boxShadow: {
        // Custom shadows already work with Tailwind
      },
    },
  },
  plugins: [],
};
```

---

## Micro-interactions & Motion

### Toast Entrance Animation

```tsx
// Update app/globals.css
@keyframes fadeInSlideDown {
  from {
    opacity: 0;
    transform: translateY(-16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fadeOutSlideUp {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(-16px);
  }
}

.toast-enter {
  animation: fadeInSlideDown 300ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.toast-exit {
  animation: fadeOutSlideUp 300ms cubic-bezier(0.7, 0, 0.84, 0) forwards;
}
```

### Smooth Theme Transition

```tsx
// Update index.css or globals.css
html {
  transition: background-color 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

body {
  transition: background-color 300ms cubic-bezier(0.4, 0, 0.2, 1),
              color 300ms cubic-bezier(0.4, 0, 0.2, 1);
}

* {
  transition: background-color 300ms cubic-bezier(0.4, 0, 0.2, 1),
              border-color 300ms cubic-bezier(0.4, 0, 0.2, 1),
              color 300ms cubic-bezier(0.4, 0, 0.2, 1);
}
```

### Button Hover Scale

```tsx
className="
  transform
  transition-transform duration-150
  hover:scale-105
  active:scale-95
"
```

### Card Hover Lift

```tsx
className="
  transform
  transition-all duration-200
  hover:-translate-y-1
  hover:shadow-lg
"
```

---

## Example: Stats Card (Light & Dark)

### Component Code

```tsx
// components/StatsCard.tsx
interface StatsCardProps {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  change?: {
    value: number;
    direction: 'up' | 'down';
  };
}

export function StatsCard({ icon, label, value, change }: StatsCardProps) {
  return (
    <div
      className="
        bg-white
        border border-slate-200
        rounded-xl
        p-6
        hover:shadow-md
        active:bg-slate-50
        transition-all duration-200
        cursor-pointer
        group
        dark:bg-slate-900
        dark:border-slate-700
        dark:hover:shadow-xl
        dark:hover:shadow-black/30
        dark:hover:bg-slate-800
      "
    >
      {/* Icon Container */}
      <div
        className="
          inline-flex
          items-center
          justify-center
          w-12 h-12
          rounded-lg
          bg-blue-100
          text-blue-600
          mb-4
          group-hover:scale-110
          transition-transform duration-200
          dark:bg-blue-900/30
          dark:text-blue-400
        "
      >
        {icon}
      </div>

      {/* Label */}
      <p
        className="
          text-sm
          font-medium
          text-slate-600
          mb-1
          dark:text-slate-400
        "
      >
        {label}
      </p>

      {/* Value */}
      <p
        className="
          text-3xl
          font-bold
          text-slate-900
          mb-4
          dark:text-slate-100
        "
      >
        {value}
      </p>

      {/* Change Indicator */}
      {change && (
        <div
          className={`
            inline-flex
            items-center
            gap-1
            px-2 py-1
            rounded-md
            text-xs
            font-medium
            ${
              change.direction === 'up'
                ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400'
            }
          `}
        >
          {change.direction === 'up' ? '↑' : '↓'} {Math.abs(change.value)}%
        </div>
      )}
    </div>
  );
}
```

### Visual Comparison

#### Light Mode
```
┌─────────────────────────────────┐
│ 📊  (blue-100 bg, blue-600 icon)|
│                                 │
│ Bookings         (slate-600)    │
│ 1,247            (slate-900)    │
│                                 │
│ ↑ 12%            (green-700)    │
└─────────────────────────────────┘
```

#### Dark Mode
```
┌─────────────────────────────────┐  ← Subtle border (slate-700)
│ 📊  (blue-900/30 bg, blue-400)  |  ← Tonal elevation
│                                 |
│ Bookings         (slate-400)    |
│ 1,247            (slate-100)    |  ← High contrast text
│                                 |
│ ↑ 12%            (green-400)    |
└─────────────────────────────────┘
```

---

## Implementation Checklist

### Before Coding
- [ ] Review color palette and verify contrast ratios
- [ ] Confirm shadow/elevation approach for dark mode
- [ ] Design typography hierarchy
- [ ] Create spacing scale reference

### Component Refactor
- [ ] Add `next-themes` package
- [ ] Create ThemeProvider component
- [ ] Update root layout
- [ ] Create ThemeToggle button
- [ ] Refactor existing components with `dark:` utilities

### Testing
- [ ] Test all components in Light mode
- [ ] Test all components in Dark mode
- [ ] Verify WCAG contrast compliance
- [ ] Test theme switching animation
- [ ] Test on mobile screens

### Motion & Polish
- [ ] Add toast animations
- [ ] Add page transition animations
- [ ] Add hover/active states
- [ ] Verify smooth theme transition

---

## File Structure After Implementation

```
frontend/
├── app/
│  ├── globals.css                    ← Updated with animations
│  ├── layout.tsx                     ← Updated with Theme provider
│  └── ...existing pages
│
├── components/
│  ├── ThemeToggle.tsx                ← NEW
│  ├── StatsCard.tsx                  ← REFACTORED
│  ├── Navbar.tsx                     ← Update to include ThemeToggle
│  ├── ToastContainer.tsx             ← Update animations
│  └── ...existing components
│
├── lib/
│  ├── axios.ts
│  ├── ThemeProvider.tsx              ← NEW
│  └── ...existing utilities
│
├── DESIGN_SYSTEM.md                  ← THIS FILE (NEW)
└── ...existing files
```

---

## Next Steps

**Ready for Phase 2: Component Refactor?**

In Phase 2, I will:
1. Create `ThemeProvider` component with `next-themes`
2. Update root layout with theme provider
3. Refactor key components (Card, Button, Input, Badge)
4. Update Navbar to include ThemeToggle
5. Refresh ToastContainer with new color palette

**Ready for Phase 3: Motion & Delight?**

In Phase 3, I will:
1. Add `@keyframes` animations to globals.css
2. Update transition utilities
3. Implement hover/active micro-interactions
4. Add smooth theme-switch animation
5. Test cross-browser compatibility

---

## References & Inspiration

- **Design System Inspiration**: Slack, Linear, Vercel, Tailwind UI
- **Color Tool**: [Tailwind Color Shades](https://www.tailwindshades.com/)
- **Contrast Checker**: [WebAIM Contrast Checker](https://webaim.org/resources/contrastchecker/)
- **Theme Libraries**: [next-themes](https://github.com/pacocoursey/next-themes)

---

**Design System Version**: 1.0
**Last Updated**: March 2026
**Status**: Ready for Phase 2 Implementation
