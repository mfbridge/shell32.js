# Shell32.css

[Quick start](../README.md) · [Live markup](../examples/no-js.html) · [JavaScript API](API.md) · [Themes](VISUALS.md)

## Install

Copy [shell32.css](../dist/shell32.css) or [shell32.min.css](../dist/shell32.min.css) beside your page and link that filename. Fonts, icons and the font license are included. [Control Panel](../examples/no-js.html) shows native controls without scripts.

If your site restricts `data:` fonts, serve [src](../src/) intact and link `src/shell32.css`. Caption masks still use `data:` images. For Explorer and Start, add [desktop styles](API.md#desktop) after the base stylesheet.

## Choose a theme

Wrap controls in `.shell32`. Set `data-win-theme` to [a theme ID](VISUALS.md#choose-a-theme) or leave it unset for Windows 98 SE. Add `data-win-pixels` for grid fonts and focus marks.

For a live theme picker, omit the fixed theme and use one `select.win-theme` per root. A fixed theme overrides the picker.

```html
<label>Scheme
  <span class="win-combo">
    <select class="win-theme" name="scheme">
      <option value="nt">Windows NT 4.0</option>
      <option value="98" selected>Windows 98 SE</option>
      <option value="me">Windows Me</option>
      <option value="xp-classic">Windows XP Classic</option>
      <option value="server-2003">Windows Server 2003</option>
    </select>
  </span>
</label>
```

## Native controls

- Use `.win-form` for a grid of fields, groups and actions. Wrap each input in `label.win-field`. The [control reference](API.md#controls) lists the other classes. Use form submission to send values to your own endpoint. Reset restores HTML defaults.
- Add `data-win-tip` to a `.win-button` or a focusable span for a hover and keyboard tip. Provide an accessible label independently. CSS positions the tip above the control, so leave room inside scrolling containers.
- Use `details` and `summary` for folders and menu headings. Give the top-level menus in one bar the same unique `name` so opening one closes its peers. Use actual links, form actions and declarative buttons for commands. Tab moves between controls. Activate the heading again to close it.
- Use `popovertarget` for a dismissible tip and `commandfor` with `command="show-modal"` for a modal dialog. These actions require browser support for their respective HTML features. Keep essential content reachable on your target browsers.
- A canvas inside `data-win-scaling="native"` keeps its natural size. `data-win-scaling="fit"` fills a sized parent and uses `object-fit: contain`. The element’s box can include letterboxing. Use [bindCanvas](API.md#canvas) for integer scaling and a box that tracks the rendered pixels.

### Tabbed forms

For each tab, place a radio, label and panel in order. Use one radio name per group and check one tab initially. Tab focuses the group. Arrow keys change pages. For buttons with `role="tab"`, use [bindTabs](API.md#tabs-and-reports).

```html
<div class="win-tab-list" role="group" aria-label="Settings">
  <input type="radio" name="section" id="video" aria-controls="video-panel" checked>
  <label class="win-tab" for="video">Video</label>
  <section class="win-tab-panel" id="video-panel">
    <label class="win-check"><input type="checkbox" name="scale"><span>Scale to fit</span></label>
  </section>
  <input type="radio" name="section" id="audio" aria-controls="audio-panel">
  <label class="win-tab" for="audio">Audio</label>
  <section class="win-tab-panel" id="audio-panel">
    <label>Volume <input class="win-range" type="range" name="volume"></label>
  </section>
</div>
```

Hidden panels still participate in form submission and validation. Avoid requiring a field that may be hidden when submitting. The JavaScript [property sheet](API.md#dialogs) can reveal a page with an invalid field.

### Dialogs

```html
<button class="win-button" type="button" commandfor="about" command="show-modal">About...</button>
<dialog id="about" class="win-window win-dialog-box" aria-labelledby="about-title">
  <header class="win-caption" id="about-title">About</header>
  <form method="dialog">
    <div class="win-dialog-body">Version 1.0</div>
    <div class="win-actions">
      <button class="win-button win-default" autofocus>OK</button>
    </div>
  </form>
</dialog>
```

## Window behavior

`.win-window` draws a frame. Add `.win-app` for a caption and flexible `.win-client` with optional menus, toolbar and status panes. Set `--client-width` and `--client-height` on the frame. Add `.win-resizable` for the browser’s corner handle where supported. Place the two switches below in a direct caption child of the frame, outside the preferences form so resetting fields leaves the window alone.

```html
<header class="win-caption" data-win-drag-handle tabindex="0">
  <span class="win-title">Settings</span>
  <div class="win-window-controls">
    <input class="win-minimize" type="checkbox" aria-label="Minimize">
    <input class="win-maximize" type="checkbox" aria-label="Maximize">
  </div>
</header>
```

Use Space or click to toggle a switch. Maximize fills the viewport. Minimize keeps a caption in the lower left. Restoring returns to the previous size. A regular page needs a real destination or an application handler for Close.

## Add JavaScript later

Copy [shell32.js](../dist/shell32.js) beside your page and serve it over HTTP. To add keyboard menus and window controls to an existing frame, include this module.

```html
<script type="module">
  import { mountShell, bindWindow } from './shell32.js';

  const shell = mountShell(document.documentElement);
  const frame = document.querySelector('main');
  const controller = bindWindow(frame, {
    focusTarget: frame.querySelector('.win-caption')
  }, shell.signal);
</script>
```

`mountShell` adds menu navigation, pixel rendering, tooltips and resize handles. For dragging, add `data-win-draggable` to the frame and `data-win-drag-handle` to its focusable caption. `bindWindow` connects the caption controls and exposes `controller.restore()`. Call `shell.destroy()` to remove the enhancements.

## Build and test

After `npm ci`, run `npm run build` to regenerate both stylesheets, the JavaScript module and their minified versions. Use `npm run check` to detect stale files. [Browser tests](VISUALS.md#regression-checks) cover the gallery with scripting disabled.
