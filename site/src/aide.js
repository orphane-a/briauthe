// Aide discrète de la première visite (spec §4), mémorisée dans le navigateur.
const CLE = 'briauthe.aide-vue';

function dejaVue() {
  try {
    return window.localStorage.getItem(CLE) === '1';
  } catch {
    return false;
  }
}

function memoriser() {
  try {
    window.localStorage.setItem(CLE, '1');
  } catch {
    // Navigation privée ou stockage bloqué : l'aide reviendra la prochaine fois, ce n'est pas grave.
  }
}

/** Affiche l'aide si c'est la première visite ; renvoie une fonction pour la masquer. */
export function montrerAide(element, mobile) {
  if (dejaVue()) return () => {};
  element.textContent = mobile
    ? 'Glisse pour regarder, touche le sol pour avancer.'
    : 'Glisse pour regarder, double-clique au sol ou utilise les flèches pour avancer.';
  element.hidden = false;
  let masquee = false;
  const masquer = () => {
    if (masquee) return;
    masquee = true;
    memoriser();
    element.classList.add('disparait');
    setTimeout(() => { element.hidden = true; }, 700);
  };
  // Elle disparaît au premier mouvement, ou d'elle-même après un moment.
  setTimeout(masquer, 12000);
  return masquer;
}
