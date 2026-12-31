# Changelog

One line per pull request, newest first, grouped by day. Each pull request adds its own line under the date it is opened; the line says what changed for the person using the app, in plain words. The footer of the app shows the version it runs: build date and short commit.

## 31 December 2026

- #48 Progression: a new chord shape choice, Smooth transitions, shows one grip per chord, chosen so that the hand moves little through the whole chart; you choose the grip it starts on.
- #47 Progression: CAGED forms now show real grips for sus4 and sus2 chords (Esus4 as 022200 or x799(10)7) instead of every chord tone.
- #46 Progression: CAGED forms no longer draw scale boxes that change with every chord; with Box on, only shapes that fit whole in your box show, and a line under the neck says when a chord has none.

## 30 December 2026

- #45 Progression: open and look at any chord while it plays (the first change stops it; double tap on a touch screen), and create, save, rename, clear or revert your own progressions, with a warning before unsaved work is replaced.
- #44 A chord you tap to hear it now sounds for a short, fixed time (1.5 seconds), however many beats it has and whatever the tempo; chords in playback still last their whole length.

## 29 December 2026

- #43 Progression: the Transpose list counts semitones from the original key, which sits in the middle, with the key in use ticked.
- #42 Progression: each chord now fades over its own whole length, so a chord held for several bars is heard until the next one, at any tempo; Stop and Backing off silence it at once.

## 24 December 2026

- #41 The computer can go to sleep by itself again: ten seconds after the last sound, with nothing playing, Neckster closes its audio connection.

## 22 December 2026

- #40 On a phone, Progression keeps its scrolling chord strip in a compact form, with the beats of the bar, above a bigger neck; Practice and Edit are one switch beside the chart's name, always in the same place; the number of bars opens every bar, in one row up to four bars; Fretboard and Sound hold the less used controls; View, the key, the labels and the presets open where they are tapped; on its side, the controls sit beside the neck with Play always in view.
- #39 Progression: choosing another scale changes only the notes you practise; the backing keeps its chords (and plays on), whatever the scale a preset was opened in. Transpose shows the key and goes back to the original one; Reharmonise from scale… in Edit changes the chords on purpose, with a preview and undo.
- #38 The legend now says a guide tone is the 3rd or 7th of the chord, so it is not mistaken for a scale degree.
- #37 Bend targets (Progression and Neck map, off by default): a ½ or 1 beside a note says how far to bend it to land on a note of the current chord, with the reason under the neck. Golden bend (Progression) shows the one bend to start before the change and land on the next chord.

## 21 December 2026

- #36 On a phone, Neck map, One string and Diagonal run get a compact header (Key and labels summaries), a bigger neck that keeps its place per view, Play at the bottom, Show box 1 / 2, a Chords menu, labelled strings, Follow run and Back to start.
- #35 Progression opens in Practice: the chart in one row (name, where Play starts or the bar and beat, the chords in a strip that follows playback); a Practice / Edit switch at the upper left opens the full editor without stopping the music.

## 19 December 2026

- #34 A single box now has an ear at its left end: drag it to move the box to another shape, as with two boxes.
- #33 Chords in the key: picking a chord under the neck now plays it once, as a click on a chord chip does, and the hint says so (in Progression it only promises the sound).
- #32 Progression: the Preset menu shows an asterisk and the name in italics once the progression on screen no longer matches the preset (chords, scale, beats per bar or tempo changed; transposing does not count); picking the preset again restores it.
- #31 Header: the four views are tabs beside the name, then four labelled fields (Tonic, Scale or mode, Show on fretboard, Measure intervals from) whose menus explain each choice with a sample note; language and note names moved to Preferences (the gear); the header takes one row on a wide screen and fits a phone in three.

## 18 December 2026

- #30 Labels: the dots on the neck show notes, intervals or both, and the intervals can be measured from the scale tonic or from the root of the current chord (the chord chosen under the neck, or the chord selected or playing in Progression); D switches between notes and intervals.
- #29 Progression: a click on a chord chip plays it as the backing does, Play starts on the selected chip (Stop keeps the chord that was playing), and Share copies a link that opens the progression for someone else to try and save.
- #28 Box: Add box shows a second CAGED shape beside the first, each in its colour with a numbered ear you can drag to another shape, and marks the positions both share (same string and fret); ◀ ▶ move both, Play in Neck map plays every position of both; box edges show over the fret wires and the neck is darker; the box extensions (handles under the neck) are gone.

## 17 December 2026

- #27 Box: two handles under the neck widen the box by one scale note per string on either side (drag, tap for − and +, or arrow keys), kept when you move to the next shape, each view with its own; a double-click on a handle goes back to the shape alone.
- #26 Diagonal run: a Both direction plays the run up, then back down in its own fingering (each way has its own chip), drawn on one neck with warm and cold lines, arrows and side-by-side lanes where the two ways share a move.

## 15 December 2026

- #25 Chord chart as text keeps a short last bar: dots count beats, "A |" is one beat, and typing spaces changes nothing; cards say "1 beat".
- #24 Chords in the key: a chord's notes outside the scale (B° over A minor pentatonic) show as grey dots with a dashed ring, and the readout says which notes are in the scale.
- #23 Version label in the footer (build date and short commit) and this changelog.
- #22 Split app.js into one file per view (no behaviour change).
- #21 Screenshots in pull requests (`npm run screens`).

## 13 December 2026

- #19 Progression: clearer chord shape menu, CAGED forms outlined one by one.
- #18 Progression: CAGED shapes across the neck, every box outlined, no Arpeggio voicing.
- #20 Progression: tap a chord chip to select it, edit with the pencil.
- #17 Guide tone lines: adjacent strings, one fret past the box, also with Next chord off.
- #16 Progression: chart, beats per bar and presets in the chord strip.
- #15 Shrink the header into a slim app bar.
- #12 Progression: Roman-numeral chips, presets menu and Transpose.
- #14 Progression: chord tones, voicings, guide tones and next chord on the neck.
- #11 Progression toolbar: Loop, Count-in and an Arpeggio play mode.
- #13 Export the playable views to Guitar Pro (MusicXML with tab).
- #10 Diagonal run controls in the toolbar: run style, root-string and notes-per-string menus, pick the start on the neck.

## 12 December 2026

- #9 Toolbar above the neck with icons and keyboard shortcuts.
- #8 Language menu.
- #7 Show the CAGED box in Neck map and Diagonal run; remove the Box view.
- #6 Rename the app to Neckster, move to neckster.pages.dev, add page metadata.
- #5 Box view: walk between the CAGED shapes of the tonic.
- #2 Degrees switch beside Note names, new order of top controls.
- #4 Tonic buttons show one name that follows the scale.
- #3 Always show the notes a 7-note scale adds (remove the Added notes switch).
- #1 Move hosting from GitHub Pages to Cloudflare Pages.
