#!/usr/bin/env python3
"""
Script de lancement rapide — Smart Game Search Engine
Usage: python run.py
"""
import subprocess
import sys
import os

def main():
    print("=" * 55)
    print("🎮  Smart Game Search Engine — AI")
    print("    ResNet50 + BERT + FastAPI")
    print("=" * 55)

    # Vérifier que les dépendances sont installées
    try:
        import fastapi
        import uvicorn
    except ImportError:
        print("\n⚠️  Dépendances manquantes. Installation en cours...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", "requirements.txt"])
        print("✅ Dépendances installées\n")

    print("\n⏳ Démarrage du serveur...")
    print("   → Chargement de ResNet50 (première fois : ~30s)")
    print("   → Chargement de BERT (première fois : ~20s)")
    print("\n✅ Ouvrir dans le navigateur : http://localhost:8000")
    print("📄 Documentation API        : http://localhost:8000/docs")
    print("\nCtrl+C pour arrêter\n")
    print("-" * 55)

    os.chdir(os.path.join(os.path.dirname(__file__), "backend"))

    subprocess.run([
        sys.executable, "-m", "uvicorn",
        "main:app",
        "--host", "0.0.0.0",
        "--port", "8000",
        "--reload"
    ])

if __name__ == "__main__":
    main()
