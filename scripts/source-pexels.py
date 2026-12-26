"""Download selected Pexels photographs and preserve source attribution."""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import requests

root = Path(__file__).resolve().parents[1] / "web"
photos = {
    "samosa":14883757,"gulab":15014919,"paneer":29173105,"dal":12737916,
    "pav":5410400,"chole":11818239,"vada":37421009,"fish":35532828,
    "naan":38163958,"rice":4595316,"rasmalai":39973385,"brownie":33312981,
    "paratha":33428723,"bread-curry":20446423,
    "Delhi":3492589,"Hyderabad":12436005,"Mumbai":3454027,
    "Bengaluru":15021282,"Chennai":40624007,"Pune":34234571,
    "Mumbai-extra":21319632,"Bengaluru-extra":23973679,
}
def download(entry):
    key, number = entry
    response = requests.get(f"https://images.pexels.com/photos/{number}/pexels-photo-{number}.jpeg?auto=compress&cs=tinysrgb&w=640",timeout=30)
    response.raise_for_status()
    from PIL import Image
    from io import BytesIO
    image = Image.open(BytesIO(response.content)).convert("RGB")
    image.save(root / f"photo-{key}.webp","WEBP",quality=82)
    print(key,flush=True)
    return key, {"source":f"https://www.pexels.com/photo/{number}/","license":"Pexels License","licenseUrl":"https://www.pexels.com/license/","changes":"Resized and converted to WebP"}

if __name__ == "__main__":
    path = root / "photo-credits.json"
    credits = json.loads(path.read_text(encoding="utf-8"))
    with ThreadPoolExecutor(max_workers=5) as pool:
        for key, value in pool.map(download,photos.items()):
            credits[key] = value
    path.write_text(json.dumps(credits,indent=2),encoding="utf-8")
