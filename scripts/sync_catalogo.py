#!/usr/bin/env python3
"""Gera caminhos de documentos, destaques e categorias de repositórios públicos."""
import json, os, re, urllib.request, urllib.parse, urllib.error, unicodedata, sys
from html.parser import HTMLParser
from pathlib import Path
from otimizar_capas import enrich

OWNER = "luizinhesta"
OUT = Path("assets/documentos.json")
PORTFOLIO_LIST_PATH = f"/stars/{OWNER}/lists/github-io"
TOKEN = os.environ.get("GITHUB_TOKEN", "")
USER_AGENT = "InhestaPublicCatalog/1.0"
CATEGORIES = ["Cloud AWS","Containers","Databases","DevOps","Inteligência Artificial","Networking","Observabilidade","Security","Serverless","Storage","Compute"]

def request(url, api=False):
    headers = {"User-Agent": USER_AGENT}
    if api:
        headers["Accept"] = "application/vnd.github+json"
        if TOKEN:
            headers["Authorization"] = "Bearer " + TOKEN
    else:
        headers["Accept"] = "text/html,application/xhtml+xml"
    with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as response:
        return response.read().decode("utf-8", "replace"), response.geturl()

def github_api(path):
    return json.loads(request("https://api.github.com" + path, api=True)[0])

def norm(value):
    return "".join(c for c in unicodedata.normalize("NFD", value.lower()) if unicodedata.category(c) != "Mn")

def public_repos():
    result = []
    for page in range(1, 11):
        data = github_api(f"/users/{OWNER}/repos?type=owner&sort=updated&direction=desc&per_page=100&page={page}")
        if not isinstance(data, list):
            raise ValueError("Resposta inesperada da API pública")
        result.extend(r for r in data if r.get("private") is False and r.get("visibility", "public") == "public"
                      and not r.get("fork") and r["name"].lower() != OWNER.lower()
                      and not r["name"].lower().endswith(".github.io"))
        if len(data) < 100:
            break
    return result

def classify(paths):
    chosen, scores = {}, {}
    for path in paths:
        if not isinstance(path, str) or len(path) > 299 or not path.lower().endswith(".md") or any(p in ("", ".", "..") for p in path.split("/")):
            continue
        base = re.sub(r"[_\s]+", "-", norm(path.rsplit("/", 1)[-1][:-3]))
        if base == "readme":
            key, score = "readme", 8
        elif re.fullmatch(r"(?:arquitetura|architecture)(?:[-(].*)?", base):
            key, score = "arquitetura", 8 if base in ("arquitetura", "architecture") else 3
        elif re.fullmatch(r"(?:implantacao|deployment|deploy|implementation)(?:[-(].*)?", base):
            key, score = "implantacao", 8 if base in ("implantacao", "deployment") else 3
        elif re.fullmatch(r"(?:testes?|tests?|testing)(?:[-(].*)?", base):
            key, score = "teste", 8 if re.fullmatch(r"testes?|tests?|testing", base) else 3
        else:
            continue
        if "/" not in path:
            score += 4
        elif re.match(r"^docs?/", path, re.I):
            score += 3
        elif key == "readme" and not re.match(r"^\.github/", path, re.I):
            continue
        if key not in scores or score > scores[key]:
            chosen[key], scores[key] = path, score
    return chosen

