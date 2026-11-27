# Prompts à donner à Claude Code

## Pour démarrer (première session, à coller tel quel)

```
Lis CLAUDE.md, docs/mvp/spec.md et docs/mvp/tickets.md.
On construit le MVP de Briauthé, ticket par ticket, dans l'ordre.
Commence par le ticket 1 sur une branche claude/socle-vite.
Avant de coder, résume-moi en 5 lignes ton plan pour ce ticket et signale tout ce qui te semble flou ou contradictoire dans la spec.
Quand c'est fini : npm test et npm run build verts, puis dis-moi ce que je dois vérifier en préprod.
```

## Pour chaque ticket suivant (une session par ticket, ou via le kanban)

```
Lis CLAUDE.md et docs/mvp/spec.md. Fais le ticket <N> de docs/mvp/tickets.md sur une branche claude/<sujet>, partie de main à jour.
Respecte exactement ses critères d'acceptation ; si l'un est impossible ou mal pensé, dis-le avant de coder.
Termine par : ce qui est fait, ce qui ne l'est pas, et la liste de ce que je dois tester sur téléphone et sur ordinateur.
```

## Pour une correction après la recette en préprod

```
Sur la branche claude/<sujet> : <ce qui ne va pas, sur quel appareil, ce que tu attendais>.
Corrige sans toucher au reste, puis rends la main avec npm test et npm run build verts.
```
