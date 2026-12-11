###### Overview

A text / numeric input with optional clear button, leading icon, validation message, and stepper controls. It masks and clamps values according to `Type` and `NumericOptions`, and can debounce `Change` while typing.

- `Type` controls input behaviour: `text` (free text, start-aligned), `integer` (digits only), or `decimal` (digits plus a decimal part limited by `DecimalScale`).
- For numeric types, display uses a comma as the decimal separator; the internal / emitted value uses a dot. While typing, the first `.` or `,` is the decimal mark; `integer` refuses both keys. Pasted text may carry thousands separators: when both `.` and `,` appear, the last one is the decimal mark (`1.234,56` and `1,234.56` give `1234.56`); one kind repeated is grouping (`1.234.567` gives `1234567`); a single separator is the decimal mark. A fractional part that the type cannot hold is dropped, not merged into the digits.
- When `HasSteps` is `True` (numeric types), minus / plus controls appear and `ArrowUp` / `ArrowDown` step by `Step`, respecting `Min` / `Max`.
- When `HasClear` is `True` and the field has content, a clear control is shown; activating it fires `Clear` (the consumer typically clears `Value`).
- On blur (and after the debounce window), the value is remasked, clamped to `Min`/`Max`, and `Change` is emitted if it changed. `Enter` flushes any pending debounce, commits, then fires `EnterKey`.
- When `IsValid` is `False`, the field is marked invalid and `ValidationMessage` is shown below it. Externally set values outside type/bounds rules are flagged via `data-isoutofbounds` (red border) without rewriting the value.

<hr>

###### Input parameters

| Name                | Type                          | Description                                                                                                                                                                                                                                                                    |
| ------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DebounceChange`    | `Integer`                     | Delay in milliseconds before `Change` fires while typing. `0` emits on every input. Blur / Enter always flush immediately.                                                                                                                                                     |
| `Enabled`           | `Boolean`                     | Enables or disables interaction. A disabled input cannot be focused, typed in or stepped, its controls leave the tab order, and it uses disabled styling.                                                                                                                       |
| `HasClear`          | `Boolean`                     | When `True`, shows a clear control while the field has content.                                                                                                                                                                                                                |
| `HasSteps`          | `Boolean`                     | When `True`, shows minus / plus steppers (intended for numeric types) and enables arrow-key stepping.                                                                                                                                                                          |
| `IconName`          | `Text`                        | Optional leading icon name. Empty string hides the icon and restores default start padding.                                                                                                                                                                                    |
| `IsValid`           | `Boolean`                     | When `False`, marks the field invalid and shows `ValidationMessage`.                                                                                                                                                                                                           |
| `MaxLength`         | `Integer`                     | Maximum character length. `0` (or less) means no limit. Applies to typing and truncates externally set values.                                                                                                                                                                 |
| `NumericOptions`    | `SapphireInputNumericOptions` | Bounds and precision for numeric types. See the structure below. Ignored for `text`.                                                                                                                                                                                           |
| `Placeholder`       | `Text`                        | Placeholder text shown when the field is empty.                                                                                                                                                                                                                                |
| `Size`              | `SapphireSize`                | Height, type, padding and icon preset. Supported: `xs` (24px, 11px type, 12px icons, 8px padding), `s` (30px, 13px type, 10px padding), `m` / `base` (36px, 14px type, 12px padding, default), `l` (44px, 16px type, 20px icons, 16px padding). Other values fall back to `m`. |
| `Type`              | `SapphireInputType`           | Input mode: `text`, `integer`, or `decimal`.                                                                                                                                                                                                                                   |
| `ValidationMessage` | `Text`                        | Message shown below the field while `IsValid` is `False`.                                                                                                                                                                                                                      |
| `Value`             | `Text`                        | Current value. Numeric consumers should treat the emitted value as using `.` as the decimal separator.                                                                                                                                                                         |
| `Width`             | `SapphireScale`               | Width preset for the input container (`auto`, `xs`–`xl12`, `full`, etc.).                                                                                                                                                                                                      |

<hr>

###### `SapphireInputNumericOptions` structure

Used when `Type` is `integer` or `decimal`. Empty / non-numeric `Min` or `Max` mean no bound.

| Property       | Type      | Description                                                                                           |
| -------------- | --------- | ----------------------------------------------------------------------------------------------------- |
| `DecimalScale` | `Integer` | Max digits after the decimal for `decimal` type. `0` (or with `integer`) disallows a fractional part. |
| `Max`          | `Text`    | Upper bound. Empty means no maximum. Steppers and commit clamp to this value.                         |
| `Min`          | `Text`    | Lower bound. Empty means no minimum. Steppers and commit clamp to this value.                         |
| `Step`         | `Decimal` | Amount added / subtracted by the steppers and `ArrowUp` / `ArrowDown`. Snapped to what the type holds (whole numbers for `integer`, multiples of 10^-`DecimalScale` for `decimal`, never below one unit), with a console warning when it changes. A step that would pass `Min` / `Max` stops at the bound. |

<hr>

###### Placeholders

| Name   | Description                                                        |
| ------ | ------------------------------------------------------------------ |
| `Hint` | Optional helper text rendered below the field (hidden when empty). |

<hr>

###### Events

| Name       | Description                                                                                          | Arguments                               |
| ---------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `Change`   | Fired when the committed value changes (after debounce while typing, or immediately on blur / step). | `Identifier` (`Text`), `Value` (`Text`) |
| `Clear`    | Fired when the clear control is activated (click or `Enter`).                                        | `Identifier` (`Text`)                   |
| `EnterKey` | Fired when `Enter` is pressed, after any pending change has been flushed.                            | `Identifier` (`Text`), `Value` (`Text`) |