class Anchors(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links, self.current = [], None
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.current = [dict(attrs).get("href", ""), "", dict(attrs).get("rel", "")]
    def handle_data(self, data):
        if self.current:
            self.current[1] += data
    def handle_endtag(self, tag):
        if tag == "a" and self.current:
            self.links.append(tuple(self.current))
            self.current = None

def parse_links(html):
    parser = Anchors()
    parser.feed(html)
    return parser.links

def inspiration_path(links):
    prefix = f"/stars/{OWNER}/lists/".lower()
    for href, text, _ in links:
        path = urllib.parse.urlsplit(href).path
        if path.lower().startswith(prefix) and ("inspiracao" in norm(text) or "inspiration" in norm(text) or norm(path.rsplit("/",1)[-1]) in ("inspiracao", "inspiration")):
            return path
    return None

def featured_names(links, allowed):
    names = []
    for href, _, _ in links:
        path = urllib.parse.unquote(urllib.parse.urlsplit(href).path).strip("/")
        parts = path.split("/")
        if len(parts) == 2 and parts[0].lower() == OWNER.lower() and parts[1].lower() in allowed:
            name = allowed[parts[1].lower()]
            if name not in names:
                names.append(name)
    return names

def find_featured(repos):
    allowed = {r["name"].lower(): r["name"] for r in repos}
    page_url = f"https://github.com/{OWNER}?tab=stars"
    try:
        html, _ = request(page_url)
        path = inspiration_path(parse_links(html))
    except (urllib.error.URLError, TimeoutError):
        path = None
    candidates = [path] if path else [f"/stars/{OWNER}/lists/inspiration", f"/stars/{OWNER}/lists/inspiracao"]
    for candidate in candidates:
        try:
            html, actual = request("https://github.com" + candidate)
            if not urllib.parse.urlsplit(actual).path.lower().startswith(f"/stars/{OWNER}/lists/".lower()):
                continue
            names = []
            for _ in range(10):
                links = parse_links(html)
                for name in featured_names(links, allowed):
                    if name not in names:
                        names.append(name)
                if len(names) >= 4:
                    return names[:4]
                next_links = [urllib.parse.urljoin(actual, h) for h,t,rel in links
                              if ("next" in rel.lower().split() or norm(t.strip()) in ("next", "proxima", "proximo", "next page")) and "page=" in h]
                if not next_links:
                    break
                next_url = next_links[0]
                if urllib.parse.urlsplit(next_url).netloc != "github.com" or urllib.parse.urlsplit(next_url).path != urllib.parse.urlsplit(actual).path:
                    break
                html, actual = request(next_url)
            return names[:4]
        except (urllib.error.URLError, TimeoutError):
            continue
    raise RuntimeError("Lista pública Inspiração não encontrada ou indisponível.")


def list_key(value):
    return re.sub(r"[^a-z0-9]+", "-", norm(urllib.parse.unquote(value))).strip("-")

def category_paths(links):
    """Reconhece os nomes públicos das listas, inclusive com acentos ou emojis."""
    keys = {list_key(c): c for c in CATEGORIES}
    prefix = f"/stars/{OWNER}/lists/".lower()
    found = {}
    for href, text, _ in links:
        path = urllib.parse.urlsplit(href).path.rstrip("/")
        if not path.lower().startswith(prefix):
            continue
        slug = list_key(path.rsplit("/", 1)[-1])
        title = list_key(text)
        # O link pode conter a contagem de repositórios logo após o nome.
        title = re.sub(r"-\d+-(?:repositories|repository|repositorios|repositorio)$", "", title)
        name = keys.get(title) or keys.get(slug)
        if name:
            found[name] = path
    return found

def all_list_repos(path, allowed):
    """Lê toda a lista, seguindo a paginação pública quando existir."""
    url = "https://github.com" + path
    visited, names = set(), []
    for _ in range(30):
        if url in visited:
            raise RuntimeError("Paginação circular")
        visited.add(url)
        html, actual = request(url)
        actual_url = urllib.parse.urlsplit(actual)
        if actual_url.netloc != "github.com" or actual_url.path.rstrip("/") != path.rstrip("/"):
            raise RuntimeError("Lista pública indisponível")
        links = parse_links(html)
        for name in featured_names(links, allowed):
            if name not in names:
                names.append(name)
        candidates = [urllib.parse.urljoin(actual, h) for h, t, rel in links
                      if ("next" in rel.lower().split() or norm(t.strip()) in ("next", "proxima", "proximo", "next page"))]
        next_urls = [u for u in candidates if urllib.parse.urlsplit(u).netloc == "github.com"
                     and urllib.parse.urlsplit(u).path.rstrip("/") == path.rstrip("/")
                     and any(k in urllib.parse.parse_qs(urllib.parse.urlsplit(u).query)
                             for k in ("page", "after", "cursor"))]
        if not next_urls:
            return names
        url = next_urls[0]
    raise RuntimeError("Limite de paginação excedido")

def portfolio_selection(repos):
    public_names = {r["name"].lower(): r["name"] for r in repos}
    try:
        selected = set(all_list_repos(PORTFOLIO_LIST_PATH, public_names))
    except (RuntimeError, urllib.error.URLError, TimeoutError) as exc:
        print(f"Lista github.io indisponível: {type(exc).__name__}", file=sys.stderr)
        return [], "unavailable"
    return [repo for repo in repos if repo["name"] in selected], "ok"


def find_categories(repos):
    allowed = {r["name"].lower(): r["name"] for r in repos}
    mapping = {}
    try:
        html, _ = request(f"https://github.com/{OWNER}?tab=stars")
        paths = category_paths(parse_links(html))
    except (urllib.error.URLError, TimeoutError) as exc:
        print(f"Categorias indisponíveis: {type(exc).__name__}", file=sys.stderr)
        return {}, "unavailable", []
    if not paths:
        return {}, "not_configured", []
    synced = []
    for category in CATEGORIES:
        if category not in paths:
            continue
        try:
            names = all_list_repos(paths[category], allowed)
            for name in names:
                mapping.setdefault(name, []).append(category)
            synced.append(category)
        except (RuntimeError, urllib.error.URLError, TimeoutError) as exc:
            print(f"Categoria {category} indisponível: {type(exc).__name__}", file=sys.stderr)
    return mapping, "ok" if len(synced) == len(paths) else "partial", synced

def main():
    try:
        previous = json.loads(OUT.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        previous = {}
    repos, portfolio_status = portfolio_selection(public_repos())
    allowed = {r["name"] for r in repos}
    index = {}
    for repo in repos:
        name = repo["name"]
        revision = repo.get("pushed_at") or ""
        branch = repo.get("default_branch") or "main"
        cached = previous.get("repos", {}).get(name, {})
        if cached.get("pushed_at") == revision and cached.get("branch") == branch and cached.get("paths_version") == 2 and isinstance(cached.get("paths"), dict):
            index[name] = cached
            continue
        try:
            tree = github_api(f"/repos/{OWNER}/{urllib.parse.quote(name, safe='')}/git/trees/{urllib.parse.quote(branch, safe='')}?recursive=1")
            paths = classify([e["path"] for e in tree.get("tree", []) if e.get("type") == "blob"])
            index[name] = {"pushed_at": revision, "branch": branch, "paths_version": 2, "paths": paths}
        except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as exc:
            print(f"Documento indisponível para {name}: {type(exc).__name__}", file=sys.stderr)
    enrich(OWNER, repos, index)
    try:
        featured = find_featured(repos)
        status = "ok"
    except (RuntimeError, urllib.error.URLError, TimeoutError) as exc:
        print(str(exc), file=sys.stderr)
        # Não publica uma seleção desatualizada se não confirmar a lista.
        featured, status = [], "unavailable"
    categories, category_status, category_lists = find_categories(repos)
    result = {"version": 3, "portfolio_status": portfolio_status, "portfolio": sorted(allowed),
              "featured": [n for n in featured if n in allowed][:4], "featured_status": status,
              "categories": categories, "category_status": category_status, "category_lists": category_lists, "repos": index}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"Índice: {len(index)} repositórios públicos; {len(result['featured'])} destaques. Lista: {status}. Categorias: {category_status} ({len(categories)} projetos; {len(category_lists)} listas).")

if __name__ == "__main__":
    main()
