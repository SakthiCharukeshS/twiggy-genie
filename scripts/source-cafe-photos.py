"""Download licensed Wikimedia Commons photographs and record attribution.

Run with Python, requests and Pillow. Review the source pages before changing
the selection. Images are resized to WebP for delivery.
"""
import html
import json
import re
from pathlib import Path

import requests
from PIL import Image
from io import BytesIO

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    "hall": "Restaurant interior at Usha Kiran Palace hotel, Gwalior.jpg",
    "dosa": "Dosa Sambar Chutney.jpg",
    "idli": "Idli with sambar.jpg",
    "biryani": "Biryani in Hyderabad.jpg",
    "dhokla": "Gujarati Dhokla (Khaman Dhokla).jpg",
}
SESSION = requests.Session()
SESSION.headers["User-Agent"] = "TwiggyGenie/1.0 (India AI Open educational project)"


def plain(value):
    return html.unescape(re.sub(r"<[^>]+>", "", value or "")).strip()


def fetch(name, width):
    response = SESSION.get("https://commons.wikimedia.org/w/api.php", params={
        "action": "query", "format": "json", "titles": "File:" + name,
        "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": width,
    }, timeout=40)
    response.raise_for_status()
    page = next(iter(response.json()["query"]["pages"].values()))
    info = page["imageinfo"][0]
    meta = info["extmetadata"]
    license_name = plain(meta.get("LicenseShortName", {}).get("value"))
    if not (license_name.startswith("CC BY") or license_name in ("CC0", "Public domain")):
        raise ValueError(f"Review license for {name}: {license_name}")
    credit = {
        "title": page["title"], "source": info["descriptionurl"],
        "author": plain(meta.get("Artist", {}).get("value")),
        "license": license_name,
        "licenseUrl": plain(meta.get("LicenseUrl", {}).get("value")),
        "changes": "Resized and converted to WebP",
    }
    image = SESSION.get(info.get("thumburl", info["url"]), timeout=60)
    image.raise_for_status()
    return Image.open(BytesIO(image.content)).convert("RGB"), credit


if __name__ == "__main__":
    credits = {}
    for key, name in FILES.items():
        image, credits[key] = fetch(name, 1920 if key == "hall" else 640)
        image.save(ROOT / "web" / f"photo-{key}.webp", "WEBP", quality=85, method=6)
        print(key, image.size, credits[key]["license"], flush=True)
    (ROOT / "web" / "photo-credits.json").write_text(json.dumps(credits, indent=2), encoding="utf-8")
