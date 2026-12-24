###### Overview

Restyles the OutSystems **Button** widget. Keep the platform `btn` class and add modifiers in **Style Classes**. Combine at most one appearance, one size, and one shape.

- With `btn` only, the control is the secondary / neutral button: 36px min-height, 14px type, 4px corners, an inset border (`--color-border`), and a `--color-neutral-1` hover fill.
- Keyboard focus (`:focus-visible`) is an inset stroke. It stays inside the button, including when a parent clips with `overflow: hidden`. Mouse clicks do not show it.
- Icons (`.svg-icon`) inherit the button colour and scale with the size class (20px at the default size).
- Consecutive buttons (`.btn + .btn`) pick up an inline-start gap from the theme. When the buttons may wrap to more than one line, put them in a container with the `btn-row` class: it spaces rows and columns by 8px and replaces that inline-start gap.
- A label that wraps keeps 4px of padding above and below. Icons and `btn-icon` buttons do not shrink in tight flex rows.
- The platform loading spinner (`span.btn-animation`) is hidden.

<hr>

###### Additional CSS classes

Add these on the Button **Style Classes** property together with `btn`. Omit appearance, size, or shape to keep the defaults above.

| Name                        | Description                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `btn-primary`               | Filled primary. White label and icon. Hover uses `--color-primary-dark`.                                                                                                 |
| `btn-tertiary`              | Ghost: no fill and no border. Hover tints with 10% of the current text colour.                                                                                           |
| `btn-transparent`           | Ghost with a `currentColor` border. Inherits text colour. Hover tints with 10% of the current colour.                                                                    |
| `btn-destructive`           | Filled danger. White label and icon. Hover uses `--color-red-dark`.                                                                                                      |
| `btn-destructive-secondary` | Outlined danger: white fill, red border and text. Hover uses `--color-red-lightest`.                                                                                     |
| `btn-link`                  | Text link look: no fill and no border. Label and icon use `--color-primary`; hover uses `--color-primary-dark`. A `.text-primary` label inside it follows the hover too. |
| `btn-icon`                  | Icon-only square, as wide as the component height of its size: 24px with `btn-xsmall`, 30px with `btn-small`, 36px by default, 44px with `btn-large`.                    |
| `btn-xsmall`                | 24px min-height, 11px type, 12px icons, 8px inline padding, 4px icon gap.                                                                                                              |
| `btn-small`                 | 30px min-height, 13px type, 16px icons, 10px inline padding.                                                                                                             |
| `btn-large`                 | 44px min-height, 16px type, 24px icons, 16px inline padding.                                                                                                             |
| `btn-sharp`                 | Square corners (`border-radius: 0`).                                                                                                                                     |
| `btn-rounded`               | Pill corners (`border-radius: 100px`).                                                                                                                                   |
