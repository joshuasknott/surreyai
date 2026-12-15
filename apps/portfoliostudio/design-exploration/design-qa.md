# Design exploration QA — round 3, 27 October 2026

**Passed for checked states; visual approval remains with the user.** Scope: the nine newly revised designs and six fictional CV profiles. The previous three designs received focused regression checks. Previous report: evidence/revision-3/source/design-qa.md.

## Target and comparison

The brief calls for substantial redesign, with larger text, stronger limited palettes and distinct compositions while preserving source facts. Before captures are comparison evidence, not pixel-fidelity targets. The original reference notebook supplies the design principles; no third-party assets were copied.

Margin becomes a berry/porcelain personal letter; Ledger a navy career register; Tessera a charcoal/mustard adaptive grid; Signal an acid-yellow poster and dark archive; Commonplace a forest/butter notebook; Folio a mulberry scholarly masthead and bibliography; Monograph an aubergine book cover and peach chapters; Outline a vermilion Swiss archive; Atelier an apricot/forest split introduction and studio bands.

Reading text is 19–23px desktop and 18px mobile. Record headings are generally 34–42px desktop and 28–30px mobile; metadata 14–16px. Long names wrap, missing dates remove rails, and imagery appears only when supplied.

All nine before/after pairs use the same representative profile, closed disclosures and **1440 × 1000 CSS viewport**. Both provider bitmaps measure **1425 × 990 pixels**, recorded in comparisons.json. No device-density assumption was made. Under evidence/revision-3/:

- sheets/{design}-comparison.jpg: nine matched pairs, all visually inspected.
- sheets/type-comparison.jpg: equal, unscaled 900 × 450 source-pixel crops from Margin before/after at coordinate 250,130.
- sheets/profiles-{design}.jpg: all six desktop profiles per design; all nine boards inspected.
- sheets/mobile-profiles-{design}.jpg: all six 390px profiles. Representative mobile designs were inspected in mobile-1.jpg, mobile-2.jpg and mobile-3.jpg; every profile/width also received DOM/layout checks.
- sheets/desktop-{1,2,3}.jpg and sheets/full-{1,2,3}.jpg: homepages and full pages through the footer; all inspected.
- sheets/collection.jpg and sheets/all-twelve.jpg: current collection boards.

Folio remains recognisable without publications; sparse Monograph uses real short chapters; Atelier's colour fields work without images; Tessera only creates populated tiles. Long CVs retain all source records behind disclosures.

## Corrections

1. Tessera's section number wrapped inside a narrow tile. Indices now cannot wrap or flex-shrink; the full matrix was captured afterward.
2. A dense first tile left an unnecessary gap before the second. Its following span now adapts to a full-width lead.
3. Moving skills first exposed a legacy dense-lead grid, squeezing the word list. A scoped word-section rule restores block flow; the list occupies its full 774.66px record width. See tessera-skills-first.jpg and overrides.json.

No unresolved failures remain in checked states. Visual departures from the earlier studies are intentional.

## Verification

- **234 browser cases, zero failures:** nine designs × six profiles × four widths (1440, 820, 390, 320), plus nine long-name/title/text/no-date/no-link cases and nine hidden-image cases. Source IDs, categories, identity, image loading/alt text, horizontal overflow and minimum reading/title sizes checked. Evidence: validation.json.
- **Nine expanded descriptions:** complete 2,114-character originals open at 320px without overflow. Evidence: expanded-descriptions.json.
- **Nine section overrides:** skills lead, education follows, projects are hidden, remaining entries stay intact, with no horizontal overflow. Evidence: overrides.json.
- **3,515 sampled text/background pairs across 54 states:** zero failures at 4.5:1 for ordinary text and 3:1 for large text. Evidence: contrast-styles.json and contrast-results.json. Not complete WCAG certification.
- **Twelve previous-round regressions:** Broadsheet, Meridian and Gallery × sparse A and rich F × desktop/mobile; zero failures. Evidence: previous-round-regression.json. Broader round-2 evidence remains separately labelled.
- **Nine Node renderer tests pass:** 72 design/profile pairings preserve entries; empty categories disappear; user overrides win; missing images work; recommendations are independent of degrees; full descriptions remain available; text/URLs are escaped. Module syntax checks pass.
- **Interface:** nine new cards, twelve All designs cards, three Previous round cards, profile switching/recommendations and 320px gallery width. Reordering, hiding, compact mode and a 390px mobile frame verified through controls. Image-hidden E and F appear in comparison mode. Evidence: interactions.json.
- **Keyboard:** Tessera F's full-page frame grows from 4,331px to 5,357px when additional projects open. Outline A's skip link has a visible 3px outline; Enter focuses portfolio-content. Evidence: keyboard-focus.jpg and interactions.json.

Reduced-motion rules remain; the OS preference was not changed. No clean-console, cross-browser, screen-reader or 200% zoom claim is made. Browser captures and rendered DOM supply layout evidence; Node tests alone are not visual verification.

## Boundary

Fixtures use existing version-1 StudentProfile data and stable source IDs. The production upload flow is not connected to these compositions. Results establish representative presentation behaviour, not arbitrary CV extraction accuracy. After visual review, verify reviewed real profiles, saved documents, editor controls, export and published output.

Only the isolated design-exploration folder changes. No production renderer, data store, authentication, resource binding, published portfolio or deployment changes. Consider Margin, Broadsheet, Meridian, Folio and Gallery for initial implementation review, with Ledger next.
