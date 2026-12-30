# API de statistiques Nexmyr

| Route | Accès |
| --- | --- |
| `POST /analytics/add` | Navigateurs des visiteurs. Origine autorisée, 60 visites par minute et par IP. Corps : `{ "pathname": "/", "duration": 12 }`. |
| `GET /analytics?from=…&to=…` | En-tête `Authorization: Bearer <ANALYTICS_READ_TOKEN>`. Dates facultatives. |

L'adresse IP sert en mémoire à trouver le pays et à calculer `visitorId`, un code
qui change chaque jour. Elle n'est ni enregistrée ni renvoyée.

Les réglages sont décrits dans `.env.example`.

## Tests

Il faut un MongoDB local (base `analytics-api-test`, vidée à chaque essai) :

```
npm test
```

## Mise en ligne

L'ordre compte, pour ne rien couper :

1. **Nginx** transmet la vraie IP du visiteur. Dans le bloc `location /` :
   `proxy_set_header X-Forwarded-For $remote_addr;`
   Sans cette ligne, tous les visiteurs sont confondus et leur pays est inconnu.
2. **API** installée avec `ANALYTICS_PUBLIC_READ=true`. Les IP sont cachées, le
   tableau de bord 0.5.0 continue de marcher.
3. **Site public** reconstruit avec `NEXT_PUBLIC_ANALYTICS_API_URL`. Les visites
   sont de nouveau enregistrées.
4. **Tableau de bord** mis à jour pour envoyer la clé depuis son serveur.
5. `ANALYTICS_PUBLIC_READ` retiré : la lecture sans clé est fermée.

`node scripts/nettoyer-anciennes-visites.js` compte les anciennes visites à
nettoyer. Avec `--appliquer`, il efface leurs IP et active la suppression à
13 mois. C'est définitif : sauvegarder la base avant.

Pays : données GeoLite2 créées par [MaxMind](https://www.maxmind.com).
