// Navigation entre le hall et les salles : adresse partageable, salle mise en avant. Module pur, testé.

/** Index de la salle désignée par l'adresse (#salle=aquarelles), ou -1 pour le hall. */
export function salleDepuisAdresse(hash, salles) {
  const valeur = new URLSearchParams(String(hash ?? '').replace(/^#/, '')).get('salle');
  if (!valeur) return -1;
  return salles.findIndex((s) => s.id === valeur);
}

/** Adresse d'une salle (ou du hall si salle est null). */
export function adressePour(salle) {
  return salle ? `#salle=${encodeURIComponent(salle.id)}` : '#';
}

/** Index de la salle qui contient l'oeuvre ajoutée le plus récemment (-1 si aucune date). */
export function salleLaPlusRecente(salles) {
  let meilleure = -1;
  let date = '';
  salles.forEach((s, i) => {
    for (const o of s.oeuvres) {
      if (o.ajoutee_le && o.ajoutee_le > date) {
        date = o.ajoutee_le;
        meilleure = i;
      }
    }
  });
  return meilleure;
}

/** Distance du visiteur au centre d'une porte, dans le plan. */
export function distancePorte(position, porte, largeur, profondeur) {
  const L = largeur / 2;
  const P = profondeur / 2;
  const centre = {
    nord: { x: porte.centre, z: -P },
    sud: { x: porte.centre, z: P },
    est: { x: L, z: porte.centre },
    ouest: { x: -L, z: porte.centre },
  }[porte.mur];
  return Math.hypot(position.x - centre.x, position.z - centre.z);
}
