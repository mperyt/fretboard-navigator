# Neckster

Guitar fretboard trainer for one learner (Maciej) and his teacher's students. Scales, diagonal runs and chord progressions on a 22-fret neck. English and French UI, letter (A B C) or solfège (Do Ré Mi) note names. Static single-page app, installable (PWA), hosted on Cloudflare Pages: https://neckster.pages.dev

## Files

- `index.html`: the page markup; it loads `style.css` and `js/app.js`.
- `style.css`: all styles, in the order of the page.
- `js/music.js`: the music model (ES module, no DOM).
- `js/strings.js`: every visible text, English and French (`STR`).
- `js/audio.js`: sound (Web Audio) and the lookahead scheduler used by all playback.
- `js/app.js`: the page script's entry point: `set()`, `ui()` (calls each part below in turn), `draw()`, start-up, `globalThis.__fn`.
- `js/state.js`: `DEF`, loading and mending the saved state, `st`, `save()`, and `rt`, the flags several parts share (not saved): `playing`, `R`, `cur`, `P`, `PROG`, `progSel`, `edit`, `picking`.
- `js/i18n.js`: `L`, `H`, `errText`, `strLab`, `applyStatic()`, the language menu (`LANGS`, `langUi()`).
- `js/header.js`: the app bar text, View, Scale, Tonic, Note names, Labels and Relative to (`headerUi`, `labUi`, `refUi`, `toggleLab`), and the scale degrees and chords under the neck (`scaleInfo`).
- `js/neck.js`: the neck drawing (`drawNeck`, `shownBoxes`, colours `COL`, `SHAPECOL`), the legend, clicks on the neck.
- `js/box.js`: the Box toggle and ◀ shape ▶ (`boxOn`, `boxSw`, `boxUi`, `showBox`), Add box and the two boxes' labels, and their draggable ears above the neck (`earsUi`, `cancelDrag`).
- `js/toolbar.js`: `toolbar()`, `syncPlay()`, the Play, Loop and tempo controls.
- `js/keys.js`: the keyboard shortcuts (`initKeys`) and their list in the ? dialog (`keyList`).
- `js/view-scale.js`: Neck map and One string: string and direction (`scaleUi`), playback of runs, strings and the box (`play`, `stop`, `startSteps`), the MusicXML export.
- `js/view-run.js`: Diagonal run: run direction, style and its option chips (`runUi`), pick mode (`setPick`).
- `js/view-prog.js`: Progression: the chord strip, chip editor, dragging, presets, Save as…, Edit as text, chord display chips (`progUi`, `renderStrip`, `look`).
- `js/prog-play.js`: Progression playback (`progPlay`, `progStop`, count-in, click, backing).
- `js/icons.js`: the toolbar icons, inline SVG paths copied from Material Symbols (Apache 2.0); `icon(name)` returns the `<svg>`.
- `js/musicxml.js`: the MusicXML export (pure, no DOM): `musicXML(path, st, m, {title})` writes standard notation and a TAB staff with string and fret per note; see "Export".
- `js/ui-kit.js`: small reusable controls (Menu, `seg`), `$`, `esc`, the tooltips (`tooltips()`), no app state; see "Building blocks".
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA install and offline support.
- `og-image.png`: the 1200×630 link preview picture (Open Graph, Twitter card). `scripts/og-image.mjs` remakes it from the single file (Neck map, A natural minor, frets 0–12): run `node scripts/og-image.mjs` after a visible change to the neck.
- `scripts/screens.mjs`: screenshots of the built site for pull requests; see "Screenshots in pull requests".
- `scripts/build.mjs`: builds `dist/` (not committed): the hosted site plus `dist/neckster.html`, the whole app in one file that opens from disk and can be pasted into a Claude artifact. It leaves out the parts of `index.html` between `<!-- web-app -->` and `<!-- /web-app -->` (manifest, icons, link preview tags, JSON-LD, service worker). The list of site files is `SITE` in the script.
- `CHANGELOG.md`: one line per pull request, newest first, by merge date; see "Changelog".
- `tests/logic.test.mjs`: pure music-model tests (Node only).
- `tests/browser.test.mjs`: end-to-end tests in headless Chromium (Playwright).
- `tests/single-file.test.mjs`: opens the single file from disk with no network.
- `tests/support.mjs`: helpers shared by the browser tests.
- `.github/workflows/test.yml` (workflow "Test"): on every push, checks formatting, runs all tests and builds. It does not publish anything.

Hosting: Cloudflare Pages, project `neckster`, connected to this repository. Cloudflare builds every pushed branch itself with `npm run build` (output folder `dist`, Node 22).

