# Architecture de Muzika (PlantUML)

Sources PlantUML : `docs/sequence.puml`, `docs/classes.puml` et `docs/composants.puml`.
Les images `docs/*.png` sont les rendus de ces sources.

## Diagramme de séquence

![Diagramme de séquence](sequence.png)

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName sans-serif
autonumber "<b>0"

title Muzika - diagramme de séquence

actor "Utilisateur" as U
participant "MusicController" as C
participant "MusicService" as S
participant "ItunesProvider" as I
participant "DeezerProvider" as D
participant "API iTunes" as IA
participant "API Deezer" as DA
participant "MusicView" as V

U -> C : taper ou cliquer
activate C
C -> V : setLoading() (3 points animés)
C -> S : searchNow() / showFeatured() → search(query, ids) / featured(ids)
activate S

par en parallèle
  S -> I : search(query) ou featured()
  activate I
  alt recherche
    I -> IA : fetch JSON (Search API)
    IA --> I : JSON
  else accueil
    I -> IA : fetch RSS Top Songs
    IA --> I : RSS
    I -> IA : fetch lookup (ids)
    IA --> I : JSON
  end
  I --> S : { tracks, artists }
  deactivate I
else
  S -> D : search(query) ou featured()
  activate D
  alt recherche
    D -> DA : JSONP /search + /search/artist
    DA --> D : JSONP
  else accueil
    D -> DA : JSONP /chart/0/tracks + /chart/0/artists
    DA --> D : JSONP
  end
  D --> S : { tracks, artists }
  deactivate D
end

S -> S : fusionner et regrouper par clé
note right of S : un fournisseur en échec
ajoute une entrée dans errors
S --> C : { trackGroups, artistGroups, errors }
deactivate S

C -> V : render(résultat, providers, viewMode, featured)
activate V
V -> U : cartes, artistes, statut
deactivate V
deactivate C
@enduml
```

- **Recherche** : `MusicController.searchNow()` → `MusicService.search(query, ids)` → chaque fournisseur `search(query)` → iTunes JSON (`fetch`) / Deezer JSONP.
- **Accueil (Featured)** : `MusicController.showFeatured()` → `MusicService.featured(ids)` → chaque fournisseur `featured()` → iTunes Top Songs RSS + `lookup`, Deezer `/chart/0/tracks` et `/chart/0/artists` (JSONP).
- Les deux flux passent par la même fusion/groupement. En cas d'échec d'un fournisseur : `MusicService` place l'erreur dans `errors` et renvoie quand même les résultats de l'autre fournisseur.

## Diagramme de classes

![Diagramme de classes](classes.png)

```plantuml
@startuml
skinparam shadowing false
skinparam classAttributeIconSize 0
skinparam defaultFontName sans-serif
hide empty members

title Muzika - récupération des données musicales

class MusicController {
  - service: MusicService
  - active: Set<providerId>
  - viewMode: string
  - isHome: boolean
  - featuredResult: result
  - lastResult: result
  - runId: number
  + init()
  + searchNow()
  + showFeatured()
}

class MusicService {
  - providers: MusicProvider[]
  + search(query, providerIds)
  + featured(providerIds)
}

interface MusicProvider {
  + id
  + label
  + search(query)
  + featured()
}

class ItunesProvider {
  + id: "itunes"
  + label: "iTunes"
}

class DeezerProvider {
  + id: "deezer"
  + label: "Deezer"
}

MusicController --> MusicService : demande les données
MusicService --> MusicProvider : utilise
ItunesProvider ..|> MusicProvider
DeezerProvider ..|> MusicProvider
@enduml
```

Ce diagramme se concentre sur l'obtention des données : le contrôleur demande une recherche ou les classements au service ; le service utilise un contrat commun implémenté par iTunes et Deezer. La vue et les détails de l'interface ne sont pas représentés.


## Rôle de chaque classe

- **MusicController** : garde l'état de l'interface (fournisseurs actifs, onglet, accueil/recherche), déclenche les recherches avec un délai de 320 ms, ignore les réponses obsolètes grâce à `runId` et met en cache le résultat Featured.
- **MusicService** : appelle tous les fournisseurs actifs en parallèle, normalise, fusionne les morceaux et artistes, collecte les erreurs. `featured()` applique la même logique aux classements des fournisseurs pour la page d'accueil.
- **ProvideMusic** : contrat commun. Seuls `id`, `label`, `search(query)` et `featured()` sont connus du reste de l'application ; les deux méthodes renvoient `{ tracks, artists }`.
- **ItunesProvider** : `fetch()` vers l'API iTunes. `search()` utilise l'API Search (JSON + CORS) ; `featured()` lit le flux RSS Top Songs puis enrichit via `lookup`.
- **DeezerProvider** : JSONP vers l'API Deezer. `search()` interroge `/search` et `/search/artist` ; `featured()` interroge `/chart/0/tracks` et `/chart/0/artists`.
- **MusicView** : construit le DOM à partir du résultat déjà prêt. Aucune requête réseau, aucune fusion. `setLoading()` affiche les trois points animés centrés et masque les groupes jusqu'au rendu.
- **main.js** : assemble les objets (`MusicService`, `MusicView`, `MusicController`) et lance `controller.init()`.
- **format.js** : fonctions pures (`slug`, `baseTitle`, `primaryArtist`, `formatDuration`, `paletteFor`, `initials`).

## Diagramme de composants

![Diagramme de composants](composants.png)

```plantuml
@startuml
skinparam shadowing false
skinparam defaultFontName sans-serif
skinparam componentStyle uml2

title Muzika - diagramme de composants

interface "ProvideMusic" as PM
interface "API iTunes\n(JSON, RSS, lookup)" as API_I
interface "API Deezer\n(JSONP recherche + charts)" as API_D

component "MusicView" as View
component "MusicController" as Ctrl
component "MusicService" as Svc
component "ItunesProvider" as Itunes
component "DeezerProvider" as Deezer
component "format.js" as Utils

Ctrl --> View : événements / render
Ctrl --> Svc : search(query, ids) / featured(ids)
Svc --> Utils : utilise
View --> Utils : utilise
Itunes --() PM
Deezer --() PM
Svc --( PM
Itunes --( API_I
Deezer --( API_D
@enduml
```

Notation UML de composant : rectangles à onglets pour les composants, rond « lollipop » pour une interface fournie, demi-rond « socket » pour une interface requise. `ItunesProvider` et `DeezerProvider` fournissent le contrat `ProvideMusic` que `MusicService` requiert ; ils requièrent aussi l'interface de leur API respective.
