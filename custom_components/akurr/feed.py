"""Torrent.ai feeds through Prowlarr and downloads through Radarr or Sonarr."""

from __future__ import annotations

import asyncio
from datetime import timezone
from email.utils import parsedate_to_datetime
from hashlib import sha256
from xml.etree import ElementTree

from aiohttp import ClientError

from .api import MediaError
from .models import public_url

CATEGORIES = {
    "movies": "2000",
    "tv": "100058,100042,100059,100079,100056,100084",
    "animation": "100076,100027,100081,100086,100035,100080,100052,100085",
}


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
            "id": release_key(item.findtext("guid")), "title": item.findtext("title"),
            "poster": public_url(attrs.get("coverurl")), "published": published,
            "details_url": public_url(item.findtext("comments"), tracker_only=True),
            "size": int(size) if size and size.isascii() and size.isdecimal() else None,
            "seeders": int(attrs["seeders"]) if (attrs.get("seeders") or "").isascii() and (attrs.get("seeders") or "").isdecimal() else None,
            "tracker_ids": sorted({int(c) - 100000 for c in categories if c and c.isascii() and c.isdecimal() and 100000 < int(c) < 200000}),
        })
    return sorted(rows, key=lambda row: row["published"] or 0, reverse=True)[:50]


async def fetch(client, indexer_id):
    async def page(category):
        try:
            async with asyncio.timeout(45):
                async with client.session.get(
                    f"{client.base}/{indexer_id}/api", params={"t": "search", "cat": category, "limit": 50},
                    headers=client.headers, ssl=client.ssl, allow_redirects=False,
                ) as response:
                    if response.status != 200:
                        raise MediaError(f"Prowlarr feed returned HTTP {response.status}.")
                    return parse_feed(await response.read())
        except (ClientError, TimeoutError, ValueError, ElementTree.ParseError) as err:
            raise MediaError("Could not read the Prowlarr feed.") from err
    pages = await asyncio.gather(*(page(category) for category in CATEGORIES.values()))
    return dict(zip(CATEGORIES, pages, strict=True))


async def grab(client, indexer_id, category, key, manager):
    params = [("indexerIds", str(indexer_id)), ("type", "search"), ("limit", "50")]
    params.extend(("categories", value) for value in CATEGORIES[category].split(","))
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
