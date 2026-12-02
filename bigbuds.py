"""
Big Buds — aplicativo do time.
Servidor local (somente 127.0.0.1) que serve a interface e consulta a Steam Web API.
Sem dependências externas: apenas Python 3.8+.

Uso:
    pythonw bigbuds.py              -> abre a janela do app (fecha sozinho quando a janela é fechada)
    python  bigbuds.py --sem-janela -> só o servidor, sem abrir janela e sem auto-desligar
    python  bigbuds.py --servidor   -> modo servidor do time: aceita acesso pela rede/internet,
                                       protegido pela senha do time (config.json: "senha_time")
"""
import datetime
import email.utils
import hashlib
import hmac
import html as htmllib
import secrets
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote, unquote, urlencode, urlparse
from urllib.request import Request, urlopen
from xml.etree import ElementTree

APP_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(APP_DIR, "static")
CONFIG_PATH = os.path.join(APP_DIR, "config.json")
BACKUP_DIR = os.path.join(APP_DIR, "backups")
DATA_FILE = "bigbuds_dados.json"
PORT = int(os.environ.get("BIGBUDS_PORT", "8765"))
CS_APPID = 730
SERVER_MODE = "--servidor" in sys.argv
LOGIN_FAILS = {}  # ip -> (falhas, bloqueado_ate)

LOCK = threading.RLock()
LAST_PING = time.time()
EXIT_AT = None


# ----------------------------------------------------------------- utilidades
class ApiError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code, self.msg = code, msg


class SteamError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code = code


def new_id():
    return uuid.uuid4().hex[:12]


def today():
    return datetime.date.today().isoformat()


def now_iso():
    return datetime.datetime.now().isoformat(timespec="seconds")


def txt(v, n=200):
    return str(v if v is not None else "").strip()[:n]


def cents(v):
    try:
        return max(0, int(round(float(v))))
    except (TypeError, ValueError):
        return 0


def date_s(v):
    v = txt(v, 10)
    return v if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v) else ""


# ---------------------------------------------------------------- configuração
def load_config():
    cfg = {"steam_api_key": "", "data_dir": os.path.join(APP_DIR, "dados"),
           "update_repo": "vinicios102-png/bigbuds", "update_branch": "main"}
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, encoding="utf-8") as f:
                cfg.update(json.load(f))
        except (OSError, ValueError):
            pass
    return cfg


def save_config():
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(CFG, f, ensure_ascii=False, indent=2)


CFG = load_config()


def public_config():
    key = CFG.get("steam_api_key", "")
    return {
        "has_key": bool(key),
        "key_hint": ("••••" + key[-4:]) if len(key) >= 4 else "",
        "data_dir": CFG["data_dir"],
        "data_file": data_path(),
        "server": SERVER_MODE,
        "version": current_version()[:7],
    }


# ------------------------------------------------------- senha (modo servidor)
def ensure_password():
    changed = False
    if not CFG.get("senha_time"):
        CFG["senha_time"] = "bigbuds-" + secrets.token_hex(3)
        changed = True
    if not CFG.get("segredo_sessao"):
        CFG["segredo_sessao"] = secrets.token_hex(32)
        changed = True
    if changed:
        save_config()


def session_token():
    return hmac.new(CFG["segredo_sessao"].encode(), CFG["senha_time"].encode(), hashlib.sha256).hexdigest()


def is_authed(cookie_header):
    if not SERVER_MODE:
        return True
    for part in (cookie_header or "").split(";"):
        k, _, v = part.strip().partition("=")
        if k == "bb_sess" and hmac.compare_digest(v, session_token()):
            return True
    return False


def check_login(ip, senha):
    fails, until = LOGIN_FAILS.get(ip, (0, 0))
    if time.time() < until:
        raise ApiError(429, "Muitas tentativas. Espere 5 minutos.")
    if hmac.compare_digest(txt(senha, 100).encode(), CFG["senha_time"].encode()):
        LOGIN_FAILS.pop(ip, None)
        return True
    time.sleep(1)
    fails += 1
    LOGIN_FAILS[ip] = (fails, time.time() + 300 if fails >= 8 else 0)
    raise ApiError(401, "Senha errada.")


