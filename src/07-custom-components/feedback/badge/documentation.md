###### Overview

A compact status label for short text such as a category, state, or tag. It is a presentation-only component: color, optional leading status dot, and corner shape are driven by inputs; the label content comes from the `Content` placeholder. `Color` is a `SapphireColor` value; `Shape` is a `Shape` value that controls corner radius.

- Default shape is a pill (`border-radius: 999px`). Use `Shape` to switch to rounded (`soft`) or square (`none`) corners.
- When `HasDot` is `True`, a small colored circle is rendered before the content, matching the active theme (`Intent`, else `Color`).
- Color themes map to semantic `SapphireColor` surfaces: `neutral`, `info`, `success`, `warning`, and `error`.
- `Intent` is a separate `SapphireIntent` setting. When it is not `none` it wins over `Color`; when it is `none`, `Color` is used.
- `Config` takes custom colors and label text, for migrating from the previous badge component. Each field that has a value overrides its input; empty fields fall back to `Color` and the `Content` placeholder.

<hr>

###### Input parameters

| Name      | Type             | Description                                                                                                                                                                                                                                                                                                                                |
| --------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Color`   | `SapphireColor`  | Semantic color theme.                                                                                                                                                                                                                                                                                                                      |
| `Config`  | `BadgeConfig`    | Optional overrides. See [Config](#config).                                                                                                                                                                                                                                                                                                 |
| `Enabled` | `Boolean`        | When `False`, shows the badge in the disabled colors (grey background, text, icon and dot), overriding `Color` and `Config` colors.                                                                                                                                                                                                        |
| `HasDot`  | `Boolean`        | When `True`, shows a leading status dot tinted to match the active theme (`Intent`, else `Color`).                                                                                                                                                                                                                                         |
| `Intent`  | `SapphireIntent` | Semantic theme: `none` (default), `info`, `success`, `warning` or `error`. Any value other than `none` wins over `Color`.                                                                                                                                                                                                                  |
| `Shape`   | `Shape`          | Corner style. Omit or leave default for a pill; `soft` uses a small radius; `none` removes rounding.                                                                                                                                                                                                                                       |
| `Size`    | `SapphireSize`   | Height, type, padding and icon preset. `xs2` (24px, 11px type, 12px icon, 8px padding, 4px dot), `xs` (24px, 11px type, 12px icon, 8px padding), `s` (30px, 13px type, 16px icon, 10px padding, default), `m` (36px, 14px type, 16px icon, 12px padding) or `l` (44px, 16px type, 20px icon, 16px padding). Other values fall back to `s`. |
| `Width`   | `SapphireScale`  | Width preset for the badge container (`auto`, `xs`–`xl12`, `full`, etc.). Text that does not fit is cut off with an ellipsis.                                                                                                                                                                                                              |

<hr>

###### Placeholders

| Name      | Description                                |
| --------- | ------------------------------------------ |
| `Content` | Text or markup displayed inside the badge. |

<hr>

###### Config

Every field is optional. Colors accept any CSS color, such as `#ff0000`, `red`, or `rgb(255, 0, 0)`.

| Field             | Overrides                       | When empty                                                        |
| ----------------- | ------------------------------- | ----------------------------------------------------------------- |
| `LabelText`       | The `Content` placeholder       | `Content` is shown.                                               |
| `LabelColor`      | Text color                      | The `Color` theme's text color.                                   |
| `BackgroundColor` | Background color                | The `Color` theme's background.                                   |
| `BadgeColor`      | Icon color and the `HasDot` dot | The icon inherits the text color; the dot uses the `Color` theme. |
