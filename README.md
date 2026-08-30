# CrispCV

A single-file, zero-server HTML resume builder. Open one `.html` file in a browser and get a fully-featured, live-preview resume editor — no install, no build step, no account required.

---

## Quick Start

1. Open **`versions/crispcv-v2.html`** (or `crispcv.html`) in any modern browser via `File → Open`.
2. Pick a template from the **Templates** tab.
3. Fill in your details on the **Content** tab — everything updates live on the right.
4. Tweak typography, colours, and spacing on the **Design** tab.
5. Upload a photo on the **Media** tab.
6. Click **PDF** (top toolbar) to export — or **Print** to use the browser's print dialog.

Your resume autosaves in the browser as you type. Nothing leaves your computer.

---

## Features

### Templates

| Gallery | Count | Notes |
|---|---|---|
| Built-in templates | 16 | Graduate → Executive, all audience ranges |
| Extra templates (companion file) | 4 | Luxe, Monarch, Eclipse, Blossom |
| Standalone rich templates | 2 | Imperial (dark navy + gold), Geometric (diamond photo) |

**Audience filter** on the Templates tab — filter by *All*, *Graduate*, *With experience*, or *Senior* to see only the templates relevant to your career stage.

Applying a template changes fonts, colours, spacing, header style, sidebar position, and section layout in one click. Your content is never lost.

### Content Editing

**Identity panel** (Content tab)
- Name, Headline/target-role
- All fields bind live to the resume page

**Contacts** (Content tab → Contacts section)
- Add / remove / reorder contact rows (email, phone, LinkedIn, website, …)
- Change the icon on any row via the icon picker
- 20+ preset contact types with icons

**Sections** (Content tab → Sections)
- Add section types: Experience, Education, Skills, Languages, Certifications, Awards, Projects, Volunteering, Publications, Custom text, and more
- Per-section: expand/collapse, show/hide (visibility toggle), move up/down, duplicate, delete (with confirmation)
- Within each section: add/duplicate/reorder/delete items

**Inline editing**
- Click any text directly on the resume page and type — the change saves automatically
- A floating **Format toolbar** appears on focus (see below)

### Format Toolbar

Appears when you click any editable text on the resume. Disappears when you click away.

| Button | What it does |
|---|---|
| **B** | Bold |
| *I* | Italic |
| U̲ | Underline |
| ~~S~~ | Strikethrough |
| Size selector | Change font size of the selection |
| Colour picker | Apply colour to selection, or to the whole field if nothing is selected |
| 🔗 / unlink | Add or remove a hyperlink |
| Eraser | Clear all formatting from the selection |
| 🗑 (light) | Delete this text field |
| 🗑 (dark) | Delete the whole section |
| × | Dismiss the toolbar |

### Design Controls (Design tab)

**Typography**
- Heading font + Body font — choose from 20 Google Fonts (all preloaded)
- Base font size, line height, name size

**Spacing** (sliders with live read-outs)
- Section gap, Title gap, Item gap, Bullet gap

**Page margins** — four independent inputs (T / R / B / L) + one-click presets (12 / 16 / 20 mm)

**Colours** — individual pickers for: text, headings, accent, rule, sidebar background, sidebar text, sidebar headings, sidebar accent, tint
- Hex text boxes stay in sync with each colour picker
- **Palette swatches** — apply a curated 2-colour palette in one click (20+ palettes)

**Section title style** (9 options)
`plain` · `underline` · `accent line` · `rule` · `bar` · `pill` (filled) · `badge` (filled badge) · `boxed` · `dot`

**Section options**
- Uppercase section titles (toggle)
- Section icons (Bootstrap Icons, toggle)
- Timeline rail (toggle, for Experience-type sections)
- Title size and letter-spacing sliders

**Header style**
- Layout: Left / Centre / Right aligned
- Style: Plain · Rule · Tint band · Full band · Gradient
- Contact line style: Inline (one row) · Stacked (one per line)

