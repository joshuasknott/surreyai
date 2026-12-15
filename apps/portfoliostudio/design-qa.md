# Portfolio Studio onboarding QA — 26 October 2026

final result: passed

## Target and evidence

- Source visual truth: `output/design/onboarding-minimal-2026-10-26/continuous-review-v1.png` (946 × 1663 pixels).
- Updated brief: the user requested Contact & links inside Details, replacing the top-right header action. It is now a visible section after the CV sections; the header shows the current step.
- Implementation: `http://127.0.0.1:8788/new`.
- Matched fictional Alex Morgan profile, light theme, Details stage, no uploaded photo. The existing society brand asset remains in the wordmark.
- Desktop capture: `output/design/onboarding-review/desktop.png`, 946 × 2107 pixels; CSS viewport 946 × 1000, device scale factor 1. No density scaling. Extra page height includes the newly requested contact form and retained import/restart tools.
- Full comparison: `output/design/onboarding-review/comparison-final.png`, source left / implementation right at identical scale.
- Focused header/profile comparison: `output/design/onboarding-review/comparison-focus.png`.
- Responsive captures: `output/design/onboarding-review/review-1440.png`, `review-768.png`, `review-390.png`, `review-320.png`; CSS viewport heights 900, scale 1. These show edited experience, an added achievement and contact values to exercise real content.
- Contact detail at 320px: `output/design/onboarding-review/contact-mobile.png`.
- The in-app browser also verified the restored real CV on the new layout without replacing its data.

## Findings and comparison history

1. Initial responsive inspection found a fixed header height allowing the second navigation row to crowd the title. Resolved with content-driven header height and explicit grid rows below 900px. Current mobile capture shows separation and all four steps.
2. Initial comparison (`comparison-pass1.png`) found excessive profile/section spacing. Reduced heading margins, section padding, input height and the initial About height. Final matched comparison retains the source's broad margins, thin dividers, typography hierarchy and continuous review structure. Remaining small baseline differences are acceptable browser/font rendering differences.
3. Keyboard testing found that closing an edit dialog lost trigger focus. Modal cleanup now restores the previously focused connected element. The regression test verifies this after changing an experience title.
4. User revision moved Contact & links into Details. The final screenshot shows its visible optional location/email fields and editable link rows after the imported CV content; no header action remains.
5. The real-CV browser check exposed clipped longer skill titles in fixed-width inputs. Skill widths now follow title length within the available viewport. `mobile-final.png` shows the complete “Stakeholder coordination” title at 320px; the dedicated browser test checks its scroll/client width at all four responsive widths. Final source/implementation comparison was recaptured after this fix.

No actionable P0/P1/P2 findings remain.

## Fidelity surfaces

- **Fonts/typography:** existing local Inter retained; source resembles Inter. 40px heading, 27px section headings and 15px body/fields preserve hierarchy. Font weight and letter spacing were compared in the focused capture. Long headline/About text grows rather than truncating; mobile fields use 16px text.
- **Spacing/layout:** continuous sections, shared alignment and subtle dividers match the selected design. Photo and profile fields use a two-column desktop grid and stack on mobile. Contact is intentionally inline per the revised instruction. Import controls remain available below the main content.
- **Colors/tokens:** white surface, near-black headings, blue-grey secondary text and borders, existing orange primary action/active dot. Visible keyboard outlines use the existing orange focus token. No extra card backgrounds or shadows were introduced.
- **Image/asset fidelity:** no generated artwork needed; existing brand image preserved. Camera, plus, remove and navigation icons use the existing Phosphor library. Photo uploads retain their actual image with a circular crop; no placeholder portrait artwork.
- **Copy/content:** labels and guidance remain standalone product copy. Skills contain only title fields. All seven CV categories remain supported; empty categories can be added. The generated mockup's redundant Skills Edit link is omitted because fields are already editable.

## Interactions and accessibility

- Existing TXT, PDF and DOCX imports, embedded links, section moves, duplicate-link cleanup and long CV text passed browser checks.
- Profile photo validation, preview, replacement, removal and persistence through local/cloud editing passed.
- Contact and link edits persist through reload; every field remains in Details.
- Section edit, Add a section, keyboard Escape, trigger-focus restoration and design progression tested.
- Desktop/tablet/mobile widths 1440, 946, 768, 390 and 320 checked; no horizontal document or contact-section overflow.
- Semantic headings, labelled fields and modal names retained. Reduced-motion behavior remains inherited; this change adds no animation.
- No page errors during the dedicated responsive interaction test.
- Validation: production build and 100 unit tests passed; the full 28-test browser suite passed. The final skill-width refinement also passed its targeted responsive browser test.

