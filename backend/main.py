"""
Smart Game Search Engine — FastAPI Backend
Modèles : ResNet50 (image) + BERT SentenceTransformers (texte)
Similarité : Cosine Similarity
"""

from fastapi import FastAPI, File, UploadFile, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional, List
import numpy as np
import json
import os
import io
import time

app = FastAPI(title="Smart Game Search Engine", version="1.0.0")

# CORS pour le développement
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── MODÈLES (chargés au démarrage) ───────────────────────────────
resnet_model = None
bert_model = None
games_db = []
image_vectors = {}   # game_id -> np.array (2048D)
text_vectors = {}    # game_id -> np.array (384D)

def load_models():
    """Charge ResNet50 et BERT une seule fois au démarrage."""
    global resnet_model, bert_model
    print("⏳ Chargement de ResNet50...")
    try:
        import torch
        import torchvision.models as models
        import torchvision.transforms as transforms
        model = models.resnet50(weights=models.ResNet50_Weights.IMAGENET1K_V1)
        # Supprimer la dernière couche (classification) → garder features 2048D
        resnet_model = torch.nn.Sequential(*list(model.children())[:-1])
        resnet_model.eval()
        # Transform standard ImageNet
        resnet_model.transform = transforms.Compose([
            transforms.Resize(256),
            transforms.CenterCrop(224),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406],
                                 std=[0.229, 0.224, 0.225]),
        ])
        print("✅ ResNet50 chargé")
    except Exception as e:
        print(f"⚠️  ResNet50 non disponible : {e}")
        resnet_model = None
        print("⏳ Chargement de BERT (SentenceTransformers)...")
    try:
        from sentence_transformers import SentenceTransformer
        bert_model = SentenceTransformer("all-MiniLM-L6-v2")
        print("✅ BERT chargé")
    except Exception as e:
        print(f"⚠️  BERT non disponible : {e}")
        bert_model = None


def extract_image_features(image_bytes: bytes) -> np.ndarray:
    """Extrait un vecteur 2048D d'une image via ResNet50."""
    if resnet_model is None:
        # Fallback : vecteur aléatoire si modèle non dispo
        return np.random.rand(2048).astype(np.float32)
    
    import torch
    from PIL import Image
    
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    tensor = resnet_model.transform(img).unsqueeze(0)
    
    with torch.no_grad():
        features = resnet_model(tensor)
    
    return features.squeeze().numpy()


def extract_text_features(text: str) -> np.ndarray:
    """Extrait un vecteur 384D d'un texte via BERT."""
    if bert_model is None:
        # Fallback : vecteur basé sur hash du texte
        np.random.seed(hash(text) % 2**31)
        return np.random.rand(384).astype(np.float32)
    
    return bert_model.encode(text)


def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    """Calcule la similarité cosinus entre deux vecteurs."""
    norm_a = np.linalg.norm(vec_a)
    norm_b = np.linalg.norm(vec_b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(vec_a, vec_b) / (norm_a * norm_b))


def load_games():
    """Charge la base de données des jeux et pré-calcule leurs vecteurs texte."""
    global games_db, text_vectors, image_vectors
    
    db_path = os.path.join(os.path.dirname(__file__), "..", "data", "games.json")
    with open(db_path, "r", encoding="utf-8") as f:
        games_db = json.load(f)
    
    print(f"📚 {len(games_db)} jeux chargés")
    
    # Pré-calcul des vecteurs texte pour chaque jeu
    print("⏳ Calcul des embeddings texte...")
    for game in games_db:
        text_repr = f"{game['title']} {game['genre']} {game['description']} {' '.join(game['tags'])}"
        text_vectors[game["id"]] = extract_text_features(text_repr)
    
    # Vecteurs image simulés (dans un vrai système : extraits des images des jeux)
    for game in games_db:
        np.random.seed(game["id"] * 42)
        image_vectors[game["id"]] = np.random.rand(2048).astype(np.float32)
    
    print("✅ Vecteurs pré-calculés")


@app.on_event("startup")
async def startup_event():
    load_models()
    load_games()


# ─── ROUTES API ───────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "resnet50": resnet_model is not None,
        "bert": bert_model is not None,
        "games_count": len(games_db)
    }


