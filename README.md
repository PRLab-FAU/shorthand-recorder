# Shorthand Recorder

A browser app for recording **online handwriting of shorthand** (Gabelsberger) on a pen display.
For every pen sample it stores position, time, pressure, tilt and hover, together with the
prompt that was written – ready for training and evaluating handwriting recognition and
generation models.

**Live app:** <https://shorthand-recorder-fau.web.app> (Chrome or Edge recommended)

The app runs entirely in the browser. Recordings are saved on the recording computer only –
nothing is uploaded.

## Features

- **Full pen data** – x/y, time, pressure, tilt, twist and pen-up (hover) movement, including
  all intermediate samples delivered by the browser.
- **Prompt lists** – load a `.txt` list or add prompts on the fly, with repetitions, navigation,
  merging of prompts and a progress overview.
- **Physical units** – guide lines in millimetres and a ruler-based calibration of the display.
- **Corrections** – *Undo*, *Clear*, and *Undo & keep*, which hides a stroke but keeps it in the
  data, marked and grouped as a correction event – useful for studying and generating
  realistic writing errors.
- **Review and fix** – replay with original timing, revisit recorded prompts, correct labels or
  re-record samples.
- **Safe saving** – one compressed session file per session, rewritten in an output folder after
  every change, plus browser autosave, unsaved-data warnings and reminders.
- **Adjustable rendering** – pointed pen, broad nib or monoline, for display and PNG export; the
  raw data is never altered.
- **Session metadata** – pseudonymous writer IDs, notes, tags and statistics (prompts, words,
  characters, strokes, writing time).

## Quick start

1. Open the [live app](https://shorthand-recorder-fau.web.app) in **Chrome or Edge** on the
   computer with the pen display (developed for a Wacom Cintiq 16), move the window to the
   display and press `F11`.
2. Calibrate once: *Calibration* → show the 100 mm ruler, measure it, enter the value, *Apply*.
3. Enter a writer ID, load a prompt list and choose an output folder.
4. Write, then *Save & Next*.

Details: **[Usage guide](docs/usage.md)** – tablet setup, calibration, recording, corrections,
saving and keyboard shortcuts.

### Running it locally

No build step and no dependencies – it is plain HTML, CSS and JavaScript:

```bash
git clone https://github.com/PRLab-FAU/shorthand-recorder.git
cd shorthand-recorder
python3 -m http.server 8765 --directory .
```

Then open <http://127.0.0.1:8765>.

## Data

Each session is saved as `<session>.zip` containing one JSON file with all samples; the prompt
list is saved next to it as `<session>_prompts.txt`. A CSV export (one row per pen sample) is
available as well.

```jsonc
{
  "prompt": "Haus",
  "writerId": "W01",
  "recordedAt": "2026-09-28T14:15:03.120+02:00",
  "columns": ["t","x","y","pressure","tiltX","tiltY","twist","buttons","phase","stroke"],
  "points": [[0, 412.5, 170.25, 0.3121, 12, -8, 0, 1, 0, 0], …],
  "undone": [{ "stroke": 3, "at": 1834.2, "group": 0 }]
}
```

The complete description is in **[docs/data-format.md](docs/data-format.md)**.

### Privacy

Use pseudonymous writer IDs, not names. Recordings stay on the recording computer (output
folder and browser storage); the hosting only serves the application code.

## Development

```
index.html          page structure
css/style.css       styles
js/app.js           UI, recording, saving and export (contains APP_VERSION)
js/render.js        stroke rendering (pointed pen, broad nib, monoline)
js/storage.js       IndexedDB autosave
js/zip.js           minimal ZIP writer/reader (browser Compression Streams)
docs/               documentation (not deployed)
```

The app has no external dependencies and is served with a strict Content Security Policy
(`firebase.json`). It is hosted on Firebase Hosting:

```bash
firebase deploy --only hosting
```

Release routine: bump `APP_VERSION` in `js/app.js` (it is stored in every sample), commit, tag
(`git tag -a vX.Y.Z -m "…"`), deploy. To roll back, check out the previous tag and deploy
again. The browser autosave belongs to the site address: data autosaved under another URL
(e.g. a local copy) is not visible on the hosted version.

## Funding

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/schmidt-sciences-logo-on-white.png">
  <img src="docs/assets/schmidt-sciences-logo.svg" alt="Schmidt Sciences" width="220">
</picture>

This software is developed for the project **"Decoding the Lost Art of Shorthand"**, funded by
[Schmidt Sciences](https://www.schmidtsciences.org/) through its **Humanities and AI Virtual
Institute (HAVI)** program. It is developed at the
[Pattern Recognition Lab](https://lme.tf.fau.de/), Friedrich-Alexander-Universität
Erlangen-Nürnberg (FAU).

## License

The source code is released under the [MIT License](LICENSE).

The Schmidt Sciences logo is a trademark of Schmidt Sciences. It is included only to
acknowledge the funding and is not covered by the MIT License.

## Legal notice

[Impressum](https://lme.tf.fau.de/imprint) · [Privacy](https://lme.tf.fau.de/privacy) –
Pattern Recognition Lab, FAU Erlangen-Nürnberg
