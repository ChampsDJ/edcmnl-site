// Homepage List / Grid toggle. Loaded right after the toggle (not deferred) so
// the saved view applies before the cards draw. It is a separate file because the
// Content-Security-Policy in base.njk blocks inline scripts.
(function () {
  var section = document.currentScript.parentElement;
  var toggle = section.querySelector('.view-toggle');
  var buttons = toggle.querySelectorAll('[data-view]');

  function setView(view, save) {
    section.classList.toggle('is-grid', view === 'grid');
    section.classList.toggle('is-list', view !== 'grid');
    buttons.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view));
    });
    if (save) {
      try { localStorage.setItem('mnl-view', view); } catch (e) {}
    }
  }

  var saved = null;
  try { saved = localStorage.getItem('mnl-view'); } catch (e) {}
  setView(saved === 'grid' ? 'grid' : 'list', false);
  toggle.hidden = false;

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      setView(b.getAttribute('data-view'), true);
    });
  });
})();
