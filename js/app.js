'use strict';
(() => {
  const { PHASE, COLS, C } = Render;
  // Bump on every deployed change; stored in each sample.
  const APP_VERSION = '0.14.2';
  const $ = (id) => document.getElementById(id);
  const round = (v, d) => { const f = 10 ** d; return Math.round(v * f) / f; };
  const pad = (n) => String(n).padStart(4, '0');

  const DEFAULTS = {
    // writing field (mm)
    rows: 3, rowSpacingMm: 35, levelMm: 6, helpersAbove: 2, helpersBelow: 1, marginTopMm: 12,
    showGuides: true, recordHover: true, allowMouse: false, repeats: 1,
    // calibration: physical width of the display the window is on (Cintiq 16: ~344 mm)
    displayWidthMm: 344.2, showRuler: false,
    // rendering
    nib: 'pointed', widthMm: 0.8, minRatio: 0.15, gamma: 1, nibAngle: 40, broadPressure: true,
    smoothing: 0, color: '#141821',
    // replay / export
    replaySpeed: 1, pngScale: 2, pngCrop: true, pngGuides: false,
  };
  const RENDER_KEYS = ['nib', 'widthMm', 'minRatio', 'gamma', 'nibAngle', 'broadPressure', 'smoothing', 'color'];

  // ---------------------------------------------------------------- settings
  let settings = loadSettings();

  function loadSettings() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('sr.settings') || '{}') }; }
    catch { return { ...DEFAULTS }; }
  }
  function saveSettings() {
    try { localStorage.setItem('sr.settings', JSON.stringify(settings)); } catch { /* ignore */ }
  }

  const fmt = (v) => (typeof v === 'number' ? String(round(v, 2)) : String(v));

  function syncInputs() {
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const v = settings[el.dataset.setting];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    });
    syncOutputs();
  }
  function syncOutputs() {
    document.querySelectorAll('output[data-for]').forEach((o) => { o.textContent = fmt(settings[o.dataset.for]); });
    $('panel').dataset.nib = settings.nib;
    const k = pxPerMm();
    $('calib-info').textContent =
      `${round(k, 3)} CSS px/mm · screen ${screen.width}×${screen.height} CSS px · devicePixelRatio ${dpr}`;
  }

  function bindSettings() {
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const evt = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        const key = el.dataset.setting;
        let v = el.type === 'checkbox' ? el.checked : el.value;
        if (typeof DEFAULTS[key] === 'number') {
          v = parseFloat(v);
          if (!Number.isFinite(v)) return;
        }
        settings[key] = v;
        saveSettings();
        syncOutputs();
        drawGuides();
        redraw();
        refreshUI();
      });
    });
  }

  // ---------------------------------------------------------------- canvas & geometry
  const stage = $('stage'), guides = $('guides'), ink = $('ink');
  const gctx = guides.getContext('2d'), ictx = ink.getContext('2d');
  let dpr = window.devicePixelRatio || 1, stageW = 0, stageH = 0, inkRect = null;

  // CSS px per mm on the display the window is on.
  function pxPerMm() { return screen.width / settings.displayWidthMm; }

  // Guide lines in mm from the top of the writing field (px = mm × pxPerMm).
  // Helper line of level l lies l × levelMm above its baseline (negative: below).
  function geometry() {
    const k = pxPerMm(), s = settings, baselinesMm = [], helperLevels = [];
    for (let i = s.helpersAbove; i >= 1; i--) helperLevels.push(i);
    for (let i = 1; i <= s.helpersBelow; i++) helperLevels.push(-i);
    for (let r = 0; r < s.rows; r++) {
      const base = s.marginTopMm + s.helpersAbove * s.levelMm + r * s.rowSpacingMm;
      if ((base + s.helpersBelow * s.levelMm) * k > stageH) break;
      baselinesMm.push(round(base, 3));
    }
    return { baselinesMm, levelMm: s.levelMm, helperLevels };
  }

  function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }

  function paintGuides(ctx, g, w, k) {
    ctx.save();
    for (const base of g.baselinesMm) {
      ctx.setLineDash([6, 6]); ctx.strokeStyle = '#c3cddb'; ctx.lineWidth = 1;
      for (const l of g.helperLevels) { const y = (base - l * g.levelMm) * k; line(ctx, 0, y, w, y); }
      ctx.setLineDash([]); ctx.strokeStyle = '#8193ad'; ctx.lineWidth = 1.5;
      line(ctx, 0, base * k, w, base * k);
    }
    ctx.restore();
  }

  function paintRuler(ctx, k, h) {
    const x0 = 20, y = h - 34;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = '#d0402f'; ctx.lineWidth = 1;
    line(ctx, x0, y, x0 + 100 * k, y);
    for (let mm = 0; mm <= 100; mm += 5) {
      const t = mm % 50 === 0 ? 14 : mm % 10 === 0 ? 9 : 5;
      line(ctx, x0 + mm * k, y - t, x0 + mm * k, y);
    }
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('100 mm', x0, y + 16);
    ctx.restore();
  }

  function drawGuides() {
    gctx.clearRect(0, 0, stageW, stageH);
    if (settings.showGuides) paintGuides(gctx, geometry(), stageW, pxPerMm());
    if (settings.showRuler) paintRuler(gctx, pxPerMm(), stageH);
  }

  function redraw() {
    ictx.clearRect(0, 0, stageW, stageH);
    Render.drawAll(ictx, cur.points, settings, pxPerMm(), Infinity, cur.undone);
  }

  function resize() {
    dpr = window.devicePixelRatio || 1;
    stageW = stage.clientWidth;
    stageH = stage.clientHeight;
    for (const c of [guides, ink]) {
      c.width = Math.round(stageW * dpr);
      c.height = Math.round(stageH * dpr);
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    inkRect = ink.getBoundingClientRect();
    syncOutputs();
    drawGuides();
    redraw();
  }

  // ---------------------------------------------------------------- state
  const state = {
    session: null,
    prompts: [],
    promptIndex: 0,
    repeatCount: 0,
    samples: [],
    dirHandle: null,
    diskDirty: false, // saved samples/changes that are not yet in a file on disk
  };
  let storeOk = true;

  // undone: strokes removed with "Undo & keep" – [{ stroke, at, group }], see undoKeep();
  // keepOpen: the last action was "Undo & keep" (no stroke written since) – same group.
  const newCurrent = () => ({ points: [], strokes: 0, t0: null, startEpoch: null, undone: [], keepOpen: false });

  // Number of correction groups (entries without a group, from older versions, count singly).
  const undoGroups = (undone) => new Set(undone.map((u, i) => u.group ?? `single${i}`)).size;

  // Strokes that are part of the visible writing (not removed with "Undo & keep").
  function visibleStrokes(c = cur) {
    const hidden = new Set(c.undone.map((u) => u.stroke));
    const ids = [];
    for (let i = 0; i < c.strokes; i++) if (!hidden.has(i)) ids.push(i);
    return ids;
  }
  const hasWriting = () => visibleStrokes().length > 0;
  let cur = newCurrent();
  let active = null;       // pen currently down: { id, stroke, last }
  let replayId = null;     // requestAnimationFrame id while replaying
  let replayShown = false; // canvas shows a replay instead of the current sample
  // Correcting a saved sample: { sample, savedPrompt, reRecord, dirty }
  let editing = null;

  const p2 = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');

  // ISO 8601 in local time with UTC offset, e.g. 2026-09-30T11:13:16.123+02:00
  function localIso(d = new Date()) {
    const off = -d.getTimezoneOffset();
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:` +
      `${p2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}${off >= 0 ? '+' : '-'}${p2(off / 60)}:${p2(off % 60)}`;
  }

  // Last used writer ID, kept in the browser so a new session can take it over.
  function lastWriterId() {
    try { return localStorage.getItem('sr.lastWriterId') || ''; } catch { return ''; }
  }
  function rememberWriterId(id) {
    try { if (id.trim()) localStorage.setItem('sr.lastWriterId', id.trim()); } catch { /* ignore */ }
  }

  function newSessionObj(system, writerId = '') {
    const d = new Date();
    const id = `S${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    return {
      id, created: localIso(d), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      writerId, system: system || 'Gabelsberger', notes: '', tags: [], nextSeq: 1,
    };
  }

  async function persistState() {
    if (!storeOk) return;
    try {
      await Store.setKV('state', {
        session: state.session,
        promptsText: $('prompt-list').value,
        promptIndex: state.promptIndex,
        repeatCount: state.repeatCount,
        promptValue: $('prompt').value,
        diskDirty: state.diskDirty,
      });
    } catch (err) { autosaveFailed(err); }
  }

  function autosaveFailed(err) {
    storeOk = false;
    console.error(err);
    toast('Autosave in the browser failed – export or use an output folder!', 5000);
    updateStatus();
  }

  // ---------------------------------------------------------------- pen input
  let lastHint = 0;
  function hint(msg) {
    if (performance.now() - lastHint > 4000) { toast(msg, 3000); lastHint = performance.now(); }
  }

  function accept(e) {
    if (e.pointerType === 'pen' || settings.allowMouse) return true;
    hint(`${e.pointerType} input ignored – enable “Accept mouse / touch” under Writing field for testing.`);
    return false;
  }
  const isEraser = (e) => (e.buttons & 32) !== 0 || e.button === 5;

  function record(e, phase, stroke) {
    if (cur.t0 === null) { cur.t0 = e.timeStamp; cur.startEpoch = performance.timeOrigin + e.timeStamp; }
    cur.points.push([
      round(e.timeStamp - cur.t0, 3),
      round(e.clientX - inkRect.left, 3),
      round(e.clientY - inkRect.top, 3),
      round(e.pressure, 4),
      e.tiltX || 0,
      e.tiltY || 0,
      e.twist || 0,
      e.buttons,
      phase,
      stroke,
    ]);
  }

  function liveDraw() {
    const q = cur.points[cur.points.length - 1];
    const pt = { x: q[C.x], y: q[C.y], p: q[C.pressure] };
    if (active.last) {
      Render.setup(ictx, settings);
      Render.segment(ictx, active.last, pt, settings, pxPerMm());
    }
    active.last = pt;
  }

  const coalesced = (e) => {
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    return list.length ? list : [e];
  };

  ink.addEventListener('pointerdown', (e) => {
    if (active) return;
    if (!accept(e)) return;
    if (isEraser(e)) { hint('The eraser end is ignored – use Undo or Clear.'); return; }
    if (!state.session.writerId.trim()) { askWriterId(); return; }
    if (editing && !editing.reRecord && cur.strokes > 0) {
      // New strokes would have no valid timing relative to the old recording.
      hint('Editing a saved sample: Undo removes strokes, Clear lets you write it again.');
      return;
    }
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (replayId || replayShown) { stopReplay(); redraw(); }
    try { ink.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    inkRect = ink.getBoundingClientRect();
    active = { id: e.pointerId, stroke: cur.strokes++, last: null };
    cur.keepOpen = false; // writing ends a group of "Undo & keep"s
    markDirty();
    record(e, PHASE.DOWN, active.stroke);
    liveDraw();
    updateStatus();
  });

  ink.addEventListener('pointermove', (e) => {
    if (active && e.pointerId === active.id) {
      for (const ce of coalesced(e)) { record(ce, PHASE.MOVE, active.stroke); liveDraw(); }
    } else if (!active && e.pointerType === 'pen' && settings.recordHover && cur.strokes > 0 && !isEraser(e)) {
      // Pen in the air between strokes (only after the first stroke of a sample).
      for (const ce of coalesced(e)) record(ce, PHASE.HOVER, -1);
    }
  });

  function endStroke(e) {
    if (!active || e.pointerId !== active.id) return;
    record(e, PHASE.UP, active.stroke);
    active = null;
    redraw(); // full redraw applies smoothing and draws single-point strokes
    updateStatus();
  }
  ink.addEventListener('pointerup', endStroke);
  ink.addEventListener('pointercancel', endStroke);
  ink.addEventListener('lostpointercapture', endStroke);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------------------------------------------------------------- sample actions
  function stats(points, undone = []) {
    const dts = [], strokeIds = new Set();
    let nHover = 0;
    for (let i = 0; i < points.length; i++) {
      const q = points[i], p = points[i - 1];
      if (q[C.phase] === PHASE.HOVER) { nHover++; continue; }
      strokeIds.add(q[C.stroke]);
      if (q[C.phase] === PHASE.MOVE && p && p[C.stroke] === q[C.stroke]) {
        const dt = q[C.t] - p[C.t];
        if (dt > 0) dts.push(dt);
      }
    }
    dts.sort((a, b) => a - b);
    const med = dts.length ? dts[dts.length >> 1] : null;
    return {
      nPoints: points.length,
      nStrokes: [...strokeIds].filter((id) => !undone.some((u) => u.stroke === id)).length, // visible
      nUndone: undone.length,
      nUndoGroups: undoGroups(undone),
      nHover,
      durationMs: points.length ? points[points.length - 1][C.t] : 0,
      medianDtMs: med === null ? null : round(med, 3),
      rateHz: med ? round(1000 / med, 1) : null,
    };
  }

  function environment() {
    return {
      userAgent: navigator.userAgent,
      screen: { width: screen.width, height: screen.height },
      displayWidthMm: settings.displayWidthMm,
    };
  }

  // Everything that is the same for the whole session (system, environment, column
  // meaning) lives in the session file; a sample only keeps what can vary per sample.
  // The prompt list entry of a saved sample (null if it was typed freely).
  const listEntryOf = (s) => s.listPrompt ?? (s.promptIndex != null ? s.prompt : null);

  // `replaces`: saved sample that is re-recorded (keeps its id, prompt position, writer).
  function buildSample(replaces = null) {
    const seq = replaces ? replaces.seq : state.session.nextSeq++;
    const prompt = $('prompt').value.trim();
    const listPrompt = replaces ? listEntryOf(replaces)
      : state.prompts.length ? state.prompts[state.promptIndex] ?? null : null;
    state.session.environment = environment();
    return {
      id: `${state.session.id}_${pad(seq)}`,
      seq,
      sessionId: state.session.id,
      writerId: replaces ? replaces.writerId : state.session.writerId,
      prompt,
      // only when the label was edited and differs from the prompt list entry
      ...(listPrompt !== null && listPrompt !== prompt ? { listPrompt } : {}),
      promptIndex: replaces ? replaces.promptIndex : state.promptIndex < state.prompts.length ? state.promptIndex : null,
      repetition: replaces ? replaces.repetition : state.repeatCount + 1,
      recordedAt: localIso(new Date(cur.startEpoch)),
      ...(replaces ? { editedAt: localIso() } : {}),
      appVersion: APP_VERSION,
      canvas: { widthPx: stageW, heightPx: stageH, pxPerMm: round(pxPerMm(), 5), devicePixelRatio: dpr },
      guides: geometry(),
      render: Object.fromEntries(RENDER_KEYS.map((k) => [k, settings[k]])),
      stats: stats(cur.points, cur.undone),
      // strokes removed with "Undo & keep": still in points, but not part of the writing
      ...(cur.undone.length ? { undone: cur.undone } : {}),
      columns: COLS,
      points: cur.points,
    };
  }

  function clearCurrent() {
    if (active) return;
    cur = newCurrent();
    if (editing) { editing.reRecord = true; markDirty(); }
    redraw();
    updateStatus();
  }

  // Removes the last visible stroke from the data.
  function undo() {
    if (active) return;
    const vis = visibleStrokes();
    if (!vis.length) return;
    const last = vis[vis.length - 1];
    if (last === cur.strokes - 1) {
      // Points are chronological: cut everything from the first point of the last
      // stroke on (that stroke plus the hover after it).
      cur.points.length = cur.points.findIndex((q) => q[C.stroke] === last);
    } else {
      // Strokes kept with "Undo & keep" follow it: remove only this stroke, renumber the later ones.
      cur.points = cur.points.filter((q) => q[C.stroke] !== last);
      for (const q of cur.points) if (q[C.stroke] > last) q[C.stroke]--;
      cur.undone = cur.undone.map((u) => (u.stroke > last ? { ...u, stroke: u.stroke - 1 } : u));
    }
    cur.strokes--;
    if (cur.strokes === 0) cur = newCurrent();
    if (editing) { if (cur.strokes === 0) editing.reRecord = true; markDirty(); }
    redraw();
    updateStatus();
  }

  // Hides the last visible stroke but keeps it in the data, marked in `undone` with the time
  // of the undo (ms, same time base as t). Only while writing, so that time is meaningful.
  // Strokes undone one after another without writing in between form one correction group.
  function undoKeep() {
    if (active) return;
    if (cur.t0 === null) {
      hint('“Undo & keep” only works while writing – use Undo for a saved recording.');
      return;
    }
    const vis = visibleStrokes();
    if (!vis.length) return;
    const last = cur.undone[cur.undone.length - 1];
    const group = cur.keepOpen && last?.group != null ? last.group
      : cur.undone.reduce((m, u) => Math.max(m, u.group ?? -1), -1) + 1;
    cur.undone.push({ stroke: vis[vis.length - 1], at: round(performance.now() - cur.t0, 3), group });
    cur.keepOpen = true;
    if (editing) markDirty();
    redraw();
    updateStatus();
  }

  async function saveAndNext() {
    if (active) return;
    if (editing) {
      if (editing.dirty && !(await saveEdit())) return;
      if (editing.nav) goTo(state.promptIndex + 1, true);
      else endEdit();
      return;
    }
    if (!hasWriting()) { toast(state.prompts.length ? 'Nothing written yet – use ▶ to move on.' : 'Nothing written yet.'); return; }
    const stored = saveNew();
    advance();
    await stored;
  }

  // Saves the current writing as a new sample; returns a promise for the storage writes.
  function saveNew() {
    stopReplay();
    const sample = buildSample();
    state.samples.push(sample);
    toast(`Saved #${sample.seq}${sample.prompt ? ` – ${sample.prompt}` : ''}`);
    cur = newCurrent();
    return persistSample(sample);
  }

  async function persistSample(sample) {
    if (storeOk) { try { await Store.putSample(sample); } catch (err) { autosaveFailed(err); } }
    await markChanged();
  }

  // Saves whatever is on screen before moving elsewhere: new writing becomes a sample,
  // changes to a recorded sample are saved. Returns false if moving on is not possible.
  async function saveCurrent() {
    if (active) return false;
    closeLabelEditor(true);
    if (editing) {
      if (!editing.dirty) return true;
      if (!hasWriting()) {
        toast(`Nothing written – #${editing.sample.seq} keeps its previous recording`, 3000);
        return true;
      }
      return saveEdit();
    }
    if (hasWriting()) await saveNew();
    else if (cur.strokes > 0) toast('Only undone strokes – not saved', 2500);
    return true;
  }

  // Prompt navigation (◀/▶, arrow keys, prompt list): saves first, then jumps.
  let navBusy = false;
  async function navigate(i) {
    if (navBusy || active || !state.prompts.length) return;
    navBusy = true;
    try {
      if (await saveCurrent()) {
        goTo(i, true);
        if (state.promptIndex >= state.prompts.length) remindSave();
      }
    } finally {
      navBusy = false;
    }
  }

  const repeats = () => Math.max(1, Math.round(settings.repeats));

  function advance() {
    state.repeatCount++;
    if (state.repeatCount >= repeats()) {
      if (state.prompts.length) {
        goTo(state.promptIndex + 1, true);
        if (state.promptIndex >= state.prompts.length) remindSave();
        return;
      }
      state.repeatCount = 0;
      setPrompt('');
    }
    redraw(); refreshUI(); updateStatus(); persistState();
  }

  function discardOk() {
    if (editing) return !editing.dirty || confirm(`Discard the changes to sample #${editing.sample.seq}?`);
    return cur.strokes === 0 || confirm('Discard the current (unsaved) writing?');
  }

  // ---------------------------------------------------------------- prompt navigation
  // Position of a saved sample in the current prompt list (null if typed freely or
  // if the list was changed so that the entry no longer matches).
  function positionOf(s) {
    return s.promptIndex != null && listEntryOf(s) === state.prompts[s.promptIndex] ? s.promptIndex : null;
  }
  const samplesAt = (i) => state.samples.filter((s) => positionOf(s) === i);

  // Go to prompt i. A prompt with all its repetitions recorded shows its (latest)
  // recording; otherwise the field is empty for recording.
  function goTo(i, force = false) {
    const n = state.prompts.length;
    if (active || !n) return;
    if (!force && !discardOk()) return;
    stopReplay();
    editing = null;
    cur = newCurrent();
    state.promptIndex = Math.max(0, Math.min(i, n));
    const done = samplesAt(state.promptIndex);
    if (state.promptIndex < n && done.length >= repeats()) {
      openSample(done[done.length - 1], true);
    } else {
      state.repeatCount = done.length;
      setPrompt(state.prompts[state.promptIndex] ?? '');
      if (state.promptIndex >= n) toast('All prompts done ✓', 3000);
    }
    refreshUI(); redraw(); updateStatus(); persistState();
  }

  // ---------------------------------------------------------------- showing / correcting saved samples
  function openSample(sample, nav) {
    const savedPrompt = editing ? editing.savedPrompt : $('prompt').value;
    editing = { sample, nav, savedPrompt, reRecord: false, dirty: false };
    const points = sample.points.map((q) => q.slice());
    cur = {
      points, strokes: points.reduce((m, q) => Math.max(m, q[C.stroke] + 1), 0), t0: null, startEpoch: null,
      undone: (sample.undone || []).map((u) => ({ ...u })),
    };
    setPrompt(sample.prompt);
  }

  function markDirty() {
    if (editing && !editing.dirty) { editing.dirty = true; refreshUI(); }
  }

  // "Edit" in the sample list: jump to the sample's prompt, or open a freely typed sample.
  async function startEdit(sample) {
    if (navBusy || active || !(await saveCurrent())) return;
    sample = state.samples.find((x) => x.id === sample.id); // saving may have replaced it
    if (!sample) return;
    stopReplay();
    const pos = positionOf(sample);
    if (pos !== null) { editing = null; state.promptIndex = pos; }
    openSample(sample, pos !== null);
    refreshUI(); redraw(); updateStatus(); persistState();
  }

  function endEdit() {
    setPrompt(editing.savedPrompt);
    editing = null;
    cur = newCurrent();
    refreshUI(); redraw(); updateStatus(); persistState();
  }

  // Revert to the saved version (prompt navigation) or stop editing (free sample).
  function cancelEdit() {
    if (!editing || active || !discardOk()) return;
    if (editing.nav) { openSample(editing.sample, true); refreshUI(); redraw(); updateStatus(); }
    else endEdit();
  }

  async function saveEdit() {
    const old = editing.sample;
    if (!hasWriting()) { toast('Nothing written – write the sample again, or delete it with ✕ in the list.', 4000); return false; }
    stopReplay();
    let updated;
    if (editing.reRecord) {
      updated = buildSample(old);
    } else {
      // Label changes and removed strokes; the remaining data is kept as recorded.
      const prompt = $('prompt').value.trim();
      const listPrompt = listEntryOf(old);
      updated = { ...old, prompt, points: cur.points, stats: stats(cur.points, cur.undone), editedAt: localIso() };
      delete updated.listPrompt;
      delete updated.undone;
      if (cur.undone.length) updated.undone = cur.undone;
      if (listPrompt !== null && listPrompt !== prompt) updated.listPrompt = listPrompt;
    }
    state.samples = state.samples.map((s) => (s === old ? updated : s));
    Object.assign(editing, { sample: updated, dirty: false, reRecord: false });
    toast(`Updated #${updated.seq}${updated.prompt ? ` – ${updated.prompt}` : ''}`);
    if (storeOk) { try { await Store.putSample(updated); } catch (err) { autosaveFailed(err); } }
    await markChanged();
    return true;
  }

  // ---------------------------------------------------------------- replay
  function startReplay() {
    if (active) return;
    const src = cur.strokes ? { points: cur.points, undone: cur.undone } : state.samples[state.samples.length - 1];
    if (!src) { toast('Nothing to replay'); return; }
    if (!cur.strokes) toast(`Replaying saved sample #${src.seq}`);
    stopReplay();
    replayShown = !cur.strokes;
    const pts = src.points, T = pts[pts.length - 1][C.t], k = pxPerMm();
    const speed = settings.replaySpeed, start = performance.now();
    const frame = (now) => {
      const t = (now - start) * speed;
      ictx.clearRect(0, 0, stageW, stageH);
      Render.drawAll(ictx, pts, settings, k, t, src.undone);
      if (t < T) {
        // Current pen position; orange while the pen is in the air.
        let i = 0;
        while (i + 1 < pts.length && pts[i + 1][C.t] <= t) i++;
        const q = pts[i];
        ictx.save();
        ictx.strokeStyle = q[C.phase] === PHASE.HOVER || q[C.phase] === PHASE.UP ? '#e0892f' : '#2f5bd3';
        ictx.lineWidth = 1.5;
        ictx.beginPath(); ictx.arc(q[C.x], q[C.y], 7, 0, 2 * Math.PI); ictx.stroke();
        ictx.restore();
        replayId = requestAnimationFrame(frame);
      } else {
        replayId = null;
      }
    };
    replayId = requestAnimationFrame(frame);
  }

  function stopReplay() {
    if (replayId) cancelAnimationFrame(replayId);
    replayId = null;
    replayShown = false;
  }

  // ---------------------------------------------------------------- prompt display (top bar)
  // The top bar shows the current prompt read-only; ✎ opens a small editor for the label
  // (correcting a recorded sample, or typing a prompt without a list).
  function setPrompt(text) {
    const inp = $('prompt');
    inp.value = text;
    if (!inp.hidden) { inp.hidden = true; $('prompt-view').hidden = false; }
    renderPromptView();
  }

  function renderPromptView() {
    const t = $('prompt').value.trim(), v = $('prompt-view');
    const done = state.prompts.length && state.promptIndex >= state.prompts.length;
    v.textContent = t || (done ? 'All prompts done ✓' : 'No prompt – load a list, or press ✎ to type one');
    v.title = t;
    v.classList.toggle('empty', !t);
    v.classList.toggle('long', t.length > 40);
    v.classList.toggle('xlong', t.length > 90);
  }

  let labelBackup = '';
  function openLabelEditor() {
    const inp = $('prompt');
    if (active || !inp.hidden) return;
    labelBackup = inp.value;
    $('prompt-view').hidden = true;
    inp.hidden = false;
    inp.focus();
    inp.select();
  }

  function closeLabelEditor(commit) {
    const inp = $('prompt');
    if (inp.hidden) return;
    if (!commit) inp.value = labelBackup;
    inp.hidden = true;
    $('prompt-view').hidden = false;
    renderPromptView();
    if (commit && inp.value !== labelBackup) applyTypedPrompt(inp.value.trim());
  }

  // Text typed via ✎: corrects the label of a recording on screen, otherwise it edits the
  // prompt list – appended as a new prompt at the end (or without a list), or renaming the
  // current prompt if it has no recordings yet.
  function applyTypedPrompt(text) {
    const n = state.prompts.length, i = state.promptIndex;
    if (editing) { markDirty(); return; }
    if (!text) { setPrompt(labelBackup); return; }
    if (!n || i >= n) {
      state.prompts.push(text);
      state.promptIndex = state.prompts.length - 1;
      state.repeatCount = 0;
      toast(`Added prompt ${state.prompts.length}: ${text}`, 2500);
    } else if (!samplesAt(i).length) {
      state.prompts[i] = text;
      toast(`Prompt ${i + 1} changed to: ${text}`, 2500);
    } else {
      // Some repetitions are already recorded for the list entry: only the next recording
      // gets the typed label (saved as prompt, the list entry as listPrompt).
      persistState();
      return;
    }
    $('prompt-list').value = state.prompts.join('\n');
    setPrompt(text);
    markChanged(1000);
    refreshUI();
    persistState();
  }

  // ---------------------------------------------------------------- prompts
  const parsePrompts = (text) =>
    text.replace(/^﻿/, '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

  function updateCounter() {
    const n = state.prompts.length, i = state.promptIndex;
    let txt = n ? (i >= n ? `done (${n}/${n})` : `${i + 1} / ${n}`) : '';
    const add = (t) => { txt += `${txt ? ' · ' : ''}${t}`; };
    if (editing) add(`${editing.dirty ? 'editing' : 'recorded'} #${editing.sample.seq}`);
    else if (repeats() > 1) add(`rep ${state.repeatCount + 1}/${repeats()}`);
    $('counter').textContent = txt;
    $('prompt-info').textContent = n ? `${n} prompts` : 'no list – free input';
  }

  let listEditMode = false; // prompt list shown as editable text instead of the clickable list

  function renderPromptItems() {
    const ol = $('prompt-items'), n = state.prompts.length;
    const counts = new Map();
    for (const s of state.samples) {
      const p = positionOf(s);
      if (p !== null) counts.set(p, (counts.get(p) || 0) + 1);
    }
    ol.replaceChildren();
    state.prompts.forEach((text, i) => {
      const li = document.createElement('li');
      const num = document.createElement('span'); num.className = 'n'; num.textContent = i + 1;
      const t = document.createElement('span'); t.className = 't'; t.textContent = text; t.title = text;
      const c = counts.get(i) || 0;
      const mark = document.createElement('span'); mark.className = 'mark';
      mark.textContent = c ? (repeats() > 1 ? `✓ ${c}/${repeats()}` : '✓') : '';
      if (c >= repeats()) li.classList.add('done');
      if (i === state.promptIndex) li.classList.add('current');
      if (mergeMode) {
        // Selection mode: clicking selects prompts for merging instead of jumping.
        const box = document.createElement('span'); box.className = 'box';
        box.textContent = mergeSel.has(i) ? '☑' : '☐';
        li.classList.toggle('selected', mergeSel.has(i));
        li.addEventListener('click', () => {
          if (mergeSel.has(i)) mergeSel.delete(i); else mergeSel.add(i);
          renderPromptItems();
        });
        num.prepend(box);
      } else {
        li.addEventListener('click', () => navigate(i));
      }
      li.append(num, t, mark);
      ol.append(li);
    });
    const showText = listEditMode || !n;
    ol.hidden = showText;
    $('prompt-list').hidden = !showText;
    $('prompt-list-label').hidden = !showText;
    $('btn-edit-list').hidden = (!n && !listEditMode) || mergeMode;
    $('btn-edit-list').textContent = listEditMode ? 'Done' : 'Edit list';
    $('btn-merge').hidden = showText || n < 2 || mergeMode;
    $('merge-bar').hidden = !mergeMode || showText;
    $('merge-info').textContent = mergeSel.size ? `${mergeSel.size} selected` : 'Click the prompts to merge';
    $('btn-merge-do').disabled = mergeSel.size < 2;
    // Keep the current prompt visible inside the list (without scrolling the panel).
    const li = ol.children[state.promptIndex];
    if (li && !ol.hidden) {
      if (li.offsetTop < ol.scrollTop) ol.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > ol.scrollTop + ol.clientHeight) ol.scrollTop = li.offsetTop + li.offsetHeight - ol.clientHeight;
    }
  }

  // ---------------------------------------------------------------- merging prompts
  let mergeMode = false;
  const mergeSel = new Set();

  function setMergeMode(on) {
    mergeMode = on;
    mergeSel.clear();
    renderPromptItems();
  }

  // Joins the selected prompts (in list order, separated by spaces) into one prompt at the
  // position of the first. Recordings of later prompts move with them; recordings of the
  // merged prompts no longer match an entry and are unassigned (they stay saved).
  async function mergePrompts() {
    const sel = [...mergeSel].sort((a, b) => a - b);
    if (sel.length < 2 || navBusy || active) return;
    if (!(await saveCurrent())) return;
    const affected = state.samples.filter((x) => sel.includes(positionOf(x)));
    if (affected.length && !confirm(`${affected.length} recording(s) belong to the selected prompts.\n\n` +
      'After merging they no longer belong to a prompt in the list; they stay saved in the session ' +
      'and in “Saved samples”. Merge anyway?')) return;

    const oldLen = state.prompts.length, target = sel[0], removed = new Set(sel.slice(1));
    const merged = sel.map((i) => state.prompts[i]).join(' ');
    const map = [];
    let k = 0;
    for (let i = 0; i < oldLen; i++) map[i] = removed.has(i) ? null : k++;
    const changed = [];
    for (const x of state.samples) {
      const p = positionOf(x);
      if (p === null) continue;
      if (sel.includes(p)) {
        // Keep which list entry it was recorded for, but it is no longer in the list.
        x.listPrompt = listEntryOf(x);
        x.promptIndex = null;
        changed.push(x);
      } else if (map[p] !== p) {
        x.promptIndex = map[p];
        changed.push(x);
      }
    }
    const idx = state.promptIndex;
    const newIdx = idx >= oldLen ? oldLen - removed.size : map[idx] ?? map[target];
    state.prompts = state.prompts.filter((_, i) => !removed.has(i)).map((t, i) => (i === map[target] ? merged : t));
    $('prompt-list').value = state.prompts.join('\n');
    mergeMode = false;
    mergeSel.clear();
    goTo(newIdx, true);
    toast(`Merged ${sel.length} prompts into: ${merged}`, 3500);
    if (storeOk) {
      try { for (const x of changed) await Store.putSample(x); } catch (err) { autosaveFailed(err); }
    }
    await markChanged();
  }

  // ---------------------------------------------------------------- statistics
  // Words/characters are counted from the label of each saved sample (what was written);
  // characters without spaces. A summary per session is kept in the browser, so totals
  // over all sessions recorded in this browser can be shown.
  const countWords = (t) => t.split(/\s+/).filter(Boolean).length;
  const countChars = (t) => [...t.replace(/\s+/g, '')].length;

  function sessionSummary() {
    const promptsDone = new Set(state.samples.map(positionOf).filter((p) => p !== null));
    const sum = (f) => state.samples.reduce((a, x) => a + f(x), 0);
    return {
      writerId: state.session.writerId,
      created: state.session.created,
      samples: state.samples.length,
      prompts: promptsDone.size,
      words: sum((x) => countWords(x.prompt || '')),
      chars: sum((x) => countChars(x.prompt || '')),
      strokes: sum((x) => x.stats?.nStrokes || 0),
      corrections: sum((x) => x.stats?.nUndoGroups ?? (x.undone?.length || 0)),
      durationMs: sum((x) => x.stats?.durationMs || 0),
    };
  }

  function storedSummaries() {
    try { return JSON.parse(localStorage.getItem('sr.sessionStats') || '{}'); } catch { return {}; }
  }

  function storeSummary(summary) {
    const all = storedSummaries();
    if (summary.samples) all[state.session.id] = summary;
    else delete all[state.session.id];
    try { localStorage.setItem('sr.sessionStats', JSON.stringify(all)); } catch { /* ignore */ }
    return all;
  }

  const fmtDuration = (ms) => {
    const sec = Math.round(ms / 1000);
    return sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)} min ${p2(sec % 60)} s`;
  };

  function renderStats() {
    const ses = sessionSummary();
    const all = Object.values(storeSummary(ses));
    const total = (k) => all.reduce((a, x) => a + (x[k] || 0), 0);
    const n = state.prompts.length;
    const rows = [
      ['Prompts recorded', n ? `${ses.prompts} / ${n}` : String(ses.prompts), String(total('prompts'))],
      ['Samples', String(ses.samples), String(total('samples'))],
      ['Words', String(ses.words), String(total('words'))],
      ['Characters', String(ses.chars), String(total('chars'))],
      ['Strokes', String(ses.strokes), String(total('strokes'))],
      ['Corrections (undo & keep)', String(ses.corrections), String(total('corrections'))],
      ['Writing time', fmtDuration(ses.durationMs), fmtDuration(total('durationMs'))],
    ];
    const tbody = $('stats-body');
    tbody.replaceChildren(...rows.map((cells) => {
      const tr = document.createElement('tr');
      cells.forEach((c, i) => {
        const td = document.createElement(i ? 'td' : 'th');
        td.textContent = c;
        tr.append(td);
      });
      return tr;
    }));
    $('stats-sessions').textContent = `${all.length} session${all.length === 1 ? '' : 's'} with recordings in this browser`;
  }

  function refreshUI() {
    const n = state.prompts.length;
    document.body.classList.toggle('viewing', !!editing && !editing.dirty);
    document.body.classList.toggle('editing', !!editing && editing.dirty);
    $('btn-next').textContent = !editing ? 'Save & Next ▶'
      : !editing.nav ? 'Save changes ✓'
      : editing.dirty ? 'Save & Next ▶' : 'Next ▶';
    $('btn-cancel').hidden = !editing || (editing.nav && !editing.dirty);
    $('btn-cancel').textContent = editing && editing.nav ? 'Revert' : 'Cancel';
    $('btn-prev').disabled = !n || state.promptIndex <= 0;
    $('btn-fwd').disabled = !n || state.promptIndex >= n;
    updateCounter();
    renderPromptView();
    renderPromptItems();
    renderSampleList();
    renderStats();
  }

  function setPromptList(text, resetIndex) {
    state.prompts = parsePrompts(text);
    markChanged(1000); // debounced: the list may be typed
    if (resetIndex) { goTo(0, true); return; }
    state.promptIndex = Math.min(state.promptIndex, state.prompts.length);
    // Show the (possibly changed) current prompt, unless writing or a recording is on screen.
    if (!editing && cur.strokes === 0) {
      state.repeatCount = Math.min(samplesAt(state.promptIndex).length, repeats() - 1);
      setPrompt(state.prompts[state.promptIndex] ?? '');
    }
    refreshUI();
    persistState();
  }

  function loadPromptFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      $('prompt-list').value = reader.result;
      setPromptList(reader.result, true);
      toast(`Loaded ${state.prompts.length} prompts from ${file.name}`);
    };
    reader.onerror = () => toast(`Could not read ${file.name}`);
    reader.readAsText(file, 'utf-8');
  }

  // ---------------------------------------------------------------- output
  // A session is one file <session>.zip containing <session>.json (all samples);
  // the prompt list is written next to it as <session>_prompts.txt.
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // JSON with indentation, but arrays of numbers/strings (e.g. one point) on a single line.
  function toJson(value, indent = '') {
    const inner = indent + '  ';
    if (Array.isArray(value)) {
      if (value.every((v) => v === null || typeof v !== 'object')) return JSON.stringify(value);
      if (!value.length) return '[]';
      return `[\n${value.map((v) => inner + toJson(v, inner)).join(',\n')}\n${indent}]`;
    }
    if (value && typeof value === 'object') {
      const entries = Object.entries(value).filter(([, v]) => v !== undefined);
      if (!entries.length) return '{}';
      return `{\n${entries.map(([k, v]) => `${inner}${JSON.stringify(k)}: ${toJson(v, inner)}`).join(',\n')}\n${indent}}`;
    }
    return JSON.stringify(value) ?? 'null';
  }

  const sessionZipName = () => `${state.session.id}.zip`;
  const promptsFileName = () => `${state.session.id}_prompts.txt`;
  const promptsBlob = () => new Blob([state.prompts.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });

  function sessionData() {
    const { environment: env, ...session } = state.session;
    return {
      format: 'shorthand-recorder',
      version: 3,
      savedAt: localIso(),
      session,
      environment: env ?? environment(),
      progress: { promptIndex: state.promptIndex, repeatCount: state.repeatCount },
      promptsFile: state.prompts.length ? promptsFileName() : null,
      prompts: state.prompts, // also inline, so the .zip alone is complete
      units: {
        t: 'ms since the first pen-down of the sample',
        x_y: 'CSS px from the top-left corner of the writing field, y downwards; mm = px / canvas.pxPerMm',
        pressure: '0..1',
        tilt_twist: 'degrees',
        undone: 'per sample: strokes removed with "Undo & keep" – their points are still in points, but they are ' +
          'not part of the visible writing; at = time of the undo in ms on the t time base; group = correction ' +
          'event (strokes undone one after another without writing in between share a group, numbered 0, 1, …)',
        guides: 'mm from the top of the writing field; helper line of level l lies l * levelMm above the baseline',
        timestamps: 'local time with UTC offset',
      },
      columns: COLS,
      phases: { 0: 'down', 1: 'move', 2: 'up', 3: 'hover' },
      samples: state.samples,
    };
  }

  const sessionZip = () => Zip.create([{ name: `${state.session.id}.json`, data: toJson(sessionData()) + '\n' }]);

  async function readSessionZip(blob) {
    const entry = (await Zip.read(blob)).find((e) => e.name.endsWith('.json'));
    if (!entry) throw new Error('no session JSON inside the ZIP file');
    return JSON.parse(new TextDecoder().decode(entry.bytes));
  }

  async function writeFile(name, data) {
    const fh = await state.dirHandle.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }

  async function writeSessionToFolder() {
    if (state.prompts.length) await writeFile(promptsFileName(), promptsBlob());
    await writeFile(sessionZipName(), await sessionZip());
  }

  // Keeps the session file in the output folder up to date. Writes never overlap; changes
  // arriving during a write trigger one more write afterwards.
  let folderWrite = null, folderPending = false;
  function syncFolder() {
    if (!state.dirHandle) return Promise.resolve();
    if (folderWrite) { folderPending = true; return folderWrite; }
    folderWrite = (async () => {
      try {
        do { folderPending = false; await writeSessionToFolder(); } while (folderPending);
        state.diskDirty = false;
      } catch (err) {
        console.error(err);
        toast(`Writing to the output folder failed: ${err.message}`, 6000);
      } finally {
        folderWrite = null;
        updateStatus();
        persistState();
      }
    })();
    return folderWrite;
  }

  // Something changed that is not yet in a file on disk.
  let changeTimer = null;
  function markChanged(delayMs = 0) {
    state.diskDirty = true;
    clearTimeout(changeTimer);
    if (delayMs) { changeTimer = setTimeout(syncFolder, delayMs); return Promise.resolve(); }
    return syncFolder();
  }

  // Writes to the output folder if one is chosen, otherwise downloads.
  async function saveOutput(name, blob) {
    if (state.dirHandle) {
      try {
        await writeFile(name, blob);
        toast(`Saved ${name} in “${state.dirHandle.name}”`, 3000);
        return true;
      } catch (err) {
        console.error(err);
        toast(`Writing to the output folder failed (${err.message}) – downloading instead`, 5000);
      }
    }
    download(blob, name);
    return true;
  }

  async function exportSession() {
    if (!state.samples.length) { toast('No saved samples yet'); return; }
    await saveOutput(sessionZipName(), await sessionZip());
    if (state.prompts.length) await saveOutput(promptsFileName(), promptsBlob());
    if (!state.dirHandle) toast(`Downloaded ${sessionZipName()} – keep it with the other recordings`, 4000);
    state.diskDirty = false;
    updateStatus(); persistState();
  }

  function exportPrompts() {
    if (!state.prompts.length) { toast('The prompt list is empty'); return; }
    saveOutput(promptsFileName(), promptsBlob());
  }

  function csvCell(v) {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportCsv() {
    if (!state.samples.length) { toast('No saved samples yet'); return; }
    const out = ['sample_id,writer_id,prompt,t_ms,x_px,y_px,x_mm,y_mm,pressure,tilt_x,tilt_y,twist,buttons,phase,stroke,undone,undo_group'];
    for (const s of state.samples) {
      const k = s.canvas.pxPerMm;
      const pre = [s.id, s.writerId, s.prompt].map(csvCell).join(',');
      const groupOf = new Map((s.undone || []).map((u) => [u.stroke, u.group ?? '']));
      for (const q of s.points) {
        out.push(`${pre},${[q[C.t], q[C.x], q[C.y], round(q[C.x] / k, 4), round(q[C.y] / k, 4),
          q[C.pressure], q[C.tiltX], q[C.tiltY], q[C.twist], q[C.buttons], q[C.phase], q[C.stroke],
          groupOf.has(q[C.stroke]) ? 1 : 0, groupOf.get(q[C.stroke]) ?? ''].join(',')}`);
      }
    }
    saveOutput(`${state.session.id}.csv`, new Blob([out.join('\n') + '\n'], { type: 'text/csv' }));
  }

  async function exportPng() {
    const src = cur.strokes
      ? { points: cur.points, undone: cur.undone, id: editing ? editing.sample.id : `${state.session.id}_current` }
      : state.samples[state.samples.length - 1];
    if (!src) { toast('Nothing to export'); return; }
    const k = pxPerMm(), sc = settings.pngScale;
    let x0 = 0, y0 = 0, w = stageW, h = stageH;
    const b = Render.bbox(src.points, src.undone);
    if (!b) { toast('Nothing visible to export'); return; }
    if (settings.pngCrop) {
      const m = (3 + settings.widthMm) * k;
      x0 = Math.max(0, b.x0 - m); y0 = Math.max(0, b.y0 - m);
      w = Math.min(stageW, b.x1 + m) - x0; h = Math.min(stageH, b.y1 + m) - y0;
    }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * sc));
    c.height = Math.max(1, Math.round(h * sc));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(sc, 0, 0, sc, -x0 * sc, -y0 * sc);
    if (settings.pngGuides) paintGuides(ctx, geometry(), stageW, k);
    Render.drawAll(ctx, src.points, settings, k, Infinity, src.undone);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    await saveOutput(`${src.id}.png`, blob);
  }

  function setFolder(dir) {
    state.dirHandle = dir;
    $('folder-info').textContent = `The session is saved in “${dir.name}” after every change; exports go there too.`;
  }

  async function chooseFolder() {
    let dir;
    try {
      dir = await window.showDirectoryPicker({ id: 'shorthand-recorder', mode: 'readwrite' });
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Could not open folder: ${err.message}`, 5000);
      return false;
    }
    setFolder(dir);
    await markChanged();
    if (!state.diskDirty) toast(`Output folder: ${dir.name}` + (state.samples.length ? ` – session saved (${state.samples.length} samples)` : ''));
    updateStatus();
    return true;
  }

  // At the end of the prompt list: make sure the recordings end up in a file.
  let remindDismissed = false;
  async function remindSave() {
    if (state.dirHandle) await syncFolder();
    if (!state.samples.length) return;
    if (state.dirHandle && !state.diskDirty) {
      toast(`All prompts done ✓ – the session is saved in “${state.dirHandle.name}”`, 4000);
      return;
    }
    const options = window.showDirectoryPicker ? ['Choose output folder…', `Download ${sessionZipName()}`] : [`Download ${sessionZipName()}`];
    if (remindDismissed) { toast('All prompts done ✓ – not saved in a file yet', 3000); return; }
    const i = await choose('All prompts done ✓', options,
      'The recordings are not saved in a file yet. Please save the session now:');
    if (i < 0) {
      remindDismissed = true; // don't ask again in this session; the status bar keeps warning
      toast('Not saved yet – use “Choose output folder…” or “Export session” before closing!', 6000);
      return;
    }
    if (options[i].startsWith('Choose')) await chooseFolder();
    else await exportSession();
  }

  // ---------------------------------------------------------------- loading sessions
  // Small modal list to pick one of several options; resolves to the index or -1.
  function choose(title, options, message = '') {
    const dlg = $('chooser');
    $('chooser-title').textContent = title;
    $('chooser-msg').textContent = message;
    $('chooser-msg').hidden = !message;
    const list = $('chooser-list');
    list.replaceChildren();
    return new Promise((resolve) => {
      const done = (i) => { dlg.close(); resolve(i); };
      options.forEach((label, i) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', () => done(i));
        list.append(b);
      });
      $('chooser-cancel').onclick = () => done(-1);
      dlg.oncancel = () => resolve(-1);
      dlg.showModal();
    });
  }

  function confirmReplace() {
    if (!discardOk()) return false;
    const n = state.samples.length;
    return !n || confirm(`Load another session?\n\nThe current session (${n} samples) is replaced in the app. ` +
      (state.diskDirty ? 'It is NOT saved in a file yet – export it first!' : 'Its files are not touched.'));
  }

  const fileIn = async (dir, name) => (await dir.getFileHandle(name)).getFile();
  const readJson = async (dir, name) => JSON.parse(await (await fileIn(dir, name)).text());

  async function loadFromFolder() {
    if (active || !confirmReplace()) return;
    let dir;
    try {
      dir = await window.showDirectoryPicker({ id: 'shorthand-recorder', mode: 'readwrite' });
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Could not open folder: ${err.message}`, 5000);
      return;
    }
    try {
      const names = [];
      for await (const [name, h] of dir.entries()) if (h.kind === 'file') names.push(name);
      // Current format: <session>.zip; older versions: <session>_session.json + one file per sample.
      const sessions = names.filter((n) => /^S\d{8}-\d{6}\.zip$/.test(n)).map((n) => ({ id: n.slice(0, -4), file: n, zip: true }));
      for (const n of names.filter((x) => x.endsWith('_session.json'))) {
        const id = n.replace('_session.json', '');
        if (!sessions.some((x) => x.id === id)) sessions.push({ id, file: n, zip: false });
      }
      sessions.sort((a, b) => (a.id < b.id ? 1 : -1));
      if (!sessions.length) { toast('No session in this folder (no S…zip file found)', 5000); return; }
      let pick = 0;
      if (sessions.length > 1) {
        pick = await choose('Which session?', sessions.map((x) => x.id));
        if (pick < 0) return;
      }
      const chosen = sessions[pick], missing = [];
      let header, samples, seqOnDisk = [];
      if (chosen.zip) {
        header = await readSessionZip(await fileIn(dir, chosen.file));
        samples = header.samples;
      } else {
        header = await readJson(dir, chosen.file);
        samples = [];
        for (const entry of header.samples || []) {
          try { samples.push(await readJson(dir, entry.file)); } catch { missing.push(entry.file); }
        }
        // Never reuse a sequence number whose (old) sample file is still in the folder.
        seqOnDisk = names.map((n) => n.match(new RegExp(`^${chosen.id}_(\\d+)\\.json$`))).filter(Boolean).map((m) => +m[1]);
      }
      if (header.promptsFile && names.includes(header.promptsFile)) {
        header.prompts = parsePrompts(await (await fileIn(dir, header.promptsFile)).text());
      }
      await applyLoaded(header, samples, seqOnDisk);
      setFolder(dir);
      state.diskDirty = !chosen.zip; // an old-format session is rewritten as .zip on the next change
      updateStatus(); persistState();
      toast(`Loaded session ${chosen.id}: ${samples.length} samples` +
        (missing.length ? ` – ${missing.length} files missing: ${missing.join(', ')}` : ''), missing.length ? 8000 : 3000);
    } catch (err) {
      console.error(err);
      toast(`Could not load the session: ${err.message}`, 6000);
    }
  }

  async function loadFromFile(file) {
    if (active || !confirmReplace()) return;
    try {
      const data = file.name.toLowerCase().endsWith('.zip') ? await readSessionZip(file) : JSON.parse(await file.text());
      if (data.format !== 'shorthand-recorder' || !data.session || !Array.isArray(data.samples)) {
        throw new Error('not a shorthand-recorder session');
      }
      if (data.samples.length && !data.samples[0].points) {
        toast('This is a session index file – use “Load from folder…” for it.', 6000);
        return;
      }
      await applyLoaded(data, data.samples, []);
      state.diskDirty = false; // it came from a file
      updateStatus(); persistState();
      toast(`Loaded session ${data.session.id}: ${data.samples.length} samples. Choose an output folder to continue saving.`, 5000);
    } catch (err) {
      toast(`Could not load ${file.name}: ${err.message}`, 6000);
    }
  }

  async function applyLoaded(header, samples, seqOnDisk) {
    remindDismissed = false;
    addToLibrary((header.session.tags || []).map(normTag).filter(Boolean));
    samples.sort((a, b) => a.seq - b.seq);
    const maxSeq = Math.max(0, ...samples.map((x) => x.seq), ...seqOnDisk);
    editing = null;
    state.session = {
      ...header.session,
      environment: header.environment,
      nextSeq: Math.max(header.session.nextSeq || 0, maxSeq + 1),
    };
    state.samples = samples;
    $('prompt-list').value = Array.isArray(header.prompts) ? header.prompts.join('\n') : '';
    state.prompts = parsePrompts($('prompt-list').value);
    state.promptIndex = Math.min(header.progress?.promptIndex ?? 0, state.prompts.length);
    cur = newCurrent();
    fillSessionInputs();
    if (state.prompts.length) goTo(state.promptIndex, true);
    else { state.repeatCount = 0; setPrompt(''); refreshUI(); redraw(); updateStatus(); }
    if (storeOk) {
      try {
        await Store.clearSamples();
        for (const x of samples) await Store.putSample(x);
      } catch (err) { autosaveFailed(err); }
    }
    persistState();
  }

  // ---------------------------------------------------------------- writer ID
  // Asked before the first stroke of a session, so no recording is saved without it.
  function askWriterId() {
    const dlg = $('writer-dialog');
    if (dlg.open) return;
    $('writer-dialog-input').value = lastWriterId();
    dlg.showModal();
    $('writer-dialog-input').focus();
  }

  function confirmWriterId() {
    const v = $('writer-dialog-input').value.trim();
    if (!v) { $('writer-dialog-input').focus(); return; }
    state.session.writerId = v;
    rememberWriterId(v);
    $('writer-dialog').close();
    fillSessionInputs(); updateStatus(); persistState();
    toast(`Writer ID ${v} – you can start writing`, 2500);
  }

  // ---------------------------------------------------------------- session & list
  function fillSessionInputs() {
    $('writer').value = state.session.writerId;
    $('writer').classList.toggle('missing', !state.session.writerId.trim());
    $('system').value = state.session.system;
    $('notes').value = state.session.notes;
    $('session-id').textContent = state.session.id;
    renderTags();
  }

  // ---------------------------------------------------------------- tags
  // Tags describe the session (next to the notes). All tags ever used are kept in the
  // browser as a library and offered as suggestions in later sessions.
  const normTag = (t) => t.replace(/\s+/g, ' ').trim().slice(0, 40);
  const sameTag = (a, b) => a.toLowerCase() === b.toLowerCase();

  function tagLibrary() {
    try { return JSON.parse(localStorage.getItem('sr.tags') || '[]'); } catch { return []; }
  }
  function saveTagLibrary(list) {
    try { localStorage.setItem('sr.tags', JSON.stringify(list)); } catch { /* ignore */ }
  }
  function addToLibrary(tags) {
    const lib = tagLibrary();
    for (const t of tags) if (!lib.some((x) => sameTag(x, t))) lib.push(t);
    lib.sort((a, b) => a.localeCompare(b));
    saveTagLibrary(lib);
  }

  const sessionTags = () => (state.session.tags ||= []);

  function sessionMetaChanged() {
    updateStatus();
    persistState();
    if (state.samples.length) markChanged(1000); // metadata is part of the session file
  }

  function addTag(raw) {
    const t = normTag(raw);
    if (!t) return;
    if (!sessionTags().some((x) => sameTag(x, t))) { sessionTags().push(t); sessionMetaChanged(); }
    addToLibrary([t]);
    $('tag-input').value = '';
    renderTags();
  }

  function removeTag(t) {
    state.session.tags = sessionTags().filter((x) => x !== t);
    sessionMetaChanged();
    renderTags();
  }

  function forgetTag(t) {
    saveTagLibrary(tagLibrary().filter((x) => x !== t));
    renderTags();
  }

  function chip(text, onClick, onRemove, removeTitle) {
    const c = document.createElement('span');
    c.className = 'chip';
    const label = document.createElement(onClick ? 'button' : 'span');
    label.className = 'chip-label';
    label.textContent = text;
    if (onClick) { label.title = 'Add this tag'; label.addEventListener('click', onClick); }
    const x = document.createElement('button');
    x.className = 'chip-x';
    x.textContent = '×';
    x.title = removeTitle;
    x.setAttribute('aria-label', `${removeTitle}: ${text}`);
    x.addEventListener('click', onRemove);
    c.append(label, x);
    return c;
  }

  function renderTags() {
    const current = sessionTags();
    $('tags-current').replaceChildren(...current.map((t) => chip(t, null, () => removeTag(t), 'Remove from this session')));
    $('tags-current').hidden = !current.length;
    const q = $('tag-input').value.trim().toLowerCase();
    const available = tagLibrary().filter((t) => !current.some((x) => sameTag(x, t)) && (!q || t.toLowerCase().includes(q)));
    $('tags-available').replaceChildren(...available.map((t) => chip(t, () => addTag(t), () => forgetTag(t), 'Remove from the suggestions')));
    $('tags-available').hidden = !available.length;
  }

  async function newSession() {
    const n = state.samples.length;
    if (!discardOk()) return;
    const lines = [];
    if (n && state.diskDirty) lines.push(`⚠ The ${n} samples of this session are NOT saved in a file yet and will be lost. ` +
      'Cancel and use “Export session” or “Choose output folder…” first.');
    else if (n) lines.push(`The ${n} samples of this session are saved in ${state.dirHandle ? `“${state.dirHandle.name}”` : 'the exported file'} ` +
      'and are removed from the app.');
    if (state.prompts.length) lines.push('The prompt list is cleared as well – use “Export .txt” first if you want to reuse it.');
    if (lines.length && !confirm(`Start a new session?\n\n${lines.join('\n\n')}`)) return;
    editing = null;
    state.session = newSessionObj(state.session.system, state.session.writerId.trim() || lastWriterId());
    state.samples = [];
    state.prompts = [];
    state.promptIndex = 0;
    state.repeatCount = 0;
    $('prompt-list').value = '';
    setPrompt('');
    listEditMode = false;
    cur = newCurrent();
    state.diskDirty = false;
    remindDismissed = false;
    if (storeOk) { try { await Store.clearSamples(); } catch (err) { autosaveFailed(err); } }
    fillSessionInputs(); refreshUI(); redraw(); updateStatus(); persistState();
    toast(state.session.writerId
      ? `New session ${state.session.id} – writer ID ${state.session.writerId} taken over; change it if someone else writes`
      : `New session ${state.session.id} – please enter the writer ID`, 5000);
  }

  async function deleteSample(s) {
    if (!confirm(`Delete sample #${s.seq} (${s.prompt || 'no prompt'})?` +
      '\nIt is also removed from the session file.')) return;
    state.samples = state.samples.filter((x) => x !== s);
    if (editing && editing.sample === s) {
      if (editing.nav) goTo(state.promptIndex, true); else endEdit();
    } else refreshUI();
    updateStatus();
    if (storeOk) { try { await Store.deleteSample(s.id); } catch (err) { autosaveFailed(err); } }
    await markChanged();
  }

  function renderSampleList() {
    const ol = $('sample-list');
    ol.replaceChildren();
    for (const s of [...state.samples].reverse()) {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = `#${s.seq}  ${s.prompt || '(no prompt)'}`;
      name.title = s.prompt;
      const meta = document.createElement('small');
      meta.textContent = `${s.stats.nStrokes} strokes · ${s.stats.nPoints} pts · ${(s.stats.durationMs / 1000).toFixed(1)} s`
        + (s.undone?.length ? ` · ${s.undone.length} undone (${undoGroups(s.undone)} corr.)` : '') + (s.editedAt ? ' · edited' : '');
      const edit = document.createElement('button');
      edit.className = 'mini';
      edit.textContent = 'Edit';
      edit.title = 'Show and correct this sample';
      edit.addEventListener('click', () => startEdit(s));
      const del = document.createElement('button');
      del.className = 'mini';
      del.textContent = '✕';
      del.title = 'Delete this sample';
      del.addEventListener('click', () => deleteSample(s));
      const btns = document.createElement('div');
      btns.className = 'btns';
      btns.append(edit, del);
      if (editing && editing.sample === s) li.className = 'current';
      li.append(name, meta, btns);
      ol.append(li);
    }
    $('sample-count').textContent = state.samples.length;
  }

  function updateStatus() {
    const st = stats(cur.points, cur.undone);
    const parts = [`Session ${state.session.id}`, `writer ${state.session.writerId || '—'}`, `${state.samples.length} saved`];
    if (cur.strokes) {
      const g = undoGroups(cur.undone);
      parts.push(`current: ${st.nStrokes} strokes` +
        (st.nUndone ? ` (+${st.nUndone} undone in ${g} correction${g > 1 ? 's' : ''}, kept)` : '') + `, ${st.nPoints} points`);
    }
    const rate = st.rateHz ?? state.samples[state.samples.length - 1]?.stats.rateHz;
    if (rate) parts.push(`pen rate ≈ ${rate} Hz`);
    parts.push(storeOk ? 'autosave on' : 'AUTOSAVE OFF');
    parts.push(state.dirHandle ? `folder: ${state.dirHandle.name}` : 'no output folder');
    if (state.diskDirty && state.samples.length) parts.push('⚠ NOT SAVED TO A FILE');
    parts.push(`v${APP_VERSION}`);
    $('status-text').textContent = parts.join('  ·  ');
  }

  let toastTimer = null;
  function toast(msg, ms = 1800) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }

  // ---------------------------------------------------------------- UI wiring
  function bindUI() {
    $('btn-next').addEventListener('click', saveAndNext);
    $('btn-clear').addEventListener('click', clearCurrent);
    $('btn-undo').addEventListener('click', undo);
    $('btn-undo-keep').addEventListener('click', undoKeep);
    $('btn-replay').addEventListener('click', startReplay);
    $('btn-prev').addEventListener('click', () => navigate(state.promptIndex - 1));
    $('btn-fwd').addEventListener('click', () => navigate(state.promptIndex + 1));
    $('btn-edit-list').addEventListener('click', () => {
      listEditMode = !listEditMode;
      if (listEditMode) { refreshUI(); $('prompt-list').focus(); }
      // Show the (possibly changed) current prompt, unless something is written on screen.
      else if (!editing && cur.strokes === 0) goTo(state.promptIndex, true);
      refreshUI();
    });
    $('btn-panel').addEventListener('click', () => document.body.classList.toggle('panel-hidden'));
    $('btn-merge').addEventListener('click', () => setMergeMode(true));
    $('btn-merge-cancel').addEventListener('click', () => setMergeMode(false));
    $('btn-merge-do').addEventListener('click', mergePrompts);

    $('btn-label').addEventListener('click', openLabelEditor);
    $('prompt').addEventListener('blur', () => closeLabelEditor(true));
    $('btn-cancel').addEventListener('click', cancelEdit);
    $('writer-dialog-ok').addEventListener('click', confirmWriterId);
    $('writer-dialog-cancel').addEventListener('click', () => $('writer-dialog').close());
    $('writer-dialog-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); confirmWriterId(); }
    });
    $('btn-load-folder').addEventListener('click', loadFromFolder);
    $('btn-load-folder').disabled = !window.showDirectoryPicker;
    $('btn-load-file').addEventListener('click', () => $('file-session').click());
    $('file-session').addEventListener('change', (e) => {
      if (e.target.files[0]) loadFromFile(e.target.files[0]);
      e.target.value = '';
    });
    $('prompt-list').addEventListener('input', (e) => {
      listEditMode = true; // stay in the text view while typing, even when the list was empty
      setPromptList(e.target.value, false);
    });
    $('btn-load').addEventListener('click', () => $('file-prompts').click());
    $('btn-export-prompts').addEventListener('click', exportPrompts);
    $('file-prompts').addEventListener('change', (e) => {
      if (e.target.files[0]) loadPromptFile(e.target.files[0]);
      e.target.value = '';
    });

    const sessionField = (id, key) => $(id).addEventListener('input', (e) => {
      state.session[key] = e.target.value;
      if (key === 'writerId') rememberWriterId(e.target.value);
      $('writer').classList.toggle('missing', !state.session.writerId.trim());
      updateStatus();
      persistState();
      if (state.samples.length) markChanged(1000); // metadata is part of the session file
    });
    sessionField('writer', 'writerId');
    sessionField('system', 'system');
    sessionField('notes', 'notes');
    $('tag-input').addEventListener('input', renderTags);
    $('tag-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(e.target.value); }
    });
    $('btn-new-session').addEventListener('click', newSession);

    // Calibration: the ruler is drawn as 100 mm; if it measures m mm, the assumed
    // display width is off by the factor m / 100.
    const setDisplayWidth = (mm, msg) => {
      settings.displayWidthMm = mm;
      settings.showRuler = true;
      $('calib-measured').value = '';
      saveSettings(); syncInputs(); drawGuides(); redraw();
      toast(msg, 4000);
    };
    $('btn-calib').addEventListener('click', () => {
      const measured = parseFloat($('calib-measured').value);
      if (!(measured > 0)) { toast('Enter the measured length of the red ruler in mm'); return; }
      const width = round(settings.displayWidthMm * measured / 100, 2);
      // Plausible physical display widths; catches typos such as 900 instead of 90.
      if (width < 50 || width > 2000) {
        toast(`${measured} mm would mean a display ${width} mm wide – please check the value (in mm, e.g. 98.5).`, 6000);
        return;
      }
      setDisplayWidth(width, `Calibrated: display width ${width} mm – the ruler should now measure 100 mm`);
    });
    $('btn-calib-reset').addEventListener('click', () => {
      setDisplayWidth(DEFAULTS.displayWidthMm, `Reset to ${DEFAULTS.displayWidthMm} mm (Cintiq 16) – measure the ruler again`);
    });

    $('btn-reset-render').addEventListener('click', () => {
      for (const k of RENDER_KEYS) settings[k] = DEFAULTS[k];
      saveSettings(); syncInputs(); redraw();
    });

    if (window.showDirectoryPicker) $('btn-folder').addEventListener('click', chooseFolder);
    else $('folder-info').textContent = 'Writing to a folder needs Chrome or Edge – use Export instead.';
    $('btn-folder').disabled = !window.showDirectoryPicker;
    $('btn-export-session').addEventListener('click', exportSession);
    $('btn-export-csv').addEventListener('click', exportCsv);
    $('btn-export-png').addEventListener('click', exportPng);

    // Keyboard shortcuts (can be mapped to the Cintiq ExpressKeys).
    document.addEventListener('keydown', (e) => {
      const tag = e.target.tagName;
      if (e.target.id === 'prompt') {
        if (e.key === 'Enter') { e.preventDefault(); closeLabelEditor(true); }
        if (e.key === 'Escape') { e.preventDefault(); closeLabelEditor(false); }
        return;
      }
      if (e.key === 'Escape' && editing) { e.preventDefault(); cancelEdit(); return; }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.altKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      const actions = {
        enter: saveAndNext, n: saveAndNext, c: clearCurrent, delete: clearCurrent, z: undo, k: undoKeep,
        r: startReplay, h: () => document.body.classList.toggle('panel-hidden'),
        b: () => navigate(state.promptIndex - 1), arrowleft: () => navigate(state.promptIndex - 1),
        s: () => navigate(state.promptIndex + 1), arrowright: () => navigate(state.promptIndex + 1),
        escape: cancelEdit,
      };
      if (e.ctrlKey && key !== 'z') return;
      if (actions[key]) { e.preventDefault(); actions[key](); }
    });

    window.addEventListener('beforeunload', (e) => {
      if ((editing ? editing.dirty : cur.strokes > 0) || (state.diskDirty && state.samples.length)) e.preventDefault();
    });
    new ResizeObserver(resize).observe(stage);
    window.addEventListener('resize', resize);
  }

  // ---------------------------------------------------------------- start
  async function init() {
    syncInputs();
    bindSettings();
    bindUI();
    let restored = null;
    try {
      restored = await Store.getKV('state');
      state.samples = (await Store.getAllSamples()).sort((a, b) => a.seq - b.seq);
    } catch (err) {
      storeOk = false;
      console.error(err);
      toast('Autosave not available in this browser – export regularly or use an output folder.', 6000);
    }
    if (restored && restored.session) {
      state.session = restored.session;
      $('prompt-list').value = restored.promptsText || '';
      state.prompts = parsePrompts($('prompt-list').value);
      state.promptIndex = Math.min(restored.promptIndex || 0, state.prompts.length);
      if (!state.prompts.length) setPrompt(restored.promptValue ?? '');
      state.diskDirty = !!restored.diskDirty;
      if (state.samples.length) toast(`Restored session ${state.session.id} with ${state.samples.length} samples`, 3000);
    } else {
      state.session = newSessionObj(undefined, lastWriterId());
      state.samples = [];
      persistState();
    }
    fillSessionInputs();
    resize();
    if (state.prompts.length) goTo(state.promptIndex, true);
    else refreshUI();
    updateStatus();
  }

  init();
})();
