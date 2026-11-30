# Usage

← [Back to the README](../README.md) · [Data format](data-format.md)

## Contents

- [Tablet setup](#tablet-setup)
- [Calibration](#calibration)
- [Recording a session](#recording-a-session)
- [Moving through the prompts](#moving-through-the-prompts)
- [Undo, Undo & keep, Clear](#undo-undo--keep-clear)
- [Correcting saved samples](#correcting-saved-samples)
- [Editing and merging prompts](#editing-and-merging-prompts)
- [Saving, exporting and loading](#saving-exporting-and-loading)
- [Statistics](#statistics)
- [Rendering](#rendering)
- [Keyboard shortcuts](#keyboard-shortcuts)

## Tablet setup

Use **Chrome, Chromium or Edge** (writing to an output folder only works there). Put the
browser window on the pen display and press `F11` for full screen.

**Windows**

- Wacom Center → pen settings: keep **Windows Ink enabled** – browsers receive the pen
  (including pressure) through it.
- Keep the **pressure curve at its default** for all sessions. Otherwise pressure, and thus the
  shading of the strokes, is not comparable across the dataset.
- Map the pen to the pen display.
- Optional: turn off press-and-hold for right-click (`Win+R` →
  `control.exe /name Microsoft.PenAndTouch`, German: "Stift- und Fingereingabe" → Stiftoptionen
  → "Gedrückt halten" → Einstellungen). The recorder already suppresses the context menu, so
  this is only needed if holding the pen still disturbs writing.

**Linux**

- Check that the tablet is recognised: `libwacom-list-local-devices`; `sudo libinput
  debug-events` should show tablet-tool events with pressure.

**ExpressKeys** can be mapped to the [keyboard shortcuts](#keyboard-shortcuts), e.g. `N` =
save & next, `K` = undo & keep.

Only pen input is accepted by default (palm and mouse are ignored); for testing without a
tablet enable *Accept mouse / touch* under *Writing field*. The eraser end is ignored.

## Calibration

Under *Calibration*, enable the 100 mm ruler (bottom left of the writing field), measure it on
the display with a physical ruler, enter the measured length and press *Apply*. The app corrects
the assumed display width (`width × measured / 100`), after which the ruler is exactly 100 mm
long – measure again to check. *Reset* returns to the default of 344.2 mm (active width of the
Wacom Cintiq 16).

The display width converts pixels to millimetres and sets the physical size of the guide lines.
Recalibrate when the display resolution, the OS scaling or the browser zoom changes.

## Recording a session

1. **Session:** enter a writer ID – a pseudonym such as `W01`, not a name. If it is missing, the
   app asks for it at the first pen stroke; nothing is recorded without it. A new session takes
   over the last used writer ID (also after a browser restart) – change it when someone else
   writes. The shorthand system is preset to Gabelsberger. **Notes** and **tags** (e.g.
   `left-handed`, `glasses`) describe the session: type a tag and press `Enter` to add or create
   it, × removes it. All tags used so far are offered as suggestions (dashed) in later sessions.
2. **Prompts:** type one prompt per line, paste a list, or load a `.txt` file (UTF‑8, one prompt
   per line). *Repetitions per prompt* lets each prompt be written several times.
3. **Output folder:** choose a folder – the session file is then rewritten there after every
   change (see [Saving](#saving-exporting-and-loading)).
4. Hide the settings panel (⚙ or `H`) while participants write.
5. Write the prompt shown in the top bar, then **Save & Next**. **Replay** shows the writing with
   its original timing; pen-up movement is shown as an orange ring.

## Moving through the prompts

**◀ / ▶** next to the counter (or `←` / `→`) move through the prompt list; clicking a prompt in
the list on the right jumps there. Moving **saves first**: new writing becomes a sample, changes
to a recorded prompt are saved (a cleared recording that was not rewritten keeps its previous
version).

The current prompt is highlighted in the list, recorded prompts are marked ✓ (with several
repetitions: `✓ 1/3`). A recorded prompt shows its recording (green frame, the counter says
`recorded #n`); **Next ▶** then simply moves on. A prompt with missing repetitions shows an
empty field for the next repetition.

## Undo, Undo & keep, Clear

| Button | Key | Effect |
|---|---|---|
| **Undo** | `Z` | Removes the last visible stroke from the data. |
| **Undo & keep** | `K` | Hides the last visible stroke but **keeps it in the data**, marked as undone together with the time of the undo. Strokes undone one after another without writing in between form one *correction group*. Only while writing (not on a saved recording). |
| **Clear** | `C` | Removes everything written for the current sample. |

Strokes undone with *Undo & keep* reappear and disappear again at the right moment during
**Replay**. How they are stored is described in the
[data format](data-format.md#undone-strokes). For collecting writing errors, use *Undo & keep*
consistently – plain *Undo* does not store anything.

## Correcting saved samples

Go to a recorded prompt (or click **Edit** next to a sample in *Saved samples*) and

- correct the label with **✎** in the top bar (`Enter` confirms, `Esc` discards),
- remove strokes from the end with **Undo**,
- or press **Clear** and write the sample again (re-recording with new timing).

The frame turns orange; **Save & Next** (or moving to another prompt) saves the correction,
**Revert** (`Esc`) restores the saved version. A corrected sample keeps its id and prompt
position and gets an `editedAt` timestamp. Adding strokes to an old recording is not possible,
because they would have no valid timing – clear and re-record instead.

## Editing and merging prompts

- **✎** in the top bar: without a list or at the end of the list, the typed text is **added** as
  a new prompt; on a prompt without recordings it **renames** that prompt; on a recorded prompt
  it corrects the label of that recording (the list stays unchanged).
- **Edit list** switches the list to an editable text box.
- **Merge…** switches to selection mode: click the prompts to merge (☑), then **Merge
  selected**. They are joined in list order, separated by spaces, into one prompt at the
  position of the first. Recordings of later prompts move along; recordings of the merged
  prompts are – after a confirmation – no longer assigned to a list entry but stay saved.
- **Export .txt** saves the prompt list. A new session starts with an empty list; load the list
  again with **Load .txt…**.

## Saving, exporting and loading

- With an **output folder**, the session file `<session>.zip` (and the prompt list
  `<session>_prompts.txt`) is rewritten there after every change.
- Additionally, the session is **autosaved in the browser** (IndexedDB) and restored after a
  reload. This autosave belongs to the site address and is no replacement for a file.
- As long as recordings are not saved in a file, the status bar shows **⚠ NOT SAVED TO A
  FILE**, the browser warns when the page is closed, and at the end of the prompt list a dialog
  asks to choose a folder or download the session.
- **Export session / CSV / PNG** write into the output folder (without a folder they are
  downloaded).
- **Load from folder…** restores a session from its output folder (if it contains several,
  choose one); recording continues there. **Load from file…** loads a session `.zip`. Sessions
  saved by versions before 0.9 (one JSON file per sample) can still be loaded from their folder.
- **New session…** starts over; it warns if the current session is not saved in a file yet.

## Statistics

The *Statistics* section shows, for **this session** and for **all sessions recorded in this
browser**: prompts recorded, samples (incl. repetitions), words, characters (without spaces),
visible strokes, corrections (*Undo & keep* groups) and writing time. Words and characters are
counted from the labels of the saved samples.

## Rendering

The rendering settings only affect the display and the PNG export – the recorded data stays raw.

- **Pointed pen** – width follows pressure: `width = max · (min + (1 − min) · pressure^γ)`.
- **Broad nib** – a nib at a fixed angle is swept along the path; width depends on the writing
  direction (optionally scaled by pressure).
- **Monoline** – constant width.
- **Smoothing** – moving average over *n* points (display only).

The PNG export uses the current settings (optionally cropped, with guide lines, 1–4×
resolution).

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Enter` / `N` | Save & next |
| `Z` / `Ctrl+Z` | Undo last stroke |
| `K` | Undo & keep |
| `C` / `Delete` | Clear |
| `R` | Replay |
| `→` / `S`, `←` / `B` | Save, then next / previous prompt |
| `H` | Show / hide settings |
| `Esc` | Revert changes to a saved sample |
