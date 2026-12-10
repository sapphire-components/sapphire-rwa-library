###### Overview

An inline status indicator that shows a semantic icon and label. `Intent` is a `SapphireIntent` value; the matching icon and `SapphireColor` are shared with Toast and other feedback components.

- The component generates the icon and label into the `.status` root; there is no content placeholder.
- `Intent` accepts `none`, `info`, `warning`, `success`, or `error`, and is written to `data-intent` on the root. `none` shows a neutral grey status with the info icon. Empty and unknown values fall back to `info`.
- Icon and text inherit the `SapphireColor` for that intent (`info`, `warning`, `success`, `error`).

<hr>

###### Input parameters

| Property | Type             | Description                                                                                                                                                                                                                                                                                                                      |
| -------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Label`  | `Text`           | Text shown next to the icon.                                                                                                                                                                                                                                                                                                     |
| `Intent` | `SapphireIntent` | Semantic intent: `none`, `info`, `success`, `warning` or `error`. Icons and colours follow the shared `SapphireColor` list. `none` is neutral grey with the info icon.                                                                                                                                                           |
| `Size`   | `SapphireSize`   | Height, type, gap and icon preset from the component tokens: `xs` (24px, 11px type, 12px icon), `s` (30px, 13px type, 16px icon), `m` (36px, 14px type, 16px icon, default), `l` (44px, 16px type, 20px icon) or `xl` (54px, 16px type, 24px icon). Height is a minimum, so long labels can wrap. Other values fall back to `m`. |
