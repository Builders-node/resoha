<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# UI style — always follow DESIGN.md

`DESIGN.md` in the repo root is the single source of truth for how hogarli.com looks. Read it before adding or changing any UI (public site, catalog, listing and development pages, blog/guides, dashboards, admin) and follow it every time. Key rules:

- No shadows at all — thin `1px var(--line)` borders instead.
- Tables: at most 3 icon actions per row, or 2 icons + a ⋯ menu (`components/RowActions.tsx`); dangerous actions only in the menu, confirmed with `ask()` from `components/Confirm.tsx` (never `window.confirm`).
- Every table has pagination with rows-per-page (`usePaged` from `components/usePaged.tsx`).
- All edits happen in a modal (`components/AdminModal.tsx`), never inline in a list.
- Tabs are Airbnb-style underline tabs in one row (`.crm-tabs` + `.crm-tab`); no pills, segments or wrapping.
- One loader style: skeletons from `components/Skeleton.tsx`; no spinners or bare "Loading…".
- No duplicated headings: a section never repeats the page title.
- Use the tokens from `:root` in `app/globals.css`; do not add new hex colours, font sizes, radii or shadows outside the scale.

When the style changes, update `DESIGN.md` in the same PR. Section 22 lists known inconsistencies — fix them when touching that code and remove the entry.
