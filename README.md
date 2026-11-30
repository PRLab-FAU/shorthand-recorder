# Shorthand Recorder

Browser tool for recording online handwriting (Gabelsberger shorthand) on a Wacom Cintiq 16.
It records x, y, time, pressure, tilt and hover for every pen sample. Rendering (pen width,
nib type, …) is adjustable and only affects display/export; the raw data is always stored.

No build step, no dependencies. Runs on Windows and Linux.

## Start

Use **Chrome, Chromium or Edge** (writing to an output folder only works there).

- Simplest: open `index.html` directly in the browser.
- Or serve it locally:
  ```bash
  python3 -m http.server 8765 --directory .
  ```
  and open <http://127.0.0.1:8765>.

Put the browser window on the Cintiq and press F11 for full screen.

## Tablet setup

**Windows**
- Wacom Center → pen settings: keep **Windows Ink enabled** (browsers receive the pen through it).
- Optional: turn off press-and-hold for right-click. It is in the classic Control Panel dialog
  (`Win+R` → `control.exe /name Microsoft.PenAndTouch`; German: "Stift- und Fingereingabe"
  → Stiftoptionen → "Gedrückt halten" → Einstellungen). The recorder already suppresses the
  context menu, so this is only needed if holding the pen still disturbs writing.
- Keep the **pressure curve at its default** for all sessions – otherwise pressure (and thus the shading of the strokes) is not comparable across the dataset.
- Map the pen to the Cintiq display.

**Linux**
- Check that the tablet is recognised: `libwacom-list-local-devices`, and `sudo libinput debug-events` should show tablet-tool events with pressure.

**ExpressKeys**: map them to the keyboard shortcuts below (e.g. `N` = save & next, `Z` = undo).

## Calibration

Under *Calibration*, enable the 100 mm ruler (bottom left of the writing field), measure it on
the Cintiq with a physical ruler, enter the measured length and press *Apply*. The app then
corrects the assumed display width (`width × measured / 100`), and the ruler is exactly
100 mm long – measure again to check. The display width converts pixels to mm and sets the
physical size of the guide lines. Default: 344.2 mm (active width of the Cintiq 16).
Recalibrate when the display resolution, OS scaling or browser zoom changes.

## Workflow

1. *Session*: enter a writer ID (the shorthand system is preset to Gabelsberger). If it is
   missing, the app asks for it at the first pen stroke – nothing is recorded without it.
   A new session takes over the last used writer ID (also after a restart of the browser);
   change it when someone else writes.
   **Tags** (below the notes) describe the session, e.g. `left-handed`, `glasses`: type a tag and
   press `Enter` to add or create it; × removes it. All tags used so far are kept in the browser
   and offered as suggestions (dashed) in later sessions – click to add, × to remove a suggestion.
2. *Prompts*: type one prompt per line or load a `.txt` file (UTF‑8, one sample per row).
   The top bar shows the current prompt (read-only; long prompts get a smaller font).
   **✎** in the top bar edits the prompt list: without a list or at the end of the list the
   typed text is added as a new prompt; on a prompt without recordings it renames that prompt;
   on a recorded prompt it corrects the label of that recording (the list stays unchanged).
   *Repetitions per prompt* lets each prompt be written several times.
3. *Output*: choose an output folder – the session file (`<session>.zip`) is rewritten there
   after every change. Additionally the session is autosaved in the browser (IndexedDB) and
   restored after a reload. *Export session / CSV / PNG* also write into that folder (without a
   folder they are downloaded). As long as recordings are not in a file, the status bar shows
   **⚠ NOT SAVED TO A FILE**, the browser warns when the page is closed, and at the end of the
   prompt list a dialog asks to choose a folder or download the session (if dismissed, it is not
   shown again in this session).
4. Write, then **Save & Next**. **Undo** removes the last visible stroke from the data,
   **Undo & keep** hides it but keeps it in the data, marked as undone (see *Data format*),
   **Clear** removes everything, **Replay** shows the writing with the original timing
   (pen-up movement shown as an orange ring; strokes undone with *Undo & keep* appear and
   disappear again at the time of the undo). *Undo & keep* only works while writing, not on a
   saved recording (the time of the undo would be meaningless there).

### Moving through the prompts

**◀ / ▶** next to the counter (or `←`/`→`) move through the prompt list; clicking a prompt in
the list on the right jumps there. Moving **saves first**: new writing becomes a sample,
changes to a recorded prompt are saved (a cleared recording that was not rewritten keeps its
previous version). The current prompt is highlighted in the list,
recorded prompts are marked ✓ (with *Repetitions per prompt* > 1: `✓ 1/3`).

*Export .txt* saves the prompt list (into the output folder, if chosen). A new session starts
with an empty prompt list – load or paste the list again (or use the exported .txt).

