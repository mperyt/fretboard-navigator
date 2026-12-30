# Neckster

Scales, diagonal runs and chord progressions on the guitar neck. English and French, letter or solfège note names. Works offline once opened, and can be installed as an app on Windows, macOS, Linux, Android, iPhone and iPad.

## Files

| File | Purpose |
|---|---|
| `index.html` | The page |
| `style.css` | Styles |
| `js/` | The app: music model (`music.js`), texts in English and French (`strings.js`), sound (`audio.js`), toolbar icons (`icons.js`), menus, header fields and popovers (`ui-kit.js`), MusicXML export (`musicxml.js`), page (`app.js`) |
| `manifest.webmanifest` | Name, colours and icons used when the app is installed |
| `sw.js` | Service worker: offline use and updates |
| `icons/` | App icons (192 and 512 px, maskable version, Apple touch icon) |
| `og-image.png` | The 1200×630 picture shown when a link to the app is shared; remake it with `node scripts/og-image.mjs` |
| `scripts/build.mjs` | Builds `dist/`: the site, and the app as one file |
| `tests/` | Automatic tests |
| `.github/workflows/test.yml` | Checks formatting, runs the tests and builds the app on every push |

## Export for Guitar Pro

In Neck map (with Box on), One string and Diagonal run, the download button in the toolbar (or **E**) saves the notes that Play plays as a MusicXML file (`.musicxml`): standard notation and tab, with the string and fret of every note, eighth notes in 4/4 at the current tempo, slides included. Open it in Guitar Pro 7 or 8 (File > Open, or File > Import > MusicXML), MuseScore or TuxGuitar.

## Keyboard shortcuts

On a computer, the toolbar above the neck can be driven from the keyboard. Press **?** in the app to see this list.

| Key | Does |
|---|---|
| Space | Play or stop |
| ← → | Previous or next shape, with Box on (with two boxes, both move together) |
| ← → Home End | On a box ear (the tab above the neck at the box's left end; with two boxes, the numbered tabs): move that box to another shape; Home and End go as far as it can toward the nut or the bridge; Esc leaves the ear. You can also drag an ear |
| ↑ ↓ | Tempo faster or slower |
| B | Box on or off (Neck map, Diagonal run) |
| L | Loop on or off (also in Progression) |
| D | Show on fretboard: note names, or back to intervals (or notes + intervals) |
| 1 … 6 | Choose the string (One string) |
| S | Pick the run start on the neck (Diagonal run); Esc cancels |
| T | Chord tones only (Progression) |
| G | Guide tones (Progression) |
| N | Next chord all the time (Progression) |
| E | Export the notes for Guitar Pro (MusicXML with tab) |
| ? | Show the list of shortcuts; Esc closes it |

A key works only when its control is shown in the current view. Keys are ignored while you type in a text field (such as the typed chord chart) or move in an open menu, and when Ctrl, Cmd, Alt or Meta is held. When a button or slider has the focus, Space and the arrow keys keep their usual job for it.

## Credits

Toolbar icons: [Material Symbols](https://github.com/google/material-design-icons) by Google, Apache License 2.0 (paths copied into `js/icons.js`).

## Hosting

The app is hosted on Cloudflare Pages (project `neckster`), connected to this GitHub repository. Cloudflare builds each pushed branch itself with `npm run build` (output folder `dist`, Node 22).

- `main` is live at https://neckster.pages.dev a minute or two after a push.
- Every other branch gets a preview at `https://<branch>.neckster.pages.dev`, where each `/` in the branch name becomes `-`.
- Cloudflare does not run the tests. The **Test** workflow (GitHub **Actions** tab) checks formatting, runs the tests and builds on every push: merge into `main` only when it is green.

## One file, without installing

https://neckster.pages.dev/neckster.html is the whole app in a single file. Save it and open it from disk (double-click), send it to someone, or paste it into a Claude artifact. It does not install as an app, and with no internet it uses the system font instead of Barlow. To build it yourself: `npm run build`, then open `dist/neckster.html`.

## Install it

- **Chrome or Edge (Windows, macOS, Linux, ChromeOS):** open the address and click the install icon at the right of the address bar, or open the menu and choose **Install Neckster**.
- **Safari on macOS:** **File → Add to Dock**.
- **iPhone / iPad (Safari):** **Share → Add to Home Screen**.
- **Android (Chrome):** menu **⋮ → Install app** (or **Add to Home screen**).

Firefox on desktop has no install option, but the page works normally in a tab.

## Update the app

1. Change the files in the repository and run the tests (`npm run test:all`; see `CLAUDE.md` for the first-time setup).
2. Push a branch, check its preview and the **Test** workflow, then merge into `main`. The new version is live at https://neckster.pages.dev a minute or two later.
3. Users get the new version the next time they open the app while online. The page is always fetched from the network first, and the saved copy is used only when offline.

If you ever change the icons or `manifest.webmanifest`, also change `CACHE = 'neckster-v7'` in `sw.js` to `neckster-v8` (and so on), so the old cached files are cleared.

Settings and presets are stored in each browser. They are not shared between devices or people, but a progression can be: Share (in Progression) copies a link that holds its chords, key and tempo; whoever opens it can try it and save it as one of their own.

To write a progression of your own, choose New progression… under the progression's name, then add chords in Edit. An asterisk before the name means that something is not saved yet; Save keeps it, and the … menu copies, renames, reverts, clears or deletes it.

---

## Installation (français)

- **Chrome ou Edge (Windows, macOS, Linux) :** ouvrez l’adresse et cliquez sur l’icône d’installation à droite de la barre d’adresse, ou choisissez **Installer Neckster** dans le menu.
- **Safari sur macOS :** **Fichier → Ajouter au Dock**.
- **iPhone / iPad (Safari) :** **Partager → Sur l’écran d’accueil**.
- **Android (Chrome) :** menu **⋮ → Installer l’application**.

L’application fonctionne ensuite hors ligne. Pour l’interface en français, cliquez sur **Français**, et sur **Do Ré Mi** pour les noms de notes en solfège : le navigateur s’en souvient.

Pour utiliser l’application sans l’installer, enregistrez le fichier `neckster.html`, publié à la même adresse, puis ouvrez-le depuis le disque.
