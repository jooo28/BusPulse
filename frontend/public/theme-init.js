// Runs before first paint so dark mode never flashes light. A separate file
// because the Content-Security-Policy does not allow inline scripts.
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem('theme');
  } catch {
    // Storage can be blocked; fall back to the system setting.
  }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
