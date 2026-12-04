// Lecture du catalogue (spec §6) : module pur, testé avec Vitest.

export const URL_CATALOGUE = '/oeuvres/catalogue.json';
export const URL_DEMO = '/demo/catalogue.json';
export const JOURS_NOUVEAU = 14;

/** Le paramètre ?catalogue=demo force la démo. */
export function veutDemo(recherche) {
  return new URLSearchParams(recherche ?? '').get('catalogue') === 'demo';
}

/** Dossier d'un catalogue, pour résoudre les chemins d'images (« aquarelles/x.webp »). */
export function dossierDe(url) {
  return url.slice(0, url.lastIndexOf('/') + 1);
}

/** Vrai si l'oeuvre a été ajoutée il y a moins de 14 jours. */
export function estNouvelle(ajouteeLe, maintenant = new Date()) {
  if (!ajouteeLe) return false;
  const date = new Date(`${ajouteeLe}T00:00:00`);
  if (Number.isNaN(date.getTime())) return false;
  const jours = (maintenant.getTime() - date.getTime()) / 86_400_000;
  return jours >= 0 && jours < JOURS_NOUVEAU;
}

/** « 2026-12-10 » → « 10 décembre 2026 ». */
export function dateLisible(ajouteeLe) {
  const date = new Date(`${ajouteeLe}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function oeuvreValide(o) {
  return o && typeof o.id === 'string' && o.images && typeof o.images.mini === 'string'
    && (typeof o.images.moyen === 'string' || typeof o.images.grand === 'string');
}

/**
 * Nettoie un catalogue brut : salles sans oeuvre ou oeuvres incomplètes écartées,
 * chemins d'images rendus absolus par rapport au dossier du catalogue.
 */
export function normaliser(brut, dossier) {
  if (!brut || !Array.isArray(brut.salles)) throw new Error('Catalogue illisible');
  const salles = brut.salles
    .map((s, i) => ({
      id: String(s.id ?? `salle-${i + 1}`),
      nom: String(s.nom ?? s.id ?? `Salle ${i + 1}`),
      presentation: String(s.presentation ?? '').trim(), // texte de l'artiste sur le thème ; vide tant qu'il n'est pas rédigé
      oeuvres: (Array.isArray(s.oeuvres) ? s.oeuvres : []).filter(oeuvreValide).map((o) => {
        const moyen = o.images.moyen ?? o.images.grand;
        const grand = o.images.grand ?? moyen;
        return {
          id: o.id,
          titre: String(o.titre ?? '').trim() || 'Sans titre',
          ajoutee_le: o.ajoutee_le ?? null,
          largeur: Number(o.largeur) || 1,
          hauteur: Number(o.hauteur) || 1,
          images: { grand: dossier + grand, moyen: dossier + moyen, mini: dossier + o.images.mini },
        };
      }),
    }))
    .filter((s) => s.oeuvres.length > 0);
  if (salles.length === 0) throw new Error('Catalogue vide');
  return { genere_le: brut.genere_le ?? null, salles };
}

/**
 * Charge le catalogue : la démo si ?catalogue=demo, sinon /oeuvres/catalogue.json,
 * avec repli sur la démo s'il est absent ou illisible.
 * @param {(url:string)=>Promise<Response>} chercher fetch ou équivalent
 */
export async function chargerCatalogue(recherche, chercher = fetch) {
  const essayer = async (url) => {
    const reponse = await chercher(url, { cache: 'no-cache' });
    if (!reponse.ok) throw new Error(`${url} : ${reponse.status}`);
    return normaliser(await reponse.json(), dossierDe(url));
  };
  if (veutDemo(recherche)) return { ...(await essayer(URL_DEMO)), demo: true };
  try {
    return { ...(await essayer(URL_CATALOGUE)), demo: false };
  } catch {
    return { ...(await essayer(URL_DEMO)), demo: true };
  }
}