**Photo**
- Slot: None · In header · In sidebar
- Shape: Circle · Rounded square · Square
- Size slider, Shadow toggle

**Layout**
- Mode: Single column · Sidebar
- Sidebar side: Left · Right
- Sidebar width and gutter sliders

**Page background**
- Type: Solid colour · Gradient · Image
- Colour pickers, gradient from/to/angle controls, image upload + fit modes

### Undo / Redo

- **Ctrl+Z** (Cmd+Z on Mac) — undo
- **Ctrl+Y** / **Ctrl+Shift+Z** — redo
- Or click the ↺ / ↻ buttons in the top toolbar
- Full multi-step history; stack is reset when a sample is loaded or a reset is performed

### Persistence

- Your resume autosaves to the browser's `localStorage` under the key `resumeBuilder.state.v1` after every change.
- **Export data (.json)** — downloads a complete JSON backup of your resume state.
- **Import data (.json)** — restores a previously exported file (replaces current state).
- The saved state survives page reloads, browser restarts, and computer restarts — as long as you use the same browser profile on the same machine and have not cleared site data.

### Command Palette

- Press **Ctrl+K** (Cmd+K) anywhere, or click the search box in the top toolbar.
- Type to search for any setting by name ("typography", "margin", "photo", …).
- Click a result to jump directly to that setting on its tab.
- Press **Escape** to close.

### Preview & Export

| Action | How |
|---|---|
| Full-screen preview | Click **Preview** in the top toolbar |
| Zoom in / out | `+` / `−` buttons beside the zoom read-out |
| Fit to window | **Fit** button, or click the zoom percentage label |
| PDF export | Click **PDF** — uses jsPDF to render an A4 PDF entirely in the browser |
| Print | Click **Print** — opens the OS print dialog with the A4 resume pre-formatted |

### Media Tab

- **Photo upload** — click *Upload photo* or drag onto the photo slot; opens a **Crop & Rotate** modal (aspect-ratio lock, rotate 90°, flip H/V) powered by Cropper.js.
- **Photo remove** — removes the photo from the resume and from storage.
- **Background image** — upload a background image for the page; same crop modal (wider aspect ratio).
- **Icon library** — browse and insert Bootstrap Icons directly onto the page by clicking.

### Sample Data

Three built-in resume personas, accessible from the **☰ menu → Load example**:

| Persona | Name | Audience |
|---|---|---|
| Fresh graduate | Daniel Okafor — Marketing Graduate | Graduate |
| Graduate with experience | Aiko Tanaka — Software Developer, 3 yrs | Mid-level |
| Senior professional | John Doe — Principal Engineer | Senior |

Loading a sample replaces all current content and switches to the Templates tab showing the appropriate audience filter.

---

## File Layout

```
crispcv/
├── crispcv.html                  Main app (stable release)
├── crispcv-extra-templates.css   Companion styles for 4 extra gallery templates
├── crispcv-extra-templates.js    Companion data for Luxe, Monarch, Eclipse, Blossom
├── crispcv-tpl-imperial.html     Standalone template — dark navy + antique gold
├── crispcv-tpl-geometric.html    Standalone template — diamond photo + spanning bars
├── context.md                    Developer session context (for Claude Code sessions)
├── README.md                     This file
└── versions/
    ├── crispcv-v1.html           First version (archived)
    ├── crispcv-v2.html           Current working version (active development)
    ├── crispcv-v2-qa.js          QA test runner (companion to v2)
    └── crispcv-v3/               Experimental v3 (in progress)
        ├── crispcv.html
        ├── crispcv-extra-templates.css
        └── crispcv-extra-templates.js
```

---

## QA Test Runner

The page ships with a hidden end-to-end test suite that exercises all major features in an automated browser session.

### How to enable

**Option A — Console:** Open DevTools (F12), type `qa` and press Enter. A **"Run tests"** button appears in the top-right corner.

**Option B — URL:** Open the file with `?qa=1` appended:
```
file:///path/to/crispcv-v2.html?qa=1
```