# ---------------------------------------------------------------------- dados
def default_data():
    def ev(title, kind, city, start="", end="", notes=""):
        return {"id": new_id(), "title": title, "kind": kind, "city": city, "place": "",
                "start": start, "end": end, "notes": notes, "budget": 0, "goal": 0,
                "attendees": [], "done": True}

    return {
        "version": 1,
        "team": {"name": "Big Buds", "founded": "2021-06-01", "treasurer": "", "pix": ""},
        "members": [{
            "id": new_id(), "nick": "GABIGOL", "name": "", "city": "Rio de Janeiro - RJ",
            "steam_input": "", "steamid": "", "steam": None, "stats": None,
            "playtime": None, "history": [], "updated_at": None, "error": None,
        }],
        "events": [
            ev("Major do Rio — nosso primeiro encontro", "major", "Rio de Janeiro - RJ",
               "2022-11-10", "2022-11-13", "Primeiro encontro presencial do time. Casa alugada para jogarmos juntos."),
            ev("GET Rio 2024 — Maracanãzinho", "campeonato", "Rio de Janeiro - RJ", "2024-04-18", "2024-04-20",
               "Global Esports Tour Rio 2024: 8 times, US$ 200 mil em prêmios. "
               "paiN Gaming campeã (2x1 na Imperial na final)."),
            ev("Encontro em São Paulo #1", "encontro", "São Paulo - SP",
               notes="Casa alugada. Ajuste a data em Editar."),
            ev("Encontro em São Paulo #2", "encontro", "São Paulo - SP",
               notes="Casa alugada. Ajuste a data em Editar."),
        ],
        "fund": [],
    }


def data_path():
    return os.path.join(CFG["data_dir"], DATA_FILE)


def load_data():
    p = data_path()
    if not os.path.exists(p):
        d = default_data()
        save_data(d)
        return d
    for attempt in range(3):
        try:
            with open(p, encoding="utf-8") as f:
                d = json.load(f)
            break
        except (OSError, ValueError):
            if attempt == 2:
                raise ApiError(500, f"Não consegui ler {p}. Restaure um backup da pasta 'backups'.")
            time.sleep(0.3)
    for k, v in default_data().items():
        d.setdefault(k, v)
    return d


def save_data(d):
    os.makedirs(CFG["data_dir"], exist_ok=True)
    p = data_path()
    if os.path.exists(p):  # backup diário local
        os.makedirs(BACKUP_DIR, exist_ok=True)
        bp = os.path.join(BACKUP_DIR, f"dados-{today()}.json")
        if not os.path.exists(bp):
            shutil.copyfile(p, bp)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
    try:
        os.replace(tmp, p)
    except PermissionError:  # pastas sincronizadas (Drive/OneDrive) às vezes travam o arquivo
        time.sleep(0.5)
        try:
            os.replace(tmp, p)
        except PermissionError:
            shutil.copyfile(tmp, p)
            os.remove(tmp)


def state():
    with LOCK:
        return {"data": load_data(), "config": public_config()}


# --------------------------------------------------------------- sanitização
def clean_member(b, d):
    nick = txt(b.get("nick"), 40)
    if not nick:
        raise ApiError(400, "Informe o nick do jogador.")
    return {"nick": nick, "name": txt(b.get("name"), 80), "city": txt(b.get("city"), 80),
            "steam_input": txt(b.get("steam_input"), 200)}


def clean_event(b, d):
    title = txt(b.get("title"), 120)
    if not title:
        raise ApiError(400, "Informe o nome do evento.")
    ids = {m["id"] for m in d["members"]}
    kind = b.get("kind") if b.get("kind") in ("encontro", "campeonato", "major", "online", "outro") else "encontro"
    start, end = date_s(b.get("start")), date_s(b.get("end"))
    if start and end and end < start:
        raise ApiError(400, "A data de fim é anterior à data de início.")
    return {"title": title, "kind": kind, "city": txt(b.get("city"), 80), "place": txt(b.get("place"), 160),
            "start": start, "end": end, "notes": txt(b.get("notes"), 2000),
            "budget": cents(b.get("budget")), "goal": cents(b.get("goal")),
            "attendees": [i for i in (b.get("attendees") or []) if i in ids], "done": bool(b.get("done"))}


def clean_fund(b, d):
    typ = "saida" if b.get("type") == "saida" else "entrada"
    amount = cents(b.get("amount"))
    if amount <= 0:
        raise ApiError(400, "Informe um valor maior que zero.")
    member_id = txt(b.get("member_id"), 20)
    if member_id and member_id not in {m["id"] for m in d["members"]}:
        member_id = ""
    if typ == "entrada" and not member_id:
        raise ApiError(400, "Escolha quem fez a contribuição.")
    event_id = txt(b.get("event_id"), 20)
    if event_id and event_id not in {e["id"] for e in d["events"]}:
        event_id = ""
    return {"type": typ, "member_id": member_id, "event_id": event_id, "amount": amount,
            "date": date_s(b.get("date")) or today(), "desc": txt(b.get("desc"), 200)}


