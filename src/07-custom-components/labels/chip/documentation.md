###### Overview

A compact, interactive element used to represent an attribute, filter, selection, or action. Chips can be clickable, selectable (toggle), and optionally include a leading icon and a remove button.

The `Chip` enhances a root element containing a `.chip-content` node. Based on its configuration it wires up click, toggle, and remove interactions, reflects its state through `data-*` attributes, and manages the appropriate ARIA roles and keyboard support.

- `Shape` is a `Shape` value that controls corner radius. The default is `soft` (4px); `rounded` makes a pill and `none` removes rounding.
- `Intent` is a `SapphireIntent` value that colors the chip **only while it is selected**, using the same light surface and dark label as Badge. Unselected chips stay neutral. `none` keeps the neutral grey selected look.

<hr>

###### Input parameters

| Property       | Type             | Description                                                                                                                                                                                                                                                   |
| -------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Enabled`      | `Boolean`        | Enables or disables all interaction. Disabled chips are not focusable.                                                                                                                                                                                        |
| `HasRemove`    | `Boolean`        | Renders a trailing remove button.                                                                                                                                                                                                                             |
| `Icon`         | `Text`           | Optional leading icon name rendered before the content.                                                                                                                                                                                                       |
| `Intent`       | `SapphireIntent` | Semantic color applied only when the chip is selected: `none` (default), `info`, `success`, `warning` or `error`.                                                                                                                                             |
| `IsClickable`  | `Boolean`        | Makes the whole chip act as a button firing `Click`.                                                                                                                                                                                                          |
| `IsSelectable` | `Boolean`        | Makes the chip a toggle that fires `Toggle` and tracks selected state.                                                                                                                                                                                        |
| `IsSelected`   | `Boolean`        | Initial selected state (only meaningful when `IsSelectable`).                                                                                                                                                                                                 |
| `Shape`        | `Shape`          | Corner style: `soft` (default, 4px), `rounded` (pill) or `none` (square).                                                                                                                                                                                     |
| `Size`         | `SapphireSize`   | Height, type, padding and icon preset. `xs` (24px, 11px type, 12px icons, 8px padding, default), `s` (30px, 13px type, 10px padding), `m` (36px, 14px type, 12px padding) or `l` (44px, 16px type, 20px icons, 16px padding). Other values fall back to `xs`. |

<hr>

###### Placeholders

| Name      | Description                         |
| --------- | ----------------------------------- |
| `Content` | Element to be displayed as content. |

<hr>

###### Events

| Name     | Description                                                               |
| -------- | ------------------------------------------------------------------------- |
| `Remove` | Fired when the remove button is activated.                                |
| `Click`  | Fired when a clickable chip is activated (click or `Enter`/`Space`).      |
| `Toggle` | Fired when a selectable chip is toggled; receives the new selected state. |
