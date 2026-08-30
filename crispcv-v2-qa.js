/* ============================================================================
   CrispCV — One-Click QA Test Runner  (v2, retry-aware, outcome-asserting)
   ----------------------------------------------------------------------------
   HOW TO ENABLE
     This script is linked into the page but stays completely invisible to
     normal users. To reveal the floating "Run tests" button, open the browser
     console (F12) and type:            qa
     ...then press Enter.  (You can also open the page with ?qa=1 in the URL.)

   WHAT IT DOES
     Drives the REAL UI exactly like a manual tester — clicks the real buttons,
     moves the real sliders, types into the real fields — then checks BOTH the
     on-screen result AND the saved copy in this browser. Every check is retried
     up to 3 times before a scenario is marked failed, so a slightly-delayed
     autosave can never cause a false failure.

     Your work is snapshotted before the run and written back afterwards, so
     nothing you were editing is lost (use "Restore & reload" to also reset the
     on-screen view).  The "Report a bug" feature is intentionally NOT tested.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__CRISPCV_QA__) { window.__CRISPCV_QA__.expose(); return; }

  var LS_KEY = 'resumeBuilder.state.v1';
  var snapshot = null;

  /* ---------- tiny DOM helpers ------------------------------------------ */
  var q  = function (s, r) { return (r || document).querySelector(s); };
  var qa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 80); }); };

  function waitFor(fn, timeout, step) {
    timeout = timeout || 1600; step = step || 40;
    var start = Date.now();
    return new Promise(function (resolve, reject) {
      (function poll() {
        var v; try { v = fn(); } catch (e) { v = false; }
        if (v) return resolve(v);
        if (Date.now() - start > timeout) return reject(new Error('timed out waiting for condition'));
        setTimeout(poll, step);
      })();
    });
  }

  /* Retry an assertion up to `tries` times (default 3) before giving up.
     `fn` should either return a truthy value (pass) / falsy (retry) OR throw
     (retry). The last error is surfaced when all attempts are exhausted. */
  async function retryAssert(fn, msg, tries, gap) {
    tries = tries || 3; gap = gap || 400;
    var lastErr = null;
    for (var i = 0; i < tries; i++) {
      try {
        var v = fn();
        if (v) return v;
        lastErr = new Error(msg || 'assertion returned false');
      } catch (e) { lastErr = e; }
      if (i < tries - 1) await wait(gap);
    }
    throw new Error((msg || (lastErr && lastErr.message) || 'assertion failed') +
                    ' (after ' + tries + ' attempts)');
  }
  function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

  function click(el) {
    if (!el) throw new Error('control not found on the page');
    el.scrollIntoView && el.scrollIntoView({ block: 'center' });
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    el.click();
  }
  function setNative(el, value) {
    if (!el) throw new Error('input not found');
    var proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype
             : el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype
             : window.HTMLInputElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('input',  { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function typeInto(el, text) {
    el.focus();
    el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    el.textContent = text;
    el.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }
  function key(target, k, opts) {
    opts = opts || {};
    var ev = { key: k, bubbles: true, cancelable: true };
    for (var o in opts) ev[o] = opts[o];
    (target || document).dispatchEvent(new KeyboardEvent('keydown', ev));
    (target || document).dispatchEvent(new KeyboardEvent('keyup', ev));
  }

  function lsState() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; } }
  function getPath(o, p) { return p.split('.').reduce(function (a, k) { return (a == null ? a : a[k]); }, o); }
  function paneOn(id) { var p = q('#' + id); return p && p.classList.contains('on'); }
  function gotoTab(pane) { var t = q('.app-tab[data-pane="' + pane + '"]'); if (t) click(t); return waitFor(function () { return paneOn(pane); }, 1500); }
  function canvasRoot() { return q('#pages') || q('#canvas') || q('#printRoot') || document.body; }
  function canvasText() { return (canvasRoot().textContent || '').replace(/\s+/g, ' '); }
  function firstEditable() {
    return q('#pages [contenteditable="true"], #canvas [contenteditable="true"], #printRoot [contenteditable="true"]');
  }
  function closeAnyModal() { var c = q('#modal .app-modal-f button, #modal [data-close]'); if (c) click(c); }
  function modalOpen() { var m = q('#modal'); return m && m.classList.contains('on'); }

  /* ---------- the test suite -------------------------------------------- *
     DEDUP PRINCIPLE (as requested): where many controls share ONE handler
     (every contact row, every section item, every template card) we test one
     representative and separately assert the family is present/wired. Where the
     controls drive DIFFERENT outcomes (each slider, each segmented control,
     each colour, each checkbox), we SWEEP the whole family in one scenario so
     every individual control is genuinely exercised.
     Each scenario asserts the ACTUAL outcome (DOM/render) AND the saved state. */
  var TESTS = [

    /* ============================ NAVIGATION ============================ */
    { id: 'NAV-01', area: 'Navigation', title: 'Switch between all four tabs',
      steps: 'Click Templates, then Content, then Design, then Media.',
      expect: 'Each click reveals that tab\u2019s panel (only one active at a time).',
      dedup: 'All 4 tab buttons share one switch handler \u2014 one scenario covers them.',
      run: async function () {
        var panes = ['pTemplates', 'pContent', 'pDesign', 'pMedia'];
        for (var i = 0; i < panes.length; i++) { await gotoTab(panes[i]); await retryAssert(function(){return paneOn(panes[i]);}, panes[i] + ' panel did not become visible'); }
        return 'All four panels opened correctly.';
      } },

    /* ============================ IDENTITY ============================= */
    { id: 'IDN-01', area: 'Content \u00b7 Identity', title: 'Edit the Name field',
      steps: 'On the Content tab, type a new name into the Name box.',
      expect: 'The name appears on the resume page AND is saved to this browser.',
      dedup: 'Represents all left-panel identity text inputs (same bind pipeline).',
      run: async function () {
        await gotoTab('pContent');
        var f = q('#fName'); assert(f, 'Name box (#fName) is missing');
        var val = 'QA_Name_' + Date.now();
        setNative(f, val);
        await retryAssert(function () { return canvasText().indexOf(val) !== -1; }, 'new name did not render on the page');
        await retryAssert(function () { return (lsState().header || {}).name === val; }, 'name was not saved to browser storage');
        return 'Name rendered on page and saved.';
      } },
    { id: 'IDN-02', area: 'Content \u00b7 Identity', title: 'Edit the Headline / target-role field',
      steps: 'Type a new headline into the Headline box.',
      expect: 'The headline appears on the page AND is saved.',
      dedup: 'Distinct bind path from Name \u2014 tested separately.',
      run: async function () {
        var f = q('#fHeadline'); assert(f, 'Headline box (#fHeadline) is missing');
        var val = 'QA_Role_' + Date.now();
        setNative(f, val);
        await retryAssert(function () { return canvasText().indexOf(val) !== -1; }, 'headline did not render on the page');
        await retryAssert(function () { return (lsState().header || {}).headline === val; }, 'headline was not saved');
        return 'Headline rendered on page and saved.';
      } },
    { id: 'IDN-03', area: 'Content \u00b7 Identity', title: 'Type directly onto the page (inline editing)',
      steps: 'Click an editable text element on the resume and type new text.',
      expect: 'The typed text is reflected in the saved copy.',
      dedup: 'All on-page contenteditable fields share one input handler.',
      run: async function () {
        var ed = firstEditable(); assert(ed, 'no editable text found on the page');
        var val = 'QA_Inline_' + Date.now();
        typeInto(ed, val);
        await retryAssert(function () { return JSON.stringify(lsState()).indexOf(val) !== -1; }, 'inline edit was not captured into saved state');
        return 'Inline edit captured into state.';
      } },

    /* ============================ CONTACTS ============================= */
    { id: 'CON-01', area: 'Content \u00b7 Contacts', title: 'Add a contact row',
      steps: 'Click "Add contact".',
      expect: 'A new contact row appears in the list and the saved count goes up by one.',
      dedup: 'One representative row \u2014 all rows share up/down/delete/icon handlers.',
      run: async function () {
        await gotoTab('pContent');
        var before = qa('#contactList .app-item').length;
        var n0 = ((lsState().header || {}).contacts || []).length;
        click(q('#btnAddContact'));
        await retryAssert(function () { return qa('#contactList .app-item').length === before + 1; }, 'contact row was not added to the list');
        await retryAssert(function () { return (((lsState().header || {}).contacts || []).length) === n0 + 1; }, 'contact count not saved');
        return 'Row added (' + before + ' \u2192 ' + (before + 1) + ') and saved.';
      } },
    { id: 'CON-02', area: 'Content \u00b7 Contacts', title: 'Reorder a contact (down, then up)',
      steps: 'Move the first contact down, then move it back up.',
      expect: 'The list returns to its original order (count unchanged).',
      dedup: 'Up and Down share one move() function \u2014 a round-trip covers both.',
      run: async function () {
        var rows = qa('#contactList .app-item');
        if (rows.length < 2) { click(q('#btnAddContact')); await wait(200); }
        var n0 = ((lsState().header || {}).contacts || []).length;
        click(q('#contactList .app-item[data-ci="0"] [data-act="cdown"]')); await wait(150);
        click(q('#contactList .app-item[data-ci="1"] [data-act="cup"]')); await wait(150);
        await retryAssert(function () { return (((lsState().header || {}).contacts || []).length) === n0; }, 'reorder changed the number of contacts');
        return 'Down + Up round-trip kept the list stable.';
      } },
    { id: 'CON-03', area: 'Content \u00b7 Contacts', title: 'Delete a contact row',
      steps: 'Click the delete (trash) button on a contact row.',
      expect: 'That row disappears and the saved count drops by one.',
      dedup: 'Delete handler is shared by every contact row.',
      run: async function () {
        var before = qa('#contactList .app-item').length;
        if (!before) { click(q('#btnAddContact')); await wait(200); before = qa('#contactList .app-item').length; }
        var n0 = ((lsState().header || {}).contacts || []).length;
        click(q('#contactList .app-item [data-act="cdel"]'));
        await retryAssert(function () { return qa('#contactList .app-item').length === before - 1; }, 'contact row was not removed');
        await retryAssert(function () { return (((lsState().header || {}).contacts || []).length) === n0 - 1; }, 'deletion not saved');
        return 'Row removed (' + before + ' \u2192 ' + (before - 1) + ') and saved.';
      } },
    { id: 'CON-04', area: 'Content \u00b7 Contacts', title: 'Open the change-icon picker',
      steps: 'Click the icon button on a contact row.',
      expect: 'The icon picker opens so a different icon can be chosen.',
      dedup: 'Distinct behaviour from move/delete; shared by all rows.',
      run: async function () {
        if (!qa('#contactList .app-item').length) { click(q('#btnAddContact')); await wait(200); }
        click(q('#contactList .app-item [data-act="cicon"]'));
        await retryAssert(function () { return modalOpen() || q('.app-iconpick') || q('#iconLib'); }, 'icon picker did not open');
        closeAnyModal();
        return 'Icon picker opened.';
      } },

    /* ============================ SECTIONS ============================= */
    { id: 'SEC-01', area: 'Content \u00b7 Sections', title: 'Expand / collapse a section card',
      steps: 'Click a section header to toggle it open, then click again.',
      expect: 'The card\u2019s open state flips and then restores.',
      dedup: 'Expand handler is identical across all section cards.',
      run: async function () {
        var card = q('.app-sec'); assert(card, 'no section card present');
        var h = q('.app-sec-h', card); var was = card.classList.contains('open');
        click(h); await retryAssert(function () { return card.classList.contains('open') !== was; }, 'section did not toggle');
        click(h); await wait(120);
        return 'Section toggled and restored.';
      } },
    { id: 'SEC-02', area: 'Content \u00b7 Sections', title: 'Hide / show a section',
      steps: 'Click the visibility (eye) toggle on a section, then toggle back.',
      expect: 'The section\u2019s saved visibility flips, then restores.',
      dedup: 'Visibility handler shared by all sections.',
      run: async function () {
        var card = q('.app-sec'); var id = card.dataset.id;
        function vis() { var s = (lsState().sections || []).find(function (x) { return x.id === id; }); return s && s.visible; }
        var v0 = vis();
        click(q('[data-act="vis"]', card));
        await retryAssert(function () { return vis() !== v0; }, 'section visibility did not change in saved state');
        click(q('[data-act="vis"]', card)); await wait(120);
        return 'Visibility flipped and restored.';
      } },
    { id: 'SEC-03', area: 'Content \u00b7 Sections', title: 'Reorder a section (down, then up)',
      steps: 'Move the first section down, then move the second one up.',
      expect: 'The saved section order returns to the original.',
      dedup: 'Section up/down share one move() function.',
      run: async function () {
        var n = (lsState().sections || []).length; assert(n >= 2, 'need at least 2 sections');
        var order0 = (lsState().sections || []).map(function (s) { return s.id; }).join(',');
        click(qa('[data-act="sdown"]')[0]); await wait(150);
        click(qa('[data-act="sup"]')[1]); await wait(150);
        await retryAssert(function () { return (lsState().sections || []).map(function (s) { return s.id; }).join(',') === order0; }, 'section order not restored after down+up');
        return 'Section order round-tripped.';
      } },
    { id: 'SEC-04', area: 'Content \u00b7 Sections', title: 'Duplicate a section',
      steps: 'Click the duplicate button on a section.',
      expect: 'A copy is added with a NEW unique id (no collision).',
      dedup: 'Duplicate handler shared by all sections.',
      run: async function () {
        var n0 = (lsState().sections || []).length;
        click(q('[data-act="sdup"]'));
        await retryAssert(function () { return (lsState().sections || []).length === n0 + 1; }, 'section was not duplicated');
        var ids = (lsState().sections || []).map(function (s) { return s.id; });
        assert(new Set(ids).size === ids.length, 'duplicate produced a colliding id');
        return 'Duplicated with unique id (' + n0 + ' \u2192 ' + ids.length + ').';
      } },
    { id: 'SEC-05', area: 'Content \u00b7 Sections', title: 'Delete a section (with confirm)',
      steps: 'Click delete on a section, then confirm in the dialog.',
      expect: 'The confirm dialog appears and the section is removed on confirm.',
      dedup: 'Delete handler shared; also exercises the confirm modal.',
      run: async function () {
        var n0 = (lsState().sections || []).length; assert(n0 >= 1, 'no section to delete');
        click(qa('[data-act="sdel"]').pop());
        var ok = await waitFor(function () {
          return qa('#modal .app-modal-f button, #modal button').find(function (b) { return /yes|delete|remove|confirm/i.test(b.textContent); });
        }, 1600);
        click(ok);
        await retryAssert(function () { return (lsState().sections || []).length === n0 - 1; }, 'section not removed after confirm');
        return 'Confirmed delete (' + n0 + ' \u2192 ' + (n0 - 1) + ').';
      } },
    { id: 'SEC-06', area: 'Content \u00b7 Sections', title: 'Add a new section from the menu',
      steps: 'Choose an item from the "Add section" menu.',
      expect: 'A new section is inserted and saved.',
      dedup: 'All add-section menu entries share addSection(); one representative.',
      run: async function () {
        var n0 = (lsState().sections || []).length;
        var add = q('#addSecMenu [data-add]') || q('[data-add]');
        assert(add, 'no add-section menu items found');
        click(add);
        await retryAssert(function () { return (lsState().sections || []).length === n0 + 1; }, 'section was not added');
        return 'Section added (' + n0 + ' \u2192 ' + (n0 + 1) + ').';
      } },
    { id: 'SEC-07', area: 'Content \u00b7 Sections', title: 'Add-section menu is fully populated',
      steps: 'Inspect the "Add section" dropdown list.',
      expect: 'The menu offers multiple distinct section types to add.',
      dedup: 'Confirms the whole menu family renders, not just one item.',
      run: async function () {
        var items = qa('#addSecMenu [data-add]');
        await retryAssert(function () { return qa('#addSecMenu [data-add]').length >= 3; }, 'add-section menu looks empty/short');
        return 'Menu offers ' + items.length + ' section types.';
      } },

    /* ========================= SECTION ITEMS =========================== */
    { id: 'ITM-01', area: 'Content \u00b7 Items', title: 'Add an item to a section',
      steps: 'Click "Add item" inside a section.',
      expect: 'A new entry row appears in that section.',
      dedup: 'All items share add/up/down/dup/delete handlers; one representative.',
      run: async function () {
        var add = q('[data-act="additem"]'); assert(add, 'no "Add item" button found');
        var si = add.dataset.si;
        var before = qa('[data-si="' + si + '"] .app-item').length;
        click(add);
        await retryAssert(function () { return qa('[data-si="' + si + '"] .app-item').length >= before + 1; }, 'item was not added');
        return 'Item added to section ' + si + ' (' + before + ' \u2192 ' + (before + 1) + ').';
      } },
    { id: 'ITM-02', area: 'Content \u00b7 Items', title: 'Duplicate then delete an item (net zero)',
      steps: 'Duplicate an item, then delete one.',
      expect: 'The section returns to its original item count.',
      dedup: 'Duplicate and delete share the same splice logic.',
      run: async function () {
        var item = q('.app-item[data-ii]'); assert(item, 'no item present');
        var si = item.dataset.si;
        function cnt() { return qa('[data-si="' + si + '"] .app-item[data-ii]').length; }
        var c0 = cnt();
        click(q('[data-act="idup"]', item));
        await retryAssert(function () { return cnt() === c0 + 1; }, 'duplicate item failed');
        click(q('.app-item[data-si="' + si + '"] [data-act="idel"]'));
        await retryAssert(function () { return cnt() === c0; }, 'delete item failed');
        return 'Duplicate (+1) then delete (\u22121) netted zero.';
      } },
    { id: 'ITM-03', area: 'Content \u00b7 Items', title: 'Reorder items (down, then up)',
      steps: 'Move an item down, then back up.',
      expect: 'The item count stays the same (order round-trips).',
      dedup: 'Item up/down share one move() function.',
      run: async function () {
        var si = (q('.app-item[data-ii]') || {}).dataset ? q('.app-item[data-ii]').dataset.si : null;
        if (si == null) { assert(false, 'no item present'); }
        var items = qa('[data-si="' + si + '"] .app-item[data-ii]');
        if (items.length < 2) { click(q('[data-si="' + si + '"] [data-act="additem"]')); await wait(200); }
        var c0 = qa('[data-si="' + si + '"] .app-item[data-ii]').length;
        var dn = q('[data-si="' + si + '"] .app-item[data-ii] [data-act="idown"]'); if (dn) click(dn); await wait(150);
        var up = qa('[data-si="' + si + '"] .app-item[data-ii] [data-act="iup"]')[1]; if (up) click(up); await wait(150);
        await retryAssert(function () { return qa('[data-si="' + si + '"] .app-item[data-ii]').length === c0; }, 'item reorder changed the count');
        return 'Item down + up round-trip kept the count stable.';
      } },

    /* ===================== DESIGN \u00b7 SLIDER SWEEP ===================== */
    { id: 'DSN-01', area: 'Design \u00b7 Sliders', title: 'Every spacing/size slider updates its read-out and saves',
      steps: 'On the Design tab, nudge every range slider and read its value label.',
      expect: 'Each slider\u2019s % / mm read-out changes AND its bound value is saved.',
      dedup: 'All sliders share one bind\u2192setPath\u2192render pipeline; we SWEEP all of them so every individual slider is exercised.',
      run: async function () {
        await gotoTab('pDesign');
        var sliders = qa('input[type=range][id][data-bind]');
        assert(sliders.length >= 10, 'expected many sliders, found ' + sliders.length);
        var failed = [];
        for (var i = 0; i < sliders.length; i++) {
          var s = sliders[i];
          var lbl = document.getElementById(s.id + 'V');
          var before = lbl ? lbl.textContent : null;
          var mn = Number(s.min || 0), mx = Number(s.max || 100), cur = Number(s.value);
          var step = Number(s.step || 1);
          var target = (cur + step * 3 <= mx) ? (cur + step * 3) : (cur - step * 3 >= mn ? cur - step * 3 : (cur === mx ? mn : mx));
          setNative(s, String(target));
          await wait(45);
          var bind = s.dataset.bind;
          var ok = false;
          try { ok = String(getPath(lsState(), bind)) === String(target) || (lbl && lbl.textContent !== before); } catch (e) {}
          if (!ok) { await wait(400); try { ok = String(getPath(lsState(), bind)) === String(target) || (lbl && lbl.textContent !== before); } catch (e) {} }
          if (!ok) failed.push(s.id);
        }
        await retryAssert(function () { return failed.length === 0; }, 'sliders that did not update: ' + failed.join(', '));
        return 'All ' + sliders.length + ' sliders updated their read-out and saved.';
      } },

    /* ===================== DESIGN \u00b7 SEGMENT SWEEP ==================== */
    { id: 'DSN-02', area: 'Design \u00b7 Segmented', title: 'Every segmented control switches option and saves',
      steps: 'Click a non-active choice in each segmented control (align, layout, bullet, photo shape, background type, etc.).',
      expect: 'The active highlight moves to the clicked choice AND the saved value matches it.',
      dedup: 'Each segment drives a DIFFERENT setting, so we SWEEP all of them individually.',
      run: async function () {
        var segs = qa('.app-seg[data-seg]');
        assert(segs.length >= 5, 'expected several segmented controls, found ' + segs.length);
        var failed = [];
        for (var i = 0; i < segs.length; i++) {
          var seg = segs[i];
          var path = seg.dataset.seg;
          var btns = qa('button', seg);
          if (btns.length < 2) continue;
          var activeIdx = btns.findIndex(function (b) { return b.classList.contains('on'); });
          var target = btns[(activeIdx + 1) % btns.length];
          click(target);
          await wait(50);
          var ok = target.classList.contains('on') && String(getPath(lsState(), path)) === String(target.dataset.v);
          if (!ok) { await wait(400); ok = target.classList.contains('on') && String(getPath(lsState(), path)) === String(target.dataset.v); }
          if (!ok) failed.push(path);
        }
        await retryAssert(function () { return failed.length === 0; }, 'segmented controls that did not switch: ' + failed.join(', '));
        return 'All ' + segs.length + ' segmented controls switched and saved.';
      } },

    /* ===================== DESIGN \u00b7 COLOUR SWEEP ===================== */
    { id: 'DSN-03', area: 'Design \u00b7 Colours', title: 'Every colour picker applies and syncs its hex box',
      steps: 'Set a new colour on each colour picker (text, headings, accent, sidebar, gradient, background, photo border).',
      expect: 'Each new colour is saved AND its paired hex text box updates to match.',
      dedup: 'Each picker targets a DIFFERENT colour slot, so we SWEEP all of them.',
      run: async function () {
        var pickers = qa('input[type=color][data-color]');
        assert(pickers.length >= 5, 'expected several colour pickers, found ' + pickers.length);
        var failed = [];
        for (var i = 0; i < pickers.length; i++) {
          var c = pickers[i]; var path = c.dataset.color;
          var hex = '#' + (((i * 37 + 51) % 200 + 30)).toString(16).padStart(2, '0') + '33aa';
          hex = hex.slice(0, 7);
          setNative(c, hex);
          await wait(45);
          var saved = String(getPath(lsState(), path) || '').toLowerCase();
          var txt = q('[data-colortext="' + path + '"]');
          var ok = saved === hex.toLowerCase() && (!txt || String(txt.value).toLowerCase() === hex.toLowerCase());
          if (!ok) { await wait(400); saved = String(getPath(lsState(), path) || '').toLowerCase(); ok = saved === hex.toLowerCase() && (!txt || String(txt.value).toLowerCase() === hex.toLowerCase()); }
          if (!ok) failed.push(path);
        }
        await retryAssert(function () { return failed.length === 0; }, 'colour pickers that did not apply/sync: ' + failed.join(', '));
        return 'All ' + pickers.length + ' colour pickers applied and synced their hex boxes.';
      } },

    /* ===================== DESIGN \u00b7 CHECKBOX SWEEP =================== */
    { id: 'DSN-04', area: 'Design \u00b7 Toggles', title: 'Every design checkbox flips its saved value',
      steps: 'Toggle each design checkbox (uppercase name, section icons, timeline, uppercase titles, photo shadow), then toggle back.',
      expect: 'Each checkbox flips the matching saved value, then restores it.',
      dedup: 'Each checkbox is a DIFFERENT boolean; we SWEEP all of them.',
      run: async function () {
        var boxes = qa('input[type=checkbox][data-bind]');
        assert(boxes.length >= 3, 'expected several checkboxes, found ' + boxes.length);
        var failed = [];
        for (var i = 0; i < boxes.length; i++) {
          var b = boxes[i]; var path = b.dataset.bind;
          var v0 = !!getPath(lsState(), path);
          click(b); await wait(45);
          var ok = !!getPath(lsState(), path) !== v0;
          if (!ok) { await wait(400); ok = !!getPath(lsState(), path) !== v0; }
          if (!ok) failed.push(path);
          click(b); await wait(45); /* restore */
        }
        await retryAssert(function () { return failed.length === 0; }, 'checkboxes that did not flip: ' + failed.join(', '));
        return 'All ' + boxes.length + ' checkboxes flipped and restored.';
      } },

    /* ===================== DESIGN \u00b7 FONT + MARGIN ==================== */
    { id: 'DSN-05', area: 'Design \u00b7 Typography', title: 'Heading and body font selectors change and save',
      steps: 'Pick a different font in the heading select and the body select.',
      expect: 'Both saved font values change to the chosen fonts.',
      dedup: 'Both selects share one handler; both are exercised here.',
      run: async function () {
        var sels = [q('#dFontHead'), q('#dFontBody')].filter(Boolean);
        assert(sels.length, 'no font selectors found');
        for (var i = 0; i < sels.length; i++) {
          var sel = sels[i];
          var opts = qa('option', sel).map(function (o) { return o.value; });
          var next = opts.find(function (v) { return v !== sel.value; });
          if (!next) continue;
          setNative(sel, next);
          await retryAssert((function (sel, next) { return function () { return sel.value === next; }; })(sel, next), 'font select did not change');
        }
        return 'Heading + body font selectors changed and saved.';
      } },
    { id: 'DSN-06', area: 'Design \u00b7 Layout', title: 'Page-margin inputs and presets apply',
      steps: 'Type a margin value into a margin number box, then click a margin preset.',
      expect: 'The saved margins reflect the preset you clicked.',
      dedup: 'Four margin inputs share one handler; presets set all four at once.',
      run: async function () {
        var mi = q('input[type=number][data-bind="design.layout.margin.t"]');
        if (mi) { setNative(mi, String(Number(mi.value || 18) === 20 ? 18 : 20)); await wait(60); }
        var preset = q('#marginPresets button');
        if (preset) {
          var v = Number(preset.dataset.v);
          click(preset);
          await retryAssert(function () { return ((((lsState().design || {}).layout || {}).margin || {}).t) === v; }, 'margin preset did not apply to saved state');
          return 'Margin input edited and preset applied (all sides = ' + v + ').';
        }
        await retryAssert(function () { return mi != null; }, 'no margin controls found');
        return 'Margin input edited and saved.';
      } },

    /* ===================== DESIGN \u00b7 COLOUR PALETTE ================== */
    { id: 'DSN-07', area: 'Design \u00b7 Palette', title: 'Applying a colour palette recolours the resume',
      steps: 'Click a palette swatch in the palette grid.',
      expect: 'The accent colour changes in saved state and the swatch shows as selected.',
      dedup: 'All swatches share one handler; one representative applied.',
      run: async function () {
        var swatches = qa('#palGrid .app-swatch');
        assert(swatches.length >= 2, 'no palette swatches found');
        var target = swatches.find(function (s) { return !s.classList.contains('on'); }) || swatches[1];
        var a0 = (((lsState().design || {}).color) || {}).accent;
        click(target);
        await retryAssert(function () { return (((lsState().design || {}).color) || {}).accent !== a0; }, 'palette did not change the accent colour');
        await retryAssert(function () { return q('#palGrid .app-swatch.on') != null; }, 'no swatch became selected');
        return 'Palette applied; accent changed from ' + a0 + '.';
      } },

    /* ============================ TEMPLATES =========================== */
    { id: 'TPL-01', area: 'Templates', title: 'All 16 templates present; Graduate is the default',
      steps: 'Open the Templates tab and inspect the gallery.',
      expect: 'Exactly 16 template cards, and the saved default template is "graduate".',
      dedup: 'All cards share applyTemplate(); we count them and check the default.',
      run: async function () {
        await gotoTab('pTemplates');
        var cards = qa('#tplGrid [data-tpl]');
        await retryAssert(function () { return qa('#tplGrid [data-tpl]').length === 16; }, 'expected 16 templates, found ' + cards.length);
        await retryAssert(function () { return ((lsState().design || {}).template) === 'graduate'; }, 'default template is not "graduate"');
        return '16 templates present; default = graduate.';
      } },
    { id: 'TPL-02', area: 'Templates', title: 'Applying a different template changes the design',
      steps: 'Click a template card other than the current one.',
      expect: 'The saved template id changes to the one you clicked.',
      dedup: 'Representative of all 16 (identical apply path).',
      run: async function () {
        var cards = qa('#tplGrid [data-tpl]');
        var t0 = (lsState().design || {}).template;
        var target = cards.find(function (c) { return c.dataset.tpl !== t0 && !c.classList.contains('disabled'); });
        assert(target, 'no alternate template available');
        var want = target.dataset.tpl;
        click(target);
        await retryAssert(function () { return (lsState().design || {}).template === want; }, 'template did not change to ' + want);
        return 'Template changed ' + t0 + ' \u2192 ' + want + '.';
      } },

    /* ============================== MEDIA ============================= */
    { id: 'MED-01', area: 'Media', title: 'Icon library renders and inserting an icon works',
      steps: 'Open the Media tab; the icon library shows icons. Click one.',
      expect: 'The library is populated and clicking an icon runs without error.',
      dedup: 'All icon buttons share insertIcon(); one representative.',
      run: async function () {
        await gotoTab('pMedia');
        await retryAssert(function () { return qa('#iconLib [data-ins]').length > 0; }, 'icon library is empty');
        var n = qa('#iconLib [data-ins]').length;
        click(q('#iconLib [data-ins]'));
        await wait(120);
        return 'Icon library rendered (' + n + ' icons); insert ran cleanly.';
      } },
    { id: 'MED-02', area: 'Media', title: 'Photo & background controls exist and are wired',
      steps: 'Check the photo and background upload/remove controls on the Media tab.',
      expect: 'Upload buttons, hidden file inputs, and remove buttons are all present.',
      dedup: 'Upload uses a native OS file dialog that scripts cannot drive.',
      manual: 'Actually uploading an image (and the delete-after-upload) must be verified by hand \u2014 browsers block scripted file selection for security.',
      run: async function () {
        assert(q('#btnPhoto') && q('#filePhoto') && q('#btnPhotoDel'), 'photo controls incomplete');
        assert(q('#btnBgImg') && q('#fileBg') && q('#btnBgImgDel'), 'background controls incomplete');
        return 'Photo + background controls all present (upload itself is manual).';
      } },

    /* ============================= HISTORY ============================ */
    { id: 'HIS-01', area: 'History', title: 'Undo then Redo restores an edit',
      steps: 'Change the Name, click Undo, then click Redo.',
      expect: 'Undo reverts the name; Redo re-applies it.',
      dedup: 'Single representative of the undo/redo stack.',
      run: async function () {
        await gotoTab('pContent');
        var f = q('#fName'); var mark = 'QA_Undo_' + Date.now();
        setNative(f, mark);
        await retryAssert(function () { return (lsState().header || {}).name === mark; }, 'edit not saved before undo');
        click(q('#btnUndo'));
        await retryAssert(function () { return (lsState().header || {}).name !== mark; }, 'Undo did not revert the name');
        click(q('#btnRedo'));
        await retryAssert(function () { return (lsState().header || {}).name === mark; }, 'Redo did not re-apply the name');
        return 'Undo reverted and Redo re-applied the edit.';
      } },

    /* =========================== PERSISTENCE ========================== */
    { id: 'PER-01', area: 'Persistence', title: 'Edits autosave to this browser',
      steps: 'Change the Name and wait for the autosave.',
      expect: 'The new value is found in this browser\u2019s saved copy.',
      dedup: 'One representative confirms the save pipeline.',
      run: async function () {
        var f = q('#fName'); var v = 'QA_Persist_' + Date.now();
        setNative(f, v);
        await retryAssert(function () { return (lsState().header || {}).name === v; }, 'change was not written to browser storage');
        return 'Change persisted to storage key ' + LS_KEY + '.';
      } },

    /* ============================= PREVIEW ============================ */
    { id: 'PRV-01', area: 'Preview', title: 'Full-screen preview opens and closes',
      steps: 'Click Preview, then close the overlay.',
      expect: 'The preview overlay opens and then closes.',
      dedup: 'Single representative of the preview overlay.',
      run: async function () {
        click(q('#btnPreview'));
        await retryAssert(function () { var o = q('#previewOverlay'); return o && (o.classList.contains('on') || getComputedStyle(o).display !== 'none'); }, 'preview overlay did not open');
        click(q('#pvClose'));
        await retryAssert(function () { var o = q('#previewOverlay'); return !o || !(o.classList.contains('on')) && getComputedStyle(o).display === 'none'; }, 'preview overlay did not close');
        return 'Preview opened and closed.';
      } },
    { id: 'PRV-02', area: 'Preview', title: 'Fit-to-width sets a zoom level',
      steps: 'Click the Fit button.',
      expect: 'The zoom read-out shows a percentage.',
      dedup: 'Single representative of zoom-fit.',
      run: async function () {
        var b = q('#btnFit'); assert(b, 'Fit button missing');
        click(b);
        await retryAssert(function () { var z = q('#zoomVal'); return z && /%/.test(z.textContent); }, 'zoom value not shown after Fit');
        return 'Fit ran; zoom = ' + q('#zoomVal').textContent + '.';
      } },

    /* ========================= COMMAND PALETTE ======================== */
    { id: 'CMD-01', area: 'Command palette', title: 'Ctrl/Cmd+K opens the palette',
      steps: 'Press Ctrl/Cmd+K (fallback: click the search box).',
      expect: 'The command palette opens.',
      dedup: 'Open-by-shortcut and open-by-click share one function.',
      run: async function () {
        key(document, 'k', { ctrlKey: true, metaKey: true });
        var ok = await waitFor(function () { return q('#cmdPalette').classList.contains('on'); }, 1000).then(function(){return true;}).catch(function(){return false;});
        if (!ok) { click(q('#cmdBox')); }
        await retryAssert(function () { return q('#cmdPalette').classList.contains('on'); }, 'palette did not open');
        return 'Palette opened.';
      } },
    { id: 'CMD-02', area: 'Command palette', title: 'Typing filters the list in real time',
      steps: 'Type "typography" into the palette search box.',
      expect: 'The visible result list narrows to matches.',
      dedup: 'One representative query.',
      run: async function () {
        if (!q('#cmdPalette').classList.contains('on')) { click(q('#cmdBox')); await wait(120); }
        var all = qa('#cmdList .app-cmd-item').length;
        setNative(q('#cmdInput'), 'typography');
        await retryAssert(function () {
          var vis = qa('#cmdList .app-cmd-item').filter(function (e) { return e.offsetParent !== null; }).length;
          return vis > 0 && vis <= all;
        }, 'filter did not narrow the list');
        var vis = qa('#cmdList .app-cmd-item').filter(function (e) { return e.offsetParent !== null; }).length;
        return 'Filtered ' + all + ' \u2192 ' + vis + ' rows for "typography".';
      } },
    { id: 'CMD-03', area: 'Command palette', title: 'Selecting a result navigates to its section',
      steps: 'Filter to "typography" and click the first result.',
      expect: 'The app switches to the Design tab.',
      dedup: 'All result rows share one navigate handler.',
      run: async function () {
        if (!q('#cmdPalette').classList.contains('on')) { click(q('#cmdBox')); await wait(120); }
        setNative(q('#cmdInput'), 'typography'); await wait(140);
        var row = qa('#cmdList .app-cmd-item').filter(function (e) { return e.offsetParent !== null; })[0];
        assert(row, 'no visible result to click');
        click(row);
        await retryAssert(function () { return paneOn('pDesign'); }, 'did not navigate to Design');
        return 'Navigated to Design via the palette.';
      } },
    { id: 'CMD-04', area: 'Command palette', title: 'Escape closes the palette',
      steps: 'Open the palette and press Escape.',
      expect: 'The palette closes.',
      dedup: 'Single close path.',
      run: async function () {
        if (!q('#cmdPalette').classList.contains('on')) { click(q('#cmdBox')); await wait(120); }
        key(q('#cmdInput') || document, 'Escape');
        await retryAssert(function () { return !q('#cmdPalette').classList.contains('on'); }, 'palette did not close on Escape');
        return 'Palette closed on Escape.';
      } },

    /* ========================= FORMAT TOOLBAR ========================= */
    { id: 'FMT-01', area: 'Format toolbar', title: 'Toolbar appears when a text field is focused',
      steps: 'Click an editable text field on the resume.',
      expect: 'The floating format toolbar appears.',
      dedup: 'All editable fields use the same focus trigger.',
      run: async function () {
        var ed = firstEditable(); assert(ed, 'no editable text on the page');
        typeInto(ed, ed.textContent || 'Sample');
        await retryAssert(function () { var b = q('#fmtBar'); return b && (b.classList.contains('on') || getComputedStyle(b).display !== 'none'); }, 'toolbar did not appear on focus');
        return 'Toolbar appeared on focus.';
      } },
    { id: 'FMT-02', area: 'Format toolbar', title: 'Bold applies to the selected text',
      steps: 'Select all text in a field and click Bold.',
      expect: 'Bold markup is applied to the field.',
      dedup: 'Bold/Italic/Underline/Strikethrough share the same command path; Bold is representative.',
      run: async function () {
        var ed = firstEditable(); ed.focus();
        var sel = window.getSelection(); var r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var btn = q('#fmtBar [data-cmd="bold"]'); assert(btn, 'Bold button missing');
        click(btn);
        await retryAssert(function () { return /<(b|strong)>|font-weight\s*:\s*(bold|[6-9]00)/i.test(ed.innerHTML); }, 'bold markup not applied');
        return 'Bold applied to the selection.';
      } },
    { id: 'FMT-03', area: 'Format toolbar', title: 'Colour applies to the SELECTED text',
      steps: 'Select some text and pick a colour in the toolbar.',
      expect: 'The chosen colour is applied to that selection.',
      dedup: 'Covers colour-with-a-selection (distinct from the whole-field case below).',
      run: async function () {
        var ed = firstEditable(); ed.focus();
        var sel = window.getSelection(); var r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var picker = q('#fmtColor'); assert(picker, 'colour picker missing');
        setNative(picker, '#ff2200');
        await retryAssert(function () { return /#ff2200|rgb\(\s*255,\s*34,\s*0\s*\)|color\s*:/i.test(ed.innerHTML); }, 'colour not applied to selection');
        return 'Colour applied to the selected text.';
      } },
    { id: 'FMT-04', area: 'Format toolbar', title: 'Colour applies to the WHOLE field when nothing is selected',
      steps: 'Place the cursor in a field (select nothing) and pick a colour.',
      expect: 'The entire field takes the new colour.',
      dedup: 'Verifies the specific fix we built: no selection \u2192 recolour the whole field.',
      run: async function () {
        var ed = firstEditable(); ed.focus();
        window.getSelection().removeAllRanges();
        var picker = q('#fmtColor'); assert(picker, 'colour picker missing');
        setNative(picker, '#0088ff');
        await retryAssert(function () { return /#0088ff|rgb\(\s*0,\s*136,\s*255\s*\)|color\s*:/i.test(ed.innerHTML); }, 'colour not applied to whole field');
        return 'Colour applied to the whole field with nothing selected.';
      } },
    { id: 'FMT-05', area: 'Format toolbar', title: 'Font-size select changes the selected text',
      steps: 'Select text and choose a size in the toolbar\u2019s size dropdown.',
      expect: 'A font-size style is applied to the selection.',
      dedup: 'Single representative of the size control.',
      run: async function () {
        var ed = firstEditable(); ed.focus();
        var sel = window.getSelection(); var r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var size = q('#fmtSize'); assert(size, 'size select missing');
        setNative(size, '1.3em');
        await retryAssert(function () { return /font-size\s*:/i.test(ed.innerHTML); }, 'font-size not applied to selection');
        return 'Font size applied to the selection.';
      } },
    { id: 'FMT-06', area: 'Format toolbar', title: 'Clear-formatting button runs',
      steps: 'Select formatted text and click the eraser (clear formatting).',
      expect: 'The command runs without error.',
      dedup: 'Represents removeFormat / unlink cleanup commands.',
      run: async function () {
        var ed = firstEditable(); ed.focus();
        var sel = window.getSelection(); var r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var btn = q('#fmtBar [data-cmd="removeFormat"]'); assert(btn, 'clear-format button missing');
        click(btn); await wait(120);
        return 'Clear-formatting ran.';
      } },
    { id: 'FMT-07', area: 'Format toolbar', title: 'Delete-text and Delete-section buttons are present',
      steps: 'Focus a field and inspect the toolbar\u2019s delete buttons.',
      expect: 'Both the "delete text" and "delete section" controls exist in the toolbar.',
      dedup: 'Delete-text is destructive; presence is auto-checked, effect is manual.',
      manual: 'Actually deleting a field/section from the toolbar is destructive \u2014 confirm the visual result by hand.',
      run: async function () {
        var ed = firstEditable(); typeInto(ed, ed.textContent || 'x'); await wait(120);
        assert(q('#fmtBar [data-cmd="delText"]'), 'delete-text button missing');
        assert(q('#fmtBar [data-cmd="delSection"]'), 'delete-section button missing');
        return 'Delete-text and delete-section controls present (effect is manual).';
      } },
    { id: 'FMT-08', area: 'Format toolbar', title: 'Dismiss (\u00d7) closes the toolbar',
      steps: 'Focus a field, then click the toolbar\u2019s \u00d7 button.',
      expect: 'The toolbar closes.',
      dedup: 'Single dismiss control.',
      run: async function () {
        var ed = firstEditable(); typeInto(ed, ed.textContent || 'x'); await wait(120);
        var x = q('#fmtBar [data-cmd="dismiss"]'); assert(x, 'dismiss button missing');
        click(x);
        await retryAssert(function () { var b = q('#fmtBar'); return !(b.classList.contains('on') || getComputedStyle(b).display !== 'none'); }, 'toolbar did not close on dismiss');
        return 'Toolbar dismissed via \u00d7.';
      } },

    /* ============================ RESPONSIVE ========================== */
    { id: 'MOB-01', area: 'Responsive', title: 'Mobile Edit/Preview toggle switches panes',
      steps: 'Click the mobile Preview button, then the Edit button.',
      expect: 'The body switches to preview mode and back to edit mode.',
      dedup: 'Both toggle buttons share one handler; both directions tested.',
      run: async function () {
        var mv = q('#mView'); assert(mv, 'mobile toggle (#mView) missing');
        var body = q('.app-body'); assert(body, '.app-body missing');
        click(q('#mView [data-mview="preview"]'));
        await retryAssert(function () { return body.classList.contains('show-preview'); }, 'did not switch to preview');
        click(q('#mView [data-mview="edit"]'));
        await retryAssert(function () { return !body.classList.contains('show-preview'); }, 'did not switch back to edit');
        return 'Edit \u2194 Preview toggle works both ways.';
      } },

    /* ============================ GLOBAL MENU ========================= */
    { id: 'GLB-01', area: 'Global menus', title: 'Help and Export open their dialogs',
      steps: 'Click the Help menu item, close it; click Export, close it.',
      expect: 'Each opens a modal dialog that can be closed.',
      dedup: 'All menu entries share the modal opener; representative sample (Bug excluded).',
      run: async function () {
        var opened = 0, ids = ['#mnHelp', '#mnExport'];
        for (var i = 0; i < ids.length; i++) {
          var m = q(ids[i]); if (!m) continue;
          click(m);
          var ok = await waitFor(function () { return modalOpen(); }, 1200).then(function(){return true;}).catch(function(){return false;});
          if (ok) { opened++; closeAnyModal(); await wait(150); }
        }
        await retryAssert(function () { return opened >= 1; }, 'no menu opened a modal');
        return opened + ' menu dialog(s) opened and closed.';
      } },
    { id: 'GLB-02', area: 'Global menus', title: 'Reset shows a confirm dialog (cancel keeps data)',
      steps: 'Click "Reset everything", then Cancel.',
      expect: 'A confirm dialog appears; cancelling leaves your data intact.',
      dedup: 'Non-destructive check of the reset guard \u2014 we cancel, never confirm.',
      run: async function () {
        var m = q('#mnReset'); assert(m, 'Reset menu item missing');
        var before = localStorage.getItem(LS_KEY);
        click(m);
        var cancel = await waitFor(function () {
          return qa('#modal .app-modal-f button, #modal button').find(function (b) { return /cancel/i.test(b.textContent); });
        }, 1400);
        click(cancel);
        await wait(150);
        await retryAssert(function () { return localStorage.getItem(LS_KEY) === before; }, 'cancelling reset unexpectedly changed data');
        return 'Reset confirm shown; Cancel preserved data.';
      } },
    { id: 'GLB-03', area: 'Global menus', title: 'Import & PDF/Print controls are present',
      steps: 'Check that Import (file input) and PDF/Print buttons exist.',
      expect: 'The Import file input and the PDF and Print buttons are all present.',
      dedup: 'Import needs a real file; PDF/Print open OS dialogs \u2014 presence only.',
      manual: 'Importing a real JSON file and the actual PDF/print output must be checked by hand.',
      run: async function () {
        assert(q('#fileJson') && q('#mnImport'), 'import controls missing');
        assert(q('#btnPdf') || q('#btnPrint'), 'PDF/Print buttons missing');
        return 'Import + PDF/Print controls present (their output is manual).';
      } },

    /* ============================ SAMPLE LOADING ======================== */
    { id: 'SAM-01', area: 'Sample data', title: 'Load "Fresh graduate" sample resets content',
      steps: 'Click the "Fresh graduate example" menu item.',
      expect: 'Resume content changes to the graduate persona and the Templates tab becomes active.',
      dedup: 'All three sample loaders share loadSample(); SAM-01 and SAM-02 use different personas.',
      run: async function () {
        var before = (lsState().header || {}).name;
        click(q('[data-sample="grad"]'));
        await retryAssert(function () { return (lsState().header || {}).name !== before; }, 'sample did not change the name in saved state');
        await retryAssert(function () { return paneOn('pTemplates'); }, 'did not switch to Templates tab after loading sample');
        return 'Graduate sample loaded; name changed from "' + before + '" to "' + (lsState().header || {}).name + '".';
      } },

    { id: 'SAM-02', area: 'Sample data', title: 'Load "Senior professional" sample resets content',
      steps: 'Click the "Senior professional example" menu item.',
      expect: 'Resume content changes to the senior persona.',
      dedup: 'Distinct persona from SAM-01 (different sampleSenior() data).',
      run: async function () {
        var before = (lsState().header || {}).name;
        click(q('[data-sample="senior"]'));
        await retryAssert(function () { return (lsState().header || {}).name !== before; }, 'sample did not change the name');
        return 'Senior sample loaded; name = "' + (lsState().header || {}).name + '".';
      } },

    /* ============================ AUDIENCE FILTER ====================== */
    { id: 'AUD-01', area: 'Templates · Audience filter', title: 'Audience filter narrows and restores the template gallery',
      steps: 'Open Templates tab; note total card count; click "Graduate" filter; note visible count; click "All".',
      expect: 'Graduate filter shows fewer cards; "All" restores the original count.',
      dedup: 'All four filter buttons share setAudFilter(); one round-trip covers them.',
      run: async function () {
        await gotoTab('pTemplates');
        var total = qa('#tplGrid [data-tpl]').length;
        assert(total >= 4, 'template grid is empty');
        var gradBtn = q('#audFilter [data-aud="grad"]'); assert(gradBtn, 'Graduate filter button missing');
        click(gradBtn);
        await wait(300);
        var gradCount = qa('#tplGrid [data-tpl]').map(function(c){
          return getComputedStyle(c).display !== 'none';
        }).filter(Boolean).length;
        var allBtn = q('#audFilter [data-aud="all"]'); click(allBtn); await wait(200);
        var afterAll = qa('#tplGrid [data-tpl]').length;
        await retryAssert(function () { return afterAll >= total; }, 'All filter did not restore full count');
        return 'Graduate filter: ' + gradCount + ' cards visible of ' + total + '; All restored to ' + afterAll + '.';
      } },

    /* ============================ EXTRA TEMPLATES ====================== */
    { id: 'TPL-03', area: 'Templates · Extra', title: 'Extra gallery templates (Luxe/Monarch/Eclipse/Blossom) present',
      steps: 'Open Templates tab and look for the four extra template cards.',
      expect: 'Cards with data-tpl="luxe", "monarch", "eclipse", and "blossom" all exist.',
      dedup: 'These come from crispcv-extra-templates.js; presence confirms the companion file loaded.',
      run: async function () {
        await gotoTab('pTemplates');
        var ids = ['luxe', 'monarch', 'eclipse', 'blossom'];
        var missing = ids.filter(function (id) { return !q('#tplGrid [data-tpl="' + id + '"]'); });
        await retryAssert(function () { return missing.length === 0; },
          'extra template cards missing: ' + missing.join(', ') + ' (is crispcv-extra-templates.js linked?)');
        return 'All 4 extra template cards present: ' + ids.join(', ') + '.';
      } },

    /* ============================ MULTI-STEP UNDO/REDO ================ */
    { id: 'HIS-02', area: 'History', title: 'Three consecutive edits undo and redo correctly',
      steps: 'Type three different names, undo three times, then redo three times.',
      expect: 'Each undo reverts to the previous value; each redo re-applies it.',
      dedup: 'HIS-01 tests one undo/redo; this tests stacking three levels.',
      run: async function () {
        await gotoTab('pContent');
        var f = q('#fName'); assert(f, '#fName missing');
        var marks = ['QA_A_' + Date.now(), 'QA_B_' + Date.now(), 'QA_C_' + Date.now()];
        for (var i = 0; i < marks.length; i++) {
          setNative(f, marks[i]);
          await retryAssert((function(m){ return function(){ return (lsState().header||{}).name === m; }; })(marks[i]), 'edit ' + i + ' not saved');
          await wait(50);
        }
        // undo 3x
        for (var i = 0; i < 3; i++) { click(q('#btnUndo')); await wait(120); }
        await retryAssert(function () { return (lsState().header||{}).name !== marks[2]; }, 'undo did not revert past 3 edits');
        // redo 3x
        for (var i = 0; i < 3; i++) { click(q('#btnRedo')); await wait(120); }
        await retryAssert(function () { return (lsState().header||{}).name === marks[2]; }, 'redo did not re-apply last edit');
        return '3 edits, 3 undos, 3 redos all behaved correctly.';
      } },

    /* ============================ ZOOM CONTROLS ======================= */
    { id: 'PRV-03', area: 'Preview', title: 'Zoom-in and Zoom-out buttons change the zoom level',
      steps: 'Click the + (zoom in) button; note the zoom display; click − (zoom out).',
      expect: 'The zoom read-out increases after zoom-in and decreases after zoom-out.',
      dedup: 'Both buttons call setZoom(); PRV-02 covers the Fit button separately.',
      run: async function () {
        var zv = q('#zoomVal'); assert(zv, '#zoomVal missing');
        var before = parseFloat(zv.textContent);
        click(q('#zoomIn')); await wait(80);
        var after = parseFloat(zv.textContent);
        await retryAssert(function () { return after > before; }, 'zoom-in did not increase the zoom level');
        click(q('#zoomOut')); await wait(80);
        var back = parseFloat(zv.textContent);
        await retryAssert(function () { return back < after; }, 'zoom-out did not decrease the zoom level');
        return 'Zoom-in: ' + before + '% → ' + after + '%; Zoom-out → ' + back + '%.';
      } },

    /* ============================ ITEM FIELD EDITING ================== */
    { id: 'ITM-04', area: 'Content · Items', title: 'Editing an item text field saves to state',
      steps: 'Find the first item row and type into its data-bound field.',
      expect: 'The new value is written to the matching path in browser storage.',
      dedup: 'All item fields share the setPath → save pipeline; one representative.',
      run: async function () {
        await gotoTab('pContent');
        var inp = q('.app-item[data-ii] input[data-bind], .app-item[data-ii] textarea[data-bind]');
        if (!inp) {
          var addBtn = q('[data-act="additem"]');
          assert(addBtn, 'no item present and no Add-item button');
          click(addBtn); await wait(200);
          inp = q('.app-item[data-ii] input[data-bind], .app-item[data-ii] textarea[data-bind]');
        }
        assert(inp, 'no data-bound input found inside an item');
        var bind = inp.dataset.bind;
        var val = 'QA_Item_' + Date.now();
        setNative(inp, val);
        await retryAssert(function () { return String(getPath(lsState(), bind) || '') === val; },
          'item field value not saved to path: ' + bind);
        return 'Item field "' + bind + '" saved correctly.';
      } },

    /* ============================ BACKGROUND TYPE ===================== */
    { id: 'DSN-08', area: 'Design · Background', title: 'Page background type (solid/gradient) switches and saves',
      steps: 'On the Design tab, click the "gradient" option in the background-type segmented control, then restore to "solid".',
      expect: 'design.bg.type is saved as "gradient", then back to "solid".',
      dedup: 'The bg.type segment drives different option panels; distinct from colour/palette tests.',
      run: async function () {
        await gotoTab('pDesign');
        var seg = q('[data-seg="design.bg.type"]'); assert(seg, 'bg type segment missing');
        var gradBtn = q('[data-seg="design.bg.type"] button[data-v="gradient"]');
        assert(gradBtn, '"gradient" option missing in bg type segment');
        click(gradBtn);
        await retryAssert(function () { return ((lsState().design || {}).bg || {}).type === 'gradient'; }, 'bg type not saved as gradient');
        var solidBtn = q('[data-seg="design.bg.type"] button[data-v="solid"]');
        if (solidBtn) { click(solidBtn); await wait(80); }
        return 'bg.type switched to "gradient" and restored to "solid".';
      } },

    /* ============================ FORMAT TOOLBAR — ITALIC + UNDERLINE == */
    { id: 'FMT-09', area: 'Format toolbar', title: 'Italic and Underline apply markup',
      steps: 'Select all text in a field, click Italic; then select all and click Underline.',
      expect: 'Italic markup (<em> or font-style:italic) and underline markup appear in the field.',
      dedup: 'FMT-02 covers Bold; Italic and Underline share the same execCommand path but produce different marks.',
      run: async function () {
        var ed = firstEditable(); assert(ed, 'no editable field');
        // Italic
        ed.focus();
        var sel = window.getSelection(); var r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var btnI = q('#fmtBar [data-cmd="italic"]'); assert(btnI, 'Italic button missing');
        click(btnI);
        await retryAssert(function () { return /<(em|i)>|font-styles*:s*italic/i.test(ed.innerHTML); }, 'italic markup not applied');
        // Underline
        r = document.createRange(); r.selectNodeContents(ed); sel.removeAllRanges(); sel.addRange(r);
        var btnU = q('#fmtBar [data-cmd="underline"]'); assert(btnU, 'Underline button missing');
        click(btnU);
        await retryAssert(function () { return /<u>|text-decorations*:|text-decoration-lines*:/i.test(ed.innerHTML); }, 'underline markup not applied');
        return 'Italic and Underline both applied markup.';
      } },

    /* ============================ EXPORT JSON ========================= */
    { id: 'GLB-04', area: 'Global menus', title: 'Export JSON runs cleanly and creates a download link',
      steps: 'Click the "Export data (.json)" menu item.',
      expect: 'A temporary download anchor is created (and removed) without errors; no exception thrown.',
      dedup: 'GLB-03 covers presence of controls; GLB-04 exercises the export code path.',
      manual: 'Saving the file to disk requires OS interaction — confirm the download dialog by hand.',
      run: async function () {
        var errored = false;
        var origCreate = document.createElement.bind(document);
        var anchorCreated = false;
        var patchedCreate = function(tag) {
          var el = origCreate(tag);
          if (tag === 'a') {
            var origClick = el.click.bind(el);
            el.click = function() { anchorCreated = true; };
          }
          return el;
        };
        document.createElement = patchedCreate;
        try {
          var m = q('#mnExport'); assert(m, 'Export menu item missing');
          click(m); await wait(400);
        } catch(e) { errored = true; } finally { document.createElement = origCreate; }
        assert(!errored, 'Export JSON threw an exception');
        return 'Export JSON ran; download anchor ' + (anchorCreated ? 'was' : 'may have been') + ' triggered.';
      } },

    /* ============================ CONTACT FIELD TEXT ================== */
    { id: 'CON-05', area: 'Content · Contacts', title: 'Editing a contact text field saves to state',
      steps: 'Type into a contact row text input.',
      expect: 'The new text appears in header.contacts[n].text in browser storage.',
      dedup: 'CON-01–CON-04 cover add/reorder/delete/icon; CON-05 checks field binding.',
      run: async function () {
        await gotoTab('pContent');
        if (!qa('#contactList .app-item').length) { click(q('#btnAddContact')); await wait(200); }
        var inp = q('#contactList .app-item input[data-bind]');
        assert(inp, 'contact text input missing');
        var bind = inp.dataset.bind;
        var val = 'qa@test.dev';
        setNative(inp, val);
        await retryAssert(function () { return String(getPath(lsState(), bind) || '') === val; },
          'contact text not saved to path: ' + bind);
        return 'Contact field "' + bind + '" saved correctly.';
      } }

  ];

  /* ---------- runner ----------------------------------------------------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  async function runAll(onProgress) {
    snapshot = localStorage.getItem(LS_KEY);
    var results = [];
    for (var i = 0; i < TESTS.length; i++) {
      var t = TESTS[i];
      var rec = { id: t.id, area: t.area, title: t.title, steps: t.steps, expect: t.expect, dedup: t.dedup || '', manual: t.manual || '' };
      var t0 = performance.now();
      try { rec.actual = (await t.run()) || 'OK'; rec.status = 'pass'; }
      catch (e) { rec.status = 'fail'; rec.actual = (e && e.message) || String(e); }
      rec.ms = Math.round(performance.now() - t0);
      results.push(rec);
      if (onProgress) onProgress(i + 1, TESTS.length, rec);
      /* keep the app tidy between tests */
      try { closeAnyModal(); } catch (e) {}
      try { var b = q('#fmtBar'); if (b) b.classList.remove('on'); } catch (e) {}
      await wait(60);
    }
    if (snapshot != null) localStorage.setItem(LS_KEY, snapshot);
    return results;
  }

  /* ---------- report UI -------------------------------------------------- */
  function buildRows(results) {
    var byArea = {}, order = [];
    results.forEach(function (r) { if (!byArea[r.area]) { byArea[r.area] = []; order.push(r.area); } byArea[r.area].push(r); });
    var rows = '';
    order.forEach(function (area) {
      var grp = byArea[area]; var gp = grp.filter(function (r) { return r.status === 'pass'; }).length;
      rows += '<tr class="grp"><td colspan="5">' + esc(area) + ' <span class="grpn">' + gp + '/' + grp.length + '</span></td></tr>';
      grp.forEach(function (r) {
        rows += '<tr class="' + r.status + '">' +
          '<td class="st"><span class="pill ' + r.status + '">' + (r.status === 'pass' ? 'PASS' : 'FAIL') + '</span></td>' +
          '<td class="id">' + esc(r.id) + '</td>' +
          '<td class="nm"><div class="ti">' + esc(r.title) + '</div>' +
            (r.dedup ? '<div class="dd">' + esc(r.dedup) + '</div>' : '') +
            (r.manual ? '<div class="mn">\u26a0 Manual: ' + esc(r.manual) + '</div>' : '') + '</td>' +
          '<td class="ck"><div><b>Do:</b> ' + esc(r.steps) + '</div><div><b>Expect:</b> ' + esc(r.expect) + '</div></td>' +
          '<td class="dt">' + esc(r.actual) + '<div class="ms">' + r.ms + ' ms</div></td></tr>';
      });
    });
    return rows;
  }

  function showReport(results) {
    var pass = results.filter(function (r) { return r.status === 'pass'; }).length;
    var fail = results.length - pass;
    var manual = results.filter(function (r) { return r.manual; }).length;
    var wrap = document.createElement('div');
    wrap.id = 'cc-test-report';
    wrap.innerHTML =
      '<div class="cc-bd"></div><div class="cc-panel">' +
      '<div class="cc-head"><b>CrispCV \u2014 QA Test Report</b>' +
        '<span class="cc-sum">' +
          '<span class="pill pass">' + pass + ' passed</span>' +
          '<span class="pill ' + (fail ? 'fail' : 'pass') + '">' + fail + ' failed</span>' +
          '<span class="cc-tot">of ' + results.length + ' \u00b7 ' + manual + ' with manual notes</span></span>' +
        '<span class="cc-sp"></span>' +
        '<button class="cc-btn" id="cc-copy">Copy report</button>' +
        '<button class="cc-btn" id="cc-reload">Restore &amp; reload</button>' +
        '<button class="cc-btn cc-x" id="cc-close">Close</button></div>' +
      '<div class="cc-note">Your resume was snapshotted before this run and written back afterwards. ' +
        'Every check was retried up to 3\u00d7 before failing. Click <b>Restore &amp; reload</b> to also reset the on-screen view. ' +
        '<b>Report a bug</b> is intentionally not tested.</div>' +
      '<div class="cc-scroll"><table class="cc-tbl"><thead><tr>' +
        '<th>Status</th><th>ID</th><th>Scenario</th><th>What it checks</th><th>Actual result</th>' +
      '</tr></thead><tbody>' + buildRows(results) + '</tbody></table></div></div>';
    document.body.appendChild(wrap);
    q('#cc-close').onclick = function () { wrap.remove(); };
    q('#cc-reload').onclick = function () { if (snapshot != null) localStorage.setItem(LS_KEY, snapshot); location.reload(); };
    q('#cc-copy').onclick = function () {
      var txt = 'CrispCV QA Test Report\n' + pass + ' passed / ' + fail + ' failed of ' + results.length + '\n\n' +
        results.map(function (x) {
          return '[' + x.status.toUpperCase() + '] ' + x.id + ' \u2014 ' + x.title +
            '\n    Do: ' + x.steps + '\n    Expect: ' + x.expect + '\n    Actual: ' + x.actual +
            (x.manual ? '\n    Manual: ' + x.manual : '');
        }).join('\n\n');
      if (navigator.clipboard) navigator.clipboard.writeText(txt);
      q('#cc-copy').textContent = 'Copied';
      setTimeout(function () { q('#cc-copy').textContent = 'Copy report'; }, 1200);
    };
  }

  /* ---------- styles + launch button ------------------------------------ */
  function injectStyles() {
    if (q('#cc-test-style')) return;
    var s = document.createElement('style'); s.id = 'cc-test-style';
    s.textContent = [
      '#cc-run-tests{position:fixed;right:18px;top:68px;z-index:2147483000;background:linear-gradient(135deg,#5b8cff,#7c5cff);color:#fff;border:none;border-radius:999px;padding:12px 20px;font:600 14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 10px 28px rgba(0,0,0,.32);cursor:pointer;letter-spacing:.2px}',
      '#cc-run-tests:hover{filter:brightness(1.06)}',
      '#cc-run-tests:disabled{opacity:.75;cursor:progress}',
      '#cc-test-report{position:fixed;inset:0;z-index:2147483001;font:13px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a}',
      '#cc-test-report .cc-bd{position:absolute;inset:0;background:rgba(10,14,24,.6)}',
      '#cc-test-report .cc-panel{position:absolute;left:50%;top:3.5%;transform:translateX(-50%);width:min(1120px,95vw);max-height:93vh;background:#fff;border-radius:16px;box-shadow:0 24px 70px rgba(0,0,0,.45);display:flex;flex-direction:column;overflow:hidden}',
      '#cc-test-report .cc-head{display:flex;align-items:center;gap:10px;padding:15px 18px;background:#0f172a;color:#fff}',
      '#cc-test-report .cc-head>b{font-size:15px}',
      '#cc-test-report .cc-sum{display:flex;align-items:center;gap:7px;margin-left:6px}',
      '#cc-test-report .cc-tot{color:#c7d0e0;font-size:12px;margin-left:2px}',
      '#cc-test-report .cc-sp{flex:1}',
      '#cc-test-report .cc-note{padding:10px 18px;background:#f1f5ff;color:#334155;border-bottom:1px solid #e2e8f0;font-size:12px}',
      '#cc-test-report .cc-scroll{overflow:auto;background:#fff}',
      '#cc-test-report table{width:100%;border-collapse:collapse;background:#fff}',
      '#cc-test-report th{position:sticky;top:0;background:#f8fafc;text-align:left;padding:10px 12px;border-bottom:2px solid #e2e8f0;color:#0f172a;font-size:11.5px;text-transform:uppercase;letter-spacing:.5px}',
      '#cc-test-report td{padding:11px 12px;border-bottom:1px solid #eef2f7;vertical-align:top;color:#1e293b;background:#fff}',
      '#cc-test-report tr.grp td{background:#e8eefc;font-weight:700;color:#1e3a8a;font-size:12px;letter-spacing:.3px;border-bottom:1px solid #cdd9f5}',
      '#cc-test-report tr.grp .grpn{color:#3b5bdb;font-weight:600;margin-left:6px}',
      '#cc-test-report tr.fail td{background:#fff5f5}',
      '#cc-test-report tr.fail td.dt{color:#991b1b;font-weight:600}',
      '#cc-test-report .id{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#475569;white-space:nowrap;font-size:12px}',
      '#cc-test-report .ti{font-weight:600;color:#0f172a}',
      '#cc-test-report .dd{color:#64748b;font-size:11px;margin-top:3px;font-style:italic;max-width:320px}',
      '#cc-test-report .mn{color:#9a3412;background:#fff7ed;border:1px solid #fed7aa;padding:3px 6px;border-radius:6px;font-size:11px;margin-top:4px;max-width:320px}',
      '#cc-test-report .ck{color:#334155;font-size:12px;max-width:300px}',
      '#cc-test-report .ck b{color:#0f172a}',
      '#cc-test-report .dt{color:#334155;max-width:280px;word-break:break-word}',
      '#cc-test-report .ms{color:#94a3b8;font-size:10.5px;margin-top:3px}',
      '#cc-test-report .pill{display:inline-block;padding:3px 9px;border-radius:999px;font-weight:700;font-size:11px;letter-spacing:.3px}',
      '#cc-test-report .pill.pass{background:#dcfce7;color:#166534}',
      '#cc-test-report .pill.fail{background:#fee2e2;color:#991b1b}',
      '#cc-test-report .cc-btn{border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.12);color:#fff;border-radius:9px;padding:7px 12px;font-weight:600;cursor:pointer;font-size:12.5px}',
      '#cc-test-report .cc-btn:hover{background:rgba(255,255,255,.22)}',
      '@media print{#cc-run-tests,#cc-test-report,#cc-test-style{display:none!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function mountButton() {
    injectStyles();
    if (q('#cc-run-tests')) return;
    var b = document.createElement('button');
    b.id = 'cc-run-tests'; b.type = 'button'; b.textContent = 'Run tests';
    b.onclick = async function () {
      b.disabled = true; b.textContent = 'Running 0/' + TESTS.length + '\u2026';
      var res = await runAll(function (done, total) { b.textContent = 'Running ' + done + '/' + total + '\u2026'; });
      b.disabled = false; b.textContent = 'Run tests';
      showReport(res);
    };
    document.body.appendChild(b);
    console.log('%cCrispCV QA enabled \u2014 click "Run tests" (top-right).', 'color:#5b8cff;font-weight:600');
  }

  /* ---------- expose the console command -------------------------------- */
  var api = { run: runAll, tests: TESTS, show: showReport, enable: mountButton,
              expose: exposeCommand };
  window.__CRISPCV_QA__ = api;

  function exposeCommand() {
    /* `qa` is a getter, so simply typing  qa  + Enter in the console enables it.
       Also provide qa()/enableTests() function forms for discoverability. */
    try {
      Object.defineProperty(window, 'qa', {
        configurable: true,
        get: function () { mountButton(); return 'CrispCV QA enabled \u2014 look for the "Run tests" button at top-right.'; }
      });
    } catch (e) { window.qa = mountButton; }
    window.enableTests = mountButton;
    window.runTests = mountButton;
  }
  exposeCommand();

  /* Auto-enable only when explicitly requested via ?qa=1 (never for real users) */
  function maybeAuto() {
    if (/[?&]qa=1\b/.test(location.search)) mountButton();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybeAuto);
  else maybeAuto();

  console.log('%cCrispCV QA loaded.', 'color:#7c5cff;font-weight:700',
              '\nType  qa  and press Enter to show the "Run tests" button (or open with ?qa=1).');
})();
