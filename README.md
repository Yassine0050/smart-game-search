# smart-game-search

Moteur de recherche de jeux vidéo : on décrit un jeu avec ses mots, et l'application trouve les plus proches.

*A video game search engine: describe a game in your own words and it finds the closest matches. English summary below.*

## Fonctionnement

1. Le titre, le genre, la description et les mots-clés de chaque jeu sont transformés en vecteur avec le modèle `all-MiniLM-L6-v2`.
2. La recherche est transformée de la même façon.
3. Les jeux sont classés par similarité cosinus.

Le catalogue de démonstration contient 11 jeux.

**Recherche par image :** l'extraction des caractéristiques avec ResNet50 est en place. Les vecteurs des images du catalogue sont encore simulés, donc cette partie est en cours de développement.

## Technologies

Python, FastAPI, Sentence Transformers, PyTorch (ResNet50), HTML, CSS et JavaScript.

## Lancer le projet

Le code se trouve dans l'archive ZIP du dépôt. Après extraction :

```bash
cd smart_game_search
pip install -r requirements.txt
python run.py
```

L'application s'ouvre sur http://localhost:8000 et la documentation de l'API sur http://localhost:8000/docs. Les modèles sont téléchargés au premier lancement.

## English

Each game is turned into a vector with the `all-MiniLM-L6-v2` model, and results are ranked by cosine similarity with the user's description. Image search with ResNet50 is still in progress: the catalogue's image vectors are placeholders for now.