## Implementation checklist

- [x] Continuous CV review and optional sections
- [x] Contact & links inside Details
- [x] Photo upload and title-only skills
- [x] Responsive layout and keyboard interactions
- [x] Source and rendered comparison, including focused regions
- [x] No outstanding blocking visual findings

Follow-up polish: none required for this revision. Automated browser coverage uses Chromium; Safari and Firefox were not separately tested.

## Deployment verification

- Production deployment: `d8d51a7f-712e-46a7-8e45-1ec1692c9e2f`, existing `portfolio-studio` Cloudflare Pages project, production/main.
- `https://portfolio-studio-1uu.pages.dev/new` returned HTTP 200 and the exact current build asset. Its onboarding asset contains the inline contact section and no header contact action.
- The in-app browser opened the live route and confirmed Contact & links inside Details. Screenshot: `output/design/onboarding-review/live-details.png`.
- The deployment-specific hostname returned 404 during the immediate check; the canonical production hostname was verified separately and is the handoff URL.

---

# Portfolio Studio landing page QA — 26 October 2026

final result: passed

## Target and evidence

- Exact user-selected source: `C:/Users/joshh/AppData/Local/Temp/codex-clipboard-5c5d2a97-0ef1-40df-9f8d-21192c26d99f.png`, copied to `output/design/landing-implementation/reference.png` (793 × 1983).
- Implementation: `http://127.0.0.1:8788/`, signed-out, full landing page.
- In-app browser desktop capture: `output/design/landing-implementation/desktop-final.png`. CSS viewport 1440 × 1000; captured page content 1425 × 3610 (15px scrollbar excluded), scale 1. The browser supplies JPEG bytes despite the screenshot filename. Comparison tooling decodes by file signature.
- In-app mobile capture: `output/design/landing-implementation/mobile-390-final.png`, 390 × 844 viewport, content 375 × 4606 (scrollbar excluded).
- Full source/implementation comparison: `output/design/landing-implementation/comparison-final.png`. Both normalized to 720px wide without stretching; source left, rendered implementation right.
- Focused paired evidence: `comparison-hero.png` and `comparison-editor.png` in the same evidence directory. Hero lighting/composition, logo, typography and editor controls inspected at readable scale.
- Automated Chromium captures: `landing-1440.png`, `landing-1024.png`, `landing-768.png`, `landing-390.png`, `landing-320.png` in the same directory, viewport heights 900, device scale factor 1. The selected mockup has no mobile frame; mobile is an intentional responsive adaptation.

## Findings and iteration history

1. P2: First desktop comparison showed smaller supporting type and section headings than the visual target. Increased desktop headings, navigation, CTA and process text, keeping mobile text and controls comfortably sized. Recaptured and compared.
2. P2: Larger dark-section heading wrapped onto an extra line at desktop. Adjusted its fluid type size to retain the reference's two-line composition; `comparison-editor.png` shows the corrected result. The closing button width was also brought closer to the target.
3. P1 interaction: existing `/designs?preview=...` URLs ignored their preview parameter. The landing cards now open the corresponding existing gallery modal via a validated template lookup; invalid IDs fall back to the gallery. Browser tests cover all three links.
4. Responsive checks at 1440, 1024, 768, 390 and 320 found no document overflow or offscreen controls. At mobile sizes the asymmetric gallery and dark section stack; the footer wraps and very small screens stack editor columns. No content is hidden behind a mobile menu.

No actionable P0/P1/P2 findings remain.

## Required fidelity surfaces

- Typography: system Times New Roman/Georgia for the editorial display treatment and existing local Inter for UI; no additional font dependency. Main text 20–30px depending on viewport, example detail copy at least 18px. Readability intentionally takes precedence over the source's miniature navigation. No generic decorative icons added.
- Spacing/layout: approved photographic hero; asymmetrical three-design gallery; charcoal editor section; vertical process rows; orange closing band; full branded footer. Consistent page gutters and responsive spacing. Main content stays readable at narrow widths.
- Colors: existing orange #ff4a00, warm ivory #faf7f0 and charcoal. Dark-panel link uses a lighter orange for contrast; step numbers use darker orange on ivory. Keyboard outlines use clear blue.
- Image quality: six individually generated text-free assets, faithful to the chosen mockup, optimized to WebP. Hero has 2000px and 1000px variants; other photos load lazily with intrinsic dimensions. Existing AI wordmark is reused and visually cropped with CSS, not redrawn. All requested image subjects represented.
- Copy/content: original approved landing copy and existing product capabilities retained. Fictional preview profiles illustrate designs; they are not testimonials or saved user data. Main links lead to existing routes and preserve the current auth/onboarding/publishing implementation.

