###### Overview

A layout helper that wraps a platform `Input` placed in a placeholder. The input itself is not part of the helper: `InputWrapper` only augments the native field with optional clear behaviour, a leading icon, sizing, and alignment through CSS and JavaScript.

- Place a Service Studio native `Input` in the `Input` placeholder. The helper finds that input at runtime and wires behaviour around it.
- When `HasClear` is `True` and the field has content, a clear control is shown beside the input; activating it (click or `Enter` / `Space`) fires `Clear`. The consumer is responsible for clearing the input value.
- When `IconName` is set, a leading icon is rendered at the start of the input.
- When the wrapped input is a password field, an eye control is rendered at the end. It shows `eye-closed` while the value is masked and `eye-fill` while the value is visible. Activating it toggles between the two. The control stays at the end when a clear control is also shown.
- When `HasPasswordStrength` is `True`, a three-step meter is shown under the wrapped input, whatever input type sits in the placeholder. An empty value leaves the steps neutral. A weak value fills one red step, a medium value fills two yellow steps, and a strong value fills three green steps. The caption reads Weak, Medium, or Strong.
- `AlignToEnd` flips the input text alignment to the end edge (logical; respects RTL).
- `Size` and `Width` control the field’s height / padding presets and container width.
- While `Enabled` is `False`, the input looks and behaves disabled: it is read-only, skipped by `Tab`, marked `aria-disabled`, and the clear control does not fire `Clear`. Its original `readonly` and `tabindex` are restored when `Enabled` returns to `True`.
- When `EnableTextAssistance` is `True`, capitalization, completion, correction, spellcheck, and predictive text stay as the screen author set them on the input. When `False`, the helper turns those off on the wrapped input, and restores the author's attributes if it returns to `True`.
- After the clear control fires `Clear`, focus moves back to the input.

<hr>

###### Input parameters

| Name                   | Type            | Description                                                                                                                                                                                          |
| ---------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AlignToEnd`           | `Boolean`       | When `True`, aligns the input text to the end edge (`text-align: end`). When `False`, text aligns to the start.                                                                                      |
| `EnableTextAssistance` | `Boolean`       | When `True`, leaves assistive input behaviour to the screen author. When `False`, turns off `autocapitalize`, `autocomplete`, `autocorrect`, `spellcheck`, and predictive text on the wrapped input. |
| `Enabled`              | `Boolean`       | Enables or disables the field. When `False`, applies disabled styling, blocks input interaction, and disables clear.                                                                                 |
| `HasClear`             | `Boolean`       | When `True`, shows a clear control while the wrapped input has content.                                                                                                                              |
| `HasPasswordStrength`  | `Boolean`       | When `True`, shows a password strength meter under the input for any input type in the placeholder.                                                                                                  |
| `IconName`             | `Text`          | Optional leading icon name. Empty string hides the icon.                                                                                                                                             |
| `Size`                 | `SapphireSize`  | Height, font size and padding preset for the input, from the component tokens: `xs` (28px / 12px), `s` (32px / 13px), `l` (44px / 14px). Other values keep the default (36px / 14px).                |
| `Width`                | `SapphireScale` | Width preset for the wrapper (`auto`, `xs`–`xl12`, `full`, etc.).                                                                                                                                    |

<hr>

###### Placeholders

| Name    | Description                                                                  |
| ------- | ---------------------------------------------------------------------------- |
| `Input` | The platform input to enhance. Not owned by the helper; observed at runtime. |

<hr>

###### Events

| Name       | Description                                                                                                   | Arguments                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `Clear`    | Fired when the clear control is activated (click or `Enter` / `Space`). Clear the input value in the handler. | `Identifier` (`Text`)                                    |
| `Strength` | Fired when the measured password strength changes. The first reading does not fire.                           | `Level` (`Text`): `empty`, `weak`, `medium`, or `strong` |
