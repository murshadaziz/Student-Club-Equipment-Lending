/* Apply saved theme before first paint (external same-origin script for strict CSP). */
try {
  var t = localStorage.getItem('clubGear.theme');
  if (t === 'dark' || t === 'light') {
    document.documentElement.dataset.theme = t;
  }
} catch (e) {}
