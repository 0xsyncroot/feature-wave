# Standard of the default control set

Checked 2026-12-22 against the published sources of twelve design systems and WCAG 2.2. "Rule" is what the set does; where systems differ the reason is given. `tests/prototype.test.ts` computes the contrast rows from tokens.css.

| Part | Rule | Based on |
|---|---|---|
| Typeface | Geist, weights 400 and 600; fallback system-ui | All Vietnamese letters, tabular figures, one variable file, OFL; measured against Inter, IBM Plex Sans, Noto Sans, Source Sans 3 (also fit), Be Vietnam Pro (no tabular figures), Figtree (96 Vietnamese letters missing) |
| Body text | 14/20 px with a pointer, 16/24 px on a phone | 14/20: Material 3, Fluent, Atlassian. 16: Material 3; under 16 px iOS Safari zooms into a field |
| Digits | Tabular everywhere | With its normal digits Geist sets the period of "7.100.000" against the 7 (seen in Chromium at 12 and 14 px); tabular digits do not, and columns line up |
| Type scale | 12/16, 14/20, 16/24, 20/28, 24/32. Nothing between | The steps Fluent, Atlassian, Ant and Radix share; line heights are multiples of 4 and never under 1.33, so stacked Vietnamese marks are not cut |
| Weight | 400 for text, 600 for titles, labels, buttons and the chosen item | Primer titles are 600; Fluent has both weights |
| Spacing | 4, 8, 12, 16, 24, 32, 48 | Base 4 in Fluent, Ant, Radix, Tailwind; main step 8 |
| Which controls | 70 patterns in 7 groups ([components.md](components.md)): every component that at least 40 of the design systems listed in the [Component Gallery](https://component.gallery/components/) have, except the plain image and heading, and the desktop table forms business products need: row actions, choosing, sorting, totals, groups, typing in cells, a fixed head | Counted 2026-12-22: button 115, select 80, modal 78, table 71, popover 49, dropdown menu 47, pagination 46, date picker 42 |
| Lists that open | Drawn by the set, never by the browser: 4 px under the control, same width for a select, rows as high as a control, the chosen item marked with a tick and weight, opens upward or to the left near an edge | A browser's own list ignores the page's font, corner and spacing |
| Icons | 24×24 line icons, drawn at 16 px, 20 px on a phone | [Lucide](https://lucide.dev), ISC licence |
| Control height | 32 px with a pointer, 40 px for a large button, 44 px on a phone | 32: Fluent, Ant, Radix, Primer. 44: Apple HIG, WCAG 2.5.5. Never under 24 (WCAG 2.5.8) |
| Row height | Table 40 px, 48 px on a phone; list row 48 px or more | Carbon, Radix, Fluent |
| Corner | 6 px control, 4 px badge and checkbox, 8 px card and menu, 12 px dialog | Atlassian; close to Primer and Ant |
| Line, depth | 1 px lines. Shadow only on what floats: menu, toast, dialog | Primer, Material 3, Atlassian |
| Contrast | Text 4.5:1, muted text too; control border 3:1; focus ring 2 px, 2 px away | WCAG 1.4.3, 1.4.11, 2.4.13. Primer's and shadcn's default field borders are under 3:1; this set does not copy that |
| Text width | 70 characters | GOV.UK, USWDS, WCAG 1.4.8 |
| Width | One break at 640 px; margin 16 px below, 24 px above; works at 320 px | Tailwind, Primer, GOV.UK; WCAG 1.4.10 |
| Motion | 100 ms on hover; none that starts by itself except loading; off with reduced motion | Primer, Atlassian |

## Laying a screen out

1. One accent colour, for the main action, the link and what is chosen. Grey does the rest. A status colour always comes with its word.
2. Order by size, weight and space first; a line second; a box last. A card only for a thing that is one unit among others, never a card inside a card.
3. Navigation is quieter than the work area.
4. One main action per screen. A button says what it does ("Gửi yêu cầu", not "OK"), and the next screen uses the same word.
5. The label is above the field, never only a placeholder. The error is below it and says how to fix it.
6. Numbers in a column are right-aligned with tabular figures (`ui-num`).
7. Two sizes of text do most screens: body and one title. Small text is for dates, codes and hints.
8. Left out on purpose, because they read as a generated page: decorative gradients, glass blur, a shadow on every card, an icon in a tinted circle on every row, small capital labels over titles, arrows on every button, sections that slide in.

Rules 1 (status with its word) and 5, and buttons that look like buttons, rest on standards or usability research (WCAG; Nielsen Norman Group on [flat signals](https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/) and [placeholders](https://www.nngroup.com/articles/form-design-placeholders/)). Rules 2, 3 and 8 are the practice of current product teams ([Linear](https://linear.app/now/behind-the-latest-design-refresh), [Vercel](https://vercel.com/design/guidelines)), that is, taste.

Sources read: [Fluent](https://github.com/microsoft/fluentui/tree/master/packages/tokens), [Carbon](https://github.com/carbon-design-system/carbon/tree/main/packages), [Atlassian](https://atlassian.design/foundations), [Primer](https://primer.style/product), [Ant Design](https://github.com/ant-design/ant-design/tree/master/components/theme), [Radix Themes](https://www.radix-ui.com/themes), [shadcn/ui](https://github.com/shadcn-ui/ui), [Material 3 tokens](https://github.com/material-components/material-web/tree/main/tokens), [Polaris](https://github.com/Shopify/polaris-react), [GOV.UK](https://design-system.service.gov.uk), [USWDS](https://designsystem.digital.gov), [Apple HIG](https://developer.apple.com/design/human-interface-guidelines), [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Not confirmed: the Material 3 site itself could not be read (token files were), and the 16 px iOS rule comes from [CSS-Tricks](https://css-tricks.com/16px-or-larger-text-prevents-ios-form-zoom/), not from Apple.
