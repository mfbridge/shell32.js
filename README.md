# Shell32.js

Classic Windows controls for the web. Start with native HTML and CSS. Add the ES module for movable windows, menus, dialogs and canvas scaling.

[CSS guide](docs/CSS.md) · [JavaScript API](docs/API.md) · [Examples](docs/EXAMPLES.md) · [Themes and testing](docs/VISUALS.md)

## Install

Copy files from [dist](dist/) beside your page. Use the `.min.css` and `.min.js` variants for smaller downloads.

| File | When to use it |
| --- | --- |
| [shell32.css](dist/shell32.css) | Always. Includes control styles, fonts and icons |
| [shell32.js](dist/shell32.js) | For JavaScript features. One ES module with no runtime dependencies |
| [shell32-desktop.css](dist/shell32-desktop.css) | After the base stylesheet for desktop icons, Explorer layouts or Start |

## HTML and CSS

Save as `demo.html` and open it directly. Change the checkbox and click Reset.

```html
<!doctype html>
<meta charset="utf-8">
<title>Display settings</title>
<link rel="stylesheet" href="./shell32.css">
<main class="shell32">
  <section class="win-window">
    <header class="win-caption">Display settings</header>
    <form class="win-form">
      <label class="win-check">
        <input type="checkbox" checked><span>Scale to fit</span>
      </label>
      <div class="win-actions"><button class="win-button" type="reset">Reset</button></div>
    </form>
  </section>
</main>
```

## JavaScript window

Serve this page over HTTP. Press Alt+H, then A to open About. Closing the window returns the textarea to its original position.

```html
<!doctype html>
<meta charset="utf-8">
<title>Notes</title>
<link rel="stylesheet" href="./shell32.css">
<textarea class="win-edit" aria-label="Notes"
  style="width:100%;height:100%;box-sizing:border-box">Hello, Windows!</textarea>
<script type="module">
  import { createWindow } from './shell32.js';

  const app = createWindow({
    title: 'Notes',
    content: document.querySelector('textarea'),
    width: 420,
    height: 200,
    menu: [{ label: '&Help', children: [
      { label: '&About...', run: () => app.dialogs.messageBox('Notes 1.0') }
    ] }]
  });
</script>
```

To enhance existing markup, [mount the shell](docs/CSS.md#add-javascript-later). For a game or drawing surface, start with [canvas sizing and input](docs/EXAMPLES.md#game-canvas).

## Run the demos

Run `npm start` from the repository root. The local server uses only Node.js.

- [Control Panel](http://127.0.0.1:8096/examples/no-js.html) works with scripts disabled.
- [Sketchpad](http://127.0.0.1:8096/examples/) demonstrates canvas input and in-memory files.
- [Widget Explorer](http://127.0.0.1:8096/examples/shell-gallery.html) shows controls, folders, menus and the desktop.
- [Display Properties](http://127.0.0.1:8096/examples/reference-gallery.html) compares five Windows themes.

## Development

Edit [src](src/). The [asset manifest](assets.json) lists the source files for each integration. Keep the source layout when serving [examples](examples/) directly.

Use Node.js 20 or newer to rebuild [dist](dist/). The checked-in files run without npm.

```sh
npm ci
npm run build
npm run check
```

`npm run check` detects stale bundles. Run `npm test` with Chrome installed, or see [browser tests](docs/VISUALS.md#regression-checks) for Edge and screenshot comparisons.
