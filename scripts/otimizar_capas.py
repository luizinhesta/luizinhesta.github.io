"""Public-only document metadata and resized cover images for GitHub Pages."""
import hashlib
import io
import json
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageOps, UnidentifiedImageError

COVERS = Path("assets/capas")
VERSION = 2
MAX_IMAGE = 24 * 1024 * 1024
MAX_DOC = 2 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 50_000_000

def raw_root(owner, name, branch):
    return "https://raw.githubusercontent.com/" + "/".join(urllib.parse.quote(i, safe="") for i in (owner, name, branch)) + "/"

def public_bytes(url, root, limit):
    # No authentication and no off-repository downloads, including redirects.
    if not url.startswith(root) or urllib.parse.urlsplit(url).query or urllib.parse.urlsplit(url).fragment:
        raise ValueError("URL não pertence ao repositório público")
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None
    opener = urllib.request.build_opener(NoRedirect)
    with opener.open(urllib.request.Request(url, headers={"User-Agent":"InhestaPublicCatalog/1.0"}), timeout=15) as res:
        data = res.read(limit+1)
        if len(data) > limit:
            raise ValueError("Arquivo excede limite")
        return data

def convert_image(data, size=(1100, 750), target_bytes=150 * 1024, qualities=(85, 77, 69, 61)):
    with Image.open(io.BytesIO(data)) as source:
        image = ImageOps.exif_transpose(source)
        image.thumbnail(size, Image.Resampling.LANCZOS)
        image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
        for quality in qualities:
            buf = io.BytesIO()
            image.save(buf, "WEBP", quality=quality, method=4)
            result = buf.getvalue()
            if len(result) <= target_bytes:
                break
        return result

def save_webp(webp):
    name = hashlib.sha256(webp).hexdigest()[:32] + ".webp"
    target = COVERS / name
    if not target.exists():
        target.write_bytes(webp)
    return str(target)

def small_variant(candidate, data):
    """Render a card-sized cover independently from the original image."""
    large = Path(candidate["url"])
    tiny = convert_image(data, size=(720, 500), target_bytes=75 * 1024, qualities=(85, 80, 75))
    if tiny and len(tiny) < large.stat().st_size:
        candidate["small"] = save_webp(tiny)

def thumbnail(info, root):
    images = info.get("images", [])
    if not images:
        return
    # Keep the existing order and external image fallback without copying outside sources.
    first = images[0]
    if not first["url"].startswith(root):
        return
    try:
        data = public_bytes(first["url"], root, MAX_IMAGE)
        webp = convert_image(data)
        if not webp or len(webp) >= len(data):
            return
        candidate = {"url":save_webp(webp),"alt":first.get("alt","")}
        small_variant(candidate, data)
        info["images"] = [candidate] + images
    except (OSError, ValueError, Image.DecompressionBombError, UnidentifiedImageError) as exc:
        print(f"Capa sem otimização: {type(exc).__name__}")

def valid_cached(entry, paths, version=VERSION):
    if entry.get("covers_version") != version:
        return False
    details = entry.get("details", {})
    if set(details) != {p for kind,p in paths.items() if kind in ("readme","arquitetura","implantacao")}:
        return False
    return all(isinstance(info, dict) and all(
        (not i["url"].startswith("assets/capas/") or Path(i["url"]).is_file())
        and (not i.get("small") or Path(i["small"]).is_file())
        for i in info.get("images", [])) for info in details.values())

def enrich_one(owner, repo, entry):
    paths = entry.get("paths", {})
    if valid_cached(entry, paths):
        return
    root = raw_root(owner, repo["name"], entry["branch"])
    # Upgrade existing, unchanged entries without re-creating their large covers.
    if valid_cached(entry, paths, version=1):
        retry = False
        for info in entry["details"].values():
            images = info.get("images", [])
            if len(images) < 2 or not images[0]["url"].startswith("assets/capas/"):
                continue
            try:
                if not images[0].get("small"):
                    small_variant(images[0], public_bytes(images[1]["url"], root, MAX_IMAGE))
            except (OSError, ValueError, Image.DecompressionBombError, UnidentifiedImageError) as exc:
                retry = True
                print(f"Miniatura indisponível: {type(exc).__name__}")
        if not retry:
            entry["covers_version"] = VERSION
        return
    details = {}
    for kind, path in paths.items():
        if kind not in ("readme","arquitetura","implantacao"):
            continue
        try:
            url = root + urllib.parse.quote(path, safe="/")
            raw = public_bytes(url, root, MAX_DOC).decode("utf-8", "replace")
            input_data = {"repo":{"name":repo["name"],"default_branch":entry["branch"]},"readme":{"text":raw,"path":path}}
            info = json.loads(subprocess.run(["node","scripts/parse_document.cjs"], input=json.dumps(input_data), capture_output=True, text=True, timeout=15, check=True).stdout)
            thumbnail(info, root)
            details[path] = info
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            print(f"Metadados indisponíveis em {repo['name']}/{kind}: {type(exc).__name__}")
    entry["covers_version"] = VERSION
    entry["details"] = details

def enrich(owner, repos, index):
    COVERS.mkdir(parents=True, exist_ok=True)
    # Only entries selected by the public repository and Stars checks are processed.
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda repo: enrich_one(owner, repo, index[repo["name"]]),
                      [repo for repo in repos if repo["name"] in index]))
    used = {url for entry in index.values() for info in entry.get("details",{}).values()
            for i in info.get("images",[]) for url in (i["url"],i.get("small","")) if url.startswith("assets/capas/")}
    for p in COVERS.glob("*.webp"):
        if re.fullmatch(r"[a-f0-9]{32}\.webp",p.name) and str(p) not in used:
            p.unlink()
    print(f"Capas otimizadas: {len(used)}; {sum(Path(p).stat().st_size for p in used if Path(p).exists())//1024} KB.")
