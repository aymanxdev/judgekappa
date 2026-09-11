/**
 * The only script on the page. Filters and tabs work on DOM attributes that
 * were rendered server side, so no data is parsed or evaluated in the
 * browser and the page reads fine with JavaScript disabled (all rows visible).
 */
export const SCRIPT = `
(function () {
  'use strict';
  var d = document;
  function all(sel, root) { return Array.prototype.slice.call((root || d).querySelectorAll(sel)); }

  // Judge tabs
  var tabs = all('.tab');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t === tab)); });
      all('.panel').forEach(function (p) { p.hidden = p.getAttribute('data-judge') !== tab.getAttribute('data-judge'); });
      try { history.replaceState(null, '', '#' + tab.getAttribute('data-judge')); } catch (e) {}
    });
  });
  var hash = (location.hash || '').slice(1);
  if (hash) { var t = tabs.filter(function (x) { return x.getAttribute('data-judge') === hash; })[0]; if (t) t.click(); }

  // Disagreement filters, one set per panel
  all('.panel').forEach(function (panel) {
    var q = panel.querySelector('input[type=search]');
    var human = panel.querySelector('select[data-role=human]');
    var judge = panel.querySelector('select[data-role=judge]');
    var chips = all('.chip', panel);
    var rows = all('.row', panel);
    var empty = panel.querySelector('.empty');
    var count = panel.querySelector('[data-role=count]');
    var category = 'all';
    function apply() {
      var text = (q && q.value || '').trim().toLowerCase();
      var h = human ? human.value : 'all';
      var j = judge ? judge.value : 'all';
      var shown = 0;
      rows.forEach(function (row) {
        var ok = (h === 'all' || row.getAttribute('data-human') === h)
          && (j === 'all' || row.getAttribute('data-judge') === j)
          && (category === 'all' || row.getAttribute('data-category') === category)
          && (text === '' || (row.getAttribute('data-text') || '').indexOf(text) !== -1);
        row.hidden = !ok;
        if (ok) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
      if (count) count.textContent = String(shown);
    }
    if (q) q.addEventListener('input', apply);
    if (human) human.addEventListener('change', apply);
    if (judge) judge.addEventListener('change', apply);
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        category = chip.getAttribute('data-category') || 'all';
        chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
        apply();
      });
    });
    var reset = panel.querySelector('[data-role=reset]');
    if (reset) reset.addEventListener('click', function () {
      if (q) q.value = '';
      if (human) human.value = 'all';
      if (judge) judge.value = 'all';
      category = 'all';
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-category') === 'all')); });
      apply();
    });
  });
})();
`;