## Interactions and verification

- Production build (including frontend and Worker type checks) passed.
- All 100 unit tests passed.
- Full 30-test browser suite passed, including cloud ownership, signup/recovery, publishing, exports, CV import, onboarding and all ten template layouts.
- After final CSS adjustment, both dedicated landing tests passed again.
- All 5 responsive widths checked for horizontal overflow, loaded images, visible controls and minimum 44px control height.
- Edit text changes the sample headline locally; Enter/Done saves it, Escape exits, blank input restores the sample, and focus returns to the trigger. Ask AI starts the existing creation flow and does not make a fabricated AI request.
- Main CTA, all three template previews, gallery navigation, auth, privacy and terms checked through browser interactions. Skip link, keyboard focus and reduced-motion preference checked.
- No browser page errors in responsive tests or errors/warnings in the in-app browser check.
- React review: shared controls extracted, static page sections kept outside the interactive demo state, no new data fetching or global mutable state, type-safe template lookup, labelled controls and existing auth hook retained.

## Scope and assets

Existing onboarding changes and their earlier QA above were preserved. No Convex, D1 schema, authentication, cookie, domain, secret or hosting resource changes were needed. Landing styles are scoped to studio-prefixed classes.

Built-in imagegen prompts and original assets are under `output/imagegen/landing-assets/`. Final assets are `apps/portfoliostudio/public/images/landing/{hero-studio,hero-studio-1000,coast,wildflowers,signal,chair,sketchbook}.webp`, approximately 701 KB combined (including both hero sizes).

Follow-up polish: source and generated image details differ slightly; semantic content, subjects, art direction and layout match. Desktop screenshots use Chromium; physical iOS/Safari and Firefox were not separately tested.

## Landing deployment verification

- Published using the existing `npm run deploy` script to Cloudflare Pages project `portfolio-studio`, production branch `main`; deployment prefix `7bac4bc6`.
- Canonical production URL `https://portfolio-studio-1uu.pages.dev/` returned HTTP 200. JavaScript/CSS and six requested image responses matched the locally verified build byte-for-byte using SHA-256.
- Deployment-specific hostname `https://7bac4bc6.portfolio-studio-1uu.pages.dev` returned 404; canonical production was verified independently and is the handoff URL. This matches the earlier onboarding deployment's alias behaviour.
- In-app browser checked the live desktop page and 390px mobile viewport. Signal preview opened and closed; Create your portfolio reached the existing CV onboarding screen. No errors or warnings in browser logs.
- Production screenshots: `output/design/landing-implementation/live-desktop.jpg`, `live-mobile.jpg`, and combined `live-preview.png`. Hash/status checks saved in `deployment-verification.json`.
- Temporary viewport override reset; canonical live homepage left open as deliverable.

---

# CV autofill audit fixes — 26 October 2026

Final result: all twelve audit tasks implemented and verified, then deployed to the existing Portfolio Studio Cloudflare Pages project.

## Completed audit tasks

| Task | Result |
| --- | --- |
| AF-01 | Identity metadata is excluded from imported public facts and sanitized again at public rendering/SEO/export boundaries. Ordinary numeric achievements remain intact. |
| AF-02 | PDF geometry reconstructs both row-ordered and block-ordered columns; ambiguous reading order produces a review warning. |
| AF-03 | Titled projects and compact roles split into independent entries, retaining each project URL and wrapped description. |
| AF-04 | Common compound and French headings are recognized. Unclassified sections remain available for explicit classification or exclusion. |
| AF-05 | Entry counts, original source excerpts, move/split controls and truncation warnings support review. Re-import compares changes and keeps manual edits, deletions, added entries and photos by default. |
| AF-06 | Employer-first job records and publication citations retain their role/employer and title/author/year/DOI meaning. |
| PF-01 | Offset and Colourblock mobile heroes stack correctly and give the heading its full available width. |
| PF-02 | Long headings, descriptions, project titles, navigation and footers wrap across desktop, tablet and narrow mobile widths. |
| PF-03 | New personalized designs use factual category headings and one introduction, while respecting subsequent user edits. |
| PF-04 | Contact sections hide without a destination. Dense experience/volunteering lists retain every imported entry behind an accessible expandable control, with an editor setting to show all. |
| PF-05 | Recommendations require positive evidence and account for sparse and substantial project profiles. Uncertain imports await review. |
| UX-01 | Paste CV text supports direct entry and recovery from scanned PDFs; successful recovery clears stale errors. |

