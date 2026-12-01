# Product Success Console: HTML/CSS screens

Hand-built HTML/CSS screens of every console page, for designers and engineers to read, copy and build from. Each file holds the complete default screen as real markup. A thin layer of plain JavaScript keeps everything the console does today working: filters, periods, tabs, sorting, definitions, the site drawer, logging a contact, removing a comment with Undo, exports, the role switch and the phone menu.

The JavaScript-rendered console in `../console/` stays the working demo. These screens are the handoff. Both read the same published data, so they can be checked against each other.

Every person, site and number is invented.

## Run it

The demo server serves this folder:

```bash
cd demo && php -S 127.0.0.1:8787 -t public
```

Then open <http://127.0.0.1:8787/screens/>. The screens read the frozen data in `assets/data/`, so no database is needed.

## Files

| Path | What it is |
|---|---|
| `index.html` | The catalog: every page and its main states, with links |
| `customers.html` | Customers: summary, worklist, site drawer, log a contact, access log |
| `overview.html` | Insights overview: Needs attention and one card per topic |
| `releases.html` | Releases, with tabs `?tab=versions|adoption|check` |
| `php.html`, `wordpress.html` | PHP and WordPress, with tabs `?tab=versions|whatif|byproduct` |
| `languages.html`, `language.html?code=es` | Languages and one language |
| `features.html`, `feature.html?key=popup` | Features and one feature |
| `integrations.html`, `integration.html?key=mailchimp` | Integrations and one service |
| `onboarding.html` | Onboarding |
| `activations.html` | Activations and deactivations |
| `deactivation-question.html` | The question shown when someone deactivates a product |
| `styleguide.html` | Every shared component, in use |
| `assets/tokens.css` | Design tokens: colors (light and dark), type, radius, spacing, data series |
| `assets/base.css` | Reset, type, the shell (sidebar, top bar, main) and utilities |
| `assets/components.css` | Every shared component |
| `assets/pages/<page>.css`, `assets/pages/<page>.js` | One page's own styles and behaviour |
| `assets/screens.js` | Shared behaviour and render helpers (`window.Screens`) |
| `assets/glossary.js`, `assets/static-api.js` | Copies of the console's files. Don't edit here; `bin/export-screens.sh` copies them. |
| `assets/data/` | The frozen published data. Generated; don't edit. |
| `_reference/` | The browser-only console on the same frozen data, for checking. Generated. |

## How a screen works

1. **The markup is the screen.** Every file has the full shell (top bar, sidebar, main) and the page's complete default state. Structure, headings, filter bars, cards and copy are written by hand.
2. **Data regions are baked.** A part filled from data (a table, tiles, a chart, a list) sits in an element with `data-region="name"`, between `<!-- region:name -->` and `<!-- /region:name -->`. `bin/bake-screens.mjs` opens each screen with `?bake=1`, lets the page render every region for its default state, and writes the result back between the markers. Never hand-edit inside a region; change the render code and re-bake.
3. **On load,** the page script reads the link. If it asks for the default state, the baked markup stays and only behaviour is attached. Otherwise it loads the data and re-renders the regions. When a filter changes, it updates the link and re-renders only the regions that change, fading them while they load, as the console does.
4. **Behaviour is declared in markup** wherever it can be: `data-define="key"` buttons open a definition, `role="tablist"` tabs switch panels, sortable tables sort by each cell's `data-sort`, `select[data-param]` sets a link parameter. `screens.js` wires these up once, for every page.

### Default states

| Screen | Default |
|---|---|
| Customers | Thrive Leads, Today's focus, Support role |
| Overview | All products |
| Releases, PHP, WordPress | Thrive Leads (PHP and WordPress: All products), first tab, all active sites |
| Languages | All products; `language.html` defaults to Spanish (`es`) |
| Features | Thrive Leads, Last 4 weeks; `feature.html` defaults to Popup |
| Integrations | Thrive Leads, Last 12 months; `integration.html` defaults to Mailchimp |
| Onboarding | Thrive Leads, by release at activation |
| Activations | All products, Last 12 weeks |