- `main` goes live at https://neckster.pages.dev once Cloudflare has built it. Deploy = merge into `main`.
- Every other branch gets a preview at `https://<branch>.neckster.pages.dev`, where each `/` in the branch name becomes `-` (for example `feat/cloudflare-pages` → https://feat-cloudflare-pages.neckster.pages.dev).
- Cloudflare does not run the tests: the Test workflow must be green on a pull request before it is merged.

The live site serves the source files as they are; the single file is at https://neckster.pages.dev/neckster.html.

Page metadata (in `index.html`): the `<title>` and `<meta name="description">` (kept in the single file), and inside the first web-app part the Open Graph and Twitter card tags (absolute URLs on https://neckster.pages.dev, image `og-image.png`) and a JSON-LD `WebApplication` block. The manifest `description` and the JSON-LD `description` are the same text as the meta description; keep them in step (a browser test checks it). The page title follows the language at run time (`doctitle` in `STR`); `title` is the h1 in the app bar; `tagline` is no longer shown on the page (the link preview picture `og-image.png` still uses it).

The app was called Fretboard navigator and hosted at fretwizz.pages.dev until December 2026. The `localStorage` key `fretnav.v1`, the repository name and the package name keep the old name on purpose: do not rename them (saved settings and presets would be lost).

A new file the site needs must be added to `SITE` in `scripts/build.mjs` and to `CORE` in `sw.js`; the build stops with an error if a page refers to a local file missing from `dist/`.

## Commands

```
npm install                      # once: installs Playwright
npx playwright install chromium  # once: browser for the browser tests
npm test                         # logic tests (fast, no browser)
npm run test:browser             # end-to-end tests, including the single file
npm run test:all                 # both
npm run build                    # dist/: the site and dist/neckster.html
npm run format                   # format the code with Prettier (CI fails if it is not formatted)
npm run serve                    # local preview on http://localhost:8080
npm run screens -- run prog      # screenshots of these views at 1440 and 400 px into pr-screens/
```

`index.html` no longer works opened straight from disk (browsers do not load modules from `file://`): use `npm run serve`, or open `dist/neckster.html` after `npm run build`.

Run `npm run format` and both test suites before every push. When you change run generation, keep the three reference runs in `tests/logic.test.mjs` passing (the Breakthrough Guitar example and Maciej's own up and down runs); if a change is meant to alter them, say so explicitly.

## Changelog

Every pull request adds one line to `CHANGELOG.md` in its first commit (or as soon as it has a number): under today's date heading (add it if missing, newest first), `- #<PR number> <what changed for the user, in plain words>.` Keep it to one line; a PR that changes nothing visible still gets its line. If the PR merges on a later day, leave the line where it is.

## Version label

The footer shows `Version <build date> · <short commit>` (`#ver`, the word from `ver` in `STR`). `index.html` holds `<span id="vernum">dev</span>`; `scripts/build.mjs` (`stampVersion`) replaces it in `dist/index.html` and in the single file with the UTC build date and the commit (`CF_PAGES_COMMIT_SHA` on Cloudflare, `GITHUB_SHA` in the workflow, else `git`; `+` after the hash when tracked files have uncommitted changes). `npm run serve` serves the source, so it shows "dev". Keep the placeholder: the build stops without it.

## Screenshots in pull requests

Maciej reviews the layout from the PR itself (cloud sessions cannot open the pages.dev previews). Every PR that changes something visible gets screenshots in its description:

1. `npm run screens -- <views>`: builds `dist/`, serves it on 127.0.0.1 and captures each view the PR touches (`map`, `one`, `run`, `prog`; none = all four) at 1440 px and 400 px wide, whole page, into `pr-screens/<view>-<width>.png`. Put the views in the state that shows the change with `--state '{"rbox":true,"sc":"min"}'` (keys of `DEF`), and use `--lang fr`, `--theme dark`, `--click '<selector>'` (to open a menu or panel) and `--name <prefix>` for more pictures. Run it with no arguments for the usual set; it takes about 10 s.
2. Commit `pr-screens/` and push. Then `npm run screens -- --markdown` prints a table (desktop and phone side by side) linked at that commit (raw.githubusercontent.com, the repository is public); paste it into the PR description under the preview link.
3. In the next commit, remove `pr-screens/` (`git rm -r pr-screens`) so it never reaches `main`; the links stay valid because they point at the commit that holds the pictures. When the change moves on, take new pictures the same way and replace the table.

Keep the cost low: do not open the pictures yourself unless you need to check something; attach them. A PR with no visible change needs none.

## Structure of the code

- `style.css`: shared tokens (`--bg`, `--ink`, `--mute`, `--line`, `--panel`, `--sel`) with light/dark versions via `light-dark()`, and a `data-theme` override, then one section per part of the page.
- `js/music.js`, the **pure music model** (no DOM): scales (`SC`, `PAR`, `DEGN`), spelling (`spell(t, sc)` picks the tonic spelling from `TON`: no double sharps or flats if avoidable, then fewest accidentals in the scale, then in the parent key signature, then the first in `TON`; harmonic minor keeps the natural minor tonic, e.g. G♯ with F𝄪; `tonicName` gives the Tonic button text; `spellScores` shows why), `model()` (degrees, roles root/core/add, diatonic chords), `parseChord`, `parseChart`, start options and run generators. Everything is exported; the logic tests import it. Keep it free of DOM access. The note-name style `NN` is set with `setNoteNames()` (an importer cannot assign to it).
- `js/app.js`, the **page script** (loaded by `index.html` as `<script type="module">`), is the entry point: it imports the page's parts (one file per view, plus the header, toolbar, box, keys, neck, state and i18n; see "Files"), sets `globalThis.__fn` for the browser tests, and holds `set()`, `ui()` and `draw()`. The parts import `set`, `ui` and `draw` back from `js/app.js`; these circular imports work because they are only called after start-up, so export functions as `function` declarations and do not call another part's code at the top level of a module (wire event handlers there only). State shared between parts lives in `st` and `rt` (`js/state.js`), objects changed in place: an imported binding cannot be reassigned. Module code runs in strict mode: declare every variable.
- A second small script registers the service worker (skipped inside claude.ai).

### Structure of the page

The controls follow one scheme:

- **App bar** (`.appbar`, one line about 56 px, the top of the header): the name (h1) on the left, the current scale (`#now`) and its notes (`#noteline`, hidden at 500 px and below) on the right, the language menu at the right end.
- **Header: what I study.** View, Scale, Tonic, Note names (with the Labels and Relative to menus).
- **Toolbar: what I use while playing.** Playback, tempo, box and shape, run direction, style and its option, pick the start on the neck.

Top to bottom: the header (the app bar, then the selectors); in Progression the chord strip (`#stripwrap`: status line, the Preset, Transpose and Beats per bar menus and the Edit as text and Share buttons; under them the Save as… form `#psavebox`, the share link `#psharebox` and the chart as text `#chartbox` when open; the chord chips and the chip editor `#chipedit`); the toolbar (`#tbar`); the neck (`#neck`) and its legend; scale degrees and chords in the key; the footer note; the shortcut list (`<dialog id="keys">`). A setup panel under the toolbar and a run chain were tried in December 2026 and removed; the panel below the neck (`#ctxband`) went in December 2026 too: nothing sits between the neck and the scale degrees.

### Toolbar above the neck

`#tbar` (`role="toolbar"`) holds the playback and navigation controls, each once, in Material 3 style (flat, the app's colour tokens): round 44 px icon buttons with a hover/press state layer, toggle buttons (`.tb-tog`, `aria-pressed`, filled with `--sel` when on), segmented buttons (`.tb-seg`), and the red Play button. Groups (`.tb-g`) are split by thin dividers. Every control has an `aria-label` and a `data-tip` that names its key, e.g. "Play (Space)" (`L('kt', {t, k})`).

- What shows: each control has `data-for` (the views it belongs to); `data-mapbox` ones (Direction, Play, Loop, Tempo) also need the box on in Neck map, `data-boxon` ones (the shape navigation `#cgnav`) need the box on in the view. `toolbar(bon)`, called by `ui()`, sets `hidden` on them and on groups left empty.
- What shows (continued): `data-free` ones (the notes-per-string chip `#nps`) need the Free run style; `data-oct` ones (the root-string chip `#b3`) need the Octave diagonal style in a pentatonic scale (the only runs it changes).
- Per view: Neck map: Box (`#boxsw`), and with the box on ◀ shape ▶ (`#cgprev`, `#cglab`, `#cgnext`), direction (`#dir`), Play (`#play`), Loop (`#loop`), Export (`#export`), tempo (`#bpm`). One string: string 1–6 (`#str`), direction, Play, Loop, Export, tempo. Diagonal run: Box (and ◀ shape ▶); the run group: run direction (`#rdir`), run style (`#rstyle`: Octave diagonal trending_up, Free gesture; each button is followed, inside `#rstyle`, by the menu of its option, so the buttons are static in `index.html` and `ui()` only updates them), right after Octave diagonal (pentatonics) the root-string chip (`#b3`, a Menu: going up "On root string" / "Next string", going down "Root + 2" / "Root + 1"), right after Free the notes-per-string chip (`#nps`, a Menu: Auto / 3 / 4), the pin (`#pick`, location_on, pick mode); Play, Loop, Export; tempo. Progression: Box (and ◀ shape ▶); the chord display group: Chord tones only (`#ptones`, music_note, only the chord's notes), right after it the chord shape chip (`#pvoice`, a Menu: No shape / CAGED forms / Triads; until 13 Dec 2026 called Voicing with All chord tones / CAGED shape / Triad) and with Triad the string set chip (`#pset`, `data-triad`: strings 1–3 … 4–6), Guide tones (`#pguide`, conversion_path), Next chord (`#pnext`, double_arrow); Play, Loop (its own setting `st.ploop`), tempo (`#pbpm`), Click (`#pclick`), Count-in (`#pcount`, timer_3_alt_1), Backing (`#pback`) and right after it the play mode chip (`#pmode`, a Menu: Chord / Arpeggio). The chord display controls change the drawing only (`look()`): playback goes on. At the right end: the keyboard button (`#keysbtn`, opens the shortcut list; hidden on touch screens and below 500 px).
- `#play` is the one Play button: `progPlay()` in Progression, `play()` elsewhere. `syncPlay()` shows play_arrow or stop (stop while something plays in the view).
- Loop, Click, Count-in, Backing and the play mode change `st` and save without `set()`, so they do not stop playback.
- Widths: above 700 px Box and the shape have text labels; at 700 px and below icons only, the shape as a short name (`#cgshort`, e.g. "E 7–10") and the notes-per-string chip as "Auto", "3" or "4"; menus that would leave the window on the right move left. The toolbar wraps; at 500 px and below the groups dissolve (`display: contents`, no dividers) so the controls flow. At 400 px it takes two lines (three in Diagonal run with the box on, four in Progression with the box on and Triad) and nothing overflows (a browser test checks 400 and 700 px).
- Icons: `[data-ic="name"]` placeholders in `index.html` are replaced by `icon(name)` once at start; `seg()` buttons use `icon()` directly. To add an icon, copy the `d` path of the Rounded 24 px SVG (fill 1 for play and stop) from https://github.com/google/material-design-icons (`symbols/web/<name>/materialsymbolsrounded/`) into `P` in `js/icons.js`. Material Symbols has no metronome: Click uses `av_timer`. No icon font, so the single file works offline.

### Building blocks (`js/ui-kit.js`)

Small, reusable, no app state; styles in `style.css` ("Building blocks"); colour tokens only, both themes, 44 px tall.

- `menu(host, {items, value, label, text, short, tip, chip, onSelect})`: turns an empty element into a button (`aria-haspopup="listbox"`, `aria-expanded`) and a list (`role="listbox"`, options with `aria-selected` and a check mark). Call it again on every render; it builds its DOM once, so focus stays on the button after a pick. Keys: ↓ ↑ Enter Space open on the selected option; ↓ ↑ Home End move; Enter or Space pick; Esc closes back on the button; a letter jumps to the next option starting with it (several letters typed quickly match more); Tab closes. A click outside closes it; it opens upwards when there is no room below and moves left when it would leave the window. `chip: true` draws the button as a chip (toolbar); `short` is the button text at 700 px and below. `always: true` calls `onSelect` also when the selected option is picked again (presets). Use it instead of a native `<select>`.

### Keyboard shortcuts

One `keydown` listener in `js/keys.js`. Space: Play/Stop. ← →: previous/next shape (box on). ↑ ↓: tempo by one slider step (`stepUp`/`stepDown` on the visible slider, then an `input` event). B: box. L: loop. D: Labels, Notes and back to the last numeric mode (`toggleLab`; Labels is a menu, so D has no control to click: it acts when `#labsel` is shown). 1–6: string in One string (also by `e.code` `Digit1`–`Digit6`, for AZERTY keyboards). S: pick the run start. T: chord tones only, G: guide tones, N: next chord all the time (Progression). E: export (MusicXML). Esc: cancels pick mode. On a focused box ear (two boxes): ← → Home End move that box (the ear stops them from reaching the shortcuts). ?: the shortcut list (`#keys`, a modal `<dialog>`; Esc closes it, and no other shortcut acts while it is open).

- A key acts only when its control is shown and enabled (`shown(el)`), by clicking that control, so it does exactly what the click does.
- Ignored in text fields, selects, the chord chart and inside an open menu (the menu stops its keys), and with Ctrl, Cmd, Alt or Meta held. On a focused button, slider or other control, Space and the arrow keys keep their usual job; elsewhere they are shortcuts, and Space never scrolls the page.
- A new shortcut: add it to the listener, to the list in `keyList()` in `js/keys.js` (`#keystab`, `ks_` texts in both languages), to the control's tooltip and `aria-keyshortcuts`, and to the README.

### State

One object `st`, merged over `DEF` and saved to `localStorage` key `fretnav.v1` on each change. New settings must get a default in `DEF` so older saved states still load. `set(patch)` saves, stops playback and re-renders with `ui()`. `ui()` rebuilds controls and calls `draw()`; `draw()` only redraws the SVG neck, through `drawNeck(st)`, which takes the state to draw as an argument (the app state). Code inside `drawNeck` must use that argument, never change the app state.

Views (`st.view`, buttons in this order): `map` Neck map, `one` One string, `run` Diagonal run, `prog` Progression. The settings below keep their names whatever control sets them (the toolbar moved some controls but no setting). Main settings: `t` tonic, `sc` scale, `lab` (`n` names, `d` intervals, `b` both; the Labels menu `#labsel`; until 18 Dec 2026 `d` was the Degrees switch, so old states load as Intervals), `labn` (the last numeric mode, `d` or `b`, where D goes), `ref` (`scale` or `chord`: Relative to, `#refsel`), `nn`, `lang`; `str`, `dir` (One string and box playback); `rdir` (`up`, `down`, `both`), `start`, `rstyle`, `b3`, `b3dn`, `nps`, `bhint` (runs; `bhint`: the Both hint was seen); `mbox`, `rbox` (box overlay on in Neck map, in Diagonal run) and `cg` (its shape, shared); `cgd` (the second box, 0 = none); `bpm`, `loop`; `chips`, `bpb`, `pbpm`, `pclick`, `pback`, `ploop`, `pcount`, `pmode`, `presets`, `psel`, `chord`; Progression neck: `ptones`, `pvoice` (`all`, `caged`, `triad`), `pset` (triad strings, 0 = strings 1–3), `pguide`, `pnext`, `pbox` (box on in Progression). Pick mode (`picking`) is not saved: any `set()` ends it. Old saved states are mended on load: `add`, `pos`, `chain` (the removed run chain), `setup` and the box extensions (`mbxl` … `pbxr`, `bxl`, `bxr`, `bxhint`) are dropped, the typed `chart` and each saved preset's `chart` become `chips` (`chartChips`; a preset that does not parse is dropped), and the former Box view (`view: 'pos'`) opens as Neck map with `mbox` on.

### Strings and neck geometry

String index 0 = high e … 5 = low E (`OPEN=[64,59,55,50,45,40]`, MIDI). Users see string numbers 1–6 (index + 1). Frets 0–22 (`FMAX`).

### Run generation (Diagonal run view)

- Direction `st.rdir`: `up` starts on a root on string 6 or 5 (frets 0–12); `down` starts on a root on string 1 or 2 (highest first). Switching direction picks the start equal to the previous run's last note (same position, else same pitch, else nearest).
- The start (`st.start`, an index into `startOpts(st)`) is chosen in pick mode (there is no start menu): the pin (`#pick`, S) rings the `startOpts` roots on the neck (`data-pick` on their `<g>`) and dims the rest; a click on one sets the start and ends pick mode; other notes do nothing (no sound); Esc or the pin cancels. The legend shows how while picking.
- **Octave diagonal** (`runOct`, `runOctDn`), after Breakthrough Guitar's guide to guitar diagonals: roots step two strings at a time in octave shapes (±2 frets, ±3 across the G–B pair). Each octave sits on two strings. Going up, the note before each new root is played on the new root's string just behind it and slides into the root (dashed line). Going down, each new root starts its string.
- `st.b3` (pentatonics only): `root` = layout as in the guide; `next` = the note after each new root moves to the next string (up: 3 notes there, no pinky slide; down: root + 1 note, then 3). These are Maciej's preferred fingerings.
- **Free** (`runFree`, `runFreeDn`): greedy, up to `nps` notes per string within a 5-fret span, then the next string.
- A note that would fall below the nut or past fret 22 moves to the neighbouring string. Runs are trimmed to end on the tonic.
- **Slides** (`markSlides`, applied to every run): the hand covers 5 frets (`HAND` = 4: one finger per fret and a one-fret stretch). When the next note does not fit with the notes played since the last shift, the hand shifts: a slide (dashed line) if the note is on the same string as the one before, else a move while crossing strings. The layout's slides into a root (going up) count as shifts.
- Path entries are `[string, fret, slideFlag]`; the slide flag is on the note slid into.
- **Both** (`st.rdir === 'both'`, FR « Aller-retour », December 2026, Maciej's brief): `dualRun(st, m)` gives `{up, down, ok, why, same}`: the run up from the start (the low end; `startOpts` gives the up starts), then a run down in its own fingering from the top note (`runLeg`), cut where it reaches the starting note's string and fret; valid only when its pitches are the ascent's in reverse. Each way has its strategy: `st.b3` up, `st.b3dn` down (`legSt`; `null` = never chosen, follows `b3`, so single Down is unchanged for old states). `runPath`/`seqFor` give up + down without the repeated top note (31 notes in A minor pentatonic). The first entry into Both picks the other way's strategy that repeats the fewest notes (`suggestReturn`). In Both the toolbar shows two chips, `#b3` (way up) and `#b3d` (`data-both`, way down); a choice that would not come back is refused with a message (`rt.runnote`). The neck (`dualLines` in `js/neck.js`, `#dualrun`) shows only the runs' notes, a move both ways use as two lanes (up above / on one side of a fixed normal), casings at crossings, arrows on long moves, at forks and after the turn; while playing, the way not played is dimmed (`rt.leg`). The reference case (Next string up, Root + 1 down, from A on string 6 fret 5) is a logic test; every scale, tonic, style and start currently has a valid return (also tested).

### Adding a scale

Add an entry to `SC` (its order is the order of the Scale buttons). If it has a new set of intervals, add them to `PAR` and its degree names to `DEGN`. Add `sc_`, `scl_` and `scs_` names to both text tables. The tests then check every run of the new scale and that it has a button and names in both languages.

### Box overlay (CAGED shapes)

Neck map, Diagonal run and Progression each have a Box toggle button in the toolbar (`#boxsw`, `aria-pressed`, FR « Position », off by default; `st.mbox`, `st.rbox`, `st.pbox`). When it is on, the ◀ shape ▶ navigation (`#cgnav`) shows next to it and the neck draws the shape outline. The shape `st.cg` is shared by both views.

- Neck map: notes outside the shape are dimmed, and the playback controls in the toolbar (Direction, Tempo, Play, Loop, marked `data-mapbox` in `index.html`) appear; Play plays the shape (`seqFor` with `view: 'map'` and `mbox`). With the box off these controls are hidden.
- Diagonal run: only the outline is added (the run keeps its highlighting, Play plays the run). `boxAllowed(st, m)` lists the shapes whose window overlaps the run's fret range (lowest to highest fret), even partly; ◀ ▶ step through those only. Turning the switch on picks the allowed shape nearest the nut for an up run, nearest the bridge for a down run. `ui()` calls `boxFit()` on every render with the box on: when the run, tonic or scale changes and the shape is no longer allowed, it moves to the nearest allowed shape with the same letter, else the nearest allowed one.

- `cagedWindows(t, sc)` (in `js/music.js`) lists the shapes of a tonic, lowest first: `{shape, pat, lo, hi}`. Windows for tonic C (major, major pentatonic): C 0–3, A 2–5, G 5–8, E 7–10, D 9–13; minor scales use tonic A and name the shapes after the minor tonic: A 0–3, G 2–5, E 5–8, D 7–10, C 9–13 (the same frets as the relative major). Other tonics move the windows by their distance from C or A; every window on frets 0–22 is kept, each octave included. A window that starts behind the nut is kept, cut at fret 0, when it reaches fret 1 (E major: the E shape at frets −1 to 2 becomes 0 to 2), so the open strings are always in a shape; a cut window that lies inside another window is dropped. Pattern numbers: E 1, D 2, C 3, A 4, G 5. 7-note scales use their pentatonic's windows.
- `st.cg` is the index of the shown shape (clamped by `boxIdx`); ◀ ▶ change it. A new tonic or scale picks the shape whose window starts nearest the old one (then, in Diagonal run, `boxFit`). Playback in Neck map plays `boxNotes` of the shape, low to high, one note per pitch.
- The box's extensions (left/right handles under the neck, PR 27, 17 Dec 2026) were removed on 19 Dec 2026 at Maciej's request: a second box (Add box) and its draggable ears replaced them. `boxSel(st, m, w)` gives a shape's notes, `bands` (per string, the outline) and `phys` (per string, what counts as inside: used for chord tones and voicings in Progression, `inBoxAt`, `tonesInBox`).
- **Two boxes** (Add box, `#cgadd`, after ▶; Maciej's brief, 18 Dec 2026): `st.cgd` is the second box's distance from the first (`st.cg`) in `cagedWindows()` (0 = one box; −1 = the shape just below). The first box stays the anchor even when the second is lower. `pairJ`, `pairFix` (a new tonic, scale or first box: the same distance, else the neighbour on that side, then the other side, else one box), `boxPair(st, m)` ({i, j, fell}: in Diagonal run a pair that is not along the run shows the usual fit as one box, `fell`, without saving it, and `boxUi` then does not write `st.cg`), `dualSel` (each shape alone: `a`, `b`, `only`, `shared` by string and fret, `notes` the union string by string, `parts` so `inBoxAt`/`tonesInBox` mean inside either box) and `boxShown` (what the view shows: `dualSel` or `boxSel` with the extensions) in `js/music.js`. Add box takes the shape above, at the top of the neck the one below. Toolbar (`#cgpair`, `.two` on `#cgnav`): the first box's label (`#cgp1`) and remove button (`#cgx1`, the second then stays alone), the second as a menu (`#cgp2`: the first box's neighbours, then the others) and its remove button (`#cgx2`); ◀ ▶ (and ← →) move both by one shape, only when both can. The neck draws `#boxshape` and `#boxshape2` (`.boxpair`, filled, each its shape's colour; their outlines again over the fret wires as `.boxline`, also for one box, Maciej 19 Dec 2026), a numbered ear on each upper edge (`#bxears`: `#bxe1`, `#bxe2`, HTML sliders over the SVG's coordinates; the lower box's at its left end, the higher box's at its right end), and two small bars beside each shared position (`.shmark`, lower box's colour on the left). The legend names both boxes and "Shared positions (n)" or "No shared positions"; `#bxlive` (status) says the pair and the count. Neck map plays and exports every position of both, once each, string by string from the low E (pitches may repeat; Maciej chose this, 18 Dec 2026); Progression voices inside either box; Diagonal run only draws them. Box changes made with Add, the picker or remove stop playback in Neck map only (`pairSet`).
- Ears (Maciej, 19 Dec 2026): dragging an ear moves that box to another shape, as picking it in the menu would, snapped to whole shapes, previewed with `rt.pairp` (not saved), saved once on release (Esc, a cancelled pointer or any `set()` put it back). The boxes never cross: the lower box goes from the lowest shape up to just below the other, the higher one from just above the other to the highest (in Diagonal run, only shapes along the run). On a focused ear ← → move that box one shape, Home End to the ends, Esc leaves the ear (← → then move both boxes). ◀ ▶ are unchanged.
- The neck draws the shape as one polygon (`#boxshape`): per string, a band from its lowest to its highest note, half a fret wider each side (from in front of the nut when it holds an open string), one string spacing tall, in its shape's colour (`SHAPECOL` in `js/neck.js`: C blue, A green, G amber, E orange, D violet, after the usual CAGED chart Maciej sent).

### Chords on the neck (Progression)

The current chord is ringed in white (its root thicker), the next chord in dashed rings: during the whole chord with `st.pnext`, else on its last beat only. With `st.ptones` only the chord's notes show; otherwise the scale too, dimmed. All in `js/music.js`, pure:

- `progVoicings(events, st, box)` gives each chord's notes (`chordVoicings(c, st, box)` gives the voicings it shows, each whole), `[string, fret]`, or `null` for All chord tones (every chord tone, inside the box window when the box is on). CAGED shape (`cagedVoicings`): the open chord shapes of `CAGED_CH` moved up the neck, all five shapes (E A C G D) for major and minor chords, E-form and A-form only for 7, maj7, m7, m7b5 and dim7 (`chordKind`). Triad (`triadVoicings`): the chord's first three tones (root, 3rd or sus note, 5th) once each on strings `pset+1` to `pset+3`, within 4 frets; the 7th is left out; every triad on the string set shows. A chord with no voicing of the kind (sus, aug, 6th, 9th chords for CAGED; power chords for triads) shows all its tones (inside the box when it is on). An Arpeggio voicing (chord tones in one position) was removed in December 2026 at Maciej's request: All chord tones with Box on shows the same; old saved `pvoice: 'arp'` loads as `all`.
- Words: a *box* (FR *position*) is one of the key's scale shapes (`cagedWindows`, the Box toggle); a *form* (FR *forme*) is one of the chord's own CAGED grips. They differ: in C major the G chord's D form sits in the key's G box. Keep the two words apart in the UI. The chord's forms are not outlined on the neck nor named in the legend: Maciej tried it and removed it (13 Dec 2026); only the key's boxes are drawn.
- Which voicings: CAGED forms and triads, box off: every one, all along the neck, and the key's boxes that hold a whole voicing of the current chord (`voicingBoxes`) are outlined in their shape's colour (`.boxall`, `data-shape`, drawn over the frets) and lightly filled with it (`.boxfill`); where two outlines share an edge, the later one is dashed with the earlier one's colour (`.boxshare`), so the edge shows both colours in turn, so neighbouring boxes are told apart and each voicing is seen inside its box; the legend names the boxes shown ("C box"); box on: every one inside the box, or if none fits the one with the fewest notes outside it, then nearest its middle. Maciej asked for this (13 Dec 2026).
- Guide tones (`st.pguide`, `guideTones`): the 3rd and 7th (a dim7's 6th counts as its 7th; a slash bass outside the chord never), ringed in purple `#d58cff`. `guideMoves` draws a purple line (`.gmove`) from each to the next chord's guide tone one or two semitones away (on the same or an adjacent string with All chord tones; with the box on, the target may be one fret outside the box); a guide tone that is also one of the next chord stays, with no line. The lines show whether or not Next chord is on (Maciej, 13 Dec 2026).
- Box on in Progression (`st.pbox`): the outline of the key's shape `st.cg`, notes outside it dimmed.
- In every view, with the box on the legend names the key's box in its colour (`.legbox`, "G box", FR « Position de sol »), Maciej asked for it (13 Dec 2026).

### Playback

- **Scheduler** (`startScheduler` in `js/audio.js`), shared by all playback: every 25 ms it calls `step(time)` for each event due in the next 120 ms; `step` schedules the sounds at that exact audio time and returns `{dur, mark}` (or `null` to end). On each animation frame it calls `show(mark, now, time)` with the latest event that has been heard: `now` is `currentTime` minus the output latency (`outputLatency` + `baseLatency`, large with Bluetooth headphones), so the neck follows the sound. `stop()` silences sounds scheduled but not yet heard. In a hidden tab (timers run about once a second) it plans 3 s ahead instead, and plans at once when the tab is hidden. After a stall (tab asleep) it carries on from now instead of playing the missed events at once. Do not time notes with `setTimeout`: it drifts and is uneven (browser tests check note and click spacing to 1 ms).
- Runs, One string, Neck map with the box on: `startSteps()` with `runStep`/`runShow`, eighth notes at `st.bpm`. `st.loop` repeats; when a sequence ends on the note it started on, the loop restarts after the first note (no doubled note).
- Progression: `progPlay()` with `progStep`/`progShow`, one event per beat. One bar of count-in (`st.pcount`, always clicked), then the chart, looped if `st.ploop`, else playback ends after the last bar. Click (`st.pclick`) and backing (`st.pback`) switchable. The backing's play mode `st.pmode`: `chord` (bass note and soft chord, `backAt`) or `arp`: the chord tones plucked in eighth notes, up and down from the root in the bass octave (E2 to D♯3) to the octave (`arpNotes` in `js/music.js`: R 3 5 8 5 3 …, seventh chords R 3 5 7 8 7 5 3; a slash chord's bass starts each pass). Maciej chose this pattern (December 2026). The events come from `chipEvents(st.chips, st.t, st.sc, st.bpb)`.

### Progression chips (Roman numerals)

- A progression is `st.chips`, a list of `{d, a, q, b}`: scale degree 0–6 of the parent major or minor scale (pentatonics have all 7), a chromatic shift of the root (−1 ♭, 0, 1 ♯), the quality (`'tri'` or `'7th'`: the scale's own triad or seventh chord on that degree; else a key of `QM`, a chromatic chord), and beats. Chips follow the tonic and the scale, so Transpose (`#ptrans`, −5 to +6 semitones) only changes `st.t`.
- In `js/music.js`: `diaQ`, `chipQ`, `chipRoot`, `chipRN` (numeral: lower case for minor and diminished, ø7, °, +, maj7…), `chipChord` (like `parseChord`, plus `rn`), `chipEvents` (bars are `bpb` beats; a chip may cross a bar line), `chordChip`/`chartChips` (letter chords to chips, in the key; slash chords lose their bass), `chipsChart` (chips back to a letter chart for the text field, `.` per held beat; it must read back to the same beats: in `parseChart` dots count beats, so a bar with a dot is one beat per symbol, a bar of chords only fills the bar equally, and a last bar of chords only closed by `|` is one beat per chord, e.g. `A |` = 1 beat, Maciej's choice, 15 Dec 2026), `BUILTIN` (major: ii–V–I, I–V–vi–IV, I–vi–ii–V, 12-bar blues; minor: iiø–V–i, minor blues; qualities written out, `presetChips` turns the scale's own chords into `tri`/`7th`) and `presetScale` (a built-in preset keeps the scale when it is of the preset's family, else switches to its major or natural minor, and `#pnote` says so until the next `set()`).
- The strip groups chips in bars by where they start (`.bar`, one grid column per beat, at least 4). A tap only selects the chord and shows it on the neck (the card's `aria-pressed`; tapping another chord closes an open editor). Editing is a separate step, as Maciej asked (13 Dec 2026): the pencil (`.ced`, under the × on the selected chip only, disabled while playing) or a double click opens the editor (degree, Triad / Seventh / Chromatic, then ♭ ♮ ♯ and a quality menu, beats, move, remove), and the pencil again closes it; × removes; + adds a copy of the open (else selected) chip and opens its editor; dragging a chip sideways (pointer events, `touch-action: pan-y`) moves it.
- Presets (`#preset` menu): built-ins (`psel` `'b:<id>'`, keep the tonic) then saved ones (`psel` index; `{name, chips, bpb, bpm, t, sc}`, bring back their key and tempo), then two actions after a line (a third item element `true` in `menu()`): Save as… (`'save'`: opens `#psavebox`, the name prefilled with the chosen saved preset's, so saving replaces it; Enter saves, Esc cancels) and, when a saved preset is chosen, Delete “name” (`'del'`, `psel` becomes `null`). `#pnote` confirms both.
- Beats per bar (`#pbpb`, a chip menu shown as "4/4"): `st.bpb`, apart from each chip's beats.
- A tap on a chip's card also plays its chord once, exactly as the playback's backing does (`soundChip` and `backing` in `js/prog-play.js`: the play mode, `st.pbpm` and the chip's beats; the box and the neck change nothing), Maciej's choice (18 Dec 2026, after trying one strummed grip). A new click or Play silences the one still sounding. Not while the progression plays, not from the pencil, once for a double click.
- Play starts on the selected chip (`rt.progSel`; `progFrom`, `progBeat` in `js/music.js`); the loop wraps to the first chord, without loop playback ends after the last. Stop selects the chord that was playing, so Play starts from it again (Maciej, 18 Dec 2026); when the chart ends by itself (`progStop(true)`) the selection stays where Play started. The status line says "Play starts on chord N." from the second chip on (`pfrom`). During the count-in the neck shows the start chord as the next one (`rt.P.first`).
- Share (`#psharebtn`, `aria-expanded`) shows `#psharebox`, a link (`#plink`) copied to the clipboard: this site's address (from a file or inside claude.ai: https://neckster.pages.dev/) + `#p=` + `shareCode(p)` (`js/music.js`): base64url of the JSON array `[1, t, sc, bpb, bpm, [[d, a, q, b], ...], name]`; `SHARE_V` is the version (1). `shareRead(code)` checks every value and gives `{p}` or `{err}` (`e_share`, `e_share_new` for a newer version). Opening such a link (`openShared`, at start and on `hashchange`) removes the hash, then sets the chips, key, beats per bar and tempo (nothing else, no preset touched; `psel` null), opens Progression and the Save as… form with the link's name (made unique with " (2)"…). A link it cannot read changes nothing and says so in `#pnote`. Keep old versions readable when the format changes.
- Edit as text (`#pchartbtn`, `aria-expanded`) shows `#chartbox`, the chips as a letter chart (`#chart`), a copy-paste backup Maciej wanted. Typing in `#chart` replaces the chips when it parses, but not when only spaces changed. The open/closed state of both panels is not saved.
- Audio: `ensureAC()` resumes or recreates the AudioContext (it can be suspended after sleep). If the browser still refuses, it closes the context, ends every running scheduler (their `done` callbacks stop the playback in the page) and calls the page's `setOnBlocked` callback, which shows `#sndmsg`. When the page comes back into view (or the window gets focus) with nothing playing, the context is closed and the next sound makes a new one: Safari can leave a context `running` but silent after the user was in another app. `navigator.audioSession.type = 'playback'` is set on touch devices only. Sound only starts from a user click.

### Export (MusicXML for Guitar Pro)

`#export` (download icon, E, `data-for="run one map" data-mapbox`) saves `seqFor(st, model(st))`, the notes Play plays, as `neckster-<tonic>-<scale>-<view>-<direction>.musicxml` (a Blob link, so it works offline and in the single file). The file (`js/musicxml.js`, MusicXML 3.1 partwise, checked against the official XSD) has one guitar part with two staves: treble clef an octave down, and a 6-line TAB staff with standard tuning; each note carries `<string>` (1 = high e) and `<fret>` on both. Eighth notes in 4/4 at `st.bpm` per quarter note, beamed in fours, the last bar filled with rests; pitches spelled with the scale's names (`m.deg`), key signature from the parent key (harmonic minor uses natural minor's); a run's slides (same string) become `<slide>` start/stop. Loop is not exported. Progression has no export yet.

### Labels on the neck (Notes, Intervals, Both)

Maciej's brief, 18 Dec 2026. Labels (`st.lab`) and Relative to (`st.ref`) are two menus in the Note names row; they only redraw (`relabel()` in `js/header.js`, no `set()`), so playback goes on. Relative to is hidden with Notes (its choice is kept).

- Pure, in `js/music.js`: `ivName(r, n)` (interval from spellings: letters counted from r, compared with the major or perfect interval; F♯ from C is ♯4, G♭ is ♭5; simple intervals 1–7, a 9th is 2), `IVFB` (pitch-class fallback 1 ♭2 2 ♭3 3 4 ♭5 5 ♭6 6 ♭7 7), `prettyIv`, and `ivLabel(pc, m, ref, shown)`: Scale tonic (`ref` null) gives a scale note its `m.deg` degree (major benchmark, as the Scale degrees table); Chord root gives a chord tone its place in the chord's formula (`c.iv`, set by `buildChord` and `model()`; a dim7's 9 semitones are 𝄫7); any other pitch is measured by its spelling (`m.deg` name, else the chord's `raw` name), else `IVFB`. Chords carry `rname` (root spelling), `raw` (pc → letters) and `iv` (pc → interval).
- The reference (`labRef(st, m)` in `js/neck.js`, once per draw, shared by the neck, the legend and `#refsel`): the current chord is the one whose solid rings are drawn (`curChord`: in Progression the chord playing, else the selected chip, none in the count-in once a draw happened; elsewhere `st.chord` from Chords in the key). Chord root with no current chord falls back to the tonic and says "Scale · A (no chord)". Never the next chord, a bass note or a voicing. `refUi()` runs on every `draw()` and redraws the legend only when the reference changes.
- Drawing: Intervals one number; Both the name above the interval (dot radius 14.5). With a chord root reference the tonic gets the core colour (no red), the chord root a thick ring (also outside Progression), and the legend says so; purple still means guide tones. Each dot has a `<title>` with both readings ("G♯ · 7 in A major · 3 of E") when numbers show. The Scale degrees table (`#degh`) stays the scale's.

### Colours and meaning

Root red `#e5484d`, pentatonic core amber `#f5b83d`, notes the full scale adds blue `#4f8ff7`. Run lines: up warm `#ff6b4a`, down cold `#5ec8ff`. Guide tones purple `#d58cff`. CAGED boxes: C `#4fb3ff`, A `#4cc38a`, G `#f5b83d`, E `#ff7a45`, D `#b48cff`. The neck is always dark rosewood `#241510`, in both themes.

### i18n

- `STR.en` and `STR.fr` in `js/strings.js` hold every visible string; both tables must always have the same keys. `L(key, {vars})` fills `{placeholders}`; `H(k)` = `L('h_'+k)` for the longer help texts.
- Static HTML text uses `data-i="key"`, `data-i-aria`, `data-i-ph`; `applyStatic()` fills them on each `ui()`. **Never use a `data-i` attribute for anything else** (chips and chord cards use `data-ci`), or its text will be overwritten.
- The language is chosen in the small menu at the right end of the app bar (`#langbtn` opens `#langmenu` below it, `role=menu` with `menuitemradio` items; arrow keys, Home/End, Escape). Languages are listed in `LANGS` in `js/i18n.js` (code, short text EN/FR, own name, inline SVG flag); a new language needs an entry there and a table in `STR`.
- Note names go through `pretty()`, which follows the global `NN` (`abc` or `solf`). String labels use `strLab()`. Chord charts are always typed with letters.
- French style used so far: run = *trait*, box = *position*, progression = *grille*, root = *fondamentale*; typographic apostrophe ’ and « » quotes.

### Tooltips

An element with `data-tip="…"` shows a tooltip on hover, focus or tap (one shared `#tipbox`). Toolbar controls carry their tooltip on the control itself. With `data-tip-wait="ms"` (the box ears, 800 ms) it shows only after the pointer has rested that long; `tipOff(true)` hides it and shows none until `tipOff(false)` (an ear drag, from press to release). While an ear is dragged the legend names the boxes being previewed. Group labels get a small circled `i` button (`.tip`, id `tip-<name>`) whose text is set by `headerTips()` in `js/header.js` (object `TT`).

### Service worker

`sw.js`: network first for the app's own files (so updates arrive on the next online visit), cache fallback offline; Google Fonts cached on first use. If you change icons or the manifest, bump `CACHE` (`neckster-v7` → `neckster-v8`). On activate, the worker deletes every cache with another name.

## Conventions

- Code is formatted with Prettier (`.prettierrc.json`: 120 columns, single quotes). `index.html` and Markdown files are not formatted; keep them tidy by hand.
- Keep the app dependency-free: no runtime libraries. The hosted site serves the source files as they are; only the single file is built (esbuild; development dependencies: esbuild, Playwright, Prettier).
- Plain, short UI text; sentence case; no emoji. Every new string goes into both language tables.
- Controls at least 44 px tall; the layout must work at 400 px wide and beside a chat at about 700 px.
- Escape any user-typed text (`esc()`) before it goes into HTML (preset names, chord symbols).

## Ideas not done yet

- Box overlay: strict three-notes-per-string patterns 1–7; a 3-notes-per-string run style.
- Follow the browser language on first visit (French for French browsers).