## Verification and evidence

- Production build and frontend/Worker type checks passed. Final unit suite: **14 files, 131 tests passed**.
- All 20 text-bearing synthetic files passed actual browser imports: 14 TXT, four PDFs and two DOCX. The additional scanned PDF correctly offers paste/manual recovery.
- The 200 CV/design combinations retain expected content and pass document validation. All **800 unique layout checks** (20 CVs × ten designs × 1440, 768, 390 and 320px) finish without detected clipped text. Tablet navigation/footer issues found during this pass were repaired and rechecked.
- Browser interactions verified edit-preserving import comparisons in onboarding and the editor, local persistence after reload, source inspection, moving/splitting entries, focus after moves/classification, unknown-section acknowledgment, recommendation gating, scan-to-paste recovery and keyboard expansion of the dense list. The editor can disable/re-enable compaction.
- The new seven-test E2E specification is checked in as source; it was **not run with the Playwright CLI** in this task. Equivalent flows were exercised through the in-app browser. Existing earlier E2E results above describe their own revisions, not a fresh full-suite run for this release.
- Evidence: `output/autofill-fixes-2026-10-26/summary.json`, `ui-results.json`, `layout-results.json`, per-file `*-ui.txt` snapshots and numbered screenshots. The original audit report and corpus remain in `output/autofill-audit-2026-10-26/`.
- Accepted live screenshots: `screenshots/10-live-two-column-import.png`, `screenshots/11-live-offset-mobile.png` and `screenshots/12-live-private-filtering.png` in the fixes evidence directory. The mobile preview was inspected from its saved capture.
- Current preset art direction is preserved for the user's later mockups. Scanned documents still require pasted/manual text; this release does not add OCR. English/common French headings and explicit fallback review are covered. Physical Safari/Firefox and live external AI provider quality were not tested.

## Release verification

- Preview deployment: `ccd37970-154b-4c00-a79b-4886febb87c9`, branch `codex-autofill-fixes`.
- Production deployment: `5a900db9-0e3d-46bd-aca6-cb7e96bdfeac`, project `portfolio-studio`, branch `main`.
- Canonical live origin: `https://portfolio-studio-1uu.pages.dev`. The homepage, `/new` and `/designs` return HTTP 200 and exactly match the tested build HTML. Its entry JavaScript, runtime JavaScript and stylesheet match the local build byte-for-byte by SHA-256. The signed-out session endpoint also returns HTTP 200.
- The existing Worker permits the studio only on its configured origin. Both preview and deployment-specific hostnames therefore return 404; routing was inspected and kept intact. Canonical production was verified independently.
- The in-app browser imported the row-ordered two-column PDF on production: one qualification, two jobs, two linked projects, one volunteering entry, five skills, two interests and one achievement. Offset's 390px mobile preview shows the repaired hero. The privacy fixture imports a safe headline, and none of its five excluded identity/referee values appear across the ten live design previews. No browser warnings/errors were recorded.
- Machine-readable release evidence: `output/autofill-fixes-2026-10-26/deployment-verification.json` and `live-browser-verification.json`.
- No synthetic portfolio was published. No account, database schema, authentication, secret, domain or infrastructure resource was changed.

---

# AI provider onboarding — 27 October 2026

**Final result: passed** (local design and provider behavior; live ChatGPT hosting remains a separate deployment check).

## Visual evidence

- Source: `ai-provider-mockup.png`, generated with the imagegen skill from the existing onboarding screenshot. Exact generation prompt: `ai-provider-prompt.txt`.
- Implementation: `ai-provider-desktop.png`; responsive evidence: `ai-provider-768.png`, `ai-provider-390.png`, `ai-provider-320.png`.
- Reference raster: 1505 × 1045 pixels, no authoritative CSS viewport. For visual comparison only it was normalized to 1440 × 1000 (about 1.045 source pixels per normalized pixel). Implementation is a real Chromium capture at 1440 × 1000 CSS pixels and device scale factor 1.
- State: Details and Design completed; AI provider active; Surrey AI selected; signed out; ChatGPT host not configured.
- Full comparison: `ai-provider-comparison.png`, source left, implementation right.
- Focused comparison: `ai-provider-comparison-detail.png`, corresponding three-card regions normalized to equal width, source left.
- The real local page was also inspected in the in-app browser. Browser warning/error logs were empty. The preview remains open at `http://127.0.0.1:8788/new`.

