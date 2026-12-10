###### Overview

An inline alert banner that shows an intent icon, a free-form `Content` placeholder, and an optional `Actions` placeholder. `Intent` is a `SapphireIntent` value; the matching icon and `SapphireColor` are shared with Status, Toast, and other feedback components. `Shape` is a `Shape` value that controls corner radius.

- The component inserts the intent icon before the `Content` placeholder, then places the `Actions` placeholder immediately after it.
- `Content` grows to fill remaining width, which pushes `Actions` to the trailing end of the bar. The icon, `Actions`, and the close button line up with the first line of `Content`: a one-line bar looks centred, and when `Content` wraps they stay on that first line, at the top.
- When `HasClose` is `True`, an `x` button is rendered as the last item of the bar, at the inline end (right in left-to-right layouts, left in right-to-left). Clicking it fires `Close`.
- When the bar is too narrow for `Content` to keep at least 160px (or its whole text, if shorter) next to `Actions`, `Actions` move to their own line below `Content`, aligned with it, and the root gets `data-stacked="true"`. The close button stays on the first line. This is checked again whenever the bar or `Actions` change size.
- `Intent` accepts `none`, `info`, `warning`, `success`, or `error`, and is written to `data-intent` on the root. `none` gives a neutral bar (solid: `neutral-9` background with white text; `light`: `neutral-1` background, `neutral-4` border, `neutral-10` text) that keeps the info icon. Empty and unknown values fall back to `info`.
- `Shape` accepts `rounded` (`Rounded`: pill, default), `soft` (`SoftRounded`: 8px radius), or `none` (`Sharp`: square corners). Unknown values fall back to `rounded`. `rounded` adds inline padding so the icon and close button stay clear of the curved ends.
- Default colouring uses the solid `SapphireColor` tokens (`info`, `warning`, `success`, `error`). Text, links, buttons, and icons are white (`neutral-0`), except `warning`, which uses `neutral-10`. Pass `Theme` containing `light` for the tinted background / dark text treatment. With `light`, `warning` text, links, and buttons use `neutral-10` for contrast; its icon and close button use `warning-dark`.
- `parametersChanged` re-reads the live host and placeholders, then updates intent, shape, size, theme, enabled state, the close button, and the stacked layout.

<hr>

###### Input parameters

| Property        | Type             | Description                                                                                                                                                                                                                                                   |
| --------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Enabled`       | `Boolean`        | Enables or disables the close button. Disabled close controls are not clickable. Defaults to `True`.                                                                                                                                                          |
| `ExtendedClass` | `Text`           | Extra CSS classes added to the root, after `alertbar`.                                                                                                                                                                                                        |
| `HasClose`      | `Boolean`        | When `True`, renders a close (`x`) button at the inline end of the bar. Defaults to `False`.                                                                                                                                                                  |
| `Identifier`    | `Text`           | Optional identifier written to `data-identifier` on the root and passed back in `Close`.                                                                                                                                                                      |
| `Intent`        | `SapphireIntent` | Semantic intent: `info`, `success`, `warning` or `error`. Icons and colours follow the shared `SapphireColor` list. `None` uses neutral colours with the info icon. Defaults to `Info`.                                                                       |
| `Shape`         | `Shape`          | Corner style. `Rounded` is a pill (default); `SoftRounded` uses an 8px radius; `Sharp` removes rounding. Unknown values fall back to `rounded`.                                                                                                               |
| `Size`          | `SapphireSize`   | Size preset. Type follows the component font tokens, and the icon, gap, padding and close button scale with it: `xs` (11px type, 12px icon, ~26px tall), `s` (13px, 16px, ~37px), `m` (14px, 20px, ~49px, default), `l` (16px, 24px, ~61px). Defaults to `M`. |
| `Theme`         | `Text`           | Optional theme tokens (space-separated), written to `data-theme`. `light` uses tinted semantic backgrounds and dark text. Empty / omitted uses the solid semantic colours.                                                                                    |
| `Width`         | `SapphireSize`   | Width preset (`auto`, `xs` to `xl7`, `full`, ...), written to `data-widthcomponent`. Defaults to `Full`. At narrow widths `Actions` move below `Content` (see above).                                                                                         |

<hr>

###### Placeholders

| Name      | Description                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `Content` | Main message area. Grows to fill remaining width so `Actions` sits at the end of the bar.                                         |
| `Actions` | Optional trailing actions. Placed immediately after `Content`, or on their own line below it when the bar is too narrow for both. |

<hr>

###### Events

| Name    | Description                                                                |
| ------- | -------------------------------------------------------------------------- |
| `Close` | Fired when the close button is clicked. Passes `Identifier` (`Text`) back. |