CLEANERS = {"members": clean_member, "events": clean_event, "fund": clean_fund}


# ---------------------------------------------------------------------- Steam
def steam_call(key, iface, method, ver, **params):
    params["key"] = key
    url = f"https://api.steampowered.com/{iface}/{method}/{ver}/?{urlencode(params)}"
    try:
        with urlopen(Request(url, headers={"User-Agent": "BigBudsApp/1.0"}), timeout=15) as r:
            return json.loads(r.read().decode("utf-8"))
    except HTTPError as e:
        raise SteamError(e.code, f"Steam respondeu erro {e.code}")
    except (URLError, TimeoutError, OSError):
        raise SteamError(0, "Sem conexão com a Steam. Verifique a internet.")
    except ValueError:
        raise SteamError(0, "Resposta inválida da Steam.")


def resolve_steamid(raw, key):
    raw = raw.strip()
    m = re.search(r"(7656\d{13})", raw)
    if m:
        return m.group(1)
    m = re.search(r"steamcommunity\.com/id/([^/?#\s]+)", raw)
    vanity = m.group(1) if m else raw.strip("/ ")
    if not re.fullmatch(r"[A-Za-z0-9_\-]{2,64}", vanity):
        raise SteamError(0, "Link da Steam não reconhecido. Use o link do perfil ou o SteamID64.")
    res = steam_call(key, "ISteamUser", "ResolveVanityURL", "v1", vanityurl=vanity).get("response", {})
    if res.get("success") != 1:
        raise SteamError(0, f"Perfil '{vanity}' não encontrado na Steam.")
    return res["steamid"]


def fetch_steam(member, key):
    """Consulta a Steam e devolve só os campos atualizados do membro."""
    out = {"error": None}
    if not member.get("steam_input"):
        return {"error": "Sem perfil Steam cadastrado."}
    try:
        sid = member.get("steamid") or resolve_steamid(member["steam_input"], key)
        out["steamid"] = sid
        try:
            players = steam_call(key, "ISteamUser", "GetPlayerSummaries", "v2", steamids=sid)["response"]["players"]
        except SteamError as e:
            if e.code in (401, 403):
                raise SteamError(e.code, "Steam Web API Key inválida. Confira em Configurações.")
            raise
        if not players:
            raise SteamError(0, "Perfil não encontrado na Steam.")
        p = players[0]
        out["steam"] = {"personaname": p.get("personaname"), "avatar": p.get("avatarfull"),
                        "profileurl": p.get("profileurl"), "visibility": p.get("communityvisibilitystate"),
                        "state": p.get("personastate", 0), "game": p.get("gameextrainfo")}
        try:
            og = steam_call(key, "IPlayerService", "GetOwnedGames", "v1", steamid=sid,
                            include_played_free_games=1, **{"appids_filter[0]": CS_APPID}).get("response", {})
            g = next((x for x in og.get("games", []) if x.get("appid") == CS_APPID), None)
            out["playtime"] = {"forever": g.get("playtime_forever", 0), "two_weeks": g.get("playtime_2weeks", 0)} if g else None
        except SteamError:
            out["playtime"] = None
        try:
            ps = steam_call(key, "ISteamUserStats", "GetUserStatsForGame", "v2",
                            appid=CS_APPID, steamid=sid).get("playerstats", {})
            out["stats"] = {s["name"]: s["value"] for s in ps.get("stats", [])}
        except SteamError as e:
            if e.code == 0:
                raise
            out["error"] = ('Estatísticas de CS indisponíveis: deixe "Detalhes de jogo" como Público '
                            "nas configurações de privacidade da Steam.")
        out["updated_at"] = now_iso()
    except SteamError as e:
        out["error"] = str(e)
    return out


def add_snapshot(m):
    st, pt = m.get("stats"), m.get("playtime")
    if not st:
        return
    snap = {"date": today(), "kills": st.get("total_kills", 0), "deaths": st.get("total_deaths", 0),
            "hs": st.get("total_kills_headshot", 0), "wins": st.get("total_matches_won", 0),
            "matches": st.get("total_matches_played", 0), "minutes": (pt or {}).get("forever", 0)}
    h = [x for x in m.get("history", []) if x.get("date") != snap["date"]]
    h.append(snap)
    m["history"] = h[-365:]