## Findings and fixes

1. P1, initial card layout: the shared label rule stacked icon, text and radio vertically. Added the component-scoped horizontal layout. Current desktop and mobile captures confirm correct alignment.
2. P2, mobile progress: the active dot overlapped the wrapped AI provider label at 320px. Reduced progress gaps and hid its decorative dot below 360px. Current 320px capture shows every step label and no horizontal overflow.
3. Typography: existing onboarding font family, 40px desktop heading, weight hierarchy and responsive wrapping retained. The generated mock uses a larger heading and broader content region; preserving the actual site's existing typography and 1100px content width is intentional for the user's consistency requirement.
4. Spacing: three full-width rows, aligned icons/radios, subtle radius, footer divider and orange right-aligned action match the mock's structure. Existing header dimensions and page padding are retained.
5. Colors: existing white/slate/orange tokens, warm selected fill, neutral unavailable badge, and visible native radio/focus states. No decorative raster approximations.
6. Assets: existing supplied brand logo and Phosphor Users/OpenAiLogo/Key icons. No new illustrative assets were needed; the mock is a reference, not a screenshot embedded as UI.
7. Copy: all three requested choices are present. ChatGPT text now accurately describes the Codex allowance, and “Setup required” reflects the prepared but unhosted service. Personal keys explain secure storage and provider charges.

No actionable P0/P1/P2 design findings remain. No open design questions or required follow-up polish.

## Functional verification

- Production build and client/Worker type checks passed after the implementation and guest-account guard.
- Six new browser tests passed: keyboard/responsive/reload behavior; guest-account gating; personal-key save and draft mode; failed-save recovery; confirmed ChatGPT device login; cancellation. Provider responses in these tests are synthetic.
- Six runtime tests passed: credential encryption/tamper rejection; account separation and encrypted restart; authenticated ephemeral inference; tool-request denial; capacity/login expiry; HTTP authorization and malformed/oversized requests.
- Five Worker integration tests passed, including authenticated identity forwarding, CSRF, confirmed login requirement, disconnect, model-response validation and secret-free recovery snapshots.
- Sixteen existing browser regression tests passed across portfolio, personalization, AI-editing, cloud-save/publish/recovery and TXT/PDF/DOCX/photo import flows after adding the provider step.
- The first full unit run had 154 passing tests and one assertion-format error in the new test (URL object versus string). That assertion was fixed and all five tests in its file passed.
- A subsequent full unit run was blocked by concurrent work in the shared checkout: `PortfolioRenderer.tsx` newly imported a not-yet-created `StudioPortfolio` module. It produced ten import-time failed suites and 65 passing tests. Those unrelated files were left intact. This is not a claim that the final shared checkout has a clean full unit suite.
- The installed Codex executable passed unauthenticated initialization/status. Docker is unavailable locally. The Docker build, Linux runtime, real device login and real model generation must be verified on the host before enabling ChatGPT for users.

## Delivery

Source changes are in the existing Portfolio Studio app. `chatgpt-bridge.zip` contains the standalone service, pinned Dockerfile, Compose definition, environment template, proxy example, tests and README. `chatgpt-setup.md` gives the operator's setup and final live checks. No production deployment was performed.

AI provider evidence base: C:/Users/joshh/Documents/Codex/2026-10-27/ad/outputs/. Final result: passed (local design QA).

Final verification update: the concurrent StudioPortfolio module has arrived. A fresh production build and full unit run now pass: 19 files, 155 tests. The earlier import-time blocker above is resolved. See C:/Users/joshh/Documents/Codex/2026-10-27/ad/outputs/ai-provider-qa.md for the consolidated report.

## ChatGPT removal — 27 October 2026
At the user's request, removed ChatGPT from onboarding and Settings, its Worker endpoints/configuration and the separate bridge source. Two choices remain: Surrey AI and API key. Old onboarding account choices normalize to Surrey AI. Production build, 229 unit tests and four provider browser tests passed; desktop, 768px, 390px and 320px captures verified without horizontal overflow. This supersedes the earlier three-option mock and backend setup instructions. Final result: passed.

