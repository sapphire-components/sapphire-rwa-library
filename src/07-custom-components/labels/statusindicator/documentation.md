###### Overview

A compact label for a status or category. Colour comes from `Intent`, or from `Color` while `Intent` is `none`, and height from `Density`. When `HasOptions` is `True`, the status indicator becomes a button with a chevron that opens a popover holding the `Options` placeholder, so it can be used to change a status in place.

- The label shows the `Label` placeholder as is. Its case is not changed.
- `none` intent is a neutral grey status indicator (or the `Color` theme when set). `info`, `success`, `warning` and `error` use the matching `SapphireColor` light background and dark text.
- Long text wraps. Set `Clamp` to cut it after that many lines with an ellipsis, and `Width` or `MaxWidth` to limit how wide the status indicator gets.
- With `HasOptions`, click or press `Enter`, `Space` or `ArrowDown` to open the popover. `ArrowUp`/`ArrowDown`, `Home` and `End` move between items, and `Tab` stays inside the popover. `Escape` closes it and returns focus to the status indicator.
- The popover closes when a link, a button or an `.overlay-item` inside it is clicked, or on a click outside. Form controls inside it do not close it.
- When `HasRemove` is `True`, an `x` button is added as the last item of the status indicator (after the chevron when `HasOptions` is also `True`). Clicking it, or pressing `Enter` or `Space` on it, fires `Remove` and does not open the popover. The component does not hide the status indicator itself: handle `Remove` to take it out of the list.

<hr>

###### Input parameters

| Name         | Type              | Description                                                                                                                                                               |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Color`      | `SapphireColor`   | Colour theme used while `Intent` is `none`: `neutral`, `info`, `success`, `warning` or `error`. Empty keeps the neutral grey status indicator.                                         |
| `Clamp`      | `Integer`         | Number of lines shown before the label is cut with an ellipsis. Empty or `0` shows all lines.                                                                             |
| `Density`    | `SapphireDensity` | Height, type and padding preset. `dense` (24px, 11px type, 8px padding), `compact` (30px, 13px, 10px), `default` (36px, 14px, 12px) and `comfortable` (44px, 16px, 16px). |
| `HasOptions` | `Boolean`         | When `True`, adds a chevron and opens the `Options` placeholder in a popover when the status indicator is activated.                                                                   |
| `HasRemove`  | `Boolean`         | When `True`, adds an `x` button at the end of the status indicator that fires `Remove`. Defaults to `False`.                                                                           |
| `Identifier` | `Text`            | Optional identifier written to `data-identifier` on the root and passed back in `Remove`.                                                                                 |
| `IconName`   | `Text`            | Icon shown before the label, from the icon sprite. Its size follows `Density` and it takes the label colour. Empty hides it.                                              |
| `MaxWidth`   | `Integer`         | Maximum width in pixels. Empty or `0` means no limit beyond the parent's width.                                                                                           |
| `Intent`     | `SapphireIntent`  | Semantic theme: `none`, `info`, `success`, `warning` or `error`. Any value other than `none` wins over `Color`. Unknown values fall back to `none`.                       |
| `Shape`      | `Shape`           | Corner style: `soft` (small radius, default), `rounded` (pill) or `none` (square corners).                                                                                |
| `Width`      | `SapphireSize`    | Fixed width preset (`xs2`–`xl12`, `full`). `auto` (default) sizes the status indicator to its content.                                                                                 |

<hr>

###### Placeholders

| Name      | Description                                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------------- |
| `Label`   | Text or markup shown inside the status indicator.                                                                                  |
| `Options` | Content of the popover, shown only when `HasOptions` is `True`. Any content works; use `.overlay-item` for menu rows. |

<hr>

###### Events

| Name     | Description                                                              |
| -------- | ------------------------------------------------------------------------ |
| `Remove` | Fired when the `x` button is clicked. Passes `Identifier` (`Text`) back. |
