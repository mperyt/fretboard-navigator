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
| `.github/workflows/deploy.yml` | Tests, builds and publishes the app on every push to `main` |

## Publish on GitHub Pages

1. Put this folder in a **public** GitHub repository, for example `fretboard-navigator`. GitHub Pages on a free account needs a public repository.
2. Go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow runs the tests, builds the site and publishes it. It publishes nothing if a test fails: see the **Actions** tab.
4. The app is live at `https://<your-github-username>.github.io/fretboard-navigator/`.

## One file, without installing

`https://<your-github-username>.github.io/fretboard-navigator/fretboard-navigator.html` is the whole app in a single file. Save it and open it from disk (double-click), send it to someone, or paste it into a Claude artifact. It does not install as an app, and with no internet it uses the system font instead of Barlow. To build it yourself: `npm run build`, then open `dist/fretboard-navigator.html`.

## Install it

- **Chrome or Edge (Windows, macOS, Linux, ChromeOS):** open the address and click the install icon at the right of the address bar, or open the menu and choose **Install Fretboard navigator**.
- **Safari on macOS:** **File → Add to Dock**.
- **iPhone / iPad (Safari):** **Share → Add to Home Screen**.
- **Android (Chrome):** menu **⋮ → Install app** (or **Add to Home screen**).

Firefox on desktop has no install option, but the page works normally in a tab.

## Update the app

1. Change the files in the repository and run the tests (`npm run test:all`; see `CLAUDE.md` for the first-time setup).
2. Push to `main`. The new version is live a minute or two later, if every test passed.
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
