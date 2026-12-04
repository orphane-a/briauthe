// Garde-fous sur la synchro hebdomadaire et la publication des oeuvres (ticket 8).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resumeMarkdown } from '../outils/synchro.mjs';

const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

describe('.github/workflows/synchro-drive.yml', () => {
  const workflow = lire('.github/workflows/synchro-drive.yml');
  const etapes = ['recuperer prod', 'synchro-drive.mjs', 'publier preprod', 'publier prod'];

  it('tourne chaque lundi à 6 h (Paris) et à la demande', () => {
    expect(workflow).toContain('cron: "0 5 * * 1"');
    expect(workflow).toContain('workflow_dispatch:');
  });

  it('récupère, synchronise, puis publie en préprod avant la prod', () => {
    const positions = etapes.map((e) => workflow.indexOf(e));
    for (const p of positions) expect(p).toBeGreaterThan(-1);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("ne laisse pas passer une erreur (pas de continue-on-error)", () => {
    expect(workflow).not.toContain('continue-on-error');
  });

  it('lit la clé en secret et le dossier en variable, sans valeur écrite en dur', () => {
    expect(workflow).toContain('${{ secrets.GOOGLE_COMPTE_SERVICE_JSON }}');
    expect(workflow).toContain('${{ vars.DRIVE_DOSSIER_RACINE }}');
  });
});

describe('deploy/oeuvres.sh', () => {
  const script = lire('deploy/oeuvres.sh');

  it("s'arrête à la première erreur", () => {
    expect(script).toMatch(/^set -e$/m);
  });

  it('refuse de publier sans catalogue', () => {
    expect(script).toContain('[ -s "$LOCAL/catalogue.json" ]');
  });

  it('envoie dans oeuvres.new puis bascule, en gardant oeuvres.old', () => {
    const envoi = script.indexOf('-C $DOSSIER/oeuvres.new');
    const garde = script.indexOf('mv $DOSSIER/oeuvres $DOSSIER/oeuvres.old');
    const bascule = script.indexOf('mv $DOSSIER/oeuvres.new $DOSSIER/oeuvres');
    expect(envoi).toBeGreaterThan(-1);
    expect(garde).toBeGreaterThan(envoi);
    expect(bascule).toBeGreaterThan(garde);
  });

  it('redémarre nginx pour que le volume voie le nouveau dossier', () => {
    expect(script).toContain('docker restart briauthe-$ENV');
  });
});

describe.each(['preprod', 'prod'])('nginx %s', (env) => {
  it('ne sert pas les fichiers cachés des oeuvres (manifeste)', () => {
    // Imbriqué dans « location ^~ /oeuvres/ » : un bloc regex à côté ne serait jamais consulté.
    expect(lire(`deploy/nginx.${env}.conf`)).toMatch(/alias \/srv\/oeuvres\/;\s*(#[^\n]*\n\s*)?location ~ \/\\\. \{\s*return 404;/);
  });
});

describe('resumeMarkdown', () => {
  it('donne les nombres ajoutées, modifiées, retirées', () => {
    const texte = resumeMarkdown({
      salles: 3, oeuvres: 40, ajoutees: 2, modifiees: 1, retirees: 4, inchangees: 33, ignorees: ['Bleu/notes.pdf'],
    });
    expect(texte).toContain('3 salle(s), 40 oeuvre(s)');
    expect(texte).toContain('| 2 | 1 | 4 | 33 |');
    expect(texte).toContain('- Bleu/notes.pdf');
  });

  it("n'affiche pas de liste vide", () => {
    const texte = resumeMarkdown({ salles: 1, oeuvres: 1, ajoutees: 0, modifiees: 0, retirees: 0, inchangees: 1, ignorees: [] });
    expect(texte).not.toContain('ignorés');
  });
});
