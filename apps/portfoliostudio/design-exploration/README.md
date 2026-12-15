# Portfolio Studio — design exploration

Twelve original responsive portfolio directions, all now revised. **Round 3 (27 October 2026)** reworks Margin, Ledger, Tessera, Signal, Commonplace, Folio, Monograph, Outline and Atelier. Broadsheet, Meridian and Gallery retain round-2 styling. Everything remains in the isolated local preview.

## Review

- [Interactive gallery](http://127.0.0.1:5199/) — newest nine by default; **All designs** shows twelve; **Previous round** shows the earlier three.
- [New nine board](evidence/revision-3/sheets/collection.jpg) · [All twelve](evidence/revision-3/sheets/all-twelve.jpg).
- Mobile groups: [1](evidence/revision-3/sheets/mobile-1.jpg), [2](evidence/revision-3/sheets/mobile-2.jpg), [3](evidence/revision-3/sheets/mobile-3.jpg).
- [Research notebook: all 50 references](http://127.0.0.1:5199/?view=research) · [Architecture](http://127.0.0.1:5199/?view=architecture) · [Visual QA](design-qa.md).

Restart with `node apps/portfoliostudio/design-exploration/server.mjs` from the repository root. It binds only to 127.0.0.1:5199. Fonts and fixture images are local. Viewing needs Node, with no install, token or network service.

Choose a CV in **Preview with** to compare identical information. Each design has desktop, mobile, full-page and two-profile views, section ordering/hiding, compact spacing, image visibility and a long-text/no-links/no-dates stress case. Overrides affect presentation only. Individual pages link their source references, specifications and all-six-profile boards.

## The revised nine

Main reading text is 19–23px desktop and 18px mobile. Record headings are generally 34–42px desktop and 28–30px mobile; metadata remains secondary at 14–16px.

| Design | Palette and composition | Principal references |
| --- | --- | --- |
| Margin | Berry/porcelain personal letter; broad reading column and italic margin labels | Paco Coursey, Brian Lovin, Emil Kowalski |
| Ledger | Navy/parchment identity banner; career register with optional date rails | Brittany Chiang, Kayla Padilla, Jon Barron |
| Tessera | Charcoal/mustard/green modules; populated tiles with adaptive spans | Bento Folio, Tilework, Bento Grids |
| Signal | Acid-yellow poster; carbon numbered archive with parallel title/description columns | Harry Atkins, Tobias Ahlin, Jhey Tompkins, Kern |
| Commonplace | Forest/butter front matter; vertical contents and essay column with margin annotations | Manuel Moreale, Maggie Appleton, Kabel Mishka Ligot |
| Folio | Mulberry/rose scholarly masthead; contents strip and hanging bibliography | Cristina Clerici, Carleen Markey, Nicola Rennie, Jon Barron |
| Monograph | Aubergine cover; peach chapter bands and indented streams | Tobias van Schneider, Amelia Wattenberger, Kayla Padilla |
| Outline | Vermilion Swiss identity; ruled archive and red reading rail | Harry Atkins, Kern, Rodo Dendron, A1 Typographic |
| Atelier | Apricot/forest split introduction; alternating full-width studio bands | Rogie King, Justin McKissick, Lynn Fisher, Cassie Myers |

The previous three offer a paper/black/vermilion editorial composition (Broadsheet), dark/lime identity column and record stream (Meridian), and cobalt exhibition with a deliberate text-only mode (Gallery).

## Content contract

Six explicitly fictional fixtures cover sparse beginnings (A), technical projects (B), business/leadership without projects (C), academic research (D), supplied visual work (E) and long multidisciplinary history (F). Empty sections disappear. Education, employment or projects can supply the lead. Dates, links and imagery are optional. Image containers exist only for supplied images.

Descriptions over 470 characters offer an exact excerpt and expandable original. Groups over four records offer counted expansion. Detailed skills remain complete records. Explicit publication labels are preserved, never inferred from degree names. No design invents facts or fills absent student imagery with generated work.

## Research and architecture

The initial research ranked Paco Coursey, Brittany Chiang, Maggie Appleton, Jon Barron, Tilework, Harry Atkins, Emil Kowalski, Lynn Fisher, Kayla Padilla, Cassie Myers, Kern and Natalie highest for transferable layout principles. The linked notebook contains direct sources, tangible observations, screenshots and limitations for all 50 supplied URLs and five Framer demos. Nine references received mobile inspection. These sources were not re-inspected during this typography revision.

Femke returned 404; Cassie Evans showed a farewell page; Mary Grace Reich and Bruno Simon exposed limited content. No full interaction inspection is claimed for those. No third-party text, images, branding, code or proprietary template assets were incorporated. Profile E's generated images are visibly labelled synthetic fixture material.

Build on the existing StudentProfile, ordered PortfolioDocument.sections, personalisation/switching, PortfolioRenderer and iframe Canvas. Reviewed facts and stable IDs remain canonical. Analyse counts, richness, links, imagery and explicit semantic tags; produce a presentation plan; apply user overrides last. Distinct compositions should share record, media, skill-list and disclosure primitives across selection, editor and published/exported output.

The lab uses the version-1 profile shape. Dedicated publication/citation fields require a later additive schema review. Version production definitions and retain compatibility for saved documents. Ledger and Signal concept names must not overwrite current production IDs. Recommendations use content distribution rather than degree or prestige.

Consider **Margin, Broadsheet, Meridian, Folio and Gallery** first for production: a sparse-friendly personal page, broad editorial layout, project/career stream, scholarly format and visual showcase. **Ledger** follows for long career histories. Review the visual directions before registering production templates.

## Verification and files

The nine revisions pass **234 browser cases**: six profiles at 1440, 820, 390 and 320px, plus nine stress and nine hidden-image cases. Nine expanded-description checks, nine section overrides, twelve regression cases for the previous three revisions and nine renderer tests also pass. **3,515 sampled text/background pairs** meet applicable contrast thresholds. These validate representative presentation, not arbitrary real-CV extraction or complete accessibility certification.

- catalog.mjs / catalog-3.mjs: definitions and references.
- engine.mjs / fixtures.mjs: factual rendering, recommendations and profiles.
- styles.css / revision-2.css / revision-3.css: isolated compositions and gallery.
- app.mjs / research.mjs: controls, research and architecture.
- evidence/mockups/: current desktop, mobile and full-page captures for all twelve.
- evidence/revision-3/: current captures, comparisons, 108 desktop/mobile profile images and verification. source/ preserves previous source and reports.
- evidence/revision-2/: previous three revisions. Original matrix files and evidence/sheets/collection.jpg remain first-round history.
- evidence/references/, reference-observations.json, assets/README.txt: research, provenance and licences.

Run `node --test apps/portfoliostudio/design-exploration/engine.test.mjs`. revision-3-evidence.mjs rebuilds boards from saved captures using the existing nested Sharp dependency. Evidence is ignored by Git and remains local.

Only design-exploration/ changes in this task; companion source changes are untouched. This folder is outside src, public and the production build. No deployment, authentication, data store, cookie, domain, published link or saved portfolio changes. Verify real-CV import, editor integration, export and publishing separately after review.
