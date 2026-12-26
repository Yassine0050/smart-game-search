# smart-game-search

A video game search engine: describe a game in your own words and it finds the closest matches.

## How it works

1. The title, genre, description and tags of each game are turned into a vector with the `all-MiniLM-L6-v2` model.
2. The search text is turned into a vector the same way.
3. Games are ranked by cosine similarity.

The demo catalogue contains 11 games.

**Image search:** feature extraction with ResNet50 is in place. The catalogue's image vectors are still placeholders, so this part is in progress.

## Technologies

Python, FastAPI, Sentence Transformers, PyTorch (ResNet50), HTML, CSS and JavaScript.

## Run the project

The code is in the repository's ZIP archive. Once extracted:

```bash
cd smart_game_search
pip install -r requirements.txt
python run.py
```

The app opens on http://localhost:8000 and the API documentation on http://localhost:8000/docs. The models are downloaded on first launch.
