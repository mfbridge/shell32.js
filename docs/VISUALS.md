# Themes and visual checks

[Quick start](../README.md) · [API](API.md) · [Examples](EXAMPLES.md)

## Choose a theme

Choose `theme` in `createWindow` or set `data-win-theme` on the `.shell32` root. Change it at runtime with `app.root.dataset.winTheme = 'me'`. For a CSS-only picker, see [Choose a theme](CSS.md#choose-a-theme).

| Value | Appearance | Shell font in pixel mode |
| --- | --- | --- |
| `nt` | Windows NT 4.0, solid navy caption | Classic UI Grid |
| `98` | Windows 98 SE, silver controls and navy gradient | Classic UI Grid |
| `me` | Windows Me, warm gray controls and lighter gradient | Classic UI Grid |
| `xp-classic` | Windows XP Classic, Windows Standard colors and a light menu bar | Classic UI Modern |
| `server-2003` | Windows Server 2003 Classic, gray menu bar and shaded icons | Classic UI Modern |

The default is 98 SE. Widget Explorer starts in Server 2003. XP Classic and Server 2003 prefer installed Tahoma when pixel mode is off. In pixel mode, `.win-dialog` and `dialog.win-window` use Classic UI Grid for dialog text.

## Pixel rendering

`createWindow` enables pixel mode by default. For authored markup, add `data-win-pixels` to the root or call `root.toggleAttribute('data-win-pixels', enabled)`. Widget Explorer offers **View → Pixel rendering**. [Canvas scaling](API.md#canvas) is independent.

- CSS supplies grid fonts and focus marks. Use 100% zoom and integer dimensions for the closest match.
- `mountShell(root)` draws caption strips and short scroll thumbs. After editing palette variables call `shell.refreshPixels()`. Allow `data:` images for strips and masks.
- For equal-height lists, keep `data-win-rows` on the scrolling element equal to its total row count. Scrollbar styling uses Chromium selectors.
- Combo boxes are 21px tall. Styled pickers use 13px rows. Other browsers use a native popup.

## Visual reference

[Display Properties](../examples/reference-gallery.html?theme=98) recreates each layout with controls and monitor illustrations. Open the XP dropdown for the reference state.

Compare the gallery at 100% browser zoom and device scale 1 with GUIDEBOOK's Display Properties screenshots for [NT 4.0](https://guidebookgallery.org/pics/gui/settings/appearance/winnt40-1-1.png), [98 SE](https://guidebookgallery.org/pics/gui/settings/appearance/win98se-1-1.png), [Me](https://guidebookgallery.org/pics/gui/settings/appearance/winme-1-1.png) and [Server 2003](https://guidebookgallery.org/pics/gui/settings/appearance/winserv2003web-1-1.png).

The [XP Classic desktop](https://cdn.wallpapersafari.com/7/54/Q8lbEM.png) shows the Classic theme in Display Properties. The [XP Appearance tab](https://content.instructables.com/FUB/KW80/GB3B9RBE/FUBKW80GB3B9RBE.jpg) shows the Windows Standard color scheme. The XP and Server presets intentionally share the face color, desktop, font and caption gradient. The XP menu bar uses a lighter color.

The default dialog frame is 3px deep. Add `win-resizable` for the 4px application frame and `win-grip` on the status bar for the lower-right grip. Standard captions are at least 18px high with 16 × 14px buttons. Tabs rise 18px above the panel, or 20px when selected with another 2px overlapping the border. Dialog actions are at least 75px wide and 23px high, with 6px gaps. For these odd-width buttons, wrap the label in `<span class="win-label">` to avoid centering text on a half pixel in browsers with CSS `calc-size()`.

## Regression checks

Run `npm ci` once from the repository root. Choose the command for your installed browser. The suite checks the bundles, serves the examples locally and tests controls with and without JavaScript. The default checks run offline.

```sh
npm test
npm test -- --channel msedge
```

For a full comparison, download the five originals and save the differences. This optional command needs network access on the first run.

```sh
npm test -- --references .references --fetch --output .captures
```

Open `.captures/comparison.html` for side-by-side images and a difference map. The JSON report gives pixel counts, bounds and mean channel error. The suite verifies downloaded images by RGB hash. Omit `--fetch` to reuse them offline.

| Target | Exact checks in Chrome and Edge |
| --- | --- |
| NT 4.0, 98 SE, Me | Complete Display Properties dialog including the monitor, wallpaper list, text, buttons and borders |
| XP Classic | Dialog geometry, popup, colors, preview window and controls outside the ClearType text runs and Recycle Bin artwork |
| Server 2003 | Dialog and text outside the shaded monitor and wallpaper thumbnails |

[Reference tests](../tests/originals.mjs) compare 1× renders to original RGB fingerprints and 2× and 3× renders to nearest-neighbor copies. With `--references`, the comparison also bounds errors in excluded areas. The XP original uses LCD smoothing. Bundled fonts use monochrome pixels. Shaded artwork, zoom and fractional device scales can change the result.

## Artwork and layout references

The [Windows 98 SE](https://guidebookgallery.org/screenshots/win98se), [NT 4.0](https://guidebookgallery.org/screenshots/winnt40), [Windows Me](https://guidebookgallery.org/screenshots/winme) and [Server 2003](https://guidebookgallery.org/screenshots/winserv2003web) galleries supply the component references. The classic [information balloon](https://raw.githubusercontent.com/ryokun6/ryos/main/public/resources/windows-icon-catalogs/win98/dialog-ui-assets/msg-information.png) is checked on silver.

The [Windows 98 desktop menus](https://i.gzn.jp/img/2016/02/24/windows-98-browser/snap4816.png) and [XP Classic Explorer menus](https://www.augenbit.de/wiki/images/5/57/Arbeitsplatz.png) show the row spacing. The [XP Explorer toolbar menu](https://www.plusesmas.com/uploads/articulos/34_qt.png) shows the checkmark on highlighted and ordinary rows.

The classic menu layouts and artwork use GUIDEBOOK's [NT Workstation](https://guidebookgallery.org/pics/gui/system/managers/applicationmanager/winnt40-1-1.png), [Windows 98 SE](https://guidebookgallery.org/pics/gui/system/managers/applicationmanager/win98se-1-1.png), [Windows Me](https://guidebookgallery.org/pics/gui/system/managers/applicationmanager/winme-1-1.png) and [Server 2003](https://guidebookgallery.org/pics/gui/system/managers/applicationmanager/winserv2003web-1-1.png) screenshots as references. XP Classic uses the single-column Classic Start menu. The gallery substitutes local commands for installed applications.

The [XP clock menu](https://www.memoireonline.com/01/13/6651/Initiation--l-informatique5.png) shows how clock and taskbar commands share a popup.

## Bundled fonts

Classic UI Grid and Classic UI Modern adapt [W95FA](https://www.dafont.com/w95fa.font) to an 11px grid with a 13px line box. Each glyph has a COLR foreground layer and an outline fallback. The Modern family adds separate spacing and letter shapes for the XP and Server shell. Those presets prefer installed Tahoma when pixel rendering is off. No Microsoft font files are distributed.

The four WOFF2 files are ready to use. To regenerate them, extract `W95F.otf` from the linked release. After `npm ci`, run the following commands from the repository root.

```sh
npm run fonts -- path/to/W95F.otf
npm run build
```

Use `npm run fonts -- path/to/W95F.otf --check` to verify the fonts without writing files. Keep [the font license](../src/win-grid-OFL.txt) with both families.
