// Applique le thème enregistré (ou celui du système) avant le premier affichage, pour éviter un flash.
(function () {
  var pref = 'systeme';
  try {
    pref = localStorage.getItem('cfs-theme') || 'systeme';
  } catch {
    /* stockage indisponible : thème du système */
  }
  var dark =
    pref === 'sombre' || (pref === 'systeme' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
