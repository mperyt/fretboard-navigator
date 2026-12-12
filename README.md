# Fretboard navigator

Scales, diagonal runs, run chains and chord progressions on the guitar neck. English and French, letter or solfège note names. Works offline once opened, and can be installed as an app on Windows, macOS, Linux, Android, iPhone and iPad.

## Files

| File | Purpose |
|---|---|
| `index.html` | The page |
| `style.css` | Styles |
| `js/` | The app: music model (`music.js`), texts in English and French (`strings.js`), sound (`audio.js`), page (`app.js`) |
| `manifest.webmanifest` | Name, colours and icons used when the app is installed |
| `sw.js` | Service worker: offline use and updates |
| `icons/` | App icons (192 and 512 px, maskable version, Apple touch icon) |
| `scripts/build.mjs` | Builds `dist/`: the site, and the app as one file |
| `tests/` | Automatic tests |
| `.github/workflows/test.yml` | Checks formatting, runs the tests and builds the app on every push |

## Hosting

The app is hosted on Cloudflare Pages (project `fretwizz`), connected to this GitHub repository. Cloudflare builds each pushed branch itself with `npm run build` (output folder `dist`, Node 22).

- `main` is live at https://fretwizz.pages.dev a minute or two after a push.
- Every other branch gets a preview at `https://<branch>.fretwizz.pages.dev`, where each `/` in the branch name becomes `-`.
- Cloudflare does not run the tests. The **Test** workflow (GitHub **Actions** tab) checks formatting, runs the tests and builds on every push: merge into `main` only when it is green.

## One file, without installing

https://fretwizz.pages.dev/fretboard-navigator.html is the whole app in a single file. Save it and open it from disk (double-click), send it to someone, or paste it into a Claude artifact. It does not install as an app, and with no internet it uses the system font instead of Barlow. To build it yourself: `npm run build`, then open `dist/fretboard-navigator.html`.

## Install it

- **Chrome or Edge (Windows, macOS, Linux, ChromeOS):** open the address and click the install icon at the right of the address bar, or open the menu and choose **Install Fretboard navigator**.
- **Safari on macOS:** **File → Add to Dock**.
- **iPhone / iPad (Safari):** **Share → Add to Home Screen**.
- **Android (Chrome):** menu **⋮ → Install app** (or **Add to Home screen**).

Firefox on desktop has no install option, but the page works normally in a tab.

## Update the app

1. Change the files in the repository and run the tests (`npm run test:all`; see `CLAUDE.md` for the first-time setup).
2. Push a branch, check its preview and the **Test** workflow, then merge into `main`. The new version is live at https://fretwizz.pages.dev a minute or two later.
3. Users get the new version the next time they open the app while online. The page is always fetched from the network first, and the saved copy is used only when offline.

If you ever change the icons or `manifest.webmanifest`, also change `CACHE = 'fretnav-v1'` in `sw.js` to `fretnav-v2` (and so on), so the old cached files are cleared.

Settings, presets and run chains are stored in each browser. They are not shared between devices or people.

---

## Installation (français)

- **Chrome ou Edge (Windows, macOS, Linux) :** ouvrez l’adresse et cliquez sur l’icône d’installation à droite de la barre d’adresse, ou choisissez **Installer Fretboard navigator** dans le menu.
- **Safari sur macOS :** **Fichier → Ajouter au Dock**.
- **iPhone / iPad (Safari) :** **Partager → Sur l’écran d’accueil**.
- **Android (Chrome) :** menu **⋮ → Installer l’application**.

L’application fonctionne ensuite hors ligne. Pour l’interface en français, cliquez sur **Français**, et sur **Do Ré Mi** pour les noms de notes en solfège : le navigateur s’en souvient.

Pour utiliser l’application sans l’installer, enregistrez le fichier `fretboard-navigator.html`, publié à la même adresse, puis ouvrez-le depuis le disque.