## Conventions

* **Same classes, same rules, same words.** Use the console's class names. CSS rules are moved from `console/app.css` and `console/pages/*.css` into `assets/`, not rewritten. Copy matches the console exactly, character for character.
* **Semantic HTML first:** headings in order, `<table>` with `<caption>` and `<th scope>`, real `<button>` and `<a>`, labels on every control, the same ARIA as the console.
* **Plain JavaScript,** no framework, no build step. Render helpers return HTML strings; every piece of text passes through `Screens.esc()`.
* **Links are real links** between files: `features.html?product=tl&period=12`, never `#/...`.
* **No em dashes** anywhere. Use commas, semicolons or full stops, and follow the house writing rules.
* **No new features.** If the console does it, the screen does it the same way; if it doesn't, the screen doesn't either.

## Checking a screen

```bash
bash demo/bin/export-screens.sh
```

```bash
node demo/bin/bake-screens.mjs
```

```bash
node demo/bin/compare-screens.mjs
```

`export-screens.sh` refreshes the frozen data, the copied files and `_reference/`. `bake-screens.mjs` re-bakes every default state. `compare-screens.mjs` opens each listed state in `_reference/` (the console) and in the screen, and reports any difference in the visible text of the page. A screen is done when:

1. its listed states show the same text as the console;
2. it matches the console by eye at 1280px light and 375px dark, with no page scrolling sideways;
3. every interaction below works as it does in the console;
4. view source shows the full default screen, and with JavaScript off the default screen still reads;
5. there are no console errors.

## Status (Nov 27)

Every page is built and baked. `compare-screens.mjs` matches the console's visible text on all 120 listed states, every screen and console view fits a 375px phone without scrolling sideways, all 55 catalog links resolve, and no screen logs a console error.

Where a screen differs from the console, on purpose:

* **The deactivation question keeps its own styles.** It imitates the WordPress Plugins screen, not the console, so it doesn't use the console's tokens. Its default rows are written in the HTML, so it reads without JavaScript.
* **Removed comments last for the tab session** (in `sessionStorage`), because each screen is its own page; the console keeps them in memory across its pages.
* **The worklist tabs and the what-if selects** handle their own clicks and history the way the console does (`data-replace` on a select replaces the history entry instead of adding one).
* **Features and Integrations service pages** also load `features.css`, where the console's shared `.cell-sub`, `.feat-back` and `.feat-caveat` rules live; WordPress also loads `php.css` and `php.js`, as the console shares them.

## Interactions per page

Port every behaviour in the console's `pages/<page>.js`. The main ones:

| Screen | Interactions |
|---|---|
| Customers | Product; worklist views (Today's focus, All stuck, All opted-in sites) with counts; stage, health and sort filters; search; Clear filters; funnel shown as chart or table; open a site in the drawer (timeline, profile, playbook, Copy message); Log a contact form; Export list; Pilot panel; role switch masks names for Product; access log |
| Overview | Product dropdowns inside the Features and Integrations cards; every View all and See why link |
| Releases | Product, segment, tabs (Versions, Adoption, Release check), the adoption chart with hover and its table view |
| PHP, WordPress | Product, segment (disabled where it doesn't apply, with the reason), tabs, the what-if minimum PHP and WordPress selects, By product |
| Languages, language | Product, sort, each language's page, Back |
| Features, feature | Product, segment, Period, search, sort per group, Export, each feature's page with the Period kept, Back |
| Integrations, integration | Product, segment, Period, sort, Export, each service's page with the Period kept, Is it working?, the retirement check, Back |
| Onboarding | Product, Break down by, Export |
| Activations | Product, Period, chart or table, sort the comparison table, select a product from the table, reasons When filter and chart or bars, comments reason filter, Remove with a 10-second Undo |
| Deactivation question | Everything in `console/survey.html`: the tier switch, reasons, follow-ups, the contact checkbox, Skip and Deactivate |
| Every page | Sidebar and phone menu, role switch, Live switch (as in the browser-only console), Access log, Copy link, "How is this counted?", Esc closes popovers and the drawer |
