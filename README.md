# Atelier — Browser-Based Visual Design & Prototyping Studio

Atelier is an original, local-first browser-based visual design, design-system, and interactive prototyping studio engineered with React, TypeScript, Vite, Zustand, Zod, and IndexedDB.

---

## 1. What Atelier Is

Atelier provides a complete two-surface creative platform in the browser:

1. **Workspace Dashboard**: Create, search, sort, star, organize into folders, duplicate, trash, restore, import, and manage visual design projects stored locally in IndexedDB.
2. **Design & Prototyping Editor**: An interactive SVG-backed vector design canvas with frames, shapes, pen paths, direct on-canvas text editing, hierarchical layers, reusable components with live-synced instances, global design tokens, interactive prototype wiring + preview player, and spatial comments.

---

## 2. Key Capabilities

### Implemented & Fully Functional (Local-First)

| Capability | Status | Details |
| :--- | :--- | :--- |
| **Workspace & Project Management** | Functional | Create, rename, duplicate, star, folder-organize, search, sort, trash, restore, permanent delete, and live SVG thumbnails. |
| **Canvas Engine** | Functional | Pan (Hand tool, `Space+Drag`, wheel), Zoom (`Ctrl/Cmd+Wheel`, Fit, 100%, Selection), marquee selection, multi-selection, rotated hit-testing, smart alignment guides, grid snapping, rulers. |
| **Design Tools** | Functional | Select (`V`), Frame (`F` + presets), Rectangle (`R`), Ellipse (`O`), Line (`L`), Arrow (`A`), Polygon, Star, Pen path (`P`), Text (`T`), Hand (`H`), Comment (`C`). |
| **Direct Text Editing** | Functional | Double-click on-canvas text editing, font family, size, weight, line height, letter spacing, alignment, decoration. |
| **Layers & Pages** | Functional | Multi-page documents, hierarchical tree synced with render order, visibility, lock, inline rename, drag-and-drop reparenting with cycle protection. |
| **Styling & Effects** | Functional | Multiple fills (solid, linear & radial gradients), strokes (width, color, dash patterns), drop shadow, layer blur, corner radius, opacity. |
| **Image Management** | Functional | Drag-and-drop & file picker upload (PNG, JPEG, WebP, SVG) with magic-byte verification, DOM-based SVG sanitization, and IndexedDB binary asset storage. |
| **Components** | Functional | Promote selections to reusable components, insert linked instances, edit main component to sync all instances (preserving overrides), detach instances. |
| **Design Systems** | Functional | Color, typography, radius, spacing, and shadow tokens. Binding a token updates all linked nodes globally when edited. |
| **Prototyping** | Functional | Visual Prototype mode with connection noodles, starting frame selector, transitions (Instant, Dissolve, Slide Left/Right), overlays, and interactive Preview Player. |
| **Comments** | Functional | Spatial canvas comment pins, threaded replies, resolve/reopen, delete (stored locally in the document). |
| **Undo / Redo** | Functional | Transaction-grouped history stack (continuous drags/resizes record as a single step). |
| **Local Persistence & Autosave** | Functional | IndexedDB persistence (`idb`) with debounced autosave, manual save (`Ctrl/Cmd+S`), URL hash recovery, and explicit save status indicators. |
| **Export & Import** | Functional | Vector SVG export, 1x/2x/3x PNG export, PDF 1.4 export, and portable `.atelier.json` export/import with embedded assets & Zod validation. |

### Optional Cloud Integration Points (Requires External Credentials)

| Capability | Status | Integration Point |
| :--- | :--- | :--- |
| **Authentication** | Integration Point | `src/services/auth/authService.ts` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Runs in Local Workspace mode when unconfigured. |
| **Cloud Sync** | Integration Point | `src/services/storage/storageInterface.ts` defines `ProjectRepository` and `AssetRepository` for remote adapters. |
| **Real-Time Collaboration** | Integration Point | `src/services/collaboration/collaborationService.ts` (`VITE_COLLAB_WS_URL`) designed for Yjs WebSocket synchronization. Never simulates fake cursors. |

---

## 3. Technology Stack & Rendering Decision

- **Frontend**: React 19, TypeScript (strict mode), Vite, Tailwind CSS v4
- **Rendering Engine**: **Custom SVG Scene Graph + HTML Editing Overlays**. SVG gives lossless vector rendering at arbitrary zoom levels, native hit-testing and clipping, crisp typography, and direct 1:1 vector export without duplicating geometry code across a separate raster engine. Memoized `NodeRenderer` components ensure individual node updates avoid full-tree churn, while pointer drag/resize/rotate state is separated cleanly from committed history transactions.
- **State Management**: Zustand (`appStore` for workspace/settings, `editorStore` for active document/viewport/history)
- **Validation**: Zod (`portablePackageSchema` & `atelierDocumentSchema`) + binary magic-byte inspection + DOM SVG sanitizer
- **Persistence**: IndexedDB via `idb`
- **Testing**: Vitest, React Testing Library, `jsdom`, `fake-indexeddb`

---

## 4. System Requirements

- **Node.js**: v20.0.0 or higher (LTS recommended)
- **npm**: v10.0.0 or higher
- **Browser**: Modern Chromium, Firefox, or Safari with IndexedDB enabled

---

## 5. Installation

