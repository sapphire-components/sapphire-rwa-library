###### Overview

An inline status indicator that shows a semantic icon and label. `Intent` is a `SapphireIntent` value; the matching icon and `SapphireColor` are shared with Toast and other feedback components.

- The component generates the icon and label into the `.status` root; there is no content placeholder.
- `Intent` accepts `info`, `warning`, `success`, or `error`, and is written to `data-intent` on the root. `none` and unknown values fall back to `info`.
- Icon and text inherit the `SapphireColor` for that intent (`info`, `warning`, `success`, `error`).

<hr>

###### Input parameters

| Property | Type             | Description                                                                                                                                      |
| -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Label`  | `Text`           | Text shown next to the icon.                                                                                                                     |
| `Intent` | `SapphireIntent` | Semantic intent: `info`, `success`, `warning` or `error`. Icons and colours follow the shared `SapphireColor` list. `none` falls back to `info`. |
| `Size`   | `SapphireSize`   | Icon size preset. Defaults to `m` (24px). `s` uses a 16px icon and a 12px label.                                                                 |
