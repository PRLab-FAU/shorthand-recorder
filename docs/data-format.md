# Data format

← [Back to the README](../README.md) · [Usage](usage.md)

## Files

All files are written to the output folder (if one is chosen), otherwise they are downloaded.

| File | Content |
|---|---|
| `<session>.zip` | **The session:** one ZIP-compressed `<session>.json` with all samples, rewritten after every change. |
| `<session>_prompts.txt` | The prompt list, one prompt per line (UTF‑8, not compressed); linked as `promptsFile`. |
| `<session>.csv` | *Export CSV*: all samples as a long table (one row per pen sample). |
| `<sample>.png` | *Export PNG*: the current writing (or the last saved sample) with the current rendering. |

The session name is the local start time, `S<yyyymmdd>-<hhmmss>`. All timestamps are local
time with UTC offset (e.g. `2026-09-30T11:45:10.647+02:00`); the session also stores its
`timeZone`.

## Session file

`<session>.json` is indented, with one pen sample per line. Everything that is the same for the
whole session is stored once:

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

## Samples

Each sample keeps what can vary between samples:

```jsonc
{
  "id": "S20260928-141500_0001",   // unique across sessions
  "seq": 1,
  "sessionId": "S20260928-141500",
  "writerId": "W01",
  "prompt": "Haus",                // what was written (label)
  "listPrompt": "Hause",           // list entry, if the label was edited or the entry was merged away
  "promptIndex": 0,                // position in the prompt list; null without a list
  "repetition": 1,
  "recordedAt": "2026-09-28T14:15:03.120+02:00",
  "editedAt": "…",                 // only present if the sample was corrected
  "appVersion": "0.14.2",
  "canvas": { "widthPx": 1900, "heightPx": 1250, "pxPerMm": 7.4375, "devicePixelRatio": 1 },
  "guides": { "baselinesMm": [24, 59, 94], "helperLevels": [2, 1, -1], "levelMm": 6 },
  "render": { "nib": "pointed", "widthMm": 0.8, … },   // what the writer saw while writing
  "stats": { "nPoints": 812, "nStrokes": 4, "nUndone": 2, "nUndoGroups": 1, "nHover": 95,
             "durationMs": 3120, "medianDtMs": 5, "rateHz": 200 },
  "undone": [                      // only present if "Undo & keep" was used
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

## Pen samples (`points`)

| Column | Meaning |
|---|---|
| `t` | ms since the first pen-down of the sample (browser event timestamp) |
| `x`, `y` | CSS px, origin top-left of the writing field, y downwards; mm = px / `canvas.pxPerMm` |
| `pressure` | 0…1 (normalised by the browser) |
| `tiltX`, `tiltY` | degrees, −90…90 |
| `twist` | degrees (0 for pens without rotation sensor) |
| `buttons` | pointer button bitmask (1 = tip, 2 = barrel button) |
| `phase` | 0 = down, 1 = move, 2 = up, 3 = hover |
| `stroke` | stroke index (0, 1, …); −1 for hover points |

Points are chronological. Hover (pen in the air) is recorded between strokes, after the first
pen-down. Intermediate samples delivered by the browser (coalesced pointer events) are included.

## Guide lines

Guide lines are given in mm from the top of the writing field: a helper line of level `l` lies
`l × levelMm` above its baseline (negative = below). In px: `mm × canvas.pxPerMm`.

## Undone strokes

Strokes removed with *Undo & keep* stay in `points` with their stroke index, but are **not part
of the written sample**. They are listed in the sample's `undone` array:

- `stroke` – stroke index,
- `at` – time of the undo in ms, on the same time base as `t`,
- `group` – correction event: strokes undone one after another **without writing in between**
  share a group (numbered 0, 1, … per sample); writing a stroke starts a new group for the next
  undo.

The correction of a group are the visible strokes written after its last `at`. To get the final
writing, drop all points whose `stroke` is listed in `undone`. Strokes removed with plain *Undo*
are not stored at all. (Samples from v0.12 have no `group`; treat each entry as its own group.)

## Statistics and CSV

`stats` is derived from `points` and only there for convenience: `nStrokes` counts the visible
strokes, `nUndone` the undone (kept) ones, `nUndoGroups` the correction events. Check `rateHz`
(also shown in the status bar): it should be close to the tablet's report rate – a much lower
value means samples are lost somewhere.

The CSV export is a long table with `sample_id`, `writer_id`, `prompt` and the point values,
plus `x_mm`, `y_mm`, `undone` (1 = point belongs to an undone stroke) and `undo_group` (its
correction group, empty otherwise).