```bash
git clone <your-repository-url>
cd atelier-design-studio
npm install
```

---

## 6. Local Development

Start the development server on port 3000:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 7. Running in VS Code

1. Open the project folder in VS Code (`code .`).
2. Recommended extensions: **ESLint**, **Tailwind CSS IntelliSense**, **TypeScript Vue/React**.
3. Open the integrated terminal (`Ctrl+\`` / `Cmd+\``) and run:
   ```bash
   npm install
   npm run dev
   ```
4. To run type-checking and tests inside VS Code:
   ```bash
   npm run lint
   npm run test:run
   ```

---

## 8. Environment Variables

Copy `.env.example` to `.env` if you wish to configure optional cloud services:

```bash
cp .env.example .env
```

- **Public Client Variables (`VITE_*`)**:
  - `VITE_SUPABASE_URL` — Optional Supabase project URL
  - `VITE_SUPABASE_ANON_KEY` — Optional Supabase public anonymous key (requires PostgreSQL Row Level Security policies)
  - `VITE_COLLAB_WS_URL` — Optional WebSocket URL (e.g., `wss://collab.example.com`) for a Yjs synchronization server
- **Security Rule**: Never put service-role keys, database passwords, or private secrets into any `VITE_` variable.

---

## 9. How Local Persistence Works

- Projects are stored in the `projects` object store inside IndexedDB (`atelier_design_studio_db`).
- Uploaded binary images (PNG, JPEG, WebP, sanitized SVG) are stored in a dedicated `assets` object store keyed by `assetId` so large binaries never bloat the JSON scene graph.
- User preferences (theme, grid, rulers, snapping, autosave) are persisted in the `settings` store.
- Debounced autosave persists changes automatically after edits settle, and `Ctrl/Cmd+S` triggers an immediate save.

---

## 10. Configuring Authentication (Optional)

1. Create a Supabase project and enable Email/Password or OAuth providers.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (or Vercel/Netlify dashboard).
3. Wire your Supabase client inside `src/services/auth/authService.ts` implementing the `AuthService` interface.

---

## 11. Configuring Cloud Storage (Optional)

1. Create a `projects` table and `assets` bucket in Supabase (or Firestore + Cloud Storage).
2. Enable **Row Level Security (RLS)** on every table so users can only read/write documents they own or are invited to.
3. Implement `ProjectRepository` and `AssetRepository` from `src/services/storage/storageInterface.ts` for your remote backend.

---

## 12. Configuring Realtime Collaboration (Optional)

1. Deploy a `y-websocket` server with JWT authentication verifying document membership on WebSocket handshake.
2. Provide its `wss://` endpoint via `VITE_COLLAB_WS_URL`.
3. Implement `CollaborationAdapter` in `src/services/collaboration/collaborationService.ts` binding a `Y.Doc` map to `editorStore` scene updates and awareness cursors.

---

## 13. Building for Production

```bash
npm run build
```

This emits the static production bundle to `dist/`. You can preview it locally with:

```bash
npm run preview
```

---

## 14. Running Tests

Run the full automated test suite (canvas math, scene graph, undo/redo, persistence, security, and UI workflows):

```bash
npm run test:run
```

Run TypeScript strict checking:

```bash
npm run lint
```

---

## 15. Deploying to Vercel

This repository includes `vercel.json` with SPA rewrites and production security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).

1. Push your repository to GitHub.
2. In Vercel, click **Add New → Project** and import the repository.
3. Framework Preset: **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
4. Add any optional `VITE_*` environment variables if using cloud sync.
5. Click **Deploy**.

Or deploy via CLI:

```bash
npx vercel --prod
```

---

## 16. Deploying to Netlify

This repository includes `netlify.toml` with SPA redirect rules (`/* -> /index.html 200`) and security headers.

1. Push your repository to GitHub.
2. In Netlify, select **Add new site → Import an existing project**.
3. Build command: `npm run build` · Publish directory: `dist`.
4. Click **Deploy site**.

Or deploy via CLI:

```bash
npx netlify-cli deploy --prod --dir=dist
```

---

## 17. Troubleshooting Common Problems

- **Storage Quota Exceeded**: Export large projects as `.atelier.json`, empty the Trash folder, or remove unused high-resolution image assets.
- **Blank Screen on Nested Route Refresh**: Ensure `vercel.json` or `netlify.toml` is deployed so all paths rewrite to `/index.html`.
- **Fonts Not Loading Offline**: System font fallbacks (`sans-serif`, `monospace`) activate automatically if Google Fonts are unreachable.

---

## 18. Known Limitations

- Pen tool currently supports straight anchor segments and closed/open paths; interactive Bézier handle dragging on existing nodes is a planned extension.
- PDF export rasterizes the exported SVG at 2x resolution inside a valid PDF 1.4 wrapper rather than emitting raw PDF vector path streams.
- Multi-user live cursors and cloud sync require configuring external Supabase + Yjs WebSocket infrastructure; local mode operates single-user in your browser.

---

## 19. Future Extension Points

- Interactive Bézier curve handle editor on `PathNode` anchors
- Auto-layout flexbox engine inside `FrameNode` (`layoutMode: 'horizontal' | 'vertical'`)
- Version history timeline snapshots in IndexedDB and cloud storage
- Shared team component & token libraries