@app.post("/api/search/image")
async def search_by_image(file: UploadFile = File(...), top_k: int = Form(6)):
    """Recherche des jeux similaires à partir d'une image."""
    if not file.content_type.startswith("image/"):
        raise HTTPException(400, "Le fichier doit être une image.")
    
    start = time.time()
    image_bytes = await file.read()
    query_vector = extract_image_features(image_bytes)
    
    # Calcul de la similarité cosinus avec tous les jeux
    scores = []
    for game in games_db:
        sim = cosine_similarity(query_vector, image_vectors[game["id"]])
        scores.append((game, sim))
    
    scores.sort(key=lambda x: x[1], reverse=True)
    top = scores[:top_k]
    
    elapsed = round((time.time() - start) * 1000, 1)
    
    return {
        "mode": "image",
        "query": file.filename,
        "elapsed_ms": elapsed,
        "results": [
            {**game, "similarity": round(sim * 100, 1)}
            for game, sim in top
        ]
    }


@app.post("/api/search/text")
async def search_by_text(query: str = Form(...), top_k: int = Form(6)):
    """Recherche des jeux similaires à partir d'une description textuelle."""
    if not query.strip():
        raise HTTPException(400, "La requête ne peut pas être vide.")
    
    start = time.time()
    query_vector = extract_text_features(query)
    
    scores = []
    for game in games_db:
        sim = cosine_similarity(query_vector, text_vectors[game["id"]])
        scores.append((game, sim))
    
    scores.sort(key=lambda x: x[1], reverse=True)
    top = scores[:top_k]
    
    elapsed = round((time.time() - start) * 1000, 1)
    
    return {
        "mode": "text",
        "query": query,
        "elapsed_ms": elapsed,
        "results": [
            {**game, "similarity": round(sim * 100, 1)}
            for game, sim in top
        ]
    }


@app.post("/api/search/combined")
async def search_combined(
    file: Optional[UploadFile] = File(None),
    query: str = Form(""),
    top_k: int = Form(6),
    weight_image: float = Form(0.5),
    weight_text: float = Form(0.5),
):
    """Recherche combinée image + texte avec pondération."""
    if not file and not query.strip():
        raise HTTPException(400, "Fournissez au moins une image ou un texte.")
    
    start = time.time()
    scores_image = {}
    scores_text = {}
    
    if file and file.content_type and file.content_type.startswith("image/"):
        image_bytes = await file.read()
        query_vec_img = extract_image_features(image_bytes)
        for game in games_db:
            scores_image[game["id"]] = cosine_similarity(query_vec_img, image_vectors[game["id"]])
    
    if query.strip():
        query_vec_txt = extract_text_features(query)
        for game in games_db:
            scores_text[game["id"]] = cosine_similarity(query_vec_txt, text_vectors[game["id"]])
    
    # Fusion des scores
    final_scores = []
    for game in games_db:
        s_img = scores_image.get(game["id"], 0)
        s_txt = scores_text.get(game["id"], 0)
        
        if scores_image and scores_text:
            combined = weight_image * s_img + weight_text * s_txt
        elif scores_image:
            combined = s_img
        else:
            combined = s_txt
        
        final_scores.append((game, combined))
    
    final_scores.sort(key=lambda x: x[1], reverse=True)
    top = final_scores[:top_k]
    elapsed = round((time.time() - start) * 1000, 1)
    
    return {
        "mode": "combined",
        "query": query,
        "elapsed_ms": elapsed,
        "results": [
            {**game, "similarity": round(sim * 100, 1)}
            for game, sim in top
        ]
    }


@app.get("/api/games")
def get_all_games():
    return {"games": games_db, "count": len(games_db)}


@app.get("/api/games/{game_id}")
def get_game(game_id: int):
    game = next((g for g in games_db if g["id"] == game_id), None)
    if not game:
        raise HTTPException(404, "Jeu non trouvé")
    return game


# ─── SERVIR LE FRONTEND ───────────────────────────────────────────
frontend_path = os.path.join(os.path.dirname(__file__), "..", "frontend")
if os.path.exists(os.path.join(frontend_path, "static")):
    app.mount("/static", StaticFiles(directory=os.path.join(frontend_path, "static")), name="static")

@app.get("/")
def serve_index():
    return FileResponse(os.path.join(frontend_path, "index.html"))