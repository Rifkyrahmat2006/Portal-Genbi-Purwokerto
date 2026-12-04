// Dimuat sebelum aplikasi: tawaran pemasangan dari browser sering datang sebelum komponen React siap,
// sehingga disimpan di sini lalu dibaca oleh PwaInstallPrompt.
(function () {
  var state = (window.__genbiPwa = { prompt: null, installed: false });
  var notify = function () {
    window.dispatchEvent(new Event("genbi-pwa"));
  };
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    state.prompt = event;
    notify();
  });
  window.addEventListener("appinstalled", function () {
    state.prompt = null;
    state.installed = true;
    notify();
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(function () {
      // Mode privat bisa menolak service worker
    });
  }
})();