A prompt that is already recorded shows its recording (green frame, counter says
`recorded #n`); **Next ▶** then just moves on. A prompt with missing repetitions shows an
empty field for the next repetition. **Edit list** switches the list to editable text.

Hide the settings panel (⚙ or `H`) while participants write.

### Statistics

The *Statistics* section in the settings panel shows for **this session** and for **all
sessions recorded in this browser**: prompts recorded, samples (incl. repetitions), words,
characters (without spaces), visible strokes, corrections (*Undo & keep* groups) and writing time
(pen-down to pen-up of each sample, summed). Words and characters are counted from the labels of
the saved samples. The totals use a small per-session summary kept in the browser
(`localStorage`); sessions recorded before v0.14 count once they are loaded again.

### Merging prompts

**Merge…** below the prompt list switches to selection mode: click the prompts to merge
(☑), then **Merge selected**. They are joined in list order, separated by spaces, into one
prompt at the position of the first. Recordings of later prompts move along and stay
assigned. Recordings of the merged prompts no longer match a list entry – after a confirmation
they are unassigned (`promptIndex: null`, `listPrompt` keeps the entry they were recorded for)
but stay saved in the session.

### Correcting saved samples

Go to a recorded prompt (or click **Edit** next to a sample in *Saved samples*) and

- correct the label with **✎** in the top bar (`Enter` confirms, `Esc` discards),
- **Undo** removes strokes from the end,
- **Clear**, then write the sample again (re-recording, new timing).

The frame turns orange; **Save & Next** (or moving to another prompt) saves the correction,
**Revert** (or `Esc`) restores the saved version. The corrected
sample keeps its id and prompt position, replaces the old version in the session file and gets
an `editedAt` timestamp. Adding strokes to an old recording is not possible (they would have no
valid timing) – clear and re-record instead.

### Loading a session

- **Load from folder…** – pick the output folder; if it contains several sessions, choose one.
  All samples, the prompt list and the progress are restored and the folder becomes the output
  folder again, so recording simply continues.
- **Load from file…** – load a session `.zip` (then choose an output folder to keep saving).

Sessions saved by versions before 0.9 (`…_session.json` plus one JSON file per sample) can still
be loaded from their folder; they are written as `.zip` on the next change (the old files stay).

### Keyboard shortcuts

| Key | Action |
|---|---|
| `Enter` / `N` | Save & next |
| `Z` / `Ctrl+Z` | Undo last stroke |
| `K` | Undo & keep |
| `C` / `Delete` | Clear |
| `R` | Replay |
| `→` / `S`, `←` / `B` | Save, then next / previous prompt |
| `H` | Show/hide settings |
| `Esc` | Revert changes to a saved sample |

Only pen input is accepted by default (palm and mouse are ignored); for testing without a
tablet enable *Accept mouse / touch*. The eraser end is ignored.

## Data format

All files go to the output folder (if one is chosen), otherwise they are downloaded:

| File | Content |
|---|---|
| `<session>.zip` | **the session**: one ZIP-compressed `<session>.json` with all samples (rewritten after every change) |
| `<session>_prompts.txt` | the prompt list, one prompt per line (UTF‑8), not compressed; linked as `promptsFile` |
| `<session>.csv` | *Export CSV*: all samples as a long table |
| `<sample>.png` | *Export PNG*: current writing (or last saved sample) with the current rendering |

The session name is the local start time, `S<yyyymmdd>-<hhmmss>`. All timestamps are local time
with UTC offset (e.g. `2026-09-30T11:45:10.647+02:00`); the session also stores its `timeZone`.

`<session>.json` (indented, one pen sample per line):

```jsonc
{
  "format": "shorthand-recorder", "version": 3, "savedAt": "…",
  "session": { "id": "S20260930-114510", "created": "…", "timeZone": "Europe/Berlin",
               "writerId": "W07", "system": "Gabelsberger", "notes": "",
               "tags": ["left-handed", "glasses"], "nextSeq": 3 },
  "environment": { "userAgent": "…", "screen": { … }, "displayWidthMm": 344.2 },
  "progress": { "promptIndex": 2, "repeatCount": 0 },
  "promptsFile": "S20260930-114510_prompts.txt",
  "prompts": ["Haus", "und"],        // also inline, so the .zip alone is complete
  "units": { … }, "columns": [ … ], "phases": { … },
  "samples": [ … ]                   // see below
}
```

Each sample keeps what can vary between samples:

```jsonc
{
  "id": "S20260928-141500_0001",   // unique across sessions
  "seq": 1,
  "sessionId": "S20260928-141500",
  "writerId": "W01",
  "prompt": "Haus",
  "listPrompt": "Hause",     // list entry, if the label was edited or the entry was merged away
  "promptIndex": 0,          // null without prompt list
  "repetition": 1,
  "editedAt": "…",           // only present if the sample was corrected
  "recordedAt": "2026-09-28T14:15:03.120+02:00",
  "canvas": { "widthPx": 1900, "heightPx": 1250, "pxPerMm": 7.4375, "devicePixelRatio": 1 },
  "guides": { "baselinesMm": [24, 59, 94], "helperLevels": [2, 1, -1], "levelMm": 6 },
  "render": { "nib": "pointed", "widthMm": 0.8, … },   // what the writer saw while writing
  "stats": { "nPoints": 812, "nStrokes": 4, "nUndone": 2, "nUndoGroups": 1, "nHover": 95, "durationMs": 3120, "medianDtMs": 5, "rateHz": 200 },
  "undone": [                                   // only present if "Undo & keep" was used
    { "stroke": 3, "at": 1834.2, "group": 0 },
    { "stroke": 2, "at": 1901.7, "group": 0 }
  ],
  "columns": ["t","x","y","pressure","tiltX","tiltY","twist","buttons","phase","stroke"],
  "points": [
    [0,412.5,170.25,0.3121,12,-8,0,1,0,0],
    …
  ]
}
```

Guide lines are given in mm from the top of the writing field: a helper line of level `l` lies
`l × levelMm` above its baseline (negative = below). In px: `mm × canvas.pxPerMm`.

| Column | Meaning |
|---|---|
| `t` | ms since the first pen-down of the sample (browser event timestamp) |
| `x`, `y` | CSS px, origin top-left of the writing field, y downwards; mm = px / `pxPerMm` |
| `pressure` | 0…1 (normalised by the browser) |
| `tiltX`, `tiltY` | degrees, −90…90 |
| `twist` | degrees (0 for pens without rotation sensor) |
| `buttons` | pointer button bitmask (1 = tip, 2 = barrel button) |
| `phase` | 0 = down, 1 = move, 2 = up, 3 = hover |
| `stroke` | stroke index (0, 1, …); −1 for hover points |

Points are chronological. Hover is recorded between strokes (after the first pen-down).

**Undone strokes:** strokes removed with *Undo & keep* stay in `points` with their stroke index,
but are **not part of the written sample**. They are listed in the sample's `undone` array:
`stroke` = stroke index, `at` = time of the undo in ms on the same time base as `t`,
`group` = correction event: strokes undone one after another **without writing in between**
share a group (numbered 0, 1, … per sample); writing a stroke starts a new group for the next
undo. The correction of a group are the visible strokes written after its last `at`. To get the
final writing, drop all points whose `stroke` is listed in `undone`. Strokes removed with plain
*Undo* are not stored at all. (Samples from v0.12 have no `group`; treat each entry as its own
group.)

`stats` is derived from `points` and only there for convenience; `nStrokes` counts the visible
strokes, `nUndone` the undone (kept) ones, `nUndoGroups` the correction events.
The CSV export is a long table (one row per pen sample) with `sample_id`, `writer_id`,
`prompt` and the same values plus `x_mm`, `y_mm`, `undone` (1 = point belongs to an undone
stroke) and `undo_group` (its correction group, empty otherwise).

Check `stats.rateHz` (also shown in the status bar): it should be close to the tablet's report
rate. A much lower value means samples are lost somewhere.

## Rendering

- **Pointed pen** – width follows pressure: `width = max · (min + (1−min) · pressure^γ)`.
- **Broad nib** – a nib of fixed angle is swept along the path, width depends on direction
  (optionally scaled by pressure).
- **Monoline** – constant width.
- **Smoothing** – moving average over n points (display only).

PNG export uses the current settings (optionally cropped, with lines, 1–4× resolution).

## Deployment (Firebase Hosting)

The app is static; hosting only serves the code – recordings never leave the user's PC.

```bash
firebase deploy --only hosting --project <project-id>
```

Release routine: bump `APP_VERSION`, commit, tag (`git tag -a v0.4.0 -m "…"`), deploy.
To roll back, check out the previous tag and deploy again (or use *Hosting → Release history*
in the Firebase console).

`firebase.json` sets `Cache-Control: no-cache`, so a reload always picks up the latest version.
Bump `APP_VERSION` in `js/app.js` for every deployed change (it is stored in each sample).
Note: the browser autosave belongs to the site address – data autosaved under `file://` or
another URL is not visible on the hosted version (files in the output folder are unaffected).

## Impressum and privacy

The status bar links to the imprint (<https://lme.tf.fau.de/imprint>) and the privacy policy
(<https://lme.tf.fau.de/privacy>) of the Pattern Recognition Lab, FAU, opened in a new tab.
Note: the lab's privacy policy describes FAU's web servers; this app is hosted on Firebase
(Google), which is not covered there.

## Files

- `index.html`, `css/style.css`
- `js/app.js` – UI, recording, saving/export
- `js/render.js` – stroke rendering
- `js/storage.js` – IndexedDB autosave
