"""Read Prowlarr torrent indexers and route an exact release back to its source."""

from __future__ import annotations

import asyncio
from datetime import timezone
from email.utils import parsedate_to_datetime
from hashlib import sha256
import hmac
import re
from xml.etree import ElementTree

from aiohttp import ClientError

from .api import MediaError
from .models import public_url

CATEGORIES = {
    "movies": "2000",
    "tv": "100058,100042,100059,100079,100056,100084",
    "animation": "100076,100027,100081,100086,100035,100080,100052,100085",
}


# Torrent.ai and its aliases use native category IDs. Other indexers have
# unrelated numbers, even when the names or descriptions look similar.
_TORRENT_AI = {
    "movies": {"Filmai": {33: "LT", 34: "EN", 32: "RU", 43: "LT subs", 72: "3D", 31: "DVD"},
               "Filmai HD": {74: "LT", 54: "EN", 78: "RU"}},
    "tv": {"Serialai": {58: "LT", 42: "EN", 59: "RU"}, "Serialai HD": {79: "LT", 56: "EN", 84: "RU"}},
    "animation": {"Animacija": {76: "LT", 27: "EN", 81: "RU", 86: "3D", 35: "Anime"},
                  "Animacija HD": {80: "LT", 52: "EN", 85: "RU"}},
}
_LANGUAGES = {
    "LT": "lt ltu lit lithuanian lietuvių lietuviskai lietuviškai",
    "EN": "en eng english", "RU": "ru rus russian русский рус", "PL": "pl pol polish polski",
    "DE": "de deu ger german deutsch", "FR": "fr fra fre french français", "ES": "es esp spa spanish español",
    "UA": "ua ukr ukrainian українська", "IT": "ita italian italiano", "PT": "pt por portuguese",
    "NL": "nl dut nld dutch nederlands", "JA": "jp jpn japanese", "KO": "kor korean", "ZH": "chi zho chinese",
    "LV": "lv lav latvian", "ET": "est estonian", "CS": "cze ces czech", "HI": "hin hindi", "TR": "tur turkish",
}
_LANGUAGE_CODES = {name: code for code, names in _LANGUAGES.items() for name in names.split()}


def _languages(item, title):
    # These are listing hints. Do not equate the indexer's country with the audio language.
    hints = [item.findtext("language") or ""]
    hints.extend(a.get("value") or "" for a in item.findall("{*}attr")
                 if a.get("name", "").lower() in ("language", "languages", "audio"))
    # Avoid interpreting words in the actual title (e.g. "The English Patient") as tags.
    parts = re.split(r"(?i)(?:\b(?:19|20)\d{2}\b|(?<!\w)s\d{1,2}e\d{1,3}|(?:480|576|720|1080|2160)[pi]|web[- .]?dl|blu[- .]?ray)", title, maxsplit=1)
    if len(parts) == 2:
        hints.append(parts[1])
    # Some sources put language codes before the quality, including 2xLT.
    hints.extend(re.findall(r"(?<![^\W_])(?:\d+[xX])?([A-Z]{2,3})(?![^\W_])", parts[0]))
    return list(dict.fromkeys(_LANGUAGE_CODES[word] for word in re.findall(r"[^\W\d_]+", " ".join(hints).casefold())
                              if word in _LANGUAGE_CODES))


def _label(value, fallback):
    if (not isinstance(value, str) or not value.strip() or len(value) > 120
            or re.search(r"://|[?=&@\\\x00-\x1f]|(?:api[ _-]?key|passkey|token)\s*:", value, re.I)):
        return fallback
    return value.strip()


def _categories(categories):
    for category in categories if isinstance(categories, list) else ():
        if not isinstance(category, dict):
            continue
        key = category.get("id")
        if type(key) is int and key > 0:
            yield key, _label(category.get("name"), f"Category {key}")
        yield from _categories(category.get("subCategories") or category.get("subcategories"))