### Running tests

Click the **"Run tests"** button. Tests run sequentially (~30–60 seconds). A report panel appears when complete showing each test's result, timing, and any failure message.

The test runner **snapshots your resume state** before running and **restores it** after, so your work is never lost.

### Test coverage (59 scenarios)

| Area | Tests | What is covered |
|---|---|---|
| Navigation | NAV-01 | All 4 tabs switch correctly |
| Identity | IDN-01 – IDN-03 | Name, Headline, inline page editing |
| Contacts | CON-01 – CON-05 | Add, reorder, delete, icon picker, field save |
| Sections | SEC-01 – SEC-07 | Expand, visibility, reorder, duplicate, delete, add, menu populated |
| Items | ITM-01 – ITM-04 | Add, duplicate+delete, reorder, field save |
| Design · Sliders | DSN-01 | All spacing/margin sliders sweep |
| Design · Segments | DSN-02 | All segmented controls sweep |
| Design · Colours | DSN-03 | All colour pickers + hex box sync |
| Design · Toggles | DSN-04 | All checkboxes flip and restore |
| Design · Typography | DSN-05 | Heading + body font selects |
| Design · Layout | DSN-06 | Margin inputs + presets |
| Design · Palette | DSN-07 | Palette swatch applies accent |
| Design · Background | DSN-08 | bg.type solid/gradient toggle |
| Templates | TPL-01 – TPL-03 | 16 cards present, apply works, extra 4 cards present |
| Sample data | SAM-01 – SAM-02 | Graduate + Senior sample loading |
| Audience filter | AUD-01 | Filter narrows and restores gallery |
| Media | MED-01 – MED-02 | Icon library + photo/bg controls present |
| History | HIS-01 – HIS-02 | Single undo/redo, multi-step (3×) |
| Persistence | PER-01 | Autosave to localStorage |
| Preview | PRV-01 – PRV-03 | Open/close, Fit, Zoom in/out |
| Command palette | CMD-01 – CMD-04 | Open, filter, navigate, Escape |
| Format toolbar | FMT-01 – FMT-09 | Appear, Bold, Colour (selected/unselected), Size, Clear, Delete controls, Dismiss, Italic+Underline |
| Responsive | MOB-01 | Mobile Edit/Preview toggle |
| Global menus | GLB-01 – GLB-04 | Help/Export modal, Reset cancel, controls present, Export JSON |

Tests marked **"Manual"** in the report require human verification (file uploads, PDF output, actual file save) — these are flagged in the results table with a ⚠ note.

---

## Libraries Used

All loaded via CDN — no `npm install` needed.

| Library | Version | Purpose |
|---|---|---|
| Bootstrap | 5.3.3 | Editor UI components |
| Bootstrap Icons | 1.11.3 | Icon font (editor + resume icons) |
| Cropper.js | 1.6.2 | Photo crop modal |
| SortableJS | 1.15.2 | Drag-to-reorder sections |
| html2canvas | 1.4.1 | Template thumbnail rendering |
| jsPDF | 2.5.1 | In-browser PDF generation |
| Google Fonts | — | 21 font families (Inter, Roboto, Playfair Display, …) |

---

## Technical Notes

- **Zero server** — runs on `file://` protocol; no `fetch()` or ES modules used.
- **State** — single global `S` object; serialised to `localStorage` on every change.
- **Undo stack** — `hist[]` array with `hIdx` pointer; snapshot taken before each mutation.
- **CSS variables** — 24 custom properties driven by `designVars(d)` and applied via `applyVars(root, d)`.
- **Sidebar auto-palette** — `railTokens(d)` auto-adapts text colours for dark and light sidebars.
- **Template thumbnails** — rendered by `html2canvas` into `<canvas>` elements; cached until the Templates tab is re-opened.
- **Print/PDF** — a hidden `#printRoot` div is populated by `buildPrintRoot()`, the browser's print stylesheet hides the editor, and jsPDF captures the rendered page.
