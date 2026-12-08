# Fretboard navigator

Scales, diagonal runs, run chains and chord progressions on the guitar neck. English and French, letter or solfège note names. Works offline once opened, and can be installed as an app on Windows, macOS, Linux, Android, iPhone and iPad.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app (same page as the Claude artifact) |
| `manifest.webmanifest` | Name, colours and icons used when the app is installed |
| `sw.js` | Service worker: offline use and updates |
| `icons/` | App icons (192 and 512 px, maskable version, Apple touch icon) |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

## Publish on GitHub Pages (about 5 minutes)

1. On GitHub, create a new **public** repository, for example `fretboard-navigator`. GitHub Pages on a free account needs a public repository.
2. In the new repository, choose **Add file → Upload files** and drag in everything from this folder, including the `icons` folder and the hidden `.nojekyll` file. Then **Commit changes**.
   - With git instead: `git init`, `git add .`, `git commit -m "Fretboard navigator"`, `git branch -M main`, `git remote add origin https://github.com/<you>/fretboard-navigator.git`, `git push -u origin main`.
3. Go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose branch **main** and folder **/ (root)**, then **Save**.
4. After a minute or two, the app is live at `https://<your-github-username>.github.io/fretboard-navigator/`. The address also appears at the top of the Pages settings.

## Install it

- **Chrome or Edge (Windows, macOS, Linux, ChromeOS):** open the address and click the install icon at the right of the address bar, or open the menu and choose **Install Fretboard navigator**.
- **Safari on macOS:** **File → Add to Dock**.
- **iPhone / iPad (Safari):** **Share → Add to Home Screen**.
- **Android (Chrome):** menu **⋮ → Install app** (or **Add to Home screen**).

Firefox on desktop has no install option, but the page works normally in a tab.

## Update the app

1. Change the artifact in Claude, then export it as HTML.
2. Rename the exported file to `index.html` and upload it to the repository, replacing the old one.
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
