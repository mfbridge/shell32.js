# Shell32.js API

[Quick start](../README.md) · [Runnable examples](EXAMPLES.md) · [Themes and visual checks](VISUALS.md)

Import the functions below from [shell32.js](../dist/shell32.js). Link [shell32.css](../dist/shell32.css) for styles. See the [CSS guide](CSS.md) for native controls without scripts.

[Windows](#windows) · [Canvas](#canvas) · [Commands](#commands) · [Dialogs](#dialogs) · [Existing markup](#existing-markup) · [Controls](#controls) · [Desktop](#desktop) · [Gallery behavior](#gallery-behavior) · [Events](#events)

## Windows

`const app = createWindow(options)` creates a centered window and mounts its shell. For a frame you already own, see [existing markup](#existing-markup).

| Option | Default | Behavior |
| --- | --- | --- |
| `title` | `'Application'` | Caption and accessible window label |
| `content` | Empty | One element to move into the client area. A direct canvas enables scaling |
| `parent` | `document.body` | Element to receive the shell root. The generated window still uses the viewport for layout |
| `focusTarget` | `content` | Initial and restored focus. Supply a focusable element. A canvas gets a tab stop if needed. A nonfocusable container falls back to the client area |
| `width`, `height` | `640`, `480` | Initial client size in CSS pixels, excluding the caption, menus, toolbar and status bar |
| `theme`, `pixels` | `'98'`, `true` | [Theme ID and pixel rendering](VISUALS.md#choose-a-theme) |
| `resizable` | `true` | Enables resize handles and a status grip. Maximize is independent |
| `scaling` | `'fit'` | Canvas display mode |
| `menu`, `toolbar` | `[]`, `[]` | Menu groups and toolbar commands. Empty arrays hide the respective bars |
| `status` | `''` | Initial status text. Use `null` to hide the bar |
| `onClose()` | Optional | Return `false` synchronously to veto a close request |
| `onStateChange(state)` | Optional | Runs on transitions between `normal`, `minimized` and `maximized` |
| `onMenuChange(open)` | Optional | Boolean for the application menu bar. A selected command starts before the close notification |
| `onResize(size)` | Optional | Canvas layout callback. It can run during construction, before `createWindow` returns |

### State and lifetime

`app.root`, `app.frame` and `app.client` are the shell, window and content elements. `app.dialogs` owns the modals. Use `app.signal` for listeners that should end with the window.

| Method | Effect |
| --- | --- |
| `minimize()`, `maximize()`, `restore()` | Change `app.state`. Minimize leaves the caption visible |
| `await app.fullscreen()` | Toggle fullscreen from a user gesture. Handle rejection |
| `close()` | Dispatch `win-before-close`, then call `onClose`. If allowed, hide the frame, emit `win-close` and destroy the window. [Async confirmation](EXAMPLES.md#confirm-close) |
| `destroy()` | Skip confirmation and close events. Abort listeners, disconnect observers and remove the shell. State becomes `'closed'` |

If the content is still in the client area, teardown restores its original position or detaches it if it had no parent.

## Canvas

Pass the canvas itself as `content`. The host sets its drawing buffer dimensions. Shell32.js changes only its CSS display size and uses pixelated rendering. `app.setScaling(mode)` and `onResize` apply only to a direct canvas. For other content, observe `app.client` with a `ResizeObserver` if needed.

| Mode | Display size |
| --- | --- |
| `native` | One CSS pixel per buffer pixel. Centers when space permits and scrolls when necessary |
| `fit` | Largest proportional size that fits, including fractional scales |
| `integer` | Largest whole-number enlargement that fits. Falls back to proportional shrinking below 1× |

`onResize({ width, height, scale, displayWidth, displayHeight })` reports the container size and rounded display size in CSS pixels. The [game example](EXAMPLES.md#game-canvas) maps pointer input to the drawing buffer.

For existing markup, `bindCanvas(canvas, { scaling, onResize })` returns `{ setScaling, destroy }`. Give the parent a definite size. The binder sets `data-win-scaling` on it. Call `destroy()` separately to disconnect observers and restore the canvas dimensions.

## Commands

`app.setMenu(groups, options)` takes `{ label, children }` groups. Children can be commands, nested groups or `null` separators. `app.setToolbar(items)` accepts commands and separators. Pass `[]` to clear either bar.

| Field | Use |
| --- | --- |
| `label` | Required text. `&File` underlines F, `&&` displays a literal ampersand. A tab separates the label from an inline shortcut |
| `run` | Function called with no arguments. Missing handlers disable leaf commands. Handle asynchronous errors inside the callback |
| `enabled` | Boolean or zero-argument function. Return `false` to disable |
| `checked` | Boolean or zero-argument function. Sets `aria-checked` on menu items and `aria-pressed` on toolbar buttons |
| `radio` | Use `true` with `checked` to show a radio choice. The host enforces exclusivity and updates the value |
| `shortcut` | Display text and, in a generated menu bar, an accelerator such as `Ctrl+Shift+S`. A toolbar button or context item alone registers no shortcut |
| `hint`, `tooltip` | Temporary status text and a delayed tooltip. For authored elements use `data-win-hint` and `data-win-tip` |
| `id`, `icon` | `id` becomes `data-command`. `icon` is a CSS class such as `win-folder` |
| `default` | Bold text in a context popup. This is visual emphasis |

Call `app.refresh()` after external or asynchronous state changes. It updates enabled and checked states. Replace the bar to change labels, order or shortcuts. `app.setStatus(text)` updates the status. Pass `null` to hide it.

### Keyboard and focus

- Alt or F10 focuses the bar. Alt plus a mnemonic opens a heading. Use arrows, Home, End and Enter. Escape closes one level and restores focus when leaving the menu.
- Accelerators match the exact modifiers and skip editable fields, selects and outside modals. The browser or OS can intercept reserved keys.
- `app.setMenu(groups, { accelerators: false, returnFocus: canvas })` lets the game handle shortcuts. `returnFocus` receives focus before a command runs or after Escape closes the top menu.
- For authored menus use `nav.win-menu-bar`, then `details` with a `summary` and `div.items`. Use `<u>` for mnemonics or `commandLabel(document, text)` to build the label from text before a tab.

### Context menus

`bindContextMenu(root, getItems, signal)` calls `getItems(target, event)` on right-click, Shift+F10 or the Menu key. Return commands for the current selection, or nothing to keep the native menu.

`editCommands(field, onDenied)` provides editing commands for inputs and textareas with a selection API. Unsupported or disabled fields return nothing. Paste reads the clipboard on demand. `onDenied(command)` reports failures.

## Dialogs

Use `app.dialogs` or `createDialogs(frame, focusTarget, signal)` for a frame inside a shell. Generated dialogs are modal. They restore focus on close. Except for `progress`, these calls return promises.

| Call | Successful result | Dismissal |
| --- | --- | --- |
| `messageBox(text, { title, icon, ok, cancel })` | `true` | `null` |
| `error(text, title)` | `true` | `null` |
| `confirm(text, { title, ok })` | `true` | `false` |
| `prompt(text, { title, value, required, validate })` | Entered string, possibly empty | `null` |
| `form({ title, body, ok, cancel, submit })` | Return value of `submit(form)`, or `true` without a handler | `null` |
| `properties({ title, pages, initial, onTab, onApply })` | `{ values, page }` on OK | `null` |
| `openFile(options)`, `saveFile(options)` | Filename | `null` |
| `showModal(dialog)` | Native `dialog.returnValue` on close | Same native value |

Message boxes, confirmations and prompts accept omitted options. `ok` sets the primary label. `cancel` controls the Cancel button. Icons include `info`, `question` and `error`. Connect a native dialog before calling `showModal` and provide close controls.

### Validation

Throw or reject in `validate(text)`, `submit(form)` or `onApply(values, page)` to show an error and keep the dialog open. Returning `false` is a valid result. A [custom form](EXAMPLES.md#custom-form) needs a fresh body node containing controls without a wrapping form.

### Property sheets

Supply one or more `{ label, content }` pages. `initial` and `onTab(index)` use zero-based indices. All named controls share one `FormData`.

`onApply` adds Apply. An `input` event enables it. Dispatch a bubbling `input` after programmatic edits. OK applies pending changes. Cancel keeps changes already applied. [Settings example](EXAMPLES.md#settings)

### File pickers

Pass `{ files, title, name, extensions }`. Only `files`, an array of bare names, is required. Extensions such as `['.cbs', '.cbm']` filter the list. Names without a dot gain the first suffix. Matching ignores case and preserves existing spelling.

Open requires a match. Save confirms replacement. Both reject paths. Your application handles storage. [Session files](EXAMPLES.md#session-files)

### Progress

`progress({ title, message, max, cancel })` returns a controller immediately. `max` must be finite and positive and defaults to 100. Call `update(value, message)` to advance and `close()` to finish.

User dismissal aborts `signal` unless `cancel: false` prevents dismissal. Pass the signal to the operation before starting. Use `done` for cleanup. It resolves to `null` and may settle before the abort event. [Progress example](EXAMPLES.md#progress)

## Existing markup

Call `mountShell(root)` after the markup is present. The root must have class `shell32`. Repeated mounts return the same live controller. A nested shell owns its own widgets.

| The mount handles | Bind explicitly |
| --- | --- |
| Menu bars, selectable reports, draggable and resizable frames | Caption commands with `bindWindow`, horizontal tabs with `bindTabs` |
| Page buttons, hints, pixel rendering | `bindContextMenu`, `createDialogs`, `bindCanvas` and desktop features |

| Controller method | Use |
| --- | --- |
| `shell.menu(bar)` | Get `setMenu`, `refresh` and `close(restoreFocus = false)`. For an independent bar, use `bindMenuBar(bar, signal)` |
| `shell.refresh()` | Discover new widgets, release removed ones and update pages and pixels |
| `shell.refreshPixels()` | Redraw captions and short scroll thumbs after palette changes |
| `shell.destroy()` | Abort `shell.signal` and release bindings. Authored elements stay in place |

Pass `shell.signal` to additional bindings, or manage their lifetime with an `AbortController`. Bind each widget once.

### Frames

`bindWindow(frame, { focusTarget, task, onClose, onStateChange }, signal)` returns `minimize`, `maximize`, `restore`, `close`, `state` and `getCommands()`. Style `data-win-minimized` and `data-win-maximized` on the frame. Closing hides the frame and emits `win-close`. The host owns teardown.

- Give the frame a direct `.win-caption` child. Inside `.win-window-controls`, use empty labeled `.win-minimize`, `.win-maximize` and `.win-close` buttons. The controller switches buttons to `.win-restore` as needed. `.win-help` supplies only a glyph.
- A `task` button hides the minimized frame and toggles restore. [Native caption checkboxes](CSS.md#window-behavior) resume control after teardown.
- For a system menu, connect `data-win-system-button` to a hidden `data-win-system-menu` with `aria-controls`. Click the icon, right-click the caption or press Alt+Space. Double-click the caption to toggle maximize. Reuse `windowMenuItems(controller.getCommands())` in a [task button menu](EXAMPLES.md#existing-window).

### Move and resize

- Set `data-win-draggable` on the frame. Give its caption `data-win-drag-handle` and `tabindex="0"`. Drag or press Alt+Arrow. Alt+Home resets the offset.
- Add `win-resizable` for native resizing. Mounting adds eight resize targets. Use CSS size limits, `.win-status.win-grip` for a corner grip and `--win-bottom-inset` for taskbar space.
- Dispatch `new Event('win-move')` or `new Event('win-size')` on a frame with a focusable handle. Arrows adjust by 16px, Shift+Arrow by 1px. Enter accepts. Escape restores the starting bounds, including during pointer resize.

### Pages

Give each view a unique `data-win-page` and hide inactive views with `hidden`. Select a page with `button[data-win-open="notes"]` or `shell.openPage('notes')`. The method returns `false` for unknown names. The active button gets `aria-current="page"`.

`data-win-type` selects the layout. `desktop` fills the width. `window` and `dialog` center up to 640px and 360px respectively. Override `--win-page-width` to change the limit. The root mirrors the type in `data-win-page-type`. Use [dialogs](#dialogs) for modal behavior.

## Controls

Use native elements inside a `.shell32` root and link `shell32.css`. Basic styling works without JavaScript. [Widget Explorer](../examples/shell-gallery.html) demonstrates the markup.

| Element | Markup or behavior |
| --- | --- |
| Button | `button.win-button`. Add `win-default` for emphasis and `span.win-label` for pixel alignment |
| Text and lists | `input.win-edit`, `textarea.win-edit`, `select.win-list` with `size`, or a dropdown inside `.win-combo` |
| Checkbox or radio | `label.win-check` containing an input followed by a span for the focus outline |
| Group | `fieldset.win-group` with a direct `legend`. Set `--win-group-face` to match a custom background |
| Slider | `input.win-range` with `type="range"`. Set `--steps` to the number of intervals, e.g. 20 for 0 to 100 in steps of 5 |
| Progress | Set `--win-progress` to a percentage on `.win-progress`. Update the inner native `progress` value and max as well |
| Tree | Nested `details` under `.win-tree`. Customize `--tree-row` and `--tree-step` for row height and indentation |
| Toolbar and status | `.win-toolbar` with buttons and `hr` separators. `.win-status` with one span per pane. Use `data-win-status-hint` on a hidden span for temporary hints |
| Icons | `i.win-folder`, `i.win-folder-open`, `i.win-document` and `i.win-computer` use 16px cells. `i.win-info` uses 32px. Hide decorative icons from assistive technology and label icon-only buttons |

### Tabs and reports

- For [radio tabs](CSS.md#tabbed-forms) the browser handles selection. For buttons, call `bindTabs(list, signal)` on a horizontal `.win-tab-list[role=tablist]`. Each `[role=tab]` needs `aria-controls` pointing to an existing panel. Set `aria-selected="true"` on the initial tab. Left, Right, Home and End skip disabled tabs.
- Wrap a named table with `thead` and `tbody` in `.win-report`. Add `data-win-selectable` for single selection or `data-win-selectable="multiple"` for ranges. Mounting tracks new rows. Call `shell.refresh()` for new reports. For independent binding use `bindReport(report, signal)`.
- Click, type a prefix or use arrows, Home, End and Page Up/Down. Shift extends a range. Ctrl+click or Ctrl+Space toggles. Ctrl+Arrow moves focus. Ctrl+A selects all. Right-clicking a selected row keeps the selection.

Supply handlers for opening, sorting and column menus. [Reports and tabs example](EXAMPLES.md#reports-and-tabs)

## Desktop

Link [shell32-desktop.css](../dist/shell32-desktop.css) after `shell32.css`. Import both bindings from `shell32.js`. [Desktop example](EXAMPLES.md#desktop)

- `bindDesktop(desktop, signal)` adds selection and dragging to `.win-desktop`. Each `.win-icon` contains an `i` and a span per label line. Escape cancels a drag. Handle `win-activate` to launch an item.
- `bindStartMenu(button, getMenu, signal)` returns `open(keyboard)` and `close(restoreFocus)`. Give `.win-button.win-start` an empty `i` and a label. Click or press Ctrl+Escape to open it.
- `getMenu()` returns `{ edition, items }`. For two columns add `user` and `panels: [left, right, footer]`. Below 380px wide or 432px high the menu uses `items`.

Set `data-win-view` on a report to `details` (default), `small`, `list` or `icons`. The first cell works in all four views. The `data-extension` suffix appears outside Details.

```html
<td><i class="win-document win-large-css" aria-hidden="true"></i><span class="win-icon-name" data-extension=".css">Themes</span></td>
```

Use `win-document` for text. Add `win-large-example`, `win-large-css` or `win-large-js` for an application, stylesheet or script. Each picks a 16px drawing in Details, Small Icons and List, and a 32px drawing in Large Icons. `win-folder` and `win-computer` also select both sizes. The artwork and selection tint work with CSS alone.

## Gallery behavior

[Widget Explorer](../examples/shell-gallery.html) demonstrates [context commands](../examples/shell-context.js) and [desktop actions](../examples/shell-desktop.js). It sorts files, switches views and arranges icons. Run recognizes `explorer`, `notepad`, `control` and `winver` within the demo. Close minimizes the window. Clock and theme changes last for the session.

Disabled items illustrate menu states. See the working [fullscreen](EXAMPLES.md#game-canvas) and [Apply](EXAMPLES.md#settings) examples. System commands never launch programs or shut down the computer.

## Events

Listen on the indicated element. Events bubble unless noted.

| Event | Source | Payload or action |
| --- | --- | --- |
| `win-before-close` | Frame | Cancel with `preventDefault()`. Does not bubble |
| `win-close` | Frame | The close request succeeded |
| `win-state` | Frame | `event.detail.state` |
| `win-menu` | Application menu bar | `event.detail.open` |
| `win-resize` | Bound canvas | `event.detail` contains the same size object as `onResize` |
| `win-tab` | Tab list | `event.detail.index` and `event.detail.tab` |
| `change` | Report or desktop | Read `[aria-selected="true"]` from the container |
| `win-activate` | Row or desktop icon | Enter or double-click. Read `event.target` |
