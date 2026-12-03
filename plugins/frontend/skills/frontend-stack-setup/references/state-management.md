# State management options

Do not pick one global store for everything. Classify the state first, then pick the simplest tool per category. Present the options with a recommendation and let the user choose; record the decision in the repo docs.

## State categories

| Category | Examples | Default tool |
| --- | --- | --- |
| **Server state** (remote data, cache) | entries, horses, user profile | TanStack Query (React, Vue, Svelte, Solid), or RTK Query if the app already uses Redux Toolkit, or SWR, or Apollo for GraphQL |
| **URL state** | filters, sort, page, selected tab, search term | Router search params (`nuqs` for typed params in Next.js/React, router query in Vue) |
| **Form state** | inputs, validation, dirty/touched | React Hook Form + Zod, VeeValidate + Zod, or TanStack Form |
| **Local UI state** | open/closed, hover, a controlled input | `useState` / `useReducer` / `ref` |
| **Shared client state** | sidebar, wizard progress, selection across components, preferences | Zustand, Jotai, Context, Pinia |
| **Complex flows** | multi-step wizard, checkout, upload with retries, auth flow | XState (state machines) or a `useReducer` with explicit states |
| **Persisted state** | theme, last used filters, drafts | Zustand `persist`, `localStorage` wrapper with schema validation (never secrets or tokens) |
| **Real-time state** | live scores, notifications | WebSocket or SSE feeding the query cache (`setQueryData`) |

Rule of thumb: most apps need TanStack Query plus URL state plus forms plus a small amount of client state. If you reach for global state for server data, stop and use the query cache.

## Client state options (React)

| Option | Choose when | Trade-offs |
| --- | --- | --- |
| **useState / useReducer + Context** | Few, rarely changing values (theme, current user, locale) | Context re-renders all consumers; split contexts; not for frequently changing data |
| **Zustand** (recommended default) | Small to medium shared client state, simple API, no provider | Less enforced structure; use slices and selectors to avoid broad re-renders |
| **Jotai** | Many independent atoms, derived state, fine-grained updates | Atom sprawl needs naming discipline |
| **Redux Toolkit** | Large teams, strict conventions, time-travel/devtools needs, existing Redux code | More boilerplate; do not use for server state (use RTK Query or TanStack Query) |
| **XState** | Explicit flows with many states and transitions | Learning curve; worth it for wizards, auth, upload flows |
| **Valtio / MobX** | Team prefers mutable proxy or observable models | Different mental model; fewer team conventions |
| **Signals** (Preact, Solid, Angular) | Framework-native fine-grained reactivity | Framework specific |

## Vue options

| Option | Choose when |
| --- | --- |
| **Pinia** (recommended default) | Shared client state; setup stores, typed, one store per domain |
| **Composables + `ref`/`reactive`** | State shared by a few components; simplest |
| **Vue Query (TanStack)** | Server state |
| **XState** | Complex flows |

## Next.js (App Router) notes

- Prefer Server Components for reads and Server Actions for writes; cache and revalidate with tags instead of mirroring server data into client stores.
- Use TanStack Query only for client-side live or interactive data; hydrate from the server when needed.
- Client stores (Zustand) must be created per request or per provider to avoid leaking state between users on the server.
- Keep URL as the source of truth for filters and pagination so pages are shareable and server-renderable.

## Choosing, step by step (ask these)

1. Where does the data come from? Remote API → server-state library, always.
2. Should it survive a refresh or be shareable by link? → URL state.
3. Is it a form? → form library with schema validation.
4. Is it used by one component or a small subtree? → local state or lifting state.
5. Is it shared across distant parts of the UI and not remote? → Zustand/Pinia (or Context if it rarely changes).
6. Does it have many named states and transitions? → state machine.
7. Does the team already use Redux or have strong preferences? → follow it, unless it is being retired.

## Conventions to write into the repo docs

- Query keys from a factory per feature; stable, serializable, hierarchical.
- Server data is never copied into a client store; derive it with selectors from the query cache.
- Stores are small, one per concern; expose selectors and actions, not the raw setter; avoid storing derived data.
- Immutable updates (or Immer); no mutation of query data.
- Optimistic updates only for safe, reversible actions, with rollback on error.
- Loading and error states come from the query, never duplicated in client state.
- Persisted state is versioned and validated on read; no tokens or PII in `localStorage`.
- Devtools enabled in development only (React Query Devtools, Redux/Zustand devtools).

## Anti-patterns to flag

- Server data in Redux or Zustand without a reason, causing stale data and manual invalidation.
- One giant context holding everything.
- Derived values stored and kept in sync by effects.
- `useEffect` used to copy props into state.
- Global state for form fields.
- Missing cancellation and race handling on fast-changing queries.