---

# Reviewed designs and interactive canvas — 27 October 2026

## Scope and visual sources

The twelve reviewed concepts from `design-exploration/` now drive the Studio picker, editable canvas, preview, public HTML and static export. The exploration remains independently runnable. Existing saved template IDs remain supported. Original research and source accessibility notes remain in the exploration's reports; no additional claim of inspecting inaccessible references is made here.

Original mockups were compared with production-renderer desktop, mobile and full-page captures. Comparison boards are in `output/studio-integration/comparisons/`; individual captures are in `final-previews/`. Differences intentionally include factual CV category headings, a single visible name, and omission of repeated introduction prose.

## Canvas behavior

- Clearing text and leaving the field removes its rendered box. A wholly empty user-added text section also disappears. Blank fields no longer display “Click to add text”. Undo restores the content, including manually entered line breaks.
- Text, images, entries and sections have selection outlines, move controls, resize handles and keyboard controls. The corner scales text or images; side handles change wrapping width or height. Each pointer gesture is one undo step. Escape cancels a gesture; Shift locks direction, Alt bypasses alignment snapping, and arrow keys nudge (Shift for 10px).
- Users can add text boxes or images and adjust individual size, font, weight, case, alignment, line/letter spacing, colour and stacking. Page/section layout controls, section reordering, and optional header/navigation remain available.
- Canvas properties are optional additions to the existing version-1 document, stored separately from canonical CV facts. Desktop position/width are relative to the editing viewport, within the document's natural flow; mobile starts with content flow and inherited typography, with its own optional geometry. This is a responsive website editor, not an absolute-positioned graphics document. Deliberate overlaps remain possible when moving elements.
- Public and exported HTML receives the same saved presentation CSS. Editor controls never appear in the public output. No database migration, domain change, credential change or new infrastructure resource is required.

## Findings resolved

1. P1: Empty text remained as a dashed placeholder. Blank text now unmounts on blur; empty records and added text sections are removed without changing the original CV.
2. P1: Canvas interactions were limited to preset styling. Added direct pointer movement, wrapping/scaling handles, individual presentation controls, add-text/add-image tools and undoable deletion.
3. P1: Shrinking an image near the page bottom changed scroll position, which fed back into scaling. Resize gestures now exclude automatic scroll changes from their pointer delta.
4. P2: Removing a section heading left content in its former heading column. Heading-free sections now use the available content width.
5. P2: Small-screen editors started with a tiny scaled desktop canvas. New phone sessions start in mobile mode with the editing panel closed.
6. P2: Exact element colours were inconvenient to enter. Added a validated hexadecimal input alongside the native colour picker.
7. P2: Linked record headings inherited a decorative arrow's small type. The selector now targets the arrow only; actual linked titles retain their design's type scale.
8. P2: Desktop CSS specificity blocked some mobile composition rules. The shared scoping wrapper now has zero specificity, retaining each composition's intended responsive overrides.

## Validation and evidence

- Full automated suite: 258 tests passed in 21 files. After the final assertion/mobile-default adjustment, the 16 canvas regression tests passed again. Production build includes client and Worker type checking and passed.
- Canvas tests cover all twelve templates with all six CV fixtures, blank-field deletion, preservation of canonical CV data, independent breakpoints, save/schema round trips, design switching, reset/removal and safe CSS selectors/values. Existing design-switch tests cover 864 source/destination/profile combinations.
- Final browser matrix: 312 cases, zero failures. Twelve designs × six profiles × 1440/820/390/320 widths, plus long-content and missing-image extremes at 390. Checks cover entry/category preservation, names, overflow, title sizes and visible image loading. Evidence: `output/studio-integration/canvas/browser-matrix.json`.
- Real browser gestures verified moving/scaling text, scaling an uploaded image, keyboard nudging, delete/undo/redo, multiline Enter input, clearing on blur, exact colour/typeface edits and reload. Margin/Outline switching retained all fourteen synthetic Alex Morgan CV entries, the custom text, image dimensions and individual text styles.
- An editable-source download was imported into the frozen final build at port 8796. The isolated local Worker/D1 saved and reloaded the canvas, published it, and republished another position edit. No synthetic portfolio was published to production.
- Published desktop output retained Fraunces at 84px, colour `#184b3c`, the saved 24px vertical offset, custom text and all fourteen entries. Mobile inherited typography, used its separate 1px offset, and had no overflow. Public HTML had zero canvas controls.
- The downloaded static website was served independently at port 5198 and inspected. It retained the custom CSS, fourteen entries and its bundled, correctly rendered image. Canonical student data was absent from the public website JSON.
- Evidence: `output/studio-integration/canvas/{moved-and-scaled,image-scaled,editor-mobile,published-desktop,published-mobile,export-image}.jpg`, `publishing.json`, editable source and website archives.

