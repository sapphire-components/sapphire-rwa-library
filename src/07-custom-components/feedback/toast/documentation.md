###### Overview

A global toast notification service (`SapphireRWALibrary.Toast`) that shows stacked messages at the top centre of the screen. It is not a screen widget: call it from client logic to create or clear notifications.

- Toasts are mounted into `#transitionContainer` inside a fixed `.toast` stack (centred, below the top of the viewport). Newer messages are prepended above older ones.
- Each toast shows a severity icon, optional `Title`, `Body` (HTML), an optional close affordance, and a progress bar that tracks `TimeToLive`.
- `Severity` is a `SapphireSeverity` value: `info`, `error`, `success`, or `warning`, written to `data-severity` on each toast. `default` and unknown values fall back to `info`. Icons and colours follow the shared `SapphireColor` list.
- When `TimeToLive` is greater than `0`, the progress bar runs for that many seconds and then dismisses the toast. When it is `0`, the toast stays until the user dismisses it.
- Clicking the toast (or its close control when `HasClose` is `True`) starts the removal animation. When the last toast is gone, the container is removed.
- When more than one toast is visible, a **Close all** button appears below the stack. Clicking it dismisses every remaining toast with the same removal animation. The button hides again as soon as fewer than two toasts are left.

<hr>

###### Actions

| Name                      | Description                                                        |
| ------------------------- | ------------------------------------------------------------------ |
| `CreateToastNotification` | Creates and shows a toast from a message object `ToastMessage`.    |
| `ClearToastNotifications` | Removes all toasts and tears down the toast container immediately. |

<hr>

###### Message structure (`ToastMessage`)

Passed to `CreateToastNotification`.

| Property     | Type               | Description                                                                                                                  |
| ------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `Body`       | `Text`             | Main content. Rendered as HTML (supports links and markup).                                                                  |
| `HasClose`   | `Boolean`          | When `True`, shows a close (`x`) icon. The whole toast is still dismissible by click either way.                             |
| `Severity`   | `SapphireSeverity` | Visual variant: `info`, `success`, `warning` or `error`. Icons and colours follow the shared `SapphireColor` list. `default` falls back to `info`. |
| `TimeToLive` | `Integer`          | Auto-dismiss duration in seconds. Drives the progress bar. `0` means no auto-dismiss (toast stays until clicked or cleared). |
| `Title`      | `Text`             | Bold title above the body. Empty string hides meaningful title text.                                                         |
