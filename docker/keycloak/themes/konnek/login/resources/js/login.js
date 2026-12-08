// Konnek login theme: show/hide password and a busy state on submit.
(function () {
  'use strict';

  var body = document.body;
  var showLabel = body.getAttribute('data-show-password') || 'Show password';
  var hideLabel = body.getAttribute('data-hide-password') || 'Hide password';

  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/>' +
    '<circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.2"/>' +
    '<path d="M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>' +
    '<path d="m2 2 20 20"/></svg>';

  // Typing a password blind is where most failed sign-ins come from: let it be shown.
  Array.prototype.forEach.call(document.querySelectorAll('input[type="password"].konnek-input'), function (input) {
    var wrapper = document.createElement('div');
    wrapper.className = 'kn-password';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'kn-password-toggle';

    function render(showing) {
      toggle.innerHTML = showing ? EYE_OFF : EYE;
      toggle.setAttribute('aria-label', showing ? hideLabel : showLabel);
      toggle.setAttribute('title', showing ? hideLabel : showLabel);
      toggle.setAttribute('aria-pressed', showing ? 'true' : 'false');
    }

    toggle.addEventListener('click', function () {
      var showing = input.type === 'password';
      input.type = showing ? 'text' : 'password';
      render(showing);
      input.focus();
    });
    render(false);
    wrapper.appendChild(toggle);
  });

  // The request is out: mark the submit button busy (it keeps its name/value, so it is still posted).
  Array.prototype.forEach.call(document.querySelectorAll('form'), function (form) {
    form.addEventListener('submit', function (event) {
      var button = event.submitter || form.querySelector('.konnek-btn-primary');
      if (button && button.classList.contains('konnek-btn-primary')) {
        button.classList.add('is-busy');
      }
    });
  });
})();