Final local design/functional result: passed. The deployment verification below records the actual production release separately.

## Production verification

- Existing Cloudflare Pages project `portfolio-studio`, branch `main`: canvas release `4b8a9382`, followed by final release `65675c81` containing one additional navigation-number wrapping fix. No production migration was run.
- Canonical origin `https://portfolio-studio-1uu.pages.dev`: `/`, `/designs` and `/new` returned 200 and exactly matched the frozen final build HTML. Main and editor JavaScript/CSS matched SHA-256 hashes. Evidence: `canvas/live-release-verification.json`.
- Final navigation fix: the number span no longer shrinks/wraps beside long labels. Local desktop and mobile checks passed, the production build passed again, and the live desktop capture confirms “03” remains on one line.
- Live browser check used a synthetic, device-local draft only. Clearing and leaving a text box removed its section; undo restored both lines. A real pointer drag changed the title position to 165px/17px; corner scaling changed its size from 84px to 72px and width to 583px. Undo restored 84px, redo restored 72px, and reload preserved the layout with all fourteen CV entries.
- A fresh phone session selected the mobile canvas automatically. It retained the separate 1px mobile offset and 46.8px inherited title size, with 375px content width and 375px scroll width. No new browser errors appeared during the final live interactions.
- Final proof: `canvas/live-canvas-desktop.jpg`, `canvas/live-canvas-mobile.jpg` and `canvas/live-interactions.json`. The deployed editor is left open for review.

Final result: **passed and deployed**. Existing authentication, storage resources, domains and published links remain in place.

---

# Authentication and tagline cleanup — 27 October 2026

Local implementation verified; not deployed. Removed decorative eyebrow copy
from auth, dashboard, designs and publishing, plus the promotional auth/dashboard/
designs subheadings. Functional field labels and guest-key recovery remain.

Google Identity Services is loaded only when GOOGLE_CLIENT_ID is configured.
New Google accounts need no password/recovery form; guest upgrades preserve the
existing owner ID and public addresses. Existing password accounts require proof
once before linking. Existing, separate guest/account workspaces are not merged.

Validation: production frontend/Worker build and all 286 unit/API tests passed.
Signed-token tests include signature, issuer, audience, expiry, nonce, verified
email, replay, account linking, guest upgrades and concurrent SQLite/D1 claims.
Five Google browser cases pass, along with the existing cloud account lifecycle
and four workshop resilience cases. A browser test assertion initially matched
its next=/designs query before navigation; it now checks the actual pathname,
and the five Google cases passed again against the final build.

Google browser tests simulate the external GIS callback only; they do not prove
real Google-console configuration or consent. The actual production code uses
Google's official script and server-side signature verification. Complete a real
Google signup/login/return check after configuring the client and deploying.
Setup is documented in README.md under Google sign-in setup.

Auth screenshots at 1440, 390 and 320 pixels are under output/google-auth-final/;
these use the simulated Google button. Actual unconfigured auth, designs and
dashboard captures at 1440 and 390 pixels are under output/google-auth-visual/.
The six layouts had no horizontal document overflow or page errors. Screenshots
were inspected, and auth keyboard focus was checked. Existing publishing desktop
and mobile screenshots are under output/google-auth-browser/. No animation added.
The isolated local preview on port 8796 served the exact final dist/index.html.
No production resources, settings or live routes were changed during this task.

### Google setup and live deployment — 27 October 2026

Following the implementation above, created the dedicated Google Cloud project
`surrey-ai-portfolio-studio` and the `Portfolio Studio web sign-in` web client.
The user approved policy acceptance, OAuth client creation and publication.
Google Auth Platform now shows External / In production. The authorised origin
is the existing `https://portfolio-studio-1uu.pages.dev`; no redirect URI or
client secret is used. Branding includes the live homepage and privacy page.

