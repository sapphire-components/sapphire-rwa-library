###### Overview

A button-styled toggle used to pick one or more options. The widget root (`.buttonchoice`) wraps a `.buttonchoice-wrapper` (leading icon + `.buttonchoice-content` placeholder) and, when invalid, a `.validation-message` below it. Inputs are reflected as `data-*` attributes on the root (`data-isselected`, `data-enabled`, `data-allowmultiple`, `data-allowunselect`, `data-groupname`, `data-isvalid`, `data-intent`).

- Unselected, it matches a regular `.btn`. Selected (`IsSelected` = `True`) with `Intent` `none` uses the primary background and white text. Keyboard focus uses the same inset stroke as `.btn`.
- `Intent` is a `SapphireIntent` value. `info`, `warning`, `success`, and `error` use the tinted semantic surface when unselected and the solid semantic colour when selected. `default`, empty, `null`, or unknown values become `default` (`data-intent="default"`) and keep the regular colours. They do **not** fall back to `info`.
- A leading icon is hardcoded in the widget: `square` / `check-square` when `AllowMultiple` is `True`, `radio-button-light` / `radio-button-fill` when it is `False`. Set `data-theme="hide-icon"` on the root to hide it.
- Buttons that share a non-empty `GroupName` on the same document act as a group. When `AllowMultiple` is `False`, selecting one deselects the others via `setSelected`. When `AllowMultiple` is `True`, each button toggles independently and `AllowUnselect` is ignored.
- When `AllowMultiple` is `False` and `AllowUnselect` is `False`, the group behaves like radio buttons. Clicking or pressing Enter/Space on the selected button does not clear it and does not fire `Change`. Choosing another button in the group selects that button and clears the previous one. When `AllowUnselect` is `True`, clicking the selected button clears it.
- When `IsValid` is `False`, the wrapper is marked invalid and `ValidationMessage` is shown below it.
- `Change` receives the **new** selected state. Client logic should assign that value to `IsSelected` (not invert it).
- `parametersChanged` re-reads the live host and updates selected, enabled, group, allow-unselect, validity, and intent state.

<hr>

###### Input parameters

| Property            | Type             | Description                                                                                                                                                                                                                                                                                        |
| ------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AllowMultiple`     | `Boolean`        | When `True`, group members can stay selected together and `AllowUnselect` is ignored. When `False`, selecting one deselects peers.                                                                                                                                                                 |
| `AllowUnselect`     | `Boolean`        | Applies when `AllowMultiple` is `False`. When `False`, a selected button stays selected until another button in the same group is chosen. When `True`, clicking the selected button clears it.                                                                                                     |
| `Enabled`           | `Boolean`        | Enables or disables interaction. Disabled buttons are not focusable.                                                                                                                                                                                                                               |
| `GroupName`         | `Text`           | Groups ButtonChoices on the same document. Empty means the button is not grouped.                                                                                                                                                                                                                  |
| `IsSelected`        | `Boolean`        | Selected state. With `Intent` `none`, selected buttons use the primary background and white text.                                                                                                                                                                                                  |
| `IsValid`           | `Boolean`        | When `False`, marks the component invalid and shows `ValidationMessage`.                                                                                                                                                                                                                           |
| `Intent`            | `SapphireIntent` | Semantic intent. `None` (the default) keeps the regular colours. `Info`, `Success`, `Warning`, and `Error` use the semantic colours.                                                                                                                                                               |
| `Size`              | `SapphireSize`   | Height, type, padding and icon preset. Supported: `xs` (24px, 11px type, 12px icon, 8px padding), `s` (30px, 13px type, 16px icon, 10px padding), `m` / `base` (36px, 14px type, 20px icon, 12px padding, default), `l` (44px, 16px type, 24px icon, 16px padding). Other values fall back to `m`. |
| `ValidationMessage` | `Text`           | Message shown below the wrapper while `IsValid` is `False`.                                                                                                                                                                                                                                        |

<hr>

###### Placeholders

| Name      | Description                         |
| --------- | ----------------------------------- |
| `Content` | Element to be displayed as content. |

<hr>

###### Events

| Name     | Description                                                                              | Arguments                                                    |
| -------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `Change` | Fired when this button's selected state changes (user click or `setSelected` on a peer). | `Identifier(Text)`,`GroupName (Text)`,`IsSelected (Boolean)` |

<!--
<hr>

###### Client methods

| Name                      | Description                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setSelected(isSelected)` | Applies the selected state, swaps the leading icon, and fires `Change`. If selecting and `AllowMultiple` is `False`, deselects peers in the same `GroupName`. `AllowUnselect` does not block `setSelected(false)`. |
| `getSelected()`           | Returns the current selected state.                                                                                                                           |
-->
