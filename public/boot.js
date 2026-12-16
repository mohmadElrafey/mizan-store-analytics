// Runs before the first paint so the page never flashes in the wrong language, direction or theme.
(function () {
  var root = document.documentElement;
  var read = function (key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  var locale = read('mizan.locale');
  if (locale !== 'ar' && locale !== 'en') locale = /^ar/i.test(navigator.language) ? 'ar' : 'en';
  root.lang = locale;
  root.dir = locale === 'ar' ? 'rtl' : 'ltr';
  root.dataset.theme = read('mizan.theme') === 'dark' ? 'dark' : 'light';
})();