Configured `GOOGLE_CLIENT_ID` as an encrypted binding in the existing Cloudflare
Pages `portfolio-studio` production environment and deployed the previously
validated build: `4d383c4f`. Canonical `/api/auth/google/config` returns the
expected public client ID. The live privacy notice includes Google sign-in,
the official Google button renders without browser errors, and clicking it
opens Google's account chooser requesting only `openid email profile`.
The deployment-specific hostname returns 404 for the auth API, consistent with
the Worker's existing canonical-host restriction; canonical routes were checked.

Evidence is under `output/google-setup/`: client creation, publication approval,
production status and live sign-in screenshots. A real completed sign-in,
existing-account linking and returning to the same workspace remain pending
the user's account interaction. The Google chooser is left open for that check.


### Account-only workshop release — 27 October 2026

AccountRequired gates onboarding, dashboard, editor, publish, settings and admin
routes while preserving the intended URL and selected design through sign-in.
Public pages/design browsing remain open. New onboarding saves portfolios and
photos to the account before opening the editor; private creation notes transfer
with the saved project. AI-provider completion now awaits that cloud save.
Guest creation/restoration return account_required, old guest sessions are
rejected and editing-key UI has been removed. Email/password recovery codes
remain separate from retired guest editing keys.

Validation: production frontend/Worker build, 285 unit/API tests and 48 distinct
browser cases passed. The 11-case workshop suite covers Google callback UX,
account route guards, password recovery, image privacy, offline exports, lost
responses and 70 simultaneous account lifecycles. The 37-case authenticated
editing suite covers CV import, photos, twelve responsive designs, AI editing,
scratch briefs and direct editing. Older guest/local-draft expectations were
updated; the four affected assertions and a resize/focus timing check passed on
focused reruns. All other cases passed against the final source build.
Desktop/mobile screenshots were visually reviewed, including 320px sign-up
with visible Google-button keyboard focus and the live production sign-in page.
No private editing-key link remains.

Deployed build 3f249b86 to the existing portfolio-studio Pages project. Canonical
/auth references index-B2YteyI3.js; the deployment-host asset hash matches the
local tested artifact. Canonical config advertises accountRequired=true and
guestPublishing=false; both deprecated guest endpoints return 403. Google client
configuration is preserved and a real Google-linked account exists. The existing
/p/joshua-knott-3 remains accessible. Deployment-host app routes intentionally
return 404 under the existing canonical-host restriction.

The authorised cleanup removed 141 guest users and their 141 archived projects;
there were no active guest portfolios. Before/after counts confirm all 385
registered accounts, 224 account projects (including archived history) and five
public links are retained. Guest user count is zero.

Live rehearsal b36c1bd6-e0bd-47a1-aa2f-bbfbedaef216 passed 70 signups, 70 returning
logins, 70 creates, 70 save/replay cycles, 70 publish/replay cycles, 70 public
reads and 70 republishes. A real provider AI colour edit passed in 1.6 seconds.
All 70 synthetic accounts and their portfolios were removed afterward using
exact run IDs and their unique test-email prefix; protected counts are restored.
The first cleanup SQL hit D1's LIKE-pattern limit without changing data; the
retry used the same exact IDs plus prefix/suffix checks and succeeded.

AI limits remain unchanged: 60 edits/student/day, 3,000 shared/day, three enabled
providers, $9 daily/total paid cap. At final check: 276 edits used/reserved and
$0.139494 recorded paid usage; 2,724 shared requests and about $8.86 remain.
Current browser login is not an administrator; existing joshhknott@gmail.com
admin access is preserved. No provider credentials, database or domains moved.
Evidence: output/account-only/, output/account-only-browser/,
output/account-only-fixed/, output/account-only-focus/ and the live rehearsal's
results.json under output/workshop-readiness/.


### Workshop allowance update — 27 October 2026

Confirmed joshischampion@gmail.com already has administrator access. Changed only
admin:ai:config.pool.userDailyRequests from 60 to 90 in production D1. Verified
90 after the update; the shared 3,000/day allowance and $9 paid cap remain.
Redeployed the tested build as 0733af13 and verified the canonical sign-in page,
account-only API configuration and deployment asset hash. No code changes.


### Shared workshop allowance update — 27 October 2026

Production configuration verified: 90 edits/student/day, 6,600 shared/day, and
6,600 requests/day on zen-primary. Both paid caps remain exactly $9 (daily and
total). Updated only these request-limit fields in the existing D1 config. The
live /api/ai/providers response confirms the primary limit is 6,600; each AI
request reads the stored configuration, so this setting is active immediately
without rebuilding or deploying application code. Account-only access and
shared AI availability were also checked on the canonical production origin.