def _groups(native, categories):
    if native:
        # Keep the familiar native shortcuts even on servers reporting only parent categories.
        return [{"tab": tab, "id": str(100000 + number), "label": f"{name} · {language}"}
                for tab, groups in _TORRENT_AI.items() for name, entries in groups.items()
                for number, language in entries.items()]
    groups = []
    for number, name in sorted(categories.items()):
        if 2000 <= number < 3000:
            tab = "movies"
        elif number == 5070:
            tab = "animation"
        elif 5000 <= number < 6000:
            tab = "tv"
        else:
            continue
        if number in (2000, 5000) and any(number < key < number + 1000 for key in categories):
            name = "Other movies" if number == 2000 else "Other TV"
        groups.append({"id": str(number), "tab": tab, "label": name})
    return groups


async def catalog(client, entry_id, default_number):
    """Only return display data. Never copy raw Prowlarr settings, fields or URLs to a card."""
    raw = await client.request("GET", "indexer")
    if not isinstance(raw, list):
        raise MediaError("Prowlarr did not return its indexers.")
    sources = {}
    for item in raw:
        if not isinstance(item, dict) or item.get("enable") is not True or item.get("protocol") != "torrent":
            continue
        number = item.get("id")
        if type(number) is not int or number < 1:
            continue
        name = _label(item.get("name"), f"Indexer {number}")
        definition = _label(item.get("definitionName"), "")
        identifiers = (definition, name)
        native = any(re.match(r"^torrent[. _-]?(?:ai|lt)(?:\b|_)", value, re.I) for value in identifiers)
        caps = item.get("capabilities")
        categories = dict(_categories(caps.get("categories"))) if isinstance(caps, dict) else {}
        groups = _groups(native, categories or {2000: "Movies", 5000: "TV"})
        if not groups:
            continue
        # The admin picker issues opaque references scoped to this server.
        # Members cannot query arbitrary Prowlarr IDs or enumerate the catalog.
        identity = f"akurr-releases/{entry_id}/{client.base}/{number}/{definition}".encode()
        key = hmac.new(client.headers["X-Api-Key"].encode(), identity, sha256).hexdigest()[:32]
        sources[key] = {"number": number, "native": native, "info": {
            "id": key, "name": name, "groups": groups, "default": number == default_number,
        }}
    return sources


def _match_groups(row, source, tab):
    numbers = row.pop("categories")
    groups = source["info"]["groups"]
    matched = [g for g in groups if int(g["id"]) in numbers]
    if not source["native"]:
        # Standard feeds often include both the parent and child ID.
        children = [g for g in matched if g["id"] not in ("2000", "5000")]
        matched = children or matched
        if any(g["tab"] == "animation" for g in matched):
            matched = [g for g in matched if g["tab"] == "animation"]
    if matched:
        return [g["id"] for g in matched if g["tab"] == tab]
    # Some feeds omit categories or only report a parent. Keep unclassified
    # rows in the broad feed, never silently match a specific subcategory.
    if any(2000 <= n < 3000 or 5000 <= n < 6000 for n in numbers) and not source["native"]:
        if not any((tab == "movies" and 2000 <= n < 3000) or (tab == "tv" and 5000 <= n < 6000)
                   or (tab == "animation" and n == 5070) for n in numbers):
            return []
    return ["other"]


