###### Overview

A section header for a screen. It has an optional line on top, a title, a lead and a caption on the start side, and an actions area on the end side. It has no script.

- When `HasSeparator` is `True` (the default), a horizontal line is shown above the header. The line uses `--color-border`. When `False`, the line is not rendered.
- **Title** uses the `heading2` style. **Lead** is bold. **Caption** is light.
- **Title**, **Lead**, and **Caption** are stacked with `--space-xs` between them and take the remaining width. Long words wrap instead of widening the block. **Actions** keeps its own width and sits at the end edge, `--space-base` (16px) away from the text.
- When the line is shown, `MarginTop` and `MarginBottom` set the space above and below the line, and the block itself has no margin. When `HasSeparator` is `False`, they set the margin above and below the block instead. They use `SapphireSize` steps: `none` (0), `xs` (4px), `s` (8px), `base` (16px), `m` (24px), `l` (32px), `xl` (40px). Other values add no space. `MarginTop` defaults to `l` and `MarginBottom` to `base`.

<hr>

###### Input parameters

| Name            | Type           | Description                                                                                                                                                  |
| --------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ExtendedClass` | `Text`         | Extra CSS classes added to the component root.                                                                                                               |
| `HasSeparator`  | `Boolean`      | When `True`, shows a horizontal line above the header. Written to `data-hasseparator`. Defaults to `True`.                                                   |
| `MarginBottom`  | `SapphireSize` | Space below the line (`none`, `xs`, `s`, `base`, `m`, `l`, `xl`). Without a line, space below the block. Written to `data-marginbottom`. Defaults to `base`. |
| `MarginTop`     | `SapphireSize` | Space above the line (`none`, `xs`, `s`, `base`, `m`, `l`, `xl`). Without a line, space above the block. Written to `data-margintop`. Defaults to `l`.       |
| `Theme`         | `Text`         | Optional space-separated theme tokens written to `data-theme`.                                                                                               |
| `Width`         | `SapphireSize` | Written to `data-width`. Defaults to `full`. No style reads it yet: the block always spans its container.                                                    |

<hr>

###### Placeholders

| Name      | Description                                                 |
| --------- | ----------------------------------------------------------- |
| `Title`   | Section title. Rendered in the `heading2` style.            |
| `Lead`    | Text under the title. Rendered in bold.                     |
| `Caption` | Supporting text under the lead. Rendered in a light weight. |
| `Actions` | Buttons or links for the section, aligned to the end edge.  |