def refresh_members(ids):
    key = CFG.get("steam_api_key", "").strip()
    if not key:
        raise ApiError(400, "Configure a Steam Web API Key em Configurações primeiro.")
    with LOCK:
        members = [dict(m) for m in load_data()["members"] if m["id"] in ids]
    results = {m["id"]: fetch_steam(m, key) for m in members}  # rede fora do lock
    with LOCK:
        d = load_data()
        for m in d["members"]:
            if m["id"] in results:
                m.update(results[m["id"]])
                add_snapshot(m)
        save_data(d)
    return state()


# ------------------------------------------------------------- notícias / jogos
NEWS_CACHE_PATH = os.path.join(APP_DIR, "cache_noticias.json")
NEWS_TTL = 10 * 60
NEWS_LOCK = threading.Lock()
NEWS = {"at": 0, "data": None}
BROWSER_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0 Safari/537.36")
SKIP_LABELS = {"Destaque", "Fixado", "Patrocinado", "Ao vivo", "AO VIVO"}


def http_text(url, timeout=20):
    req = Request(url, headers={"User-Agent": BROWSER_UA, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8"})
    with urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def strip_parts(fragment):
    text = htmllib.unescape(re.sub(r"<[^>]+>", "|", fragment))
    return [p.strip() for p in text.split("|") if p.strip()]


def norm_title(t):
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())[:48]


def parse_draft5_home(page):
    news, order = {}, []
    for href, inner in re.findall(r'<a[^>]+href="(/noticia/[^"#?]+)"[^>]*>(.*?)</a>', page, re.S):
        raw = strip_parts(inner)
        parts = [p for p in raw if p not in SKIP_LABELS]
        img = re.search(r'url=(https%3A%2F%2Fstatic\.draft5\.gg%2Fnews%2F[^&"]+)', inner)
        it = news.get(href)
        if not it:
            it = {"source": "draft5", "url": "https://draft5.gg" + href, "title": "", "subtitle": "",
                  "image": "", "date": None, "featured": False}
            news[href] = it
            order.append(href)
        if parts and not it["title"]:
            it["title"] = parts[0]
            if len(parts) > 1:
                it["subtitle"] = parts[1]
        elif len(parts) > 1 and not it["subtitle"] and parts[0] == it["title"]:
            it["subtitle"] = parts[1]
        if img and not it["image"]:
            it["image"] = unquote(img.group(1))
        if "Destaque" in raw:
            it["featured"] = True
    return [news[h] for h in order if news[h]["title"]]


def parse_draft5_matches(page):
    out, seen = [], set()
    marks = [(m.start(), m.group(1)) for m in re.finditer(r'href="(/partida/[^"]+)"', page)]
    for i, (pos, href) in enumerate(marks):
        if href in seen:
            continue
        seg = page[pos: marks[i + 1][0] if i + 1 < len(marks) else pos + 6000]
        teams = [htmllib.unescape(t).strip() for t in re.findall(r'_teamName[^"]*"[^>]*>([^<]+)<', seg)]
        if len(teams) < 2:
            continue
        seen.add(href)
        logos = [unquote(u) for u in dict.fromkeys(re.findall(r'url=(https%3A%2F%2Fstatic\.draft5\.gg%2Fteams%2F[^&"]+)', seg))]
        scores = [re.sub(r"<[^>]*>|<!--.*?-->", "", s).strip()
                  for s in re.findall(r'_score[^"]*"[^>]*>(.*?)</span>', seg, re.S)]
        tour = re.search(r'_tournamentName[^"]*"[^>]*>([^<]+)<', seg)
        fmt = re.search(r'title="Melhor de[^"]*">([^<]+)<', seg)
        when = re.search(r'title="(\d\d)/(\d\d)/(\d{4})">(\d\d:\d\d)<', seg)
        out.append({
            "url": "https://draft5.gg" + href,
            "tournament": htmllib.unescape(tour.group(1)).strip() if tour else "",
            "format": fmt.group(1).strip() if fmt else "",
            "teams": [{"name": teams[k], "logo": logos[k] if k < len(logos) else "",
                       "score": scores[k] if k < len(scores) else ""} for k in range(2)],
            "date": f"{when.group(3)}-{when.group(2)}-{when.group(1)}T{when.group(4)}" if when else None,
            "live": bool(re.search(r"ao vivo|live", seg, re.I)),
        })
    return out[:20]


def parse_gnews(xml, source):
    items = []
    root = ElementTree.fromstring(xml)
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        src = (it.findtext("source") or "").strip()
        if src and title.endswith(" - " + src):
            title = title[: -len(src) - 3]
        link = (it.findtext("link") or "").strip()
        date = None
        try:
            date = email.utils.parsedate_to_datetime(it.findtext("pubDate")).astimezone().isoformat(timespec="minutes")
        except (TypeError, ValueError):
            pass
        if title and link.startswith("https://"):
            items.append({"source": source, "url": link, "title": htmllib.unescape(title), "subtitle": "",
                          "image": "", "date": date, "featured": False})
    return items


def gnews_url(query, lang="pt-BR", country="BR"):
    ceid = f"{country}:{'pt-419' if lang == 'pt-BR' else lang.split('-')[0]}"
    return f"https://news.google.com/rss/search?q={quote(query)}&hl={lang}&gl={country}&ceid={ceid}"


def build_news():
    jobs = {
        "d5_home": lambda: http_text("https://draft5.gg/"),
        "d5_g": lambda: http_text(gnews_url("site:draft5.gg when:14d")),
        "hltv_g": lambda: http_text(gnews_url("site:hltv.org when:7d", "en-US", "US")),
    }
    res, errors = {}, []
    with ThreadPoolExecutor(3) as ex:
        futs = {k: ex.submit(f) for k, f in jobs.items()}
        for k, f in futs.items():
            try:
                res[k] = f.result()
            except Exception as e:  # noqa
                errors.append(f"{'Draft5' if k.startswith('d5') else 'HLTV'}: {e}")
    d5, matches, hltv, d5g = [], [], [], []
    if "d5_home" in res:
        try:
            d5 = parse_draft5_home(res["d5_home"])
            matches = parse_draft5_matches(res["d5_home"])
        except Exception as e:  # noqa
            errors.append(f"Draft5: formato da página mudou ({e})")
    for key, src, target in (("d5_g", "draft5", d5g), ("hltv_g", "hltv", hltv)):
        if key in res:
            try:
                target.extend(parse_gnews(res[key], src))
            except ElementTree.ParseError as e:
                errors.append(f"{src}: {e}")
    # datas do Draft5 vêm do Google Notícias; notícias extras entram sem imagem
    dates = {norm_title(i["title"]): i["date"] for i in d5g}
    known = set()
    for i in d5:
        i["date"] = dates.get(norm_title(i["title"]))
        known.add(norm_title(i["title"]))
    d5 += [i for i in d5g if norm_title(i["title"]) not in known]
    seen, items = set(), []
    for i in d5 + hltv:
        k = norm_title(i["title"])
        if k and k not in seen:
            seen.add(k)
            items.append(i)

    def sort_key(i):  # mais recentes primeiro; sem data vão para o fim
        try:
            return datetime.datetime.fromisoformat(i["date"]).timestamp()
        except (TypeError, ValueError):
            return 0
    items = [i for i in items if not (i["source"] == "hltv" and re.search(r"\bvs\.? .+ at ", i["title"]))]
    items.sort(key=sort_key, reverse=True)
    matches = [m for m in matches if not all(t["name"].upper() == "TBA" for t in m["teams"])]
    return {"items": items, "matches": matches, "updated_at": now_iso(), "errors": errors}


def get_news(force=False):
    with NEWS_LOCK:
        if NEWS["data"] is None and os.path.exists(NEWS_CACHE_PATH):
            try:
                with open(NEWS_CACHE_PATH, encoding="utf-8") as f:
                    NEWS["data"] = json.load(f)
                NEWS["at"] = os.path.getmtime(NEWS_CACHE_PATH)
            except (OSError, ValueError):
                pass
        if not force and NEWS["data"] and time.time() - NEWS["at"] < NEWS_TTL:
            return NEWS["data"]
        data = build_news()
        if not data["items"] and NEWS["data"]:  # sem internet: mantém o último cache
            NEWS["data"]["errors"] = data["errors"]
            return NEWS["data"]
        NEWS.update(at=time.time(), data=data)
        try:
            with open(NEWS_CACHE_PATH, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
        except OSError:
            pass
        return data


OPEN_HOSTS = ("draft5.gg", "news.google.com", "hltv.org", "steamcommunity.com", "steampowered.com")


def open_external(url):
    u = urlparse(url or "")
    host = (u.hostname or "").lower()
    if u.scheme != "https" or not any(host == h or host.endswith("." + h) for h in OPEN_HOSTS):
        raise ApiError(400, "Link não permitido.")
    webbrowser.open(url)


# ------------------------------------------------------------------------ API
def api(method, parts, body, query=""):
    global LAST_PING, EXIT_AT
    if parts == ["ping"]:
        LAST_PING, EXIT_AT = time.time(), None
        return {"ok": True, "app": "bigbuds"}
    if parts == ["bye"] and method == "POST":
        if not SERVER_MODE:
            EXIT_AT = time.time() + 5
        return {"ok": True}
    if parts == ["state"] and method == "GET":
        return state()
    if parts == ["news"] and method == "GET":
        return get_news(force="force=1" in query)
    if parts == ["open"] and method == "POST":
        if SERVER_MODE:  # no servidor, quem abre o link é o navegador de cada um
            raise ApiError(400, "Abra no navegador.")
        open_external(body.get("url"))
        return {"ok": True}
    if parts == ["refresh-all"] and method == "POST":
        with LOCK:
            ids = {m["id"] for m in load_data()["members"] if m.get("steam_input")}
        return refresh_members(ids)
    if len(parts) == 3 and parts[0] == "members" and parts[2] == "refresh" and method == "POST":
        return refresh_members({parts[1]})
    if parts == ["team"] and method == "PUT":
        with LOCK:
            d = load_data()
            d["team"] = {"name": txt(body.get("name"), 60) or "Big Buds",
                         "founded": date_s(body.get("founded")) or d["team"].get("founded", ""),
                         "treasurer": txt(body.get("treasurer"), 60), "pix": txt(body.get("pix"), 120)}
            save_data(d)
        return state()
    if parts == ["config"] and method == "PUT":
        with LOCK:
            if "steam_api_key" in body:
                k = txt(body["steam_api_key"], 64)
                if k and not re.fullmatch(r"[A-Fa-f0-9]{32}", k):
                    raise ApiError(400, "A Steam Web API Key tem 32 caracteres (0-9, A-F).")
                CFG["steam_api_key"] = k
            if body.get("data_dir") and SERVER_MODE:
                raise ApiError(403, "No modo servidor a pasta de dados só pode ser mudada no PC do servidor.")
            if body.get("data_dir"):
                new_dir = os.path.abspath(os.path.expandvars(txt(body["data_dir"], 400)))
                if new_dir != CFG["data_dir"]:
                    try:
                        os.makedirs(new_dir, exist_ok=True)
                    except OSError:
                        raise ApiError(400, "Não consegui acessar essa pasta.")
                    current = load_data()
                    CFG["data_dir"] = new_dir
                    if not os.path.exists(data_path()):  # pasta nova: leva os dados atuais
                        save_data(current)
            save_config()
        return state()
    if parts == ["import"] and method == "POST":
        if not all(isinstance(body.get(k), list) for k in ("members", "events", "fund")):
            raise ApiError(400, "Arquivo de backup inválido.")
        with LOCK:
            save_data(body)
        return state()
    if len(parts) == 1 and parts[0] in CLEANERS and method == "POST":
        with LOCK:
            d = load_data()
            item = CLEANERS[parts[0]](body, d)
            item["id"] = new_id()
            if parts[0] == "members":
                item.update({"steamid": "", "steam": None, "stats": None, "playtime": None,
                             "history": [], "updated_at": None, "error": None})
            if parts[0] == "fund":
                item["created_at"] = now_iso()
            d[parts[0]].append(item)
            save_data(d)
        return state()
    if len(parts) == 2 and parts[0] in CLEANERS and method in ("PUT", "DELETE"):
        coll, iid = parts
        with LOCK:
            d = load_data()
            item = next((x for x in d[coll] if x["id"] == iid), None)
            if not item:
                raise ApiError(404, "Item não encontrado (talvez já tenha sido removido).")
            if method == "DELETE":
                d[coll].remove(item)
                if coll == "members":
                    for e in d["events"]:
                        e["attendees"] = [a for a in e["attendees"] if a != iid]
            else:
                upd = CLEANERS[coll](body, d)
                if coll == "members" and upd["steam_input"] != item.get("steam_input"):
                    upd["steamid"] = ""
                item.update(upd)
            save_data(d)
        return state()
    raise ApiError(404, "Rota não encontrada.")


MIME = {".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon"}


class Handler(BaseHTTPRequestHandler):
    server_version = "BigBuds/1.0"

    def log_message(self, *args):
        pass

    def send_bytes(self, code, data, ctype, extra_headers=()):
        self.send_response(code)
        for k, v in extra_headers:
            self.send_header(k, v)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def send_json(self, obj, code=200, extra_headers=()):
        self.send_bytes(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8",
                        extra_headers)

    def do_GET(self):
        self.route("GET")

    def do_POST(self):
        self.route("POST")

    def do_PUT(self):
        self.route("PUT")

    def do_DELETE(self):
        self.route("DELETE")

    def route(self, method):
        host = (self.headers.get("Host") or "").rsplit(":", 1)[0].strip("[]").lower()
        allowed = {host} if SERVER_MODE else {"127.0.0.1", "localhost"}
        if host not in allowed or not host:
            return self.send_json({"error": "Acesso negado."}, 403)
        origin = self.headers.get("Origin")
        if method != "GET" and origin and (urlparse(origin).hostname or "").lower() not in allowed:
            return self.send_json({"error": "Acesso negado."}, 403)
        path = urlparse(self.path).path
        authed = is_authed(self.headers.get("Cookie"))
        try:
            if not path.startswith("/api/"):
                if method != "GET":
                    raise ApiError(405, "Método não permitido.")
                if not authed and path in ("/", "/index.html"):
                    path = "/entrar.html"
                return self.static(path)
            if path == "/api/login" and method == "POST":
                body = self.read_body()
                check_login(self.client_address[0], body.get("senha"))
                return self.send_json({"ok": True}, extra_headers=[(
                    "Set-Cookie", f"bb_sess={session_token()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000")])
            if not authed:
                raise ApiError(401, "Faça login com a senha do time.")
            body = self.read_body() if method in ("POST", "PUT") else {}
            self.send_json(api(method, [p for p in path.split("/") if p][1:], body, urlparse(self.path).query))
        except ApiError as e:
            self.send_json({"error": e.msg}, e.code)
        except Exception as e:  # noqa
            self.send_json({"error": f"Erro interno: {e}"}, 500)

    def read_body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 10_000_000:
            raise ApiError(413, "Arquivo grande demais.")
        if not n:
            return {}
        try:
            body = json.loads(self.rfile.read(n).decode("utf-8") or "{}")
        except ValueError:
            body = {}
        if not isinstance(body, dict):
            raise ApiError(400, "Dados inválidos.")
        return body

    def static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/").removeprefix("static/")
        full = os.path.realpath(os.path.join(STATIC_DIR, rel))
        if not full.startswith(os.path.realpath(STATIC_DIR) + os.sep) or not os.path.isfile(full):
            return self.send_bytes(404, b"Nao encontrado", "text/plain")
        with open(full, "rb") as f:
            self.send_bytes(200, f.read(), MIME.get(os.path.splitext(full)[1], "application/octet-stream"))


# ---------------------------------------------------------------- inicialização
def downloads_dir():
    return os.path.join(os.path.expanduser("~"), "Downloads")


def set_downloads_folder(profile):
    """Faz os arquivos exportados (CSV, backup, calendário) irem direto para Downloads, sem perguntar."""
    pref_path = os.path.join(profile, "Default", "Preferences")
    try:
        prefs = {}
        if os.path.exists(pref_path):
            with open(pref_path, encoding="utf-8") as f:
                prefs = json.load(f)
        dl = prefs.setdefault("download", {})
        dl.update({"default_directory": downloads_dir(), "prompt_for_download": False, "directory_upgrade": True})
        prefs.setdefault("savefile", {})["default_directory"] = downloads_dir()
        os.makedirs(os.path.dirname(pref_path), exist_ok=True)
        with open(pref_path, "w", encoding="utf-8") as f:
            json.dump(prefs, f)
    except (OSError, ValueError):
        pass


def open_window(url):
    candidates = [os.path.join(os.environ.get(v, ""), r"Microsoft\Edge\Application\msedge.exe")
                  for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    edge = next((c for c in candidates if os.path.isfile(c)), None)
    if edge:
        profile = os.path.join(os.environ.get("LOCALAPPDATA", APP_DIR), "BigBuds", "janela")
        set_downloads_folder(profile)
        subprocess.Popen([edge, f"--app={url}", f"--user-data-dir={profile}",
                          "--window-size=1380,880", "--no-first-run", "--no-default-browser-check"])
    else:
        webbrowser.open(url)


def watchdog():
    while True:
        time.sleep(3)
        if (EXIT_AT and time.time() > EXIT_AT) or time.time() - LAST_PING > 180:
            os._exit(0)


def already_running(url):
    try:
        with urlopen(url + "api/ping", timeout=2) as r:
            return json.loads(r.read()).get("app") == "bigbuds"
    except Exception:  # noqa
        return False


# --------------------------------------------- atualização automática (servidor)
VERSION_PATH = os.path.join(APP_DIR, "versao.txt")
UPDATE_EVERY = 30 * 60
RESTART_CODE = 42  # o "Servidor do Time.bat" reinicia o app quando recebe este código


def current_version():
    try:
        with open(VERSION_PATH, encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def update_repo():
    repo = txt(CFG.get("update_repo") or "", 100)
    return repo if re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9._-]+", repo) else ""


def github_get(url):
    headers = {"User-Agent": "BigBuds-Updater", "Accept": "application/vnd.github+json"}
    if CFG.get("update_token"):
        headers["Authorization"] = "Bearer " + CFG["update_token"]
    with urlopen(Request(url, headers=headers), timeout=60) as r:
        return r.read()


def check_update():
    """Baixa só bigbuds.py e static/ do GitHub. Nunca toca em dados/, config.json ou backups/."""
    import io
    import zipfile
    repo = update_repo()
    if not repo:
        return False
    branch = txt(CFG.get("update_branch") or "main", 60)
    sha = json.loads(github_get(f"https://api.github.com/repos/{repo}/commits/{quote(branch)}"))["sha"]
    if sha == current_version():
        return False
    z = zipfile.ZipFile(io.BytesIO(github_get(f"https://api.github.com/repos/{repo}/zipball/{sha}")))
    files = {}
    for name in z.namelist():
        rel = name.split("/", 1)[1] if "/" in name else ""
        if not rel or rel.endswith("/"):
            continue
        if rel == "bigbuds.py" or (rel.startswith("static/") and ".." not in rel.split("/")):
            files[rel] = z.read(name)
    if "bigbuds.py" not in files or "static/index.html" not in files:
        raise RuntimeError("pacote do GitHub incompleto")
    compile(files["bigbuds.py"], "bigbuds.py", "exec")  # não instala código quebrado
    for rel, content in files.items():
        dest = os.path.realpath(os.path.join(APP_DIR, rel))
        if not dest.startswith(os.path.realpath(APP_DIR) + os.sep):
            continue
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        tmp = dest + ".novo"
        with open(tmp, "wb") as f:
            f.write(content)
        os.replace(tmp, dest)
    with open(VERSION_PATH, "w", encoding="utf-8") as f:
        f.write(sha)
    return True


def updater():
    time.sleep(20)
    while True:
        try:
            if check_update():
                print(f"[{now_iso()}] Versão nova instalada. Reiniciando...", flush=True)
                os._exit(RESTART_CODE)
        except Exception as e:  # noqa
            print(f"[{now_iso()}] Não consegui checar atualização: {e}", flush=True)
        time.sleep(UPDATE_EVERY)


def serve_team():
    ensure_password()
    with LOCK:
        load_data()
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("=" * 56)
    print(" BIG BUDS - MODO SERVIDOR DO TIME")
    print(f" Porta: {PORT}   (na rede local: http://<IP-deste-PC>:{PORT})")
    print(f" Senha do time: {CFG['senha_time']}")
    print(f" Para trocar a senha, edite \"senha_time\" em {CONFIG_PATH}")
    print(" Deixe esta janela aberta. Ctrl+C para desligar.")
    if update_repo():
        print(f" Atualização automática: github.com/{update_repo()} (versão {current_version()[:7] or 'inicial'})")
        threading.Thread(target=updater, daemon=True).start()
    print("=" * 56, flush=True)
    srv.serve_forever()


def main():
    if SERVER_MODE:
        return serve_team()
    headless = "--sem-janela" in sys.argv
    url = f"http://127.0.0.1:{PORT}/"
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        if already_running(url):
            open_window(url)
        else:
            print(f"A porta {PORT} está ocupada por outro programa.")
        return
    with LOCK:
        load_data()  # cria o arquivo de dados na primeira execução
    if headless:
        print(f"Big Buds rodando em {url}")
    else:
        threading.Thread(target=watchdog, daemon=True).start()
        threading.Timer(0.4, open_window, args=(url,)).start()
    srv.serve_forever()


if __name__ == "__main__":
    main()