class FeedTreeBuilder(ElementTree.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise MediaError("The indexer returned an unsupported XML document.")


def release_key(guid):
    return sha256(guid.encode()).hexdigest() if isinstance(guid, str) and guid else None


def parse_feed(body):
    root = ElementTree.fromstring(body, parser=ElementTree.XMLParser(target=FeedTreeBuilder()))
    channel = root.find("channel")
    if channel is None or root.find(".//error") is not None:
        raise MediaError("The indexer returned an invalid feed.")
    rows = []
    for item in channel.findall("item"):
        if not item.findtext("title"):
            continue
        attrs = {a.get("name"): a.get("value") for a in item.findall("{*}attr")}
        try:
            date = parsedate_to_datetime(item.findtext("pubDate") or "")
            published = (date if date.tzinfo else date.replace(tzinfo=timezone.utc)).timestamp()
        except (ValueError, TypeError, OverflowError):
            published = None
        enclosure = item.find("enclosure")
        size = item.findtext("size") or (enclosure.get("length") if enclosure is not None else "")
        categories = [n.text for n in item.findall("category")]
        categories.extend(a.get("value") for a in item.findall("{*}attr") if a.get("name") == "category")
        rows.append({
            "categories": sorted({int(c) for c in categories if c and len(c) <= 9 and c.isascii() and c.isdecimal()}),
            "languages": _languages(item, item.findtext("title")),
            "id": release_key(item.findtext("guid")), "title": item.findtext("title"),
            "poster": public_url(attrs.get("coverurl")), "published": published,
            "details_url": public_url(item.findtext("comments"), tracker_only=True),
            "size": int(size) if size and size.isascii() and size.isdecimal() else None,
            "seeders": int(attrs["seeders"]) if (attrs.get("seeders") or "").isascii() and (attrs.get("seeders") or "").isdecimal() else None,
            "tracker_ids": sorted({int(c) - 100000 for c in categories if c and len(c) <= 9 and c.isascii() and c.isdecimal() and 100000 < int(c) < 200000}),
        })
    return sorted(rows, key=lambda row: row["published"] or 0, reverse=True)[:50]


def query_categories(source, tab):
    if source["native"]:
        return CATEGORIES[tab]
    if tab == "animation":
        return "5070"
    return "2000" if tab == "movies" else "5000"


async def fetch(client, source, tab):
    """Fetch one recent page, shared across cards with different category filters."""
    try:
        async with asyncio.timeout(35):
            async with client.session.get(
                f"{client.base}/{source['number']}/api",
                params={"t": "search", "cat": query_categories(source, tab), "limit": 50},
                headers=client.headers, ssl=client.ssl, allow_redirects=False,
            ) as response:
                if response.status != 200:
                    raise MediaError(f"Prowlarr feed returned HTTP {response.status}.")
                rows = parse_feed(await response.read())
    except (ClientError, TimeoutError, ValueError, ElementTree.ParseError) as err:
        raise MediaError("Could not read the Prowlarr feed.") from err
    result = []
    for row in rows:
        groups = _match_groups(row, source, tab)
        if not groups:
            continue
        if source["native"]:
            for group in source["info"]["groups"]:
                code = group["label"].rsplit(" · ", 1)[-1]
                if group["id"] in groups and code in _LANGUAGES and code not in row["languages"]:
                    row["languages"].append(code)
        row.update(indexer_id=source["info"]["id"], group_ids=groups)
        if not source["native"]:
            row["details_url"] = None
        result.append(row)
    return result


async def grab(client, indexer_id, category, key, manager, *, categories=None):
    params = [("indexerIds", str(indexer_id)), ("type", "search"), ("limit", "50")]
    params.extend(("categories", value) for value in (categories or CATEGORIES[category]).split(","))
    rows = await client.request("GET", "search", params=params, timeout=60)
    release = next((r for r in rows if r.get("indexerId") == indexer_id and release_key(r.get("guid")) == key), None)
    if not release or not release.get("downloadUrl"):
        raise MediaError("This release is no longer in the latest feed. Refresh and try again.")
    payload = {field: release[field] for field in ("title", "downloadUrl", "publishDate", "size", "indexer", "seeders", "infoHash") if release.get(field) is not None}
    payload["protocol"] = "torrent"
    result = await manager.request("POST", "release/push", payload=payload, timeout=60)
    if not isinstance(result, list) or not result:
        raise MediaError(f"Check {manager.service} activity to confirm this release before retrying.")
    if all(r.get("rejected") or r.get("rejections") for r in result):
        raise MediaError(f"{manager.service} declined this release. Add and monitor the title first, then check its quality profile and logs.")
