"""Isolated transport/model tests. These do not replace a live Home Assistant test."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
import importlib.util
import json
import selectors
import time
from pathlib import Path
from http.cookies import SimpleCookie
import sys
from types import ModuleType, SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "custom_components" / "akurr"
# Import production modules without running Home Assistant's integration lifecycle.
package = ModuleType("akurr_test")
package.__path__ = [str(PACKAGE)]
sys.modules["akurr_test"] = package
if importlib.util.find_spec("aiohttp") is None:
    aiohttp = ModuleType("aiohttp")
    aiohttp.ClientError = type("ClientError", (Exception,), {})
    sys.modules["aiohttp"] = aiohttp

from akurr_test.api import JellyfinClient, JellystatClient, JsonClient, MediaError, QbitClient, SeerrClient, clean_url
from akurr_test.feed import grab as feed_grab, parse_feed, release_key
from akurr_test.manager import ReleaseSelections, activity, delete_movie_file, edit_options, episode_files, library, movie_files, update_title
from akurr_test.models import activity_row, media_result, public_url, seerr_details, torrent_group
from akurr_test.playback import session_row
from akurr_test.request_progress import RequestTracker, stage_for


class Response:
    def __init__(self, value=None, *, status=200, raw=None, cookies=""):
        self.status = status
        self.body = json.dumps(value) if raw is None else raw
        self.cookies = SimpleCookie(cookies)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        return False

    async def text(self):
        return self.body


class Session:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []

    def request(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        if not self.responses:
            raise AssertionError("Unexpected HTTP request")
        response = self.responses.pop(0)
        if isinstance(response, Exception):
            raise response
        return response


class ModelTests(unittest.TestCase):
    def test_base_urls_reject_embedded_secrets_and_queries(self):
        self.assertEqual(clean_url(" https://media.test/radarr/api/v3/ "), "https://media.test/radarr")
        for value in ("http://user:pass@media.test", "http://media.test?apikey=secret", "file:///etc", "https://media.test/#x", "http://media.test:wrong"):
            with self.subTest(value=value), self.assertRaises(MediaError):
                clean_url(value)

    def test_public_links_do_not_leak_tracker_keys(self):
        for value in ("javascript:alert(1)", "https://tracker.test/a?apikey=secret", "https://user:pass@tracker.test/a"):
            self.assertIsNone(public_url(value))
        self.assertIsNone(public_url("https://not-torrent-ai.test/a", tracker_only=True))
        self.assertEqual(public_url("https://torrent.ai/torrent/12", tracker_only=True), "https://torrent.ai/torrent/12")

    def test_seerr_trailers_prefer_official_videos_and_ignore_untrusted_links(self):
        trailer = {"type": "Trailer", "site": "YouTube", "key": "Way9Dexny3w", "size": 1080}
        invalid = [None, "bad", {**trailer, "site": "Other"}, {**trailer, "type": "Clip"},
                   {**trailer, "type": "Teaser"}, {**trailer, "key": "Way9Dexny3w&token=secret"},
                   {**trailer, "key": "bad/url"}, {"url": "https://private.test/?token=secret"}]
        for videos in (None, {}, "bad", invalid):
            with self.subTest(videos=videos):
                self.assertNotIn("youtube_trailer_id", seerr_details({"relatedVideos": videos}, "tv"))
        videos = [
            {**trailer, "name": "Unofficial trailer", "size": 2160},
            {**trailer, "key": "Aa-bB_Cc123", "official": True, "size": 720},
            {**trailer, "key": "U2Qp5pL3ovA", "name": "Official Trailer 3", "url": "https://private.test/secret"},
        ]
        details = seerr_details({"relatedVideos": videos}, "movie")
        self.assertEqual(details["youtube_trailer_id"], "U2Qp5pL3ovA")
        self.assertNotIn("private.test", json.dumps(details))

    def test_feed_parser_keeps_safe_fields_and_native_category(self):
        body = b'''<rss xmlns:torznab="http://torznab.com/schemas/2015/feed"><channel><item>
        <title>Example 1080p LT/EN</title><guid>private-guid-secret</guid>
        <pubDate>Thu, 10 Dec 2026 12:00:00 GMT</pubDate><comments>https://torrent.ai/torrent/12</comments>
        <enclosure url="https://indexer.test/download?apikey=secret" length="1024"/>
        <category>100074</category><torznab:attr name="seeders" value="42"/>
        <torznab:attr name="coverurl" value="https://poster.test/a?token=secret"/></item></channel></rss>'''
        row = parse_feed(body)[0]
        self.assertEqual(row["seeders"], 42)
        self.assertEqual(row["size"], 1024)
        self.assertEqual(row["tracker_ids"], [74])
        self.assertIsNone(row["poster"])
        self.assertEqual(row["id"], release_key("private-guid-secret"))
        self.assertNotIn("secret", json.dumps(row))

    def test_release_language_codes_before_quality_and_multiple_tracks(self):
        for title in ("Movie 2xLT", "Movie.LTU.1080p", "Movie.LT.EN.1080p", "Movie (2020) LT/EN"):
            with self.subTest(title=title):
                body = f"<rss><channel><item><title>{title}</title></item></channel></rss>"
                self.assertIn("LT", parse_feed(body)[0]["languages"])

    def test_feed_rejects_entity_documents(self):
        with self.assertRaises(MediaError):
            parse_feed(b'<!DOCTYPE rss [<!ENTITY x "secret">]><rss><channel><item><title>&x;</title></item></channel></rss>')

    def test_torrent_states_include_qbit_4_and_5_names(self):
        for state in ("pausedDL", "stoppedDL", "pausedUP", "stoppedUP"):
            self.assertEqual(torrent_group({"state": state}), "paused")
        self.assertEqual(torrent_group({"state": "stalledUP"}), "seeding")
        self.assertEqual(torrent_group({"state": "stalledDL"}), "downloading")
        self.assertEqual(torrent_group({"state": "missingFiles"}), "errors")

    def test_media_and_activity_models_bound_progress_and_strip_credentials(self):
        item = media_result({"id": 12, "mediaType": "movie", "title": "Title", "posterPath": "https://bad.test/a", "apiKey": "secret"})
        self.assertIsNone(item["poster"])
        self.assertNotIn("secret", json.dumps(item))
        self.assertIsNone(media_result({"id": 12, "mediaType": "person"}))
        row = activity_row({"size": 100, "sizeleft": -100}, "queue")
        self.assertEqual(row["percent"], 100)


class NoNetworkSelector(selectors.SelectSelector):
    """The Windows workspace blocks even loopback sockets; these tests use fake I/O."""

    def select(self, timeout=None):
        if not self.get_map():
            if timeout:
                time.sleep(min(timeout, 0.01))
            return []
        return super().select(timeout)


class NoNetworkLoop(asyncio.SelectorEventLoop):
    def __init__(self):
        super().__init__(selector=NoNetworkSelector())

    def _make_self_pipe(self):
        self._ssock = self._csock = None

    def _close_self_pipe(self):
        pass


class TransportTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    async def test_jellystat_reads_sessions_and_individual_history_with_its_api_key(self):
        history = {"results": [{"NowPlayingItemName": "Example movie", "PlaybackDuration": 120,
                                 "results": [{"ActivityDateInserted": "2026-12-10T20:00:00Z", "PlaybackDuration": 40},
                                             {"ActivityDateInserted": "2026-12-10T10:00:00Z", "PlaybackDuration": 80}]}]}
        sessions = [
            {"Id": "idle-player"},
            {"Id": "playing", "DeviceName": "TV", "UserName": "Viewer", "RemoteEndPoint": "192.0.2.5", "AccessToken": "private",
             "NowPlayingItem": {"Name": "Episode", "SeriesName": "Show", "ParentIndexNumber": 1, "IndexNumber": 2,
                                "SeriesId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "RunTimeTicks": 18000000000,
                                "MediaStreams": [{"Type": "Video", "Codec": "hevc", "Height": 2160},
                                                 {"Type": "Audio", "Index": 1, "Codec": "ac3"},
                                                 {"Type": "Audio", "Index": 4, "Codec": "dts", "Channels": 6}]},
             "PlayState": {"PositionTicks": 9000000000, "PlayMethod": "Transcode", "AudioStreamIndex": 4},
             "TranscodingInfo": {"IsVideoDirect": True, "IsAudioDirect": False, "AudioCodec": "aac", "AudioChannels": 2,
                                 "Bitrate": 3_600_000, "Framerate": 125, "TranscodeReasons": "AudioCodecNotSupported, ContainerNotSupported"}},
        ]
        session = Session(Response(history), Response(sessions), Response(status=401))
        client = JellystatClient(session, {"url": "http://media.test/jellystat", "api_key": "key"})
        rows = await client.history()
        self.assertEqual([row["duration"] for row in rows], [40, 80])
        self.assertEqual(rows[0]["title"], "Example movie")
        live, = await client.sessions()
        self.assertEqual((live["title"], live["episode"], live["position"], live["duration"]), ("Show", "S01E02 · Episode", 900, 1800))
        self.assertEqual((live["method"], live["video_codec"], live["audio_codec"]), ("Transcoding", "hevc", "aac"))
        self.assertEqual(live["video"]["mode"], "direct")
        self.assertIsNone(live["video"]["output"])
        self.assertEqual((live["audio"]["mode"], live["audio"]["source"]["codec"], live["audio"]["output"]["channels"]),
                         ("transcoding", "dts", 2))
        self.assertEqual((live["stream_bitrate"], live["encoding_fps"]), (3_600_000, 125))
        self.assertEqual(live["transcode_reasons"], ["AudioCodecNotSupported", "ContainerNotSupported"])
        self.assertEqual(live["poster_id"], "aaaaaaaabbbbccccddddeeeeeeeeeeee")
        self.assertNotIn("192.0.2.5", json.dumps(live))
        self.assertNotIn("private", json.dumps(live))
        with self.assertRaises(MediaError) as caught:
            await client.validate()
        self.assertEqual(caught.exception.status, 401)
        self.assertEqual([call[:2] for call in session.calls], [
            ("GET", "http://media.test/jellystat/api/getHistory"),
            ("GET", "http://media.test/jellystat/proxy/getSessions"),
            ("GET", "http://media.test/jellystat/api/getHistory"),
        ])
        self.assertTrue(all(call[2]["headers"]["X-API-Token"] == "key" for call in session.calls))

    async def test_jellystat_posters_use_the_image_endpoint_and_validate_binary_data(self):
        class Picture(Response):
            def __init__(self, data):
                super().__init__()
                self.content = self
                self.data = data

            async def iter_chunked(self, size):
                yield self.data

        session = Session(Picture(b"\xff\xd8\xffimage"), Picture(b"<html>Invalid picture</html>"))
        client = JellystatClient(session, {"url": "http://media.test/jellystat", "api_key": "key"})
        item = "a" * 32
        self.assertTrue((await client.poster(item)).startswith("data:image/jpeg;base64,"))
        self.assertTrue(session.calls[0][1].endswith("/proxy/Items/Images/Primary/"))
        self.assertEqual(session.calls[0][2]["params"]["id"], item)
        with self.assertRaisesRegex(MediaError, "invalid poster"):
            await client.poster(item)

    async def test_no_redirects_with_credentials_and_errors_are_sanitized(self):
        session = Session(Response(status=302, raw="https://bad.test/?apikey=secret"))
        client = JsonClient(session, {"url": "http://media.test/radarr", "api_key": "secret"}, "radarr")
        with self.assertRaises(MediaError) as caught:
            await client.request("GET", "movie")
        self.assertNotIn("secret", str(caught.exception))
        self.assertEqual(session.calls[0][1], "http://media.test/radarr/api/v3/movie")
        self.assertFalse(session.calls[0][2]["allow_redirects"])

    async def test_qbit_cookie_and_version_specific_control_endpoints(self):
        cases = (
            ("v4.6.7", "pause", "resume", 200, "Ok.", "SID"),
            ("v5.1.0", "stop", "start", 200, "Ok.", "SID"),
            ("v5.2.0", "stop", "start", 204, "", "QBT_SID_8080"),
        )
        for version, pause, resume, status, body, cookie_name in cases:
            with self.subTest(version=version):
                session_cookie = f"{cookie_name}=private-session"
                session = Session(
                    Response(status=status, raw=body, cookies=f"{session_cookie}; Path=/; HttpOnly"),
                    Response(raw=version), Response(raw=""), Response(raw=""),
                )
                client = QbitClient(session, {"url": "http://media.test/qbit", "username": "admin", "password": "secret"})
                await client.control("pause", "a" * 40)
                await client.control("resume", ["a" * 40, "b" * 64])
                self.assertEqual(session.calls[1][2]["headers"]["Cookie"], session_cookie)
                self.assertEqual([(url.rsplit("/", 1)[-1], request["data"]) for _, url, request in session.calls[2:]], [
                    (pause, {"hashes": "a" * 40}),
                    (resume, {"hashes": "a" * 40 + "|" + "b" * 64}),
                ])
                self.assertTrue(all(call[2]["headers"]["Cookie"] == session_cookie for call in session.calls[2:]))

    async def test_qbit_reauthenticates_after_session_expiry(self):
        session = Session(Response(raw="Ok.", cookies="SID=old"), Response(raw="v5.1.0"),
                          Response(status=403), Response(raw="Ok.", cookies="SID=new"),
                          Response(raw="v5.1.0"), Response({"dl_info_speed": 42}))
        client = QbitClient(session, {"url": "http://media.test", "username": "admin", "password": "secret"})
        self.assertEqual(await client.request("GET", "transfer/info"), {"dl_info_speed": 42})
        self.assertEqual(session.calls[-1][2]["headers"]["Cookie"], "SID=new")

    async def test_qbit_52_reuses_rotated_session_cookie(self):
        session = Session(
            Response(status=204, raw="", cookies="QBT_SID_8080=old"), Response(raw="v5.2.0"),
            Response(status=401),
            Response(status=204, raw="", cookies="QBT_SID_8080=new"), Response(raw="v5.2.0"),
            Response({"dl_info_speed": 42}),
        )
        client = QbitClient(session, {"url": "https://media.test/qbit", "username": "admin", "password": "secret"})
        self.assertEqual(await client.request("GET", "transfer/info"), {"dl_info_speed": 42})
        self.assertEqual(session.calls[2][2]["headers"]["Cookie"], "QBT_SID_8080=old")
        self.assertEqual(session.calls[-1][2]["headers"]["Cookie"], "QBT_SID_8080=new")

    async def test_qbit_login_failures_are_reported_without_reading_version(self):
        for response, expected_status in (
            (Response(raw="Fails."), 401),
            (Response(status=401, raw=""), 401),
            (Response(status=403, raw=""), 403),
        ):
            with self.subTest(expected_status=expected_status):
                session = Session(response)
                client = QbitClient(session, {"url": "http://media.test", "username": "admin", "password": "secret"})
                with self.assertRaises(MediaError) as caught:
                    await client.validate()
                self.assertEqual(caught.exception.status, expected_status)
                self.assertEqual(len(session.calls), 1)

    async def test_seerr_search_encodes_reserved_characters_and_request_seasons(self):
        session = Session(
            Response({"results": []}),
            Response([{"id": 0, "is4k": False, "isDefault": True}]),
            Response({"profiles": [{"id": 2, "name": "TV HD"}], "rootFolders": [{"path": "/tv"}]}),
            Response({"id": 1, "permissions": 8192}),
            Response({"id": 1, "status": 1, "secret": "hidden"}),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        await client.search("A & B/#")
        self.assertTrue(session.calls[0][1].endswith("search?query=A%20%26%20B%2F%23&page=1"))
        result = await client.create_request("tv", 42, seasons=[1, 3], server_id=0, profile_id=2, root_folder="/tv")
        self.assertEqual(session.calls[-1][2]["json"], {
            "mediaType": "tv", "mediaId": 42, "is4k": False, "seasons": [1, 3],
            "serverId": 0, "profileId": 2, "rootFolder": "/tv",
        })
        self.assertNotIn("secret", result)

    async def test_seerr_requests_page_uses_tmdb_ids_and_only_reuses_public_artwork(self):
        request = {
            "id": 91, "type": "tv", "status": 2, "profileName": "HD TV", "createdAt": "2026-12-13T10:00:00Z",
            "media": {"id": 72, "tmdbId": 42, "status": 3, "status4k": 2, "serviceUrl": "private"},
            "requestedBy": {"email": "private"}, "rootFolder": "/private", "modifiedBy": {"id": 500},
            "seasons": [{"seasonNumber": n} for n in (1, 0, 1, None, False, "3")],
        }
        session = Session(
            Response({"pageInfo": {"pages": 7}, "results": [request, {**request, "id": 90, "is4k": True},
                      None, {"id": 29, "type": "tv", "media": {"id": 42}}]}),
            Response({"name": "American Housewife", "firstAirDate": "2016-10-11", "posterPath": "/poster.jpg",
                      "backdropPath": "/wide.jpg", "mediaInfo": {"status": 5, "secret": "private"},
                      "relatedVideos": [{"site": "YouTube", "type": "Trailer", "key": "Aa-bB_Cc123",
                                         "url": "https://private.test/?token=private"}]}),
            Response({"pageInfo": {"pages": 1}, "results": [{**request, "status": 5}]}),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret", "user_id": 8})
        page = await client.request_history(2, "tv", "approved", "oldest")
        self.assertEqual((page["page"], page["total_pages"]), (2, 7))
        first, second = page["results"]
        self.assertEqual((first["id"], first["request_id"], first["seasons"]), (42, 91, [1]))
        self.assertEqual((first["title"], first["year"], first["profile"]), ("American Housewife", "2016", "HD TV"))
        self.assertEqual((first["media_status"], second["media_status_4k"]), (3, 2))
        self.assertFalse(first["is_4k"])
        self.assertTrue(second["is_4k"])
        self.assertEqual(first["poster"], "https://image.tmdb.org/t/p/w342/poster.jpg")
        self.assertEqual(first["backdrop"], "https://image.tmdb.org/t/p/w780/wide.jpg")
        self.assertEqual(first["youtube_trailer_id"], "Aa-bB_Cc123")
        self.assertEqual(second["youtube_trailer_id"], first["youtube_trailer_id"])
        self.assertNotIn("private", json.dumps(page))
        self.assertNotIn("modifiedBy", first)
        self.assertEqual(session.calls[0][2]["params"], {
            "mediaType": "tv", "take": 10, "skip": 10, "filter": "approved", "sort": "added", "sortDirection": "asc",
        })
        latest = await client.request_history(1)
        self.assertEqual(latest["results"][0]["request_status"], 5)
        self.assertEqual([url for _, url, _ in session.calls], [
            "http://seerr.test/api/v1/request", "http://seerr.test/api/v1/tv/42", "http://seerr.test/api/v1/request",
        ])
        self.assertTrue(all(method == "GET" and args["headers"]["X-API-User"] == "8"
                            for method, _, args in session.calls))

    async def test_seerr_requests_keep_other_titles_when_metadata_is_missing(self):
        session = Session(
            Response({"results": [{"id": 1, "media": {"mediaType": "tv", "tmdbId": 42}},
                                  {"id": 2, "type": "movie", "media": {"tmdbId": 42}}]}),
            Response(status=404),
            Response({"title": "The Matrix", "releaseDate": "1999-03-31", "posterPath": "//private",
                      "backdropPath": "/image.jpg?api_key=private",
                      "relatedVideos": [{"site": "YouTube", "type": "Trailer", "key": "Aa-bB_Cc123&token=private"}]}),
            Response({"results": [], "pageInfo": {"pages": 0}}), Response({"results": None}), Response(status=403),
        )
        client = SeerrClient(session, {"url": "http://seerr.test"})
        page = await client.request_history(1, sort="modified")
        self.assertEqual(session.calls[0][2]["params"]["sort"], "modified")
        show, movie = page["results"]
        self.assertEqual(show["title"], "TV series #42")
        self.assertEqual((movie["title"], movie["year"]), ("The Matrix", "1999"))
        self.assertIsNone(movie["backdrop"])
        self.assertIsNone(movie["youtube_trailer_id"])
        self.assertNotIn("private", json.dumps(page))
        self.assertIsNone(movie["poster"])
        self.assertEqual(await client.request_history(1), {"results": [], "page": 1, "total_pages": 1})
        with self.assertRaisesRegex(MediaError, "invalid request list"):
            await client.request_history(1)
        with self.assertRaisesRegex(MediaError, "403"):
            await client.request_history(1)

    async def test_seerr_processing_series_can_request_just_the_next_season(self):
        show = {"seasons": [{"seasonNumber": n, "episodeCount": 10} for n in range(6)],
                "mediaInfo": {"status": 3, "seasons": [{"seasonNumber": 1, "status": 3}],
                              "requests": [{"status": 2, "is4k": False, "seasons": [{"seasonNumber": 1}]}]}}
        session = Session(Response(show), Response([]), Response({"id": 123, "status": 1}))
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        options = await client.request_options("tv", 42)
        self.assertTrue(options["has_requested_seasons"])
        self.assertEqual(options["seasons"], [2, 3, 4, 5])
        await client.create_request("tv", 42, seasons=[2])
        self.assertEqual(session.calls[-1][2]["json"], {
            "mediaType": "tv", "mediaId": 42, "is4k": False, "seasons": [2],
        })

    async def test_seerr_remaining_seasons_exclude_existing_requests_for_the_same_version(self):
        show = {"seasons": [{"seasonNumber": n, "episodeCount": 10} for n in range(5)] +
                           [{"seasonNumber": 5, "episodeCount": 0}],
                "mediaInfo": {"status": 2, "status4k": 4,
                              "seasons": [{"seasonNumber": 1, "status": 5}, {"seasonNumber": 3, "status4k": 4}],
                              "requests": [{"status": 1, "seasons": [{"seasonNumber": 2}]},
                                           {"status": 2, "is4k": True, "seasons": [{"seasonNumber": 4}]}]}}
        session = Session(Response(show), Response([]), Response(show), Response([]),
                          Response({**show, "mediaInfo": {"status": 5, "requests": None}}), Response([]))
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        self.assertEqual((await client.request_options("tv", 42))["seasons"], [3, 4])
        self.assertEqual((await client.request_options("tv", 42, True))["seasons"], [1, 2])
        self.assertEqual((await client.request_options("tv", 42))["seasons"], [])

    async def test_seerr_movie_ratings_support_combined_scores_and_older_servers(self):
        session = Session(
            Response({"rt": {"criticsScore": 82, "audienceScore": 0,
                             "url": "https://www.rottentomatoes.com/m/example/reviews?type=user"},
                      "imdb": {"criticsScore": 7.6, "url": "https://www.imdb.com/title/tt34375721/?ref_=x"}}),
            Response(status=404),
            Response({"criticsScore": 67, "audienceScore": -1, "url": "https://rottentomatoes.com.example.test/m/wrong"}),
            Response({"audienceScore": 88, "url": "https://www.rottentomatoes.com/tv/example/s02/"}),
            Response({"imdb": {"criticsScore": 8.1, "url": "https://imdb.com@outside.test/title/tt34375721/"}}),
            Response(status=500),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        self.assertEqual(await client.title_ratings("movie", 42), {
            "criticsScore": 82, "audienceScore": 0, "imdbScore": 7.6,
            "imdbId": "tt34375721", "rottenTomatoesPath": "/m/example",
        })
        self.assertEqual(await client.title_ratings("movie", 43), {"criticsScore": 67})
        self.assertEqual(await client.title_ratings("tv", 44), {"audienceScore": 88, "rottenTomatoesPath": "/tv/example/s02"})
        self.assertEqual(await client.title_ratings("movie", 45), {"imdbScore": 8.1})
        self.assertEqual([url.split("/api/v1/", 1)[1] for _, url, _ in session.calls],
                         ["movie/42/ratingscombined", "movie/43/ratingscombined", "movie/43/ratings", "tv/44/ratings",
                          "movie/45/ratingscombined", "movie/45/ratings"])

    async def test_seerr_editor_loads_default_tv_destination_without_a_series_id(self):
        session = Session(
            Response([{"id": 0, "is4k": True, "isDefault": True}, {"id": 2, "is4k": False, "isDefault": True}]),
            Response({"profiles": [{"id": 9, "name": "TV HD"}], "rootFolders": [{"path": "/tv"}],
                      "server": {"apiKey": "private"}}),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        result = await client.request_options("tv")
        self.assertEqual([url.rsplit("/api/v1/", 1)[-1] for _, url, _ in session.calls], ["service/sonarr", "service/sonarr/2"])
        self.assertEqual(result, {"profiles": [{"id": 9, "name": "TV HD"}], "folders": ["/tv"], "server_id": 2, "seasons": []})

    async def test_seerr_rejects_an_unavailable_root_folder_before_sending_the_request(self):
        session = Session(
            Response([{"id": 0, "is4k": False, "isDefault": True}]),
            Response({"profiles": [{"id": 1, "name": "HD"}], "rootFolders": [{"path": "/movies"}]}),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        with self.assertRaisesRegex(MediaError, "root folder is no longer available"):
            await client.create_request("movie", 42, server_id=0, root_folder="/another-folder")
        self.assertEqual([method for method, _, _ in session.calls], ["GET", "GET"])

    async def test_seerr_does_not_send_a_custom_request_when_the_account_cannot_set_its_destination(self):
        session = Session(
            Response([{"id": 0, "is4k": False, "isDefault": True}]),
            Response({"profiles": [{"id": 1, "name": "HD"}], "rootFolders": [{"path": "/movies"}]}),
            Response({"id": 4, "permissions": 32}),
        )
        client = SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})
        with self.assertRaisesRegex(MediaError, "needs Advanced Requests"):
            await client.create_request("movie", 42, server_id=0, root_folder="/movies")
        self.assertEqual([method for method, _, _ in session.calls], ["GET", "GET", "GET"])

    async def test_radarr_movie_file_details_and_deletion_use_the_same_file_identity(self):
        record = {
            "id": 9, "movieId": 42, "path": "/movies/Example/Example.mkv", "relativePath": "Example.mkv",
            "originalFilePath": "/downloads/private", "size": 9000, "dateAdded": "2026-01-02T00:00:00Z",
            "quality": {"quality": {"name": "Bluray-1080p"}}, "languages": [{"name": "Lithuanian"}],
            "mediaInfo": {"resolution": "1920x1080", "videoCodec": "HEVC", "videoDynamicRangeType": "HDR10",
                          "audioStreams": [{"language": "lit", "codec": "AC3", "channels": 5.1}],
                          "subtitleStreams": [{"language": "eng"}, {"language": "eng"}]},
        }
        session = Session(
            Response([record, {**record, "id": 10, "movieId": 43}]),
            Response({**record, "path": "/movies/Example/Renamed.mkv"}),
            Response({**record, "movieId": 43}),
            Response(record), Response(status=204, raw=""),
        )
        client = JsonClient(session, {"url": "http://radarr.test", "api_key": "secret"}, "radarr")
        files = await movie_files(client, 42)
        self.assertEqual(session.calls[0][2]["params"], {"movieId": 42})
        self.assertEqual(len(files), 1)
        file, = files
        self.assertEqual(file["name"], "Example.mkv")
        self.assertEqual((file["video_codec"], file["quality"], file["dynamic_range"]), ("HEVC", "Bluray-1080p", "HDR10"))
        self.assertEqual(file["audio"][0]["channels"], 5.1)
        self.assertEqual(file["subtitles"], "eng")
        self.assertNotIn("/downloads/private", json.dumps(file))
        for _ in range(2):
            with self.assertRaisesRegex(MediaError, "movie file has changed"):
                await delete_movie_file(client, 42, 9, file["revision"])
        await delete_movie_file(client, 42, 9, file["revision"])
        self.assertEqual([call[:2] for call in session.calls if call[0] == "DELETE"],
                         [("DELETE", "http://radarr.test/api/v3/moviefile/9")])

    async def test_sonarr_downloads_read_one_series_and_group_shared_files(self):
        record = {
            "id": 31, "seriesId": 42, "path": r"D:\TV\Show\Season 01\Pilot.mkv",
            "originalFilePath": "/downloads/private", "size": 12345, "dateAdded": "2026-02-15T12:00:00Z",
            "quality": {"quality": {"name": "WEBDL-1080p"}}, "languages": [{"name": "English"}, {"name": "Lithuanian"}],
            "mediaInfo": {"resolution": "1920x1080", "videoCodec": "h265", "videoDynamicRange": "SDR",
                          "audioLanguages": "eng/lit", "audioCodec": "EAC3", "audioChannels": 5.1, "subtitles": "eng/lit"},
        }
        first = {"seriesId": 42, "seasonNumber": 1, "episodeNumber": 1, "title": "Pilot",
                 "hasFile": True, "episodeFileId": 31, "episodeFile": record}
        session = Session(Response([
            {**first, "episodeNumber": 2, "title": "Part 2"}, first, first,
            {**first, "episodeNumber": 3, "hasFile": False},
            {**first, "seasonNumber": 0, "title": "Special", "episodeFileId": 12,
             "episodeFile": {"id": 12, "relativePath": "Extras/Bonus.mkv"}},
            {**first, "seriesId": 43}, {**first, "episodeNumber": 5, "episodeFile": {**record, "seriesId": 43}},
            {**first, "episodeNumber": 6, "episodeFileId": 700}, {**first, "seasonNumber": -1},
            {**first, "episodeNumber": None}, None,
        ]))
        client = JsonClient(session, {"url": "http://sonarr.test", "api_key": "secret"}, "sonarr")
        coordinator = SimpleNamespace(client={"sonarr": client}.__getitem__)
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        results = {}
        conn = SimpleNamespace(send_result=results.__setitem__, send_error=lambda *args: self.fail(str(args)))
        await COMMANDS.ws_data(hass, conn, {"id": 3, "entry_id": "entry-1", "kind": "episode_files", "series_id": 42})
        special, file = results[3]
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(session.calls[0][:2], ("GET", "http://sonarr.test/api/v3/episode"))
        self.assertEqual(session.calls[0][2]["params"], {"seriesId": 42, "includeEpisodeFile": "true"})
        self.assertEqual((special["name"], special["episodes"][0]["season"], special["audio"]), ("Bonus.mkv", 0, []))
        self.assertEqual(file["episodes"], [{"season": 1, "episode": 1, "title": "Pilot"},
                                            {"season": 1, "episode": 2, "title": "Part 2"}])
        self.assertEqual((file["name"], file["path"], file["size"]), ("Pilot.mkv", record["path"], 12345))
        self.assertEqual((file["quality"], file["resolution"], file["video_codec"], file["dynamic_range"]),
                         ("WEBDL-1080p", "1920x1080", "h265", "SDR"))
        self.assertEqual(file["date_added"], record["dateAdded"])
        self.assertEqual(file["languages"], ["English", "Lithuanian"])
        self.assertEqual(file["audio"], [{"language": "eng/lit", "codec": "EAC3", "channels": 5.1}])
        self.assertEqual(file["subtitles"], "eng/lit")
        self.assertNotIn("/downloads/private", json.dumps(results))
        self.assertNotIn("revision", file)

    async def test_sonarr_file_ids_without_embedded_metadata_use_one_scoped_lookup(self):
        base = {"seriesId": 42, "seasonNumber": 2, "hasFile": True}
        session = Session(
            Response([{**base, "episodeNumber": n, "episodeFileId": 40 + n} for n in range(1, 4)]),
            Response([{"id": 41, "seriesId": 43}, {"id": 42, "seriesId": 42, "relativePath": "show.mkv"},
                      {"id": 43, "seriesId": 42}, {"id": 44, "seriesId": 42}]),
            Response([{**base, "hasFile": False, "episodeNumber": 1, "episodeFileId": 0}]),
            Response({}),
        )
        client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
        files = await episode_files(client, 42)
        self.assertEqual([file["id"] for file in files], [42, 43])
        self.assertEqual(files[0]["episodes"], [{"season": 2, "episode": 2, "title": ""}])
        self.assertEqual(session.calls[1][:2], ("GET", "http://sonarr.test/api/v3/episodefile"))
        self.assertEqual(session.calls[1][2]["params"], {"seriesId": 42})
        self.assertEqual(await episode_files(client, 42), [])
        with self.assertRaisesRegex(MediaError, "invalid episode list"):
            await episode_files(client, 42)
        self.assertEqual(len(session.calls), 4)

    async def test_release_selections_are_user_bound_and_single_use(self):
        class Client:
            service = "radarr"
            def __init__(self):
                self.calls = []
            async def request(self, method, path, **kwargs):
                self.calls.append((method, path, kwargs))
                return [{"guid": "secret-tracker-guid", "indexerId": 7, "title": "Movie", "mappedMovieId": 42}]
        client = Client()
        selections = ReleaseSelections()
        row = (await selections.search(client, 42, "admin-a"))[0]
        self.assertNotIn("secret-tracker-guid", json.dumps(row))
        with self.assertRaises(MediaError):
            await selections.grab(client, row["token"], "admin-b")
        await selections.grab(client, row["token"], "admin-a")
        self.assertEqual(client.calls[-1][1], "release")
        with self.assertRaises(MediaError):
            await selections.grab(client, row["token"], "admin-a")

    async def test_unmatched_and_read_only_search_results_have_no_download_token(self):
        class Client:
            service = "sonarr"
            async def request(self, *args, **kwargs):
                return [{"guid": "guid", "indexerId": 7, "title": "Wrong series", "mappedSeriesId": 99}]
        result = await ReleaseSelections().search(Client(), 123, "admin", series_id=42)
        self.assertNotIn("token", result[0])
        self.assertIn("different series", result[0]["unavailable"])
        result = await ReleaseSelections().search(Client(), 123, None, series_id=99)
        self.assertNotIn("token", result[0])

    async def test_manual_warning_downloads_use_the_original_manager_and_search_target_once(self):
        for service, search, target, reason in (
            ("sonarr", {"media_id": None, "series_id": 42, "season_number": 1}, {"seriesId": 42}, "Unknown Series"),
            ("sonarr", {"media_id": 101, "series_id": 42}, {"episodeId": 101}, "Unknown Series"),
            ("radarr", {"media_id": 51}, {"movieId": 51}, "Unknown Movie"),
        ):
            with self.subTest(service=service, target=target):
                tv = service == "sonarr"
                raw = {"guid": "private-guid", "indexerId": 7, "title": "Selected release",
                       "downloadAllowed": False, "rejected": True, "rejections": [reason],
                       "episodeRequested" if tv else "movieRequested": False,
                       "mappedSeriesId" if tv else "mappedMovieId": None,
                       "mappedEpisodeInfo": [], "fullSeason": "seriesId" in target}
                if raw["fullSeason"]:
                    raw["seasonNumber"] = 1
                extras = [Response([])] if tv else [Response([]), Response([{"id": 80, "movieId": 51, "size": 20,
                                                                          "relativePath": "Current.mkv"}])]
                session = Session(Response([raw]), *extras, Response({}))
                client = JsonClient(session, {"url": f"http://{service}.test"}, service)
                selections = ReleaseSelections()
                [row] = await selections.search(client, **search, user_id="admin")
                self.assertEqual(row["rejections"], [reason])
                self.assertTrue(row["rejected"])
                self.assertNotIn("private-guid", json.dumps(row))
                self.assertFalse({"replace_library", "replace_options", "replace_file", "unavailable"} & row.keys())
                token = row["token"]
                with self.assertRaisesRegex(MediaError, "Download anyway"):
                    await selections.grab(client, token, "admin")
                with self.assertRaisesRegex(MediaError, "expired"):
                    await selections.grab(client, token, "viewer", confirm_warning=True)
                with self.assertRaises(MediaError):
                    await selections.grab(client, token, "admin", confirm_warning=True, replace_file_id=80)
                self.assertTrue(all(call[0] == "GET" for call in session.calls))
                await selections.grab(client, token, "admin", confirm_warning=True)
                with self.assertRaisesRegex(MediaError, "expired"):
                    await selections.grab(client, token, "admin", confirm_warning=True)
                self.assertEqual(session.calls[-1][:2], ("POST", f"http://{service}.test/api/v3/release"))
                self.assertEqual(session.calls[-1][2]["json"], {"guid": "private-guid", "indexerId": 7, **target})
                self.assertFalse(session.responses)

    async def test_release_warnings_keep_every_safe_reason_and_explain_unavailable_results(self):
        candidate = {"guid": "secret", "indexerId": 3, "mappedMovieId": 51, "title": "Movie"}
        raw = [{**candidate, "rejected": False, "rejections": ["Too large", {"reason": "Not enough seeders"},
                {"message": "Too large"}, "https://secret.test", "api_key=secret", {"reason": "TOKEN=secret"}]},
               {**candidate, "temporarilyRejected": True, "rejections": ["magnet:?xt=secret"]},
               {**candidate, "downloadAllowed": False},
               {**candidate, "movieRequested": False, "mappedMovieId": 0},
               {**candidate, "mappedMovieId": 52, "rejected": True, "rejections": ["Wrong movie"]},
               {**candidate, "guid": " ", "rejected": True}, {**candidate, "indexerId": 0}, candidate]
        for user in ("admin", None):
            session = Session(Response(raw), Response([]), Response([]))
            client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
            rows = await ReleaseSelections().search(client, 51, user)
            self.assertNotIn("secret", json.dumps(rows))
            self.assertEqual(rows[0]["rejections"], ["Too large", "Not enough seeders"])
            self.assertTrue(all(row["rejected"] and row["rejections"] for row in rows[:4]))
            self.assertIn("requested movie", rows[3]["rejections"][0])
            self.assertIn("different movie", rows[4]["unavailable"])
            self.assertTrue(all(row["unavailable"] and "token" not in row for row in rows[4:7]))
            self.assertFalse(rows[-1]["rejected"])
            self.assertEqual([i for i, row in enumerate(rows) if "token" in row], [0, 1, 2, 3, 7] if user else [])

    async def test_unresolved_sonarr_queue_result_can_only_download_separately(self):
        queued = {"id": 1, "seriesId": 42, "seasonNumber": 1, "episodeId": 101, "title": "Original",
                  "trackedDownloadState": "downloading", "downloadId": "old-pack"}
        release = {"guid": "new", "indexerId": 5, "title": "Alternate", "episodeRequested": False,
                   "rejections": ["Unknown Series"], "fullSeason": True, "seasonNumber": -1}
        session = Session(Response([queued]), Response([release]), Response({}))
        client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
        selections = ReleaseSelections()
        [row] = await selections.search(client, None, "admin", 42, season_number=1, replace_queue_id=1)
        self.assertNotIn("replace_options", row)
        with self.assertRaises(MediaError):
            await selections.grab(client, row["token"], "admin", replace_queue_id=1, confirm_warning=True)
        await selections.grab(client, row["token"], "admin", confirm_warning=True)
        self.assertEqual([call[0] for call in session.calls], ["GET", "GET", "POST"])

    async def test_manual_grab_failure_gives_safe_guidance_and_does_not_retry(self):
        for code, hint in ((404, "Interactive Search"), (409, "indexer")):
            raw = {"guid": "guid", "indexerId": 4, "episodeRequested": False, "rejections": ["Unknown Series"]}
            session = Session(Response([raw]), Response([]), Response({"message": "private URL"}, status=code))
            client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
            choices = ReleaseSelections()
            [row] = await choices.search(client, 101, "admin", series_id=42)
            with self.assertRaisesRegex(MediaError, hint) as caught:
                await choices.grab(client, row["token"], "admin", confirm_warning=True)
            self.assertNotIn("private", str(caught.exception))
            with self.assertRaisesRegex(MediaError, "expired"):
                await choices.grab(client, row["token"], "admin", confirm_warning=True)
            self.assertEqual([call[0] for call in session.calls], ["GET", "GET", "POST"])

    async def test_radarr_replaces_only_the_reviewed_queue_item_after_a_distinct_grab(self):
        candidate = {"guid": "selected-guid", "indexerId": 7, "title": "New release", "mappedMovieId": 42}
        old = {"id": 80, "movieId": 42, "title": "Old release", "downloadId": "old-hash", "trackedDownloadState": "downloading"}
        other = {**old, "id": 81, "movieId": 43}
        imported = {**old, "id": 82, "trackedDownloadState": "imported"}
        history = {"id": 100, "movieId": 42, "eventType": "grabbed", "downloadId": "new-hash",
                   "data": {"guid": candidate["guid"], "IndexerId": str(candidate["indexerId"])}}
        for case in ("success", "api failure", "stale queue", "same download", "import started", "queue removal failed"):
            with self.subTest(case=case):
                session = Session(Response([candidate, {**candidate, "infoHash": "OLD-HASH"}]),
                                  Response([old, other, imported]), Response([]))
                client = JsonClient(session, {"url": "http://radarr.test", "api_key": "secret"}, "radarr")
                selections = ReleaseSelections()
                row, duplicate = await selections.search(client, 42, "admin")
                self.assertEqual(row["replace_options"], [{"id": 80, "title": "Old release"}])
                self.assertNotIn("replace_options", duplicate)
                self.assertNotIn("old-hash", json.dumps(row))
                with self.assertRaises(MediaError):
                    await selections.grab(client, row["token"], "different-user", replace_queue_id=80)
                with self.assertRaises(MediaError):
                    await selections.grab(client, row["token"], "admin", replace_queue_id=81)
                self.assertEqual(len(session.calls), 3)

                session.responses.append(Response([{**old, "downloadId": "other-hash"} if case == "stale queue" else old]))
                if case != "stale queue":
                    session.responses.extend((Response([{**history, "id": 99}]),
                                              Response(status=409 if case == "api failure" else 200)))
                if case not in ("api failure", "stale queue"):
                    session.responses.append(Response([{**history, "downloadId": "OLD-HASH"} if case == "same download" else history]))
                    if case != "same download":
                        current = {**old, "trackedDownloadState": "importing"} if case == "import started" else old
                        session.responses.append(Response([current, other]))
                    if case in ("success", "queue removal failed"):
                        session.responses.append(Response(status=500 if case == "queue removal failed" else 204, raw=""))

                if case in ("api failure", "stale queue"):
                    with self.assertRaises(MediaError):
                        await selections.grab(client, row["token"], "admin", replace_queue_id=80)
                else:
                    warning = await selections.grab(client, row["token"], "admin", replace_queue_id=80)
                    self.assertEqual(bool(warning), case != "success")
                    if warning:
                        self.assertIn("Check Activity", warning)
                writes = [(method, url.rsplit("/api/v3/", 1)[-1], kwargs) for method, url, kwargs in session.calls if method != "GET"]
                expected = [] if case == "stale queue" else [("POST", "release")]
                if case in ("success", "queue removal failed"):
                    expected.append(("DELETE", "queue/80"))
                    self.assertEqual(writes[-1][2]["params"], {"removeFromClient": "true", "blocklist": "false", "skipRedownload": "true"})
                self.assertEqual([(method, path) for method, path, _ in writes], expected)
                self.assertFalse(session.responses)

    async def test_radarr_queue_search_limits_replacement_to_the_selected_item(self):
        candidate = {"guid": "new-release", "indexerId": 7, "title": "New release", "mappedMovieId": 42}
        queued = {"id": 80, "movieId": 42, "title": "First download",
                  "downloadId": "first-hash", "trackedDownloadState": "downloading"}
        selected = {**queued, "id": 81, "title": "Selected download", "downloadId": "selected-hash"}
        other_movie = {**queued, "id": 82, "movieId": 43}
        session = Session(Response([candidate]), Response([queued, selected, other_movie]))
        client = JsonClient(session, {"url": "http://radarr.test", "api_key": "test-key"}, "radarr")
        selections = ReleaseSelections()
        [release] = await selections.search(client, 42, "admin", replace_queue_id=81)
        self.assertEqual(release["replace_options"], [{"id": 81, "title": "Selected download"}])
        self.assertNotIn("replace_file", release)
        with self.assertRaises(MediaError):
            await selections.grab(client, release["token"], "admin", replace_queue_id=80)
        self.assertEqual([(method, url.rsplit("/api/v3/", 1)[-1], kwargs["params"])
                          for method, url, kwargs in session.calls],
                         [("GET", "release", {"movieId": 42}), ("GET", "queue/details", {"movieId": 42})])

    async def test_radarr_queue_separate_grab_keeps_the_original_and_skips_duplicate_releases(self):
        queued = {"id": 80, "movieId": 42, "title": "Original", "downloadId": "old-hash", "status": "downloading",
                  "trackedDownloadState": "downloading", "size": 100, "sizeleft": 73}
        other = {**queued, "id": 81, "title": "Another copy", "downloadId": "other-hash"}
        release = {"guid": "new-guid", "indexerId": 7, "title": "Alternate", "mappedMovieId": 42, "movieRequested": True}
        releases = [release, {**release, "infoHash": "OLD-HASH"}, {**release, "title": "  Original  "},
                    {**release, "infoHash": "other-hash"}, {**release, "mappedMovieId": 99},
                    {**release, "guid": "unconfirmed", "movieRequested": False},
                    {**release, "guid": "unknown", "mappedMovieId": None}]
        session = Session(Response(releases), Response([queued, other]), Response({}))
        client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
        selections = ReleaseSelections()
        row, unconfirmed, unknown = await selections.search(client, 42, "admin", replace_queue_id=80)
        for alternate in (unconfirmed, unknown):
            self.assertNotIn("replace_options", alternate)
            self.assertTrue(alternate["rejected"])
            with self.assertRaises(MediaError):
                await selections.grab(client, alternate["token"], "admin", replace_queue_id=80, confirm_warning=True)
        self.assertEqual(row["replace_options"], [{"id": 80, "title": "Original"}])
        self.assertNotIn("old-hash", json.dumps(row))
        await selections.grab(client, row["token"], "admin")
        self.assertEqual([call[0] for call in session.calls], ["GET", "GET", "POST"])
        self.assertTrue(session.calls[-1][1].endswith("/release"))
        self.assertEqual(session.calls[-1][2]["json"], {"guid": "new-guid", "indexerId": 7, "movieId": 42})

    async def test_radarr_queue_protects_completed_downloads_and_ambiguous_grabs(self):
        current = {"id": 80, "movieId": 42, "title": "Original", "downloadId": "old-hash",
                   "trackedDownloadState": "downloading", "status": "downloading", "size": 100, "sizeleft": 73}
        held = {**current, "status": "completed", "trackedDownloadState": "importPending", "sizeleft": 0}
        existing = {**current, "id": 81, "title": "Other", "downloadId": "existing-hash"}
        candidate = {"guid": "new-guid", "indexerId": 7, "title": "New", "mappedMovieId": 42}
        grab = {"id": 20, "movieId": 42, "eventType": "grabbed", "downloadId": "new-hash",
                "data": {"Guid": "new-guid", "IndexerId": "7"}}
        for case in ("no queue", "finished before", "finished after", "100 percent", "multiple", "already queued", "failed"):
            with self.subTest(case=case):
                session = Session(Response([candidate]), Response([] if case == "no queue" else [current, existing]))
                client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
                choices = ReleaseSelections()
                if case == "no queue":
                    with self.assertRaises(MediaError):
                        await choices.search(client, 42, "admin", replace_queue_id=80)
                    continue
                [row] = await choices.search(client, 42, "admin", replace_queue_id=80)
                session.responses.append(Response([held if case == "finished before" else current, existing]))
                if case != "finished before":
                    session.responses.extend((Response([]), Response(status=409 if case == "failed" else 200)))
                if case in ("finished before", "failed"):
                    with self.assertRaises(MediaError):
                        await choices.grab(client, row["token"], "admin", replace_queue_id=80)
                else:
                    if case == "multiple":
                        session.responses.append(Response([grab, {**grab, "id": 21, "downloadId": "other-hash"}]))
                    elif case == "already queued":
                        session.responses.append(Response([{**grab, "downloadId": "EXISTING-HASH"}]))
                    else:
                        session.responses.extend((Response([grab]), Response([
                            held if case == "finished after" else {**current, "sizeleft": 0}])))
                    warning = await choices.grab(client, row["token"], "admin", replace_queue_id=80)
                    self.assertIn("Check Activity", warning)
                self.assertEqual([method for method, *_ in session.calls if method != "GET"],
                                 [] if case == "finished before" else ["POST"])
                self.assertFalse(session.responses)

    async def test_radarr_activity_exposes_import_only_for_waiting_downloads(self):
        queued = {"id": 80, "movieId": 42, "title": "Download", "downloadId": "movie-hash", "status": "completed"}
        records = [
            {**queued, "trackedDownloadState": "importPending"},
            {**queued, "id": 81, "trackedDownloadState": "importBlocked"},
            {**queued, "id": 82, "trackedDownloadState": "importing"},
            {**queued, "id": 83, "trackedDownloadState": "downloading", "status": "downloading"},
        ]
        session = Session(Response({"records": records}), Response({"records": []}))
        client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
        result = await activity(client)
        self.assertEqual([row["can_import"] for row in result["queue"]["rows"]], [True, True, False, False])
        self.assertFalse(any("downloadId" in row for row in result["queue"]["rows"]))

    async def test_radarr_queue_import_is_bound_to_the_reviewed_download_and_current_library(self):
        selected = {"id": 81, "movieId": 42, "title": "Selected release", "downloadId": "selected-hash",
                    "status": "completed", "trackedDownloadState": "importPending"}
        other = {**selected, "id": 80, "title": "Other release", "downloadId": "other-hash"}
        source = {"path": "/downloads/New.mkv", "folderName": "Movie", "size": 1000, "movie": {"id": 42},
                  "downloadId": "selected-hash", "quality": {"quality": {"id": 7, "name": "BluRay-1080p"}},
                  "languages": [{"id": 1, "name": "English"}], "releaseGroup": "Test", "indexerFlags": 0}
        unrelated = {**source, "downloadId": "other-hash"}
        arrived = {"id": 90, "movieId": 42, "path": "/library/Appeared.mkv", "size": 500}
        for stale in (False, True):
            with self.subTest(stale=stale):
                session = Session(Response([other, selected]), Response([]), Response([unrelated, source]),
                                  Response([other, selected]), Response([source]), Response([arrived] if stale else []))
                if not stale:
                    session.responses.append(Response({"id": 73, "status": "queued"}))
                client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
                selections = ReleaseSelections()
                result = await selections.queue_imports(client, 42, 81, "admin")
                [choice] = result["choices"]
                self.assertEqual((choice["name"], choice["current"], choice["release"]), ("New.mkv", None, "Selected release"))
                self.assertEqual(choice["languages"], ["English"])
                self.assertNotIn("/downloads/", json.dumps(result))
                self.assertEqual(session.calls[2][2]["params"], {
                    "movieId": 42, "downloadId": "selected-hash", "filterExistingFiles": "true",
                })
                if stale:
                    with self.assertRaisesRegex(MediaError, "now has a library file"):
                        await selections.import_replacement(client, choice["token"], "admin")
                    self.assertTrue(all(call[0] == "GET" for call in session.calls))
                else:
                    await selections.import_replacement(client, choice["token"], "admin")
                    method, url, kwargs = session.calls[-1]
                    self.assertEqual((method, url), ("POST", "http://radarr.test/api/v3/command"))
                    self.assertEqual(kwargs["json"]["files"][0]["downloadId"], "selected-hash")
                    self.assertEqual(kwargs["json"]["importMode"], "copy")
                    with self.assertRaises(MediaError):
                        await selections.import_replacement(client, choice["token"], "admin")
                self.assertFalse(session.responses)

    async def test_radarr_existing_file_replacement_keeps_the_file_until_a_reviewed_import(self):
        candidate = {"guid": "selected-guid", "indexerId": 7, "title": "New release", "mappedMovieId": 42}
        old = {"id": 80, "movieId": 42, "path": "/library/Movie/Old.mkv", "relativePath": "Old.mkv", "size": 500}
        queued = {"id": 81, "movieId": 42, "title": "New release", "downloadId": "replacement-hash",
                  "trackedDownloadState": "importPending", "status": "completed"}
        source = {"path": "/downloads/Movie/New.mkv", "folderName": "Movie", "size": 1000, "movie": {"id": 42},
                  "downloadId": "replacement-hash", "quality": {"quality": {"id": 7, "name": "BluRay-1080p"}},
                  "languages": [{"id": 1, "name": "English"}], "releaseGroup": "Test", "indexerFlags": 0,
                  "rejections": [{"reason": "Not an upgrade for existing movie file. Existing quality: Other."}]}
        sample = {**source, "path": "/downloads/Movie/sample.mkv", "rejections": [{"reason": "Sample"}]}
        for stale in (False, True):
            with self.subTest(stale=stale):
                session = Session(Response([candidate]), Response([]), Response([old]), Response(old), Response(candidate),
                                  Response([old]), Response([queued]), Response([sample, source]),
                                  Response([queued]), Response([source]), Response({**old, "size": 501} if stale else old))
                if not stale:
                    session.responses.append(Response({"id": 73, "status": "queued"}))
                client = JsonClient(session, {"url": "http://radarr.test", "api_key": "secret"}, "radarr")
                selections = ReleaseSelections()
                [row] = await selections.search(client, 42, "admin")
                self.assertEqual(row["replace_file"], {"id": 80, "name": "Old.mkv"})
                self.assertNotIn("replace_options", row)
                await selections.grab(client, row["token"], "admin", replace_file_id=80)
                self.assertEqual(session.calls[-1][:2], ("POST", "http://radarr.test/api/v3/release"))
                [choice] = await selections.replacement_imports(client, 42, "admin")
                self.assertEqual((choice["name"], choice["current"]), ("New.mkv", "Old.mkv"))
                self.assertNotIn("/downloads/", json.dumps(choice))
                with self.assertRaises(MediaError):
                    await selections.import_replacement(client, choice["token"], "other-admin")
                if stale:
                    with self.assertRaisesRegex(MediaError, "movie file has changed"):
                        await selections.import_replacement(client, choice["token"], "admin")
                    self.assertEqual([call[0] for call in session.calls].count("POST"), 1)
                else:
                    await selections.import_replacement(client, choice["token"], "admin")
                    method, url, kwargs = session.calls[-1]
                    self.assertEqual((method, url), ("POST", "http://radarr.test/api/v3/command"))
                    payload = kwargs["json"]
                    self.assertEqual((payload["name"], payload["importMode"]), ("ManualImport", "copy"))
                    self.assertEqual(payload["files"][0]["path"], source["path"])
                    self.assertEqual(payload["files"][0]["movieId"], 42)
                    self.assertEqual(payload["files"][0]["downloadId"], queued["downloadId"])
                self.assertTrue(all(call[0] != "DELETE" for call in session.calls))
                self.assertFalse(session.responses)

    async def test_activity_release_info_for_movies_and_episodes_uses_only_exact_downloads(self):
        for service, key in [("radarr", "movieId"), ("sonarr", "seriesId")]:
            with self.subTest(service=service):
                download_id = "AB" * 20
                common = {key: 15, "downloadId": download_id, "title": "Same title"}
                grabbed = {**common, "eventType": "grabbed", "data": {"indexer": "Torrent.ai",
                           "downloadUrl": "https://private.test/?apikey=secret", "indexerId": "27"},
                           "languages": [{"id": 13, "name": "Lithuanian"}, {"name": "English"},
                                         {"name": " lithuanian "}, {"name": "Unknown"}, None]}
                imported = {**common, "eventType": "downloadFolderImported", "languages": [{"name": "Korean"}]}
                rows = [{**common, "downloadId": download_id.lower(), "indexer": "Queue source"},
                        {**common, "language": {"name": "French"}}, {**common, key: 99},
                        {**common, "downloadId": "different"}, {**common, "downloadId": None}]
                session = Session(Response({"records": rows}), Response({"records": [imported, grabbed]}))
                client = JsonClient(session, {"url": "http://manager.test"}, service)
                data = await activity(client)
                queue, history = data["queue"]["rows"], data["history"]["rows"]
                self.assertEqual([(row["indexer"], row["languages"]) for row in queue], [
                    ("Queue source", ["Lithuanian", "English"]), ("Torrent.ai", ["French"]),
                    (None, []), (None, []), (None, []),
                ])
                self.assertEqual([(row["indexer"], row["languages"]) for row in history], [
                    ("Torrent.ai", ["Korean"]), ("Torrent.ai", ["Lithuanian", "English"]),
                ])
                for value in (download_id, "secret", "downloadUrl", "indexerId"):
                    self.assertNotIn(value, json.dumps(data))
                self.assertEqual([url.rsplit("/", 1)[-1] for _, url, _ in session.calls], ["queue", "history"])

    async def test_activity_release_metadata_skips_conflicts_and_private_fields(self):
        common = {"seriesId": 2, "downloadId": "pack-123", "title": "Series"}
        history = [{**common, "eventType": 1, "data": {"Indexer": source}, "language": language}
                   for source, language in [("First", "English"), ("Second", "French")]]
        unsafe = {**common, "indexer": "https://tracker.test/key", "data": {"indexer": "API key: secret"},
                  "languages": [123, " ", {"name": "Unknown"}, {"name": "token=secret"}]}
        client = JsonClient(Session(Response({"records": [unsafe]}), Response({"records": history})),
                            {"url": "http://sonarr.test"}, "sonarr")
        data = await activity(client)
        self.assertIsNone(data["queue"]["rows"][0]["indexer"])
        self.assertEqual(data["queue"]["rows"][0]["languages"], [])
        self.assertEqual(data["history"]["rows"][0]["indexer"], "First")
        self.assertNotIn("secret", json.dumps(data))

    async def test_sonarr_queue_matches_current_seeders_and_only_marks_active_known_episodes(self):
        key = "aB" * 20
        queued = {"id": 80, "seriesId": 42, "title": "Show.S01", "downloadId": key,
                  "trackedDownloadState": "downloading", "status": "downloading", "size": 500, "sizeleft": 210,
                  "episode": {"id": 101, "seasonNumber": 1, "episodeNumber": 1}}
        records = [queued, {**queued, "id": 81, "episodeId": 102, "episode": {"seasonNumber": 1, "episodeNumber": 2}},
                   {**queued, "id": 82, "episode": None, "downloadId": "other"},
                   {**queued, "id": 83, "status": "completed", "trackedDownloadState": "importPending"},
                   {**queued, "id": 84, "downloadId": "cc" * 20}]
        session = Session(Response({"records": records}), Response({"records": []}))
        client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
        downloads = asyncio.sleep(0, result={key.lower(): {"progress": .58, "num_seeds": 0}})
        result = await activity(client, downloads=downloads)
        first, second, unknown, importing, unmatched = result["queue"]["rows"]
        self.assertEqual((first["media_id"], first["episode_id"], second["episode_id"]), (42, 101, 102))
        self.assertEqual(first["season_number"], 1)
        self.assertTrue(first["shared_download"] and second["shared_download"])
        self.assertEqual(first["connected_seeders"], 0)
        self.assertNotIn("connected_seeders", unmatched)
        self.assertFalse(unmatched["shared_download"])
        self.assertNotIn("episode_id", unknown)
        self.assertNotIn("episode_id", importing)
        self.assertTrue(importing["can_import"])
        self.assertFalse(first.get("can_import"))
        self.assertNotIn(key, json.dumps(result))

    async def test_sonarr_queue_single_replacement_checks_identity_before_and_after_grabbing(self):
        item = {"id": 90, "seriesId": 12, "episodeId": 123, "seasonNumber": 3, "downloadId": "old-hash",
                "title": "Show.S03E01.720p", "trackedDownloadState": "downloading", "downloadClient": "qBit"}
        release = {"guid": "new-guid", "indexerId": 4, "title": "Show.S03E01.1080p", "mappedSeriesId": 12,
                   "mappedEpisodeInfo": [{"seasonNumber": 3, "id": 123}], "seeders": 42}
        grab = {"id": 76, "seriesId": 12, "episodeId": 123, "eventType": "grabbed", "downloadId": "new-hash",
                "data": {"Guid": "new-guid", "Indexer": "Example"}}
        for case in ("success", "failed grab", "stale", "same hash", "old grab", "wrong episode", "changed",
                     "finished", "failed removal", "unknown history"):
            with self.subTest(case=case):
                session = Session(Response([item]), Response([
                    release, {**release, "infoHash": "OLD-HASH"}, {**release, "title": item["title"]},
                    {**release, "mappedSeriesId": 99}, {**release, "mappedEpisodeInfo": [{"id": 124}]},
                ]))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                choices = ReleaseSelections()
                [row] = await choices.search(client, 123, "admin", series_id=12, replace_queue_id=90)
                self.assertEqual(session.calls[1][2]["params"], {"episodeId": 123})
                self.assertEqual(row["replace_options"], [{"id": 90, "title": item["title"], "episode_count": 1}])
                self.assertEqual(row["seeders"], 42)
                for private in ("old-hash", "new-guid", "downloadClient"):
                    self.assertNotIn(private, json.dumps(row))
                for user, queue_id in (("viewer", 90), ("admin", 92)):
                    with self.assertRaises(MediaError):
                        await choices.grab(client, row["token"], user, replace_queue_id=queue_id)
                self.assertEqual(len(session.calls), 2)
                session.responses.append(Response([{**item, "episodeId": 124} if case == "stale" else item]))
                if case != "stale":
                    session.responses.extend((Response([{**grab, "id": 75}]), Response(status=409 if case == "failed grab" else 200)))
                if case not in ("stale", "failed grab"):
                    change = {"old grab": {"id": 75}, "same hash": {"downloadId": "OLD-HASH"},
                              "wrong episode": {"episodeId": 124}}.get(case, {})
                    session.responses.append(Response([{**grab, **change}], status=503 if case == "unknown history" else 200))
                if case in ("success", "changed", "finished", "failed removal"):
                    change = {"changed": {"downloadId": "unrelated"}, "finished": {"status": "completed"}}.get(case, {})
                    session.responses.append(Response([{**item, **change}]))
                if case in ("success", "failed removal"):
                    session.responses.append(Response(status=500 if case == "failed removal" else 204, raw=""))
                if case in ("failed grab", "stale"):
                    with self.assertRaises(MediaError):
                        await choices.grab(client, row["token"], "admin", replace_queue_id=90)
                else:
                    warning = await choices.grab(client, row["token"], "admin", replace_queue_id=90)
                    self.assertEqual(bool(warning), case != "success")
                writes = [(method, url.split("/api/v3/")[1], args) for method, url, args in session.calls if method != "GET"]
                expected = [] if case == "stale" else [("POST", "release")]
                if writes:
                    self.assertEqual(writes[0][2]["json"], {"guid": "new-guid", "indexerId": 4, "episodeId": 123})
                if case in ("success", "failed removal"):
                    expected.append(("DELETE", "queue/90"))
                    self.assertEqual(writes[1][2]["params"], {"removeFromClient": "true", "blocklist": "false", "skipRedownload": "true"})
                self.assertEqual([(method, path) for method, path, _ in writes], expected)
                self.assertFalse(session.responses)

    async def test_sonarr_queue_pack_needs_all_episodes_on_one_distinct_download(self):
        pack = [{"id": n, "seriesId": 42, "episodeId": n + 100, "seasonNumber": 1, "downloadId": "pack-hash",
                 "title": "Show.S01", "trackedDownloadState": "downloading"} for n in range(1, 25)]
        candidate = {"guid": "pack-guid", "indexerId": 5, "title": "Show.S01.1080p", "mappedSeriesId": 42,
                     "mappedEpisodeInfo": [{"id": row["episodeId"], "seasonNumber": 1} for row in pack], "fullSeason": True}
        history = [{"id": n["id"] + 200, "seriesId": 42, "episodeId": n["episodeId"], "eventType": "grabbed",
                    "downloadId": "new-pack", "data": {"guid": "pack-guid"}} for n in pack]
        for case in ("success", "missing", "split", "changed"):
            with self.subTest(case=case):
                session = Session(Response(pack), Response([candidate, {**candidate, "mappedEpisodeInfo": candidate["mappedEpisodeInfo"][:1]},
                                                          {**candidate, "mappedEpisodeInfo": [], "mappedSeasonNumber": 1}]))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                choices = ReleaseSelections()
                row, partial, unknown = await choices.search(client, None, "admin", series_id=42, season_number=1, replace_queue_id=7)
                self.assertEqual(session.calls[1][2]["params"], {"seriesId": 42, "seasonNumber": 1})
                self.assertEqual(row["replace_options"][0]["episode_count"], 24)
                for unsafe in (partial, unknown):
                    self.assertNotIn("replace_options", unsafe)
                    with self.assertRaises(MediaError):
                        await choices.grab(client, unsafe["token"], "admin", replace_queue_id=7)
                grabbed = history[:-1] if case == "missing" else history
                if case == "split":
                    grabbed = [*history[:-1], {**history[-1], "downloadId": "another-hash"}]
                session.responses.extend((Response(pack), Response([]), Response({}), Response(grabbed)))
                if case in ("success", "changed"):
                    session.responses.append(Response(pack if case == "success" else pack[:-1]))
                if case == "success":
                    session.responses.append(Response(status=204, raw=""))
                warning = await choices.grab(client, row["token"], "admin", replace_queue_id=7)
                self.assertEqual(bool(warning), case != "success")
                self.assertEqual(session.calls[3][2]["params"], {"seriesId": 42, "seasonNumber": 1, "eventType": 1})
                self.assertEqual(session.calls[4][2]["json"], {"guid": "pack-guid", "indexerId": 5, "seriesId": 42})
                self.assertEqual([url for method, url, _ in session.calls if method == "DELETE"],
                                 ["http://sonarr.test/api/v3/queue/7"] if case == "success" else [])
                self.assertFalse(session.responses)

    async def test_sonarr_queue_rejects_mismatches_and_keeps_shared_download_for_one_episode(self):
        queued = {"id": 1, "seriesId": 12, "seasonNumber": 1, "episodeId": 23, "title": "Pack",
                  "trackedDownloadState": "downloading", "downloadId": "old-pack"}
        pack = [queued, {**queued, "id": 2, "episodeId": 24}]
        single = {"guid": "single", "indexerId": 2, "title": "Episode", "mappedSeriesId": 12,
                  "mappedEpisodeInfo": [{"id": 23, "seasonNumber": 1}]}
        session = Session(Response(pack), Response(pack), Response(pack), Response(pack), Response(pack), Response([single]), Response({}))
        client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
        choices = ReleaseSelections()
        with self.assertRaises(MediaError):
            await choices.search(client, 23, None, series_id=12, replace_queue_id=1)
        self.assertEqual(session.calls, [])
        for series, episode, season, queue_id in ((12, 24, None, 1), (12, None, 2, 1), (13, 23, None, 1), (12, 23, None, 3)):
            with self.assertRaises(MediaError):
                await choices.search(client, episode, "admin", series_id=series, season_number=season, replace_queue_id=queue_id)
        [result] = await choices.search(client, 23, "admin", series_id=12, replace_queue_id=1)
        self.assertNotIn("replace_options", result)
        await choices.grab(client, result["token"], "admin")
        self.assertEqual([method for method, _, _ in session.calls if method != "GET"], ["POST"])

    @staticmethod
    def _library_episode(number, file_id, season=1):
        episode = {"id": 100 + number, "episodeNumber": number, "seasonNumber": season, "seriesId": 42,
                   "hasFile": bool(file_id), "episodeFileId": file_id}
        if file_id:
            episode["episodeFile"] = {"id": file_id, "seriesId": 42, "size": 500, "path": f"/private/{file_id}.mkv",
                                      "quality": {"quality": {"name": "SDTV"}}}
        return episode

    async def test_sonarr_library_replaces_episode_or_complete_pack_without_removing_existing_files(self):
        for pack, mixed in ((False, False), (True, False), (True, True)):
            with self.subTest(pack=pack, mixed=mixed):
                episodes = [self._library_episode(1, 81), self._library_episode(2, 0 if mixed else 82)]
                release = {"guid": "selected-guid", "indexerId": 7, "fullSeason": pack,
                           "mappedSeriesId": 42, "episodeRequested": True, "rejected": True,
                           "rejections": ["Existing file meets cutoff: SDTV"],
                           "mappedEpisodeInfo": [{"seasonNumber": 1, "id": ep["id"]}
                                                 for ep in (episodes if pack else episodes[:1])]}
                session = Session(Response([release]), Response(episodes), Response(episodes[::-1]), Response({}))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                choices = ReleaseSelections()
                [row] = await choices.search(client, None if pack else 101, "admin", 42, season_number=1 if pack else None)
                self.assertEqual(session.calls[1][2]["params"], {"seriesId": 42, "includeEpisodeFile": "true"})
                self.assertTrue(row["rejected"])
                self.assertEqual(row["replace_library"], {"episode": None if pack else 1, "season": 1,
                                 "existing": 2 if pack and not mixed else 1, "missing": int(mixed),
                                 "file_count": 2 if pack and not mixed else 1, "qualities": ["SDTV"]})
                self.assertNotIn("/private/", json.dumps(row))
                self.assertNotIn("selected-guid", json.dumps(row))
                self.assertNotIn("replace_options", row)
                for args in ({}, {"replace_library": True, "replace_file_id": 81},
                             {"replace_library": True, "replace_queue_id": 90}):
                    with self.assertRaises(MediaError):
                        await choices.grab(client, row["token"], "admin", **args)
                with self.assertRaises(MediaError):
                    await choices.grab(client, row["token"], "someone-else", replace_library=True)
                await choices.grab(client, row["token"], "admin", replace_library=True)
                with self.assertRaises(MediaError):
                    await choices.grab(client, row["token"], "admin", replace_library=True)
                self.assertEqual([call[0] for call in session.calls], ["GET", "GET", "GET", "POST"])
                self.assertTrue(session.calls[-1][1].endswith("/release"))
                self.assertEqual(session.calls[-1][2]["json"], {"guid": "selected-guid", "indexerId": 7,
                                 **({"seriesId": 42} if pack else {"episodeId": 101})})

    async def test_sonarr_library_withholds_ambiguous_pack_and_shared_or_missing_episode_replacements(self):
        one, two = self._library_episode(1, 81), self._library_episode(2, 81)
        release = {"guid": "guid", "indexerId": 7, "mappedSeriesId": 42, "episodeIds": [101]}
        pack = {**release, "fullSeason": True, "mappedSeasonNumber": 1, "episodeIds": [101, 102]}
        for candidate, files in (
                (release, [one, two]), (release, [self._library_episode(1, 0)]),
                ({**release, "episodeIds": []}, [one]), ({**release, "mappedSeriesId": None}, [one]),
                ({**release, "episodeIds": [101, 102]}, [one, two]),
                ({**pack, "episodeIds": [101]}, [one, two]), ({**pack, "episodeIds": [101, 102, 103]}, [one, two]),
                (pack, [one, two, self._library_episode(3, 81, season=2)])):
            with self.subTest(candidate=candidate, files=len(files)):
                session = Session(Response([candidate]), Response(files))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                choices = ReleaseSelections()
                season = 1 if candidate.get("fullSeason") else None
                [row] = await choices.search(client, None if season else 101, "admin", 42, season_number=season)
                self.assertNotIn("replace_library", row)
                with self.assertRaises(MediaError):
                    await choices.grab(client, row["token"], "admin", replace_library=True)
                self.assertTrue(all(call[0] == "GET" for call in session.calls))

    async def test_sonarr_library_rechecks_episode_file_revisions_and_season_membership(self):
        one, two = self._library_episode(1, 81), self._library_episode(2, 0)
        release = {"guid": "guid", "indexerId": 7, "mappedSeriesId": 42, "mappedSeasonNumber": 1,
                   "episodeIds": [101, 102], "fullSeason": True}
        changed = {**one, "episodeFile": {**one["episodeFile"], "size": 1234}}
        for fresh in ([changed, two], [one, self._library_episode(2, 82)], [one], [one, two, self._library_episode(3, 0)]):
            session = Session(Response([release]), Response([one, two]), Response(fresh))
            client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
            choices = ReleaseSelections()
            [row] = await choices.search(client, None, "admin", 42, season_number=1)
            with self.assertRaisesRegex(MediaError, "changed"):
                await choices.grab(client, row["token"], "admin", replace_library=True)
            self.assertTrue(all(call[0] == "GET" for call in session.calls))

    async def test_sonarr_library_held_import_rechecks_the_whole_download_and_only_sends_reviewed_files(self):
        queue = [{"id": n, "seriesId": 42, "episodeId": 100 + n, "seasonNumber": 1,
                  "downloadId": "private-key", "title": "Show.S01", "status": "completed",
                  "trackedDownloadState": "importPending"} for n in (1, 2)]
        episodes = [self._library_episode(n, 80 + n) for n in (1, 2)]
        files = [{"series": {"id": 42}, "episodes": [episode], "downloadId": "private-key", "size": 120,
                  "path": f"/private/Show.{i}.mkv", "quality": {"quality": {"name": "WEB-720p"}}, "languages": [],
                  "releaseType": "seasonPack", "rejections": [{"reason": "Not an upgrade for existing episode file(s)."}]}
                 for i, episode in enumerate(episodes)]
        for case in ("success", "changed key", "changed file", "changed library", "unsafe", "duplicate",
                     "wrong series", "wrong episode", "shared", "split", "no downgrade"):
            with self.subTest(case=case):
                candidates = [dict(f) for f in files]
                current = episodes
                if case == "unsafe":
                    candidates[1]["rejections"] = [{"reason": "Not enough disk space"}]
                if case == "duplicate":
                    candidates[1]["episodes"] = [episodes[0]]
                if case == "wrong series":
                    candidates[1]["series"] = {"id": 43}
                if case == "wrong episode":
                    candidates[1]["episodes"] = [self._library_episode(3, 83)]
                if case == "shared":
                    current = [*episodes, self._library_episode(3, 81)]
                if case == "split":
                    current = [episodes[0], self._library_episode(2, 81)]
                if case == "no downgrade":
                    for item in candidates:
                        item["rejections"] = []
                session = Session(Response(queue), Response(candidates), Response(current))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                choices = ReleaseSelections()
                result = await choices.sonarr_queue_imports(client, 42, 1, "admin")
                self.assertEqual(session.calls[1][2]["params"], {"downloadId": "private-key", "filterExistingFiles": "true"})
                if case not in ("success", "changed key", "changed file", "changed library"):
                    self.assertFalse(result["choices"])
                    continue
                [row] = result["choices"]
                self.assertEqual(row["current"], "S01E01, S01E02")
                self.assertEqual(len(row["files"]), 2)
                self.assertNotIn("private", json.dumps(result))
                with self.assertRaises(MediaError):
                    await choices.import_replacement(client, row["token"], "viewer")
                with self.assertRaises(MediaError):
                    await choices.import_replacement(JsonClient(session, {"url": "http://radarr.test"}, "radarr"),
                                                     row["token"], "admin")
                session.responses.extend((
                    Response([{**q, "downloadId": "other"} for q in queue] if case == "changed key" else queue),
                    Response([{**files[0], "size": 500}, files[1]] if case == "changed file" else files),
                    Response([episodes[0], self._library_episode(2, 87)] if case == "changed library" else episodes),
                ))
                if case != "success":
                    with self.assertRaises(MediaError):
                        await choices.import_replacement(client, row["token"], "admin")
                    self.assertTrue(all(call[0] == "GET" for call in session.calls))
                    continue
                session.responses.append(Response({}))
                await choices.import_replacement(client, row["token"], "admin")
                with self.assertRaises(MediaError):
                    await choices.import_replacement(client, row["token"], "admin")
                self.assertEqual([call[0] for call in session.calls], ["GET"] * 6 + ["POST"])
                self.assertTrue(session.calls[-1][1].endswith("/command"))
                payload = session.calls[-1][2]["json"]
                self.assertEqual((payload["name"], payload["importMode"]), ("ManualImport", "copy"))
                self.assertEqual([f["episodeIds"] for f in payload["files"]], [[101], [102]])
                self.assertTrue(all(f["seriesId"] == 42 and f["downloadId"] == "private-key" for f in payload["files"]))

    async def test_sonarr_season_search_uses_sonarr_mapping_and_grabs_the_selected_pack(self):
        candidate = {"indexerId": 7, "title": "Season pack", "fullSeason": True, "episodeRequested": True, "mappedSeriesId": 42}
        matches = {**candidate, "guid": "selected-guid", "seasonNumber": 4, "mappedEpisodeInfo": [{"id": 88, "seasonNumber": 2}]}
        wrong_season = {**candidate, "guid": "other-season-guid", "seasonNumber": 2, "mappedSeasonNumber": 3}
        wrong_series = {**candidate, "guid": "other-series-guid", "mappedSeriesId": 43, "seasonNumber": 2}
        session = Session(Response([matches, wrong_season, wrong_series]), Response([]), Response({}))
        client = JsonClient(session, {"url": "http://sonarr.test", "api_key": "secret"}, "sonarr")
        selections = ReleaseSelections()
        rows = await selections.search(client, None, "admin", series_id=42, season_number=2)
        self.assertEqual(session.calls[0][2]["params"], {"seriesId": 42, "seasonNumber": 2})
        self.assertTrue(rows[0]["full_season"])
        self.assertNotIn("selected-guid", json.dumps(rows))
        self.assertNotIn("token", rows[1])
        self.assertNotIn("token", rows[2])
        await selections.grab(client, rows[0]["token"], "admin")
        self.assertEqual(session.calls[2][0], "POST")
        self.assertEqual(session.calls[2][2]["json"], {"guid": "selected-guid", "indexerId": 7, "seriesId": 42})

    async def test_sonarr_episode_search_rejects_a_different_mapped_episode(self):
        current = {"indexerId": 7, "mappedSeriesId": 42, "episodeRequested": True}
        session = Session(Response([
            {**current, "guid": "match", "mappedEpisodeInfo": [{"id": 89, "seasonNumber": 2}]},
            {**current, "guid": "wrong", "mappedEpisodeInfo": [{"id": 90, "seasonNumber": 2}]},
        ]), Response(status=503), Response({}))
        client = JsonClient(session, {"url": "http://sonarr.test", "api_key": "secret"}, "sonarr")
        selections = ReleaseSelections()
        rows = await selections.search(client, 89, "admin", series_id=42)
        self.assertEqual(session.calls[0][2]["params"], {"episodeId": 89})
        self.assertIn("token", rows[0])
        self.assertNotIn("token", rows[1])
        await selections.grab(client, rows[0]["token"], "admin")
        self.assertEqual(session.calls[2][2]["json"], {"guid": "match", "indexerId": 7, "episodeId": 89})

    async def test_season_zero_loads_specials_and_incomplete_searches_do_not_call_sonarr(self):
        session = Session(Response([]))
        client = JsonClient(session, {"url": "http://sonarr.test", "api_key": "secret"}, "sonarr")
        selections = ReleaseSelections()
        with self.assertRaises(MediaError):
            await selections.search(client, None, "admin", season_number=1)
        with self.assertRaises(MediaError):
            await selections.search(client, 20, "admin", series_id=42, season_number=1)
        with self.assertRaises(MediaError):
            await selections.search(client, None, "admin", series_id=42)
        self.assertEqual(session.calls, [])
        self.assertEqual(await selections.search(client, None, "admin", series_id=42, season_number=0), [])
        self.assertEqual(session.calls[0][2]["params"], {"seriesId": 42, "seasonNumber": 0})

    async def test_feed_download_goes_through_manager_and_reports_rejection(self):
        class Prowlarr:
            async def request(self, *args, **kwargs):
                return [{"guid": "secret-guid", "indexerId": 7, "title": "Movie", "downloadUrl": "http://prowlarr/download?apikey=secret"}]
        class Manager:
            service = "radarr"
            async def request(self, method, path, **kwargs):
                self.path, self.payload = path, kwargs["payload"]
                return [{"rejected": True, "rejections": ["Profile rejection"]}]
        target = Manager()
        with self.assertRaises(MediaError):
            await feed_grab(Prowlarr(), 7, "movies", release_key("secret-guid"), target)
        self.assertEqual(target.path, "release/push")
        self.assertIn("downloadUrl", target.payload)

    async def test_library_missing_and_unmonitored_filters_remain_distinct(self):
        class Client:
            service = "radarr"
            async def request(self, *args, **kwargs):
                return [{"id": 1, "title": "Missing", "isAvailable": True, "monitored": True, "hasFile": False,
                         "genres": ["Action", " Drama ", None, ""], "added": "2026-01-03T00:00:00Z"},
                        {"id": 2, "title": "Optional", "isAvailable": True, "monitored": False, "hasFile": False},
                        {"id": 3, "title": "Upcoming", "isAvailable": False, "monitored": True, "hasFile": False}]
        rows = await library(Client())
        self.assertEqual({r["title"]: r["category"] for r in rows}, {"Missing": "missing", "Optional": "optional", "Upcoming": "unreleased"})
        self.assertEqual(rows[0]["genres"], ["Action", "Drama"])
        self.assertEqual(rows[0]["added"], "2026-01-03T00:00:00Z")
        self.assertEqual(rows[1]["genres"], [])


def load_framework_isolated_modules():
    """Exercise real handlers with identity decorators; HA schemas/lifecycle need live checks."""
    for name in ("homeassistant", "homeassistant.components", "homeassistant.components.http", "homeassistant.helpers"):
        module = ModuleType(name)
        module.__path__ = []
        sys.modules[name] = module
    core = ModuleType("homeassistant.core")
    core.callback = lambda function: function
    sys.modules[core.__name__] = core
    sys.modules["homeassistant.util"] = SimpleNamespace(slugify=lambda name: name.lower().replace(" ", "_"))
    class ConfigFlow:
        def __init_subclass__(cls, **kwargs):
            pass

    sys.modules["homeassistant.config_entries"] = SimpleNamespace(ConfigFlow=ConfigFlow, OptionsFlow=object)
    sys.modules["homeassistant.helpers.selector"] = ModuleType("selector")
    exceptions = ModuleType("homeassistant.exceptions")
    exceptions.HomeAssistantError = type("HomeAssistantError", (Exception,), {})
    sys.modules[exceptions.__name__] = exceptions
    registry = ModuleType("homeassistant.helpers.entity_registry")
    registry.async_get = lambda hass: hass.entity_registry
    sys.modules[registry.__name__] = registry
    websocket = ModuleType("homeassistant.components.websocket_api")
    websocket.websocket_command = lambda schema: lambda function: function
    websocket.async_response = lambda function: function
    websocket.event_message = lambda message_id, data: {"id": message_id, "type": "event", "event": data}
    sys.modules[websocket.__name__] = websocket
    http_auth = ModuleType("homeassistant.components.http.auth")
    http_auth.async_sign_path = lambda hass, path, expiration, *, refresh_token_id: f"{path}?authSig=preview-signature"
    sys.modules[http_auth.__name__] = http_auth
    schema = ModuleType("probatio")
    schema.Required = schema.Optional = lambda key, **kwargs: key
    for key in ("In", "All", "Any", "Coerce", "Range", "Length", "Match"):
        setattr(schema, key, lambda *args, **kwargs: object())
    sys.modules[schema.__name__] = schema
    aio_client = ModuleType("homeassistant.helpers.aiohttp_client")
    aio_client.async_get_clientsession = lambda hass: None
    sys.modules[aio_client.__name__] = aio_client
    update = ModuleType("homeassistant.helpers.update_coordinator")
    update.DataUpdateCoordinator = type("DataUpdateCoordinator", (), {})
    # Only the platform interface used by Akurr. Real services are never contacted.
    class TestCoordinatorEntity:
        def __init__(self, coordinator):
            self.coordinator = coordinator
            self.hass = coordinator.hass
            self._context = None

        async def async_added_to_hass(self):
            self.coordinator.listeners.append(self._handle_coordinator_update)

        async def async_will_remove_from_hass(self):
            self.coordinator.listeners.remove(self._handle_coordinator_update)

        def _handle_coordinator_update(self):
            pass

    update.CoordinatorEntity = TestCoordinatorEntity
    update.UpdateFailed = type("UpdateFailed", (Exception,), {})
    sys.modules["homeassistant.components.media_player"] = SimpleNamespace(
        MediaPlayerEntity=type("MediaPlayerEntity", (), {}),
        MediaPlayerDeviceClass=SimpleNamespace(TV="tv"),
        MediaPlayerState=SimpleNamespace(OFF="off", PLAYING="playing", PAUSED="paused"),
        MediaType=SimpleNamespace(MOVIE="movie", TVSHOW="tvshow", VIDEO="video"),
        MediaPlayerEntityFeature=SimpleNamespace(
            PAUSE=1, SEEK=2, VOLUME_SET=4, VOLUME_MUTE=8, PREVIOUS_TRACK=16, NEXT_TRACK=32,
            VOLUME_STEP=1024, STOP=4096, PLAY=16384,
        ),
    )
    registry.async_entries_for_config_entry = lambda reg, entry_id: list(reg.records)
    sys.modules[update.__name__] = update
    import akurr_test.websocket as commands
    import akurr_test.coordinator as coordinator
    return commands, coordinator


COMMANDS, COORDINATOR = load_framework_isolated_modules()
from akurr_test.config_flow import AkurrConfigFlow


class NotificationTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    def setUp(self):
        from akurr_test.notifications import ImportNotifications

        self.monitor_type = ImportNotifications
        self.enabled = datetime(2026, 12, 11, 20, tzinfo=UTC)
        self.options = {
            "notify_started": self.enabled.isoformat(),
            "notify_phones": ["mobile_app_phone", "mobile_app_tablet"],
        }
        self.available = {"mobile_app_phone"}
        self.send = AsyncMock()
        self.hass = SimpleNamespace(services=SimpleNamespace(
            has_service=lambda domain, service: domain == "notify" and service in self.available,
            async_call=self.send,
        ))
        self.saved = {}

        async def save(state):
            self.saved = json.loads(json.dumps(state))

        self.store = SimpleNamespace(async_load=AsyncMock(side_effect=lambda: self.saved), async_save=save)

    def make_monitor(self, client, library=None):
        coordinator = SimpleNamespace(
            entry=SimpleNamespace(options=self.options, data={}), clients={client.service: client},
            client={client.service: client}.__getitem__, library=library,
        )
        return self.monitor_type(self.hass, coordinator, self.store)

    async def test_movie_import_notification_survives_restart_and_retries_only_the_other_phone(self):
        poster = "https://images.test/movie.jpg"
        movie = {"id": 17, "title": "Example movie", "year": 2024, "remotePoster": poster}
        old_import = {"id": 1, "movieId": 17, "movie": movie, "eventType": 3,
                      "date": (self.enabled - timedelta(minutes=3)).isoformat()}
        imported = {**old_import, "id": 2, "date": (self.enabled + timedelta(seconds=30)).isoformat()}
        ignored = {**imported, "id": 3, "eventType": "downloadIgnored"}
        session = Session(Response([old_import]), Response([imported, ignored]), Response([imported]))
        client = JsonClient(session, {"url": "http://radarr.test", "api_key": "radarr-key"}, "radarr")
        library = AsyncMock(return_value=[{**movie, "has_file": False}])
        monitor = self.make_monitor(client, library)

        await monitor.async_poll(self.enabled)
        self.send.assert_not_awaited()
        await monitor.async_poll(self.enabled + timedelta(minutes=1))
        domain, service, notice = self.send.await_args.args
        self.assertEqual((domain, service), ("notify", "mobile_app_phone"))
        self.assertEqual(notice["message"], "Example movie (2024)")
        self.assertEqual(notice["title"], "Movie ready")
        self.assertEqual(notice["data"]["image"], poster)
        self.assertEqual(session.calls[1][2]["params"]["eventType"], 3)
        self.assertTrue(session.calls[1][1].endswith("/history/since"))
        self.assertEqual(len(self.saved["pending"]), 1)

        self.available.add("mobile_app_tablet")
        restarted = self.make_monitor(client, library)
        await restarted.async_poll(self.enabled + timedelta(minutes=2))
        self.assertEqual(self.send.await_count, 2)
        self.assertEqual(self.send.await_args.args[1], "mobile_app_tablet")
        self.assertEqual(self.send.await_args.args[2]["data"], notice["data"])
        self.assertEqual(self.saved["pending"], [])
        self.assertEqual(self.saved["services"]["radarr"]["missing"], [])

    async def test_missing_episodes_confirm_files_and_alert_once_when_history_arrives_later(self):
        poster = "https://images.test/show.jpg"
        series = {"title": "Example show", "images": [{"coverType": "poster", "remoteUrl": poster}]}
        episode = {"id": 21, "seasonNumber": 1, "episodeNumber": 2, "title": "The missing chapter",
                   "hasFile": True, "series": series}
        showed_file = {"id": 20, "episodeId": 21, "eventType": "downloadFolderImported", "episode": episode,
                       "series": episode["series"], "date": (self.enabled + timedelta(minutes=3)).isoformat()}
        another_import = {**showed_file, "id": 22, "episodeId": 23, "episode": {**episode, "episodeNumber": 3}}
        missing_monitored = {"records": [{"id": 21}], "totalRecords": 1}
        missing_unmonitored = {"records": [{"id": 22}], "totalRecords": 1}
        none_missing = {"records": [], "totalRecords": 0}
        session = Session(
            Response([]), Response(missing_monitored), Response(missing_unmonitored),
            Response([]), Response(none_missing), Response(none_missing),
            Response([episode, {**episode, "id": 22, "hasFile": False}]),
            Response([showed_file, another_import]),
        )
        client = JsonClient(session, {"url": "http://sonarr.test", "api_key": "sonarr-key"}, "sonarr")
        self.options["notify_phones"] = ["mobile_app_phone"]
        monitor = self.make_monitor(client)
        await monitor.async_poll(self.enabled)
        self.send.assert_not_awaited()
        await monitor.async_poll(self.enabled + timedelta(minutes=3))
        self.assertEqual(self.send.await_args.args[2]["message"], "Example show · S01E02 · The missing chapter")
        self.assertEqual(self.send.await_args.args[2]["data"]["image"], poster)
        self.assertEqual(session.calls[6][2]["params"]["episodeIds"], [21, 22])
        await monitor.async_poll(self.enabled + timedelta(minutes=4))
        self.assertEqual(self.send.await_count, 2)
        self.assertIn("S01E03", self.send.await_args.args[2]["message"])
        self.assertNotIn("S01E02", self.send.await_args.args[2]["message"])
        self.assertEqual(self.send.await_args.args[2]["data"]["image"], poster)

    async def test_missing_movie_becomes_ready_through_a_library_scan(self):
        poster = "https://images.test/new-movie.jpg"
        movie = {"id": 17, "title": "Previously missing", "year": 2024, "has_file": False, "poster": poster}
        client = JsonClient(Session(Response([]), Response([])), {"url": "http://radarr.test"}, "radarr")
        library = AsyncMock(side_effect=[[movie], [{**movie, "has_file": True}]])
        self.options["notify_phones"] = ["arbitrary_action", "mobile_app_phone"]
        monitor = self.make_monitor(client, library)
        await monitor.async_poll(self.enabled)
        self.send.assert_not_awaited()
        await monitor.async_poll(self.enabled + timedelta(minutes=3))
        self.send.assert_awaited_once()
        self.assertEqual(self.send.await_args.args[1], "mobile_app_phone")
        self.assertIn("Previously missing", self.send.await_args.args[2]["message"])
        self.assertEqual(self.send.await_args.args[2]["data"]["image"], poster)
        self.options["notify_movies"] = False
        await monitor.async_poll(self.enabled + timedelta(minutes=4))
        self.assertEqual(library.await_count, 2)
        self.send.assert_awaited_once()

    def test_grouped_notices_attach_only_a_shared_usable_cover(self):
        from akurr_test.notifications import _phone_notice, _ready_movie

        cover = "https://images.test/show.jpg"
        first = {"label": "Example show · S01E01", "poster": cover}
        second = {"label": "Example show · S01E02", "poster": cover}
        phones, now = ["mobile_app_phone"], self.enabled.timestamp()
        grouped = _phone_notice("sonarr", {1: first, 2: second}, phones, now)
        self.assertEqual(grouped["image"], cover)
        other = _ready_movie({
            "title": "No cover", "poster": "https://images.test/movie.jpg?api_key=private", "images": [None],
        })
        self.assertIsNone(other["poster"])
        self.assertNotIn("image", _phone_notice("radarr", {1: other}, phones, now))
        self.assertNotIn("image", _phone_notice("sonarr", {1: first, 2: other}, phones, now))


    async def test_library_query_always_scopes_every_page_and_skips_missing_items(self):
        def row(index, **fields):
            return {"Id": str(index) * 32, "Name": f"Movie {index}", "Type": "Movie", **fields}

        session = Session(
            Response({"TotalRecordCount": 6, "Items": [row(1), row(2, LocationType="Virtual"), row(3, IsMissing=True)]}),
            Response({"TotalRecordCount": 6, "Items": [row(4, IsPlaceHolder=True), row(5, Type="Episode"), row(6)]}),
            Response({"TotalRecordCount": 1, "Items": []}),
        )
        client = JellyfinClient(session, {"url": "http://jellyfin.test", "api_key": "test-key"})
        for invalid in (None, "", "0" * 32, "not-a-profile"):
            with self.assertRaises(MediaError):
                await client.library_updates(invalid, ("Movie",))
        self.assertFalse(session.calls)
        movies = await client.library_updates("a" * 32, ("Movie",), self.enabled.isoformat())
        self.assertEqual(list(movies["Movie"]), ["1" * 32, "6" * 32])
        for offset, (_, url, kwargs) in zip((0, 3), session.calls, strict=True):
            self.assertTrue(url.endswith("/Items"))
            params = kwargs["params"]
            self.assertEqual(params["userId"], "a" * 32)
            self.assertEqual(params["includeItemTypes"], "Movie")
            self.assertEqual(params["startIndex"], offset)
            self.assertEqual(params["minDateLastSaved"], self.enabled.isoformat())
        with self.assertRaises(MediaError):
            await client.library_updates("a" * 32, ("Movie",))

    def personal(self):
        from akurr_test.notifications import LibraryNotifications

        users = {uid: SimpleNamespace(id=uid, is_active=True, is_admin=False, system_generated=False)
                 for uid in ("one", "two")}
        self.hass.auth = SimpleNamespace(async_get_user=AsyncMock(side_effect=users.get))
        self.available.add("mobile_app_tablet")
        entry = SimpleNamespace(data={
            "connections": {"jellyfin": {"allowed_library_viewers": ["one", "two"]}},
            "tv_assignments": {
                "one": {"jellyfin_profile": "a" * 32, "notify_phone": "mobile_app_phone",
                        "notify_for": "both", "notify_key": "first"},
                "two": {"jellyfin_profile": "b" * 32, "notify_phone": "mobile_app_tablet",
                        "notify_for": "episodes", "notify_key": "second"},
            },
        }, options={})
        self.items = {"a": [], "b": []}
        self.profiles = [{"Id": p * 32, "Name": p} for p in self.items]
        self.client = JellyfinClient(Session(), {"url": "http://jellyfin.test", "api_key": "test-key"})

        async def request(method, path, *, params, **kwargs):
            if path == "Users":
                self.assertEqual(params["isDisabled"], "false")
                return self.profiles
            self.assertEqual(path, "Items")
            rows = self.items[params["userId"][0]]
            if isinstance(rows, Exception):
                raise rows
            return {"Items": rows, "TotalRecordCount": len(rows)}

        self.client.request = AsyncMock(side_effect=request)
        self.users, self.entry = users, entry
        self.links = entry.data["tv_assignments"]
        coordinator = SimpleNamespace(entry=entry, client={"jellyfin": self.client}.__getitem__)
        self.new_monitor = lambda: LibraryNotifications(self.hass, coordinator, self.store)
        return self.new_monitor()

    async def test_personal_alerts_seed_silently_then_send_only_visible_titles_and_survive_restart(self):
        monitor = self.personal()
        old = {"Id": "7" * 32, "Name": "Already here", "Type": "Movie"}
        self.items["a"].append(old)
        await monitor.async_poll(self.enabled)
        self.send.assert_not_awaited()
        self.items["a"] += [{"Id": "1" * 32, "Name": "Visible movie", "ProductionYear": 2026, "Type": "Movie"}]
        episode = {"Id": "2" * 32, "Name": "New chapter", "SeriesName": "Another show", "Type": "Episode",
                   "ParentIndexNumber": 1, "IndexNumber": 3}
        self.items["b"] += [old, episode]
        await self.new_monitor().async_poll(self.enabled + timedelta(minutes=1))
        self.assertEqual([(c.args[1], c.args[2]["message"]) for c in self.send.await_args_list], [
            ("mobile_app_phone", "Visible movie (2026)"), ("mobile_app_tablet", "Another show · S01E03 · New chapter"),
        ])
        self.assertNotIn("Visible movie", json.dumps(self.saved))
        self.assertNotIn("Another show", json.dumps(self.saved))
        self.assertEqual(self.client.request.await_args.kwargs["params"]["includeItemTypes"], "Episode")
        self.assertIn("minDateLastSaved", self.client.request.await_args.kwargs["params"])
        await self.new_monitor().async_poll(self.enabled + timedelta(minutes=2))
        self.assertEqual(self.send.await_count, 2)

    async def test_personal_alerts_recheck_current_access_and_visibility_before_retry(self):
        monitor = self.personal()
        await monitor.async_poll(self.enabled)
        self.available.remove("mobile_app_phone")
        self.items["a"].append({"Id": "4" * 32, "Name": "No longer visible", "Type": "Movie"})
        await monitor.async_poll(self.enabled + timedelta(minutes=1))
        self.send.assert_not_awaited()
        self.available.add("mobile_app_phone")
        self.items["a"] = [{"Id": "5" * 32, "Name": "Still visible", "Type": "Movie"}]
        self.send.side_effect = COMMANDS.tv_playback.HomeAssistantError("offline")
        await monitor.async_poll(self.enabled + timedelta(minutes=2))
        self.send.side_effect = None
        await self.new_monitor().async_poll(self.enabled + timedelta(minutes=3))
        self.assertEqual([call.args[2]["message"] for call in self.send.await_args_list], ["Still visible"] * 2)
        self.send.reset_mock()
        self.items["a"].append({"Id": "6" * 32, "Name": "Revoked", "Type": "Movie"})
        self.users["one"].is_active = False
        await self.new_monitor().async_poll(self.enabled + timedelta(minutes=4))
        self.send.assert_not_awaited()

    async def test_personal_alerts_skip_disabled_profiles_and_failed_lookups_independently(self):
        monitor = self.personal()
        await monitor.async_poll(self.enabled)
        self.items["a"] = MediaError("offline")
        self.items["b"] = [{"Id": "5" * 32, "Name": "New episode", "Type": "Episode"}]
        await monitor.async_poll(self.enabled + timedelta(minutes=1))
        self.assertEqual(self.send.await_args.args[1], "mobile_app_tablet")
        self.items["a"] = [{"Id": "1" * 32, "Name": "Disabled", "Type": "Movie"}]
        self.profiles[0]["Policy"] = {"IsDisabled": True}
        await monitor.async_poll(self.enabled + timedelta(minutes=2))
        self.send.assert_awaited_once()
        self.assertNotIn("first", self.saved)

    async def test_revoke_library_while_personal_scan_is_running(self):
        monitor = self.personal()
        await monitor.async_poll(self.enabled)
        self.items["a"] = [{"Id": "6" * 32, "Name": "Private", "Type": "Movie"}]
        read = self.client.library_updates

        async def revoke(*args):
            result = await read(*args)
            self.entry.data["connections"]["jellyfin"]["allowed_library_viewers"] = ["two"]
            return result

        self.client.library_updates = revoke
        await monitor.async_poll(self.enabled + timedelta(minutes=1))
        self.send.assert_not_awaited()

    async def test_shared_import_queue_excludes_a_phone_moved_to_a_personal_library(self):
        client = JsonClient(Session(Response([]), Response([])), {"url": "http://radarr.test"}, "radarr")
        monitor = self.make_monitor(client, AsyncMock(return_value=[]))
        await monitor.async_poll(self.enabled)
        monitor._state["pending"] = [{"phones": self.options["notify_phones"], "title": "Movie ready", "tag": "shared",
                                      "message": "Shared title", "created": self.enabled.timestamp()}]
        monitor._coordinator.entry.data["tv_assignments"] = {"one": {"notify_phone": "mobile_app_phone"}}
        self.available.add("mobile_app_tablet")
        await monitor.async_poll(self.enabled + timedelta(minutes=1))
        self.send.assert_awaited_once()
        self.assertEqual(self.send.await_args.args[1], "mobile_app_tablet")
        self.assertEqual(self.saved["settings"]["phones"], ["mobile_app_tablet"])


class CardPermissionsTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    def setUp(self):
        def account(uid, admin=False, active=True, system=False):
            return SimpleNamespace(id=uid, name=uid.title(), is_admin=admin, is_active=active, system_generated=system)

        self.admin, self.viewer = account("admin", admin=True), account("viewer")
        users = [self.admin, self.viewer, account("family"), account("inactive", active=False), account("system", system=True)]
        self.entry = SimpleNamespace(entry_id="home", options={}, data={
            "allowed_requesters": ["family"], "poll_interval": 15,
            "connections": {
                "seerr": {"api_key": "private", "user_id": 7},
                "jellyfin": {"allowed_library_viewers": ["family"], "api_key": "private"},
                "jellystat": {"allowed_viewers": []}, "radarr": {"api_key": "private"},
            },
        })
        self.coordinator = SimpleNamespace(
            entry=self.entry, async_update_listeners=Mock(),
            data={"services": {"jellyfin": {}, "jellystat": {}, "seerr": {}}},
        )
        self.hass = SimpleNamespace(
            data={"akurr": {"home": self.coordinator, "other": SimpleNamespace(entry=SimpleNamespace(data={}))}},
            services=SimpleNamespace(async_services=lambda: {"notify": {"mobile_app_alex": {}, "send_message": {}}},
                                     has_service=lambda domain, name: name == "mobile_app_alex"),
            auth=SimpleNamespace(async_get_users=AsyncMock(return_value=users)),
            config_entries=SimpleNamespace(
                async_entries=lambda domain: [],
                async_update_entry=Mock(side_effect=lambda entry, **kw: vars(entry).update(kw)),
                async_reload=AsyncMock(),
            ),
        )
        self.results, self.errors = [], []
        self.conn = SimpleNamespace(user=self.admin, send_result=lambda _, value: self.results.append(value),
                                    send_error=lambda *args: self.errors.append(args))

    async def command(self, **fields):
        await COMMANDS.ws_permissions(self.hass, self.conn, {"id": 1, "entry_id": "home", **fields})

    async def assign_tv(self, **options):
        await self.command(
            changes=[{"service": "jellyfin", "user_id": "viewer", "allowed": True}],
            tv_changes=[{"user_id": "viewer", "device_id": "bedroom", "jellyfin_profile": "a" * 32, **options}],
        )
        self.assertFalse(self.errors)
        self.conn.user = self.viewer
        self.conn.context = lambda msg: self.viewer.id
        self.conn.refresh_token_id = "token"
        self.results.clear()

    async def test_admin_and_member_phone_players_are_separate_and_require_explicit_permission(self):
        admin = {"user_id": "admin", "device_id": "lounge", "jellyfin_profile": "a" * 32, "phone_player": "details"}
        member = {"user_id": "family", "device_id": "bedroom", "jellyfin_profile": "b" * 32, "phone_player": "controls"}
        for update in ({**admin, "phone_player": "yes"}, {**member, "device_id": ""}, {**admin, "user_id": "inactive"},
                       {**admin, "app_source": "Jellyfin"}, {**member, "user_id": "viewer"}):
            await self.command(tv_changes=[update])
        self.assertEqual(len(self.errors), 5)
        self.hass.config_entries.async_update_entry.assert_not_called()
        await self.command(tv_changes=[admin, member])
        self.assertEqual(self.results[-1]["own_player"]["device_id"], "lounge")
        self.assertEqual(self.results[-1]["tv_assignments"]["family"]["phone_player"], "controls")
        self.assertNotIn("admin", self.results[-1]["tv_assignments"])
        self.assertNotIn("lounge", json.dumps(COMMANDS.snapshot(self.coordinator, self.viewer)))
        await self.command(tv_changes=[{"user_id": "admin"}])
        self.assertFalse(self.entry.data["admin_players"])
        self.assertEqual(self.entry.data["tv_assignments"]["family"]["phone_player"], "controls")
        self.conn.user = self.viewer
        await self.command(tv_changes=[admin])
        self.assertEqual(self.errors[-1][1], "unauthorized")
        self.assertFalse(self.entry.data["admin_players"])

    async def test_volume_buttons_require_the_matching_android_owner_paired_tv_and_enabled_player(self):
        registration = SimpleNamespace(data={"os_name": "Android", "device_name": "Alex", "user_id": "family"},
                                       disabled_by=None)
        registrations = [registration]
        self.hass.config_entries.async_entries = lambda domain: registrations
        member = {"user_id": "family", "jellyfin_profile": "a" * 32, "device_id": "guest",
                  "phone_player": "controls", "tv_entity": "media_player.tv", "volume_phone": "mobile_app_alex",
                  "phone_buttons": "episodes"}
        await self.command()
        self.assertEqual(self.results[-1]["volume_phones"], {"mobile_app_alex": "family"})
        for update in ({**member, "user_id": "admin"}, {**member, "phone_buttons": "invalid"},
                       {**member, "volume_phone": "send_message"}, {**member, "tv_entity": ""},
                       {k: v for k, v in member.items() if k != "phone_player"}):
            await self.command(tv_changes=[update])
        self.assertEqual(len(self.errors), 5)
        self.hass.config_entries.async_update_entry.assert_not_called()
        await self.command(tv_changes=[member])
        self.assertEqual(self.results[-1]["tv_assignments"]["family"]["volume_phone"], "mobile_app_alex")
        self.assertNotIn("notify_phone", self.entry.data["tv_assignments"]["family"])
        self.assertNotIn("mobile_app_alex", json.dumps(COMMANDS.snapshot(self.coordinator, self.viewer)))
        for os_name, disabled in (("iOS", None), ("Android", "user")):
            registration.data["os_name"], registration.disabled_by = os_name, disabled
            await self.command()
            self.assertFalse(self.results[-1]["volume_phones"])
        registration.data["os_name"], registration.disabled_by = "Android", None
        registrations.append(SimpleNamespace(data={**registration.data, "user_id": "admin"}, disabled_by=None))
        await self.command()
        self.assertFalse(self.results[-1]["volume_phones"])
        registrations.pop(0)
        await self.command(tv_changes=[{**member, "user_id": "admin"}])
        self.assertEqual(self.results[-1]["own_player"]["volume_phone"], "mobile_app_alex")

    async def test_personal_phone_is_admin_only_and_moved_out_of_shared_alerts_until_explicitly_added(self):
        self.entry.options = {"notify_phones": ["mobile_app_alex", "mobile_app_household"], "notify_movies": True}
        link = {"user_id": "family", "jellyfin_profile": "a" * 32, "notify_phone": "mobile_app_alex", "notify_for": "both"}
        await self.command(tv_changes=[link])
        self.assertFalse(self.errors)
        self.assertEqual(self.results[-1]["phones"], ["mobile_app_alex"])
        self.assertEqual(self.results[-1]["shared_phones"], ["mobile_app_household"])
        self.assertEqual(self.entry.options, {"notify_phones": ["mobile_app_household"], "notify_movies": True})
        self.assertNotIn("notify_key", self.results[-1]["tv_assignments"]["family"])
        token = self.entry.data["tv_assignments"]["family"]["notify_key"]
        user = SimpleNamespace(id="family", is_active=True, is_admin=False)
        self.assertNotIn("mobile_app", json.dumps(COMMANDS.snapshot(self.coordinator, user)))
        await self.command(tv_changes=[{**link, "device_id": "tv"}])
        self.assertEqual(self.entry.data["tv_assignments"]["family"]["notify_key"], token)
        await self.command(tv_changes=[{**link, "notify_for": "episodes"}])
        self.assertNotEqual(self.entry.data["tv_assignments"]["family"]["notify_key"], token)
        await self.command(changes=[{"service": "jellyfin", "user_id": "family", "allowed": False}])
        self.assertFalse(self.entry.data["tv_assignments"])
        self.assertEqual(self.entry.options["notify_phones"], ["mobile_app_household"])

    async def test_personal_phone_rejects_non_companion_missing_unlinked_and_duplicate_targets(self):
        link = {"user_id": "family", "jellyfin_profile": "b" * 32, "notify_phone": "mobile_app_alex", "notify_for": "movies"}
        for update in ({"notify_phone": "send_message"}, {"notify_phone": "mobile_app_unknown"},
                       {"notify_for": "invalid"}, {"jellyfin_profile": ""}, {"user_id": "viewer"}):
            await self.command(tv_changes=[{**link, **update}])
        self.assertEqual(len(self.errors), 5)
        self.hass.config_entries.async_update_entry.assert_not_called()
        await self.command(tv_changes=[link])
        await self.command(changes=[{"service": "jellyfin", "user_id": "viewer", "allowed": True}],
                           tv_changes=[{**link, "user_id": "viewer"}])
        self.assertIn("another phone", self.errors[-1][2])
        self.assertNotIn("viewer", self.entry.data["connections"]["jellyfin"]["allowed_library_viewers"])
        self.hass.config_entries.async_update_entry.assert_called_once()

    async def test_shared_options_cannot_add_a_personal_phone(self):
        from akurr_test.config_flow import AkurrOptionsFlow

        await self.command(tv_changes=[{"user_id": "family", "jellyfin_profile": "b" * 32,
                                        "notify_phone": "mobile_app_alex", "notify_for": "episodes"}])
        flow = AkurrOptionsFlow()
        flow.config_entry, flow.hass = self.entry, self.hass
        flow.async_abort = lambda reason: reason
        self.assertEqual(await flow.async_step_init(), "all_phones_personal")
        flow.async_create_entry = lambda title, data: data
        self.hass.services.async_services = lambda: {"notify": {"mobile_app_alex": {}, "mobile_app_other": {}}}
        options = await flow.async_step_init({"notify_phones": ["mobile_app_alex", "mobile_app_other"], "notify_movies": True})
        self.assertEqual(options["notify_phones"], ["mobile_app_other"])

    async def test_each_member_gets_only_their_own_tv_and_revoking_library_also_removes_the_tv(self):
        await self.command(tv_changes=[{"user_id": "family", "device_id": "lounge", "jellyfin_profile": "b" * 32}])
        await self.assign_tv(tv_entity="media_player.samsung", wake_automation="automation.bedroom")
        family = SimpleNamespace(id="family", is_active=True, is_admin=False)
        first = COMMANDS.snapshot(self.coordinator, self.viewer)
        second = COMMANDS.snapshot(self.coordinator, family)
        self.assertEqual(first["assigned_tv"], {"jellyfin_device_id": "bedroom", "jellyfin_resume_profile": "a" * 32,
                                                "tv_power_entity": "media_player.samsung",
                                                "tv_volume_entity": "media_player.samsung", "open_app_manually": False})
        self.assertEqual(second["assigned_tv"]["jellyfin_device_id"], "lounge")
        self.assertTrue(second["assigned_tv"]["open_app_manually"])
        self.assertNotIn("automation.", json.dumps(first))
        self.assertNotIn("lounge", json.dumps(first))
        self.assertNotIn("bedroom", json.dumps(second))
        self.assertNotIn("jellystat", first["services"])
        self.assertEqual(first["permissions"], {"manage": False, "request": False})
        self.assertNotIn("assigned_tv", COMMANDS.snapshot(self.coordinator, self.admin))
        await self.command(tv_changes=[{"user_id": "family"}])
        self.assertEqual(self.errors[-1][1], "unauthorized")
        self.conn.user = self.admin
        await self.command()
        self.assertEqual(len(self.results[-1]["tv_assignments"]), 2)
        for allowed in (False, True):
            await self.command(changes=[{"service": "jellyfin", "user_id": "viewer", "allowed": allowed}])
            self.assertNotIn("assigned_tv", COMMANDS.snapshot(self.coordinator, self.viewer))
        await self.command(tv_changes=[{"user_id": "family"}])
        self.assertTrue(COMMANDS.jellyfin_library.can_view_library(self.coordinator, family))
        self.assertFalse(self.entry.data["tv_assignments"])

    async def test_profile_only_link_applies_to_movies_tv_and_continue_watching_without_tv_access(self):
        profile = "a" * 32
        await self.command(changes=[{"service": "jellyfin", "user_id": "viewer", "allowed": True}],
                           tv_changes=[{"user_id": "viewer", "jellyfin_profile": profile}])
        self.assertFalse(self.errors)
        self.assertEqual(self.results[-1]["tv_assignments"]["viewer"], {"jellyfin_profile": profile})
        self.conn.user = self.viewer
        state = COMMANDS.snapshot(self.coordinator, self.viewer)
        self.assertIsNone(state["assigned_tv"]["jellyfin_device_id"])
        self.assertEqual(state["assigned_tv"]["jellyfin_resume_profile"], profile)
        movies, shows, blocked = "b" * 32, "c" * 32, "d" * 32
        libraries = {"Items": [
            {"Id": movies, "CollectionType": "movies", "Name": "Filmai Lietuviski"},
            {"Id": shows, "CollectionType": "tvshows", "Name": "Serialai Lietuviskai"},
        ]}
        titles = {"Items": [], "TotalRecordCount": 0}
        session = Session(Response(libraries), Response({"Items": []}), Response(titles),
                          Response(libraries), Response({"Items": []}), Response(titles), Response({"Items": []}))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        cache = {}

        async def cached(key, ttl, function):
            if key not in cache:
                cache[key] = await function()
            return cache[key]

        self.coordinator.cached = cached
        msg = {"id": 1, "entry_id": "home", "offset": 0, "movie_query": "", "movie_sort": "title"}
        for kind, media, library in (("jellyfin_movies", "movie", movies), ("jellyfin_shows", "tv", shows)):
            await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "jellyfin_options", "media_type": media})
            self.assertEqual([row["id"] for row in self.results[-1]["libraries"]], [library])
            await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": kind, "library_id": library, "jellyfin_profile": blocked})
            self.assertEqual(session.calls[-1][2]["params"]["parentId"], library)
            calls = len(session.calls)
            await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": kind, "library_id": blocked})
            self.assertIn("unavailable", self.errors[-1][2])
            self.assertEqual(len(session.calls), calls)
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "jellyfin_resume", "jellyfin_profile": profile})
        self.assertEqual([call[2]["params"]["userId"] for call in session.calls], [profile] * 7)
        self.assertTrue(session.calls[-1][1].endswith("/UserItems/Resume"))
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "jellyfin_resume", "jellyfin_profile": blocked})
        for action in ("play_on_tv", "tv_playback_control"):
            await COMMANDS.ws_action(self.hass, self.conn, {**msg, "action": action, "device_id": "admin-tv"})
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "tv_playback_status"})
        self.assertEqual([err[1] for err in self.errors[-4:]], ["unauthorized"] * 4)
        self.assertFalse(session.responses)

    def test_request_progress_uses_matching_download_and_requested_seasons_only(self):
        row = {"request_status": 2, "media_type": "tv", "seasons": [2], "id": 42, "is_4k": False}
        pack = {"downloadId": "A" * 40, "episode": {"seasonNumber": 2},
                "size": 200, "sizeLeft": 100, "timeLeft": "00:02:24"}
        media = {"status": 4, "downloadStatus": [pack, pack, {**pack, "downloadId": "other",
                  "episode": {"seasonNumber": 1}, "status": "failed"}]}
        torrent = {"hash": "a" * 40, "size": 100, "progress": .78, "eta": 65, "name": "Private"}
        services = {"qbittorrent": {"connected": True, "data": {"torrents": [torrent]}}}
        self.assertEqual(stage_for(row, media, services),
                         {"stage": "downloading", "percent": 78, "size": 100, "downloaded": 78, "eta": 65})
        self.assertEqual(stage_for(row, media, {})["eta"], 144)
        self.assertEqual(stage_for({**row, "is_4k": True}, media, services), {"stage": "approved"})
        for status, stage in [(1, "pending"), (3, "declined"), (4, "failed")]:
            self.assertEqual(stage_for({**row, "request_status": status}, media, services), {"stage": stage})
        pack["sizeLeft"] = 0
        self.assertEqual(stage_for(row, media, {}), {"stage": "importing"})
        movie = {**row, "media_type": "movie"}
        services["radarr"] = {"connected": True, "data": {"queue": {"movie_progress": {"42": 63}}}}
        self.assertEqual(stage_for(movie, {}, services), {"stage": "downloading", "percent": 63})
        self.assertEqual(stage_for(movie, {"status4k": 3}, services), {"stage": "approved"})
        services["radarr"]["data"] = {"downloaded_movie_ids": [42]}
        self.assertEqual(stage_for(movie, {}, services), {"stage": "waiting"})

    def personal_tracker(self, seerr, jellyfin):
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = self.entry
        coordinator._locks, coordinator._cache = {}, {}
        coordinator.data = {"services": {}}
        self.hass.data["akurr"]["home"] = coordinator
        self.hass.async_create_task = Mock()
        coordinator.async_request_refresh = Mock(return_value=None)
        client = SeerrClient(seerr, {"url": "https://seerr.test", "api_key": "test-key"})
        coordinator.clients = {"seerr": client, "jellyfin": JellyfinClient(
            jellyfin, {"url": "https://jellyfin.test", "api_key": "test-key"})}
        store = SimpleNamespace(async_load=AsyncMock(return_value=None), async_save=AsyncMock())
        coordinator.request_tracker = RequestTracker(store, client)
        return coordinator, store

    async def test_personal_request_links_after_post_and_persists_without_leaking_other_profiles(self):
        await self.command(
            changes=[{"service": service, "user_id": "viewer", "allowed": True} for service in ("seerr", "jellyfin")],
            tv_changes=[{"user_id": "viewer", "jellyfin_profile": "a" * 32}],
        )
        self.assertFalse(self.errors)
        self.results.clear()
        record = {"id": 91, "type": "movie", "createdAt": "2026-03-01T04:02:01.000Z",
                  "requestedBy": {"id": 7, "email": "secret"}, "status": 2, "rootFolder": "/secret/Movies",
                  "media": {"status": 5, "tmdbId": 42, "jellyfinMediaId": "c" * 32}}
        seerr = Session(Response(record), Response(record), Response({"title": "Sample film"}), Response(record),
                        Response({**record, "requestedBy": {"id": 8}}), Response({**record, "createdAt": "later"}))
        jellyfin = Session(Response({"Items": []}), Response({"Items": [
            {"Id": "c" * 32, "Type": "Movie", "ProviderIds": {"Tmdb": "42"}, "Path": "secret"}]}))
        coordinator, store = self.personal_tracker(seerr, jellyfin)
        self.conn.user = self.viewer
        await COMMANDS.ws_action(self.hass, self.conn, {"id": 2, "entry_id": "home", "action": "request",
                                 "media_type": "movie", "media_id": 42, "is_4k": False, "seasons": "all"})
        self.assertFalse(self.errors)
        self.assertEqual(self.results.pop(), {"id": 91, "status": 2, "tracked": True})
        archived = store.async_save.await_args.args[0]
        self.assertNotIn("secret", json.dumps(archived))
        self.assertNotIn("test-key", json.dumps(archived))
        store.async_load.return_value = archived
        coordinator.request_tracker = RequestTracker(store, coordinator.clients["seerr"])
        msg = {"id": 3, "entry_id": "home", "kind": "seerr_requests", "personal": True, "jellyfin_profile": "b" * 32}
        self.conn.user = self.admin
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        self.assertEqual(self.results.pop()["results"], [])
        self.assertEqual(len(seerr.calls), 1)
        self.conn.user = self.viewer
        for expected in ({"stage": "waiting"}, {"stage": "ready", "item_id": "c" * 32}):
            await COMMANDS.ws_data(self.hass, self.conn, msg)
            self.assertFalse(self.errors)
            result = self.results.pop()["results"][0]
            self.assertEqual(result["title"], "Sample film")
            self.assertEqual(result["progress"], {**expected, "folder": "Movies"})
            self.assertNotIn("secret", json.dumps(result))
            self.assertEqual(jellyfin.calls[-1][2]["params"]["userId"], "a" * 32)
        for _ in range(2):
            await COMMANDS.ws_data(self.hass, self.conn, msg)
            self.assertEqual(self.results.pop()["results"], [])
        self.assertEqual(len(jellyfin.calls), 2)
        self.assertTrue(all(call[1].endswith(("/request/91", "/movie/42")) for call in seerr.calls[1:]))

    async def test_personal_tv_requires_a_real_episode_from_requested_season(self):
        request = {"id": 5, "type": "tv", "seasons": [{"seasonNumber": 2}], "status": 2,
                   "media": {"status": 4, "tmdbId": 77, "jellyfinMediaId": "c" * 32}}
        series = {"Items": [{"Type": "Series", "Id": "c" * 32, "ProviderIds": {"Tmdb": "77"}}]}
        episode = {"Type": "Episode", "Id": "e" * 32, "ParentIndexNumber": 2}
        seerr = Session(Response(request), Response({"name": "Series"}), Response(request))
        jellyfin = Session(Response(series), Response({"Items": [
            {**episode, "ParentIndexNumber": 1}, {**episode, "IsMissing": True}]}),
            Response(series), Response({"Items": [episode]}))
        coordinator, store = self.personal_tracker(seerr, jellyfin)
        tracker = coordinator.request_tracker
        await tracker.remember("member", {"media_id": 77, "media_type": "tv"}, {"id": 5})
        for result in ({"stage": "approved"}, {"stage": "ready", "item_id": "c" * 32, "season": 2, "partial": True}):
            page = await tracker.page(coordinator, "member", 1, "tv", "newest", can_check=True, profile="b" * 32)
            self.assertEqual(page["results"][0]["progress"], result)
        self.assertTrue(all(c[2]["params"]["userId"] == "b" * 32 for c in jellyfin.calls))

    async def test_personal_requests_drop_a_reply_after_access_is_revoked(self):
        await self.command(changes=[{"service": "seerr", "user_id": "viewer", "allowed": True}])
        self.assertFalse(self.errors)
        self.results.clear()
        coordinator, _ = self.personal_tracker(Session(), Session())
        self.conn.user = self.viewer

        async def change_access(*args, **kwargs):
            self.entry.data["allowed_requesters"] = []
            return {"results": [{"title": "Private"}]}

        coordinator.request_tracker.page = change_access
        await COMMANDS.ws_data(self.hass, self.conn, {"id": 4, "entry_id": "home", "kind": "seerr_requests"})
        self.assertFalse(self.results)
        self.assertIn("access changed", self.errors[-1][-1])

    async def test_personal_history_limits_pagination_and_server_changes(self):
        coordinator, store = self.personal_tracker(Session(), Session())
        tracker = coordinator.request_tracker
        for request_id in range(1, 103):
            await tracker.remember("member", {"media_id": request_id, "media_type": "movie"}, {"id": request_id})
        await tracker.remember("other", {"media_id": 102, "media_type": "movie"}, {"id": 102})
        tracker._row = AsyncMock(side_effect=lambda record, *args: {"id": record["request"]})
        for page, order, expected in [(1, "newest", [101, 100, 99, 98, 97]), (20, "oldest", [98, 99, 100, 101])]:
            result = await tracker.page(coordinator, "member", page, "movie", order, can_check=False, profile=None)
            self.assertEqual(result["total_pages"], 20)
            self.assertEqual([item["id"] for item in result["results"]], expected)
        store.async_load.return_value = store.async_save.await_args.args[0]
        client = SeerrClient(Session(), {"url": "https://different.test", "api_key": "test-key"})
        result = await RequestTracker(store, client).page(coordinator, "member", 1, "all", "newest", can_check=False, profile=None)
        self.assertEqual(result["results"], [])

    async def test_tracking_failure_does_not_repeat_a_confirmed_request(self):
        session = Session(Response({"id": 88, "status": 1}), Response({"status": 1}))
        coordinator, store = self.personal_tracker(session, Session())
        store.async_save.side_effect = OSError("disk full")
        msg = {"id": 2, "entry_id": "home", "action": "request", "media_type": "movie",
               "media_id": 42, "is_4k": False, "seasons": "all"}
        with self.assertLogs("akurr_test.request_progress", level="WARNING"):
            await COMMANDS.ws_action(self.hass, self.conn, msg)
        self.assertEqual(self.results.pop(), {"id": 88, "status": 1, "tracked": False})
        self.assertEqual(len(session.calls), 1)
        await COMMANDS.ws_action(self.hass, self.conn, {**msg, "media_id": 43})
        self.assertFalse(self.results.pop()["tracked"])
        store.async_save.assert_awaited_once()
        self.assertEqual(len(session.calls), 2)
        page = await coordinator.request_tracker.page(coordinator, "admin", 1, "all", "newest", can_check=True, profile=None)
        self.assertFalse(page["results"])

    async def test_playback_stats_separate_profiles_repeats_and_cache_without_private_fields(self):
        profile, other = "a" * 32, "b" * 32
        await self.command(changes=[{"service": service, "user_id": "viewer", "allowed": True}
                                    for service in ("jellystat", "jellyfin")],
                           tv_changes=[{"user_id": "viewer", "jellyfin_profile": profile}])
        self.assertFalse(self.errors)
        self.results.clear()
        group = {"UserId": profile, "UserName": "Alex", "NowPlayingItemName": "Personal film",
                 "NowPlayingItemId": "c" * 32, "results": [
                     {"PlaybackDuration": 200, "ActivityDateInserted": "2026-03-19T13:00:00Z"},
                     {"PlaybackDuration": 600, "ActivityDateInserted": "2026-03-19T14:00:00Z",
                      "DeviceName": "TV", "PlayMethod": "DirectPlay"},
                 ]}
        data = {"results": [group, {"UserId": other, "UserName": "Alex", "NowPlayingItemName": "Other film",
                                    "PlaybackDuration": 400, "ActivityDateInserted": "2026-03-19T13:30:00Z"},
                            {"UserName": "Alex", "NowPlayingItemName": "Unverified"}]}
        session = Session(Response(data), Response(data))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = self.entry
        coordinator._locks, coordinator._cache = {}, {}
        coordinator.clients = {"jellystat": JellystatClient(session, {"url": "https://stats.test", "api_key": "test"})}
        self.hass.data["akurr"]["home"] = coordinator
        msg = {"id": 1, "entry_id": "home", "kind": "playback_stats", "jellyfin_profile": other}
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        self.assertFalse(self.errors)
        self.assertEqual(len(session.calls), 1)
        self.assertEqual(session.calls[0][:2], ("GET", "https://stats.test/api/getHistory"))
        self.assertEqual(session.calls[0][2]["params"], {"page": 1, "size": 251})
        report = self.results[-1]
        self.assertFalse(report["truncated"])
        self.assertEqual([row["viewer"] for row in report["rows"]], [0, 1, 0, 2])
        self.assertEqual([row["user"] for row in report["rows"]], ["Alex"] * 4)
        self.assertEqual(report["rows"][0]["method"], "Direct Play")
        self.assertEqual(report["rows"][0]["device"], "TV")
        for private in (profile, other, "c" * 32, "_profile_id", "poster_id"):
            self.assertNotIn(private, json.dumps(report))
        self.conn.user = self.viewer
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        self.assertFalse(self.errors)
        self.assertEqual(len(session.calls), 2)
        self.assertEqual(session.calls[1][:2], ("POST", "https://stats.test/api/getUserHistory"))
        self.assertEqual(session.calls[1][2]["json"], {"userid": profile})
        self.assertEqual([row["duration"] for row in self.results[-1]["rows"]], [600, 200])
        self.assertNotIn("Other film", json.dumps(self.results[-1]))

    def test_playback_stats_limit_is_applied_after_profile_filtering(self):
        profile = "a" * 32
        rows = [{"_profile_id": profile, "user": "Alex"}] * 250
        result = COMMANDS.playback.statistics([{"user": "Unverified"}, *rows], profile)
        self.assertFalse(result["truncated"])
        self.assertEqual(len(result["rows"]), 250)
        capped = COMMANDS.playback.statistics(rows + [rows[0]], profile)
        self.assertTrue(capped["truncated"])
        self.assertEqual(capped["rows"], result["rows"])

    async def test_playback_stats_recheck_access_and_deny_unlinked_household_history(self):
        await self.command(changes=[{"service": service, "user_id": "viewer", "allowed": True}
                                    for service in ("jellystat", "jellyfin")],
                           tv_changes=[{"user_id": "viewer", "jellyfin_profile": "a" * 32}])
        self.results.clear()
        self.conn.user = self.viewer

        async def change_profile(profile):
            self.entry.data["tv_assignments"]["viewer"]["jellyfin_profile"] = "b" * 32
            return {"rows": [{"title": "Private"}]}

        self.coordinator.playback_statistics = AsyncMock(side_effect=change_profile)
        msg = {"id": 1, "entry_id": "home", "kind": "playback_stats"}
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        self.assertEqual(self.errors[-1][1], "media_error")
        self.entry.data["tv_assignments"] = {}
        del self.entry.data["connections"]["jellyfin"]
        self.assertTrue(COMMANDS.can_view_playback(self.coordinator, self.viewer))
        await COMMANDS.ws_data(self.hass, self.conn, msg)
        self.assertEqual(self.errors[-1][1], "unauthorized")
        self.coordinator.playback_statistics.assert_awaited_once_with("a" * 32)
        self.assertFalse(self.results)

    async def test_profile_playback_filters_live_streams_history_and_posters_by_id_and_fails_closed(self):
        profile, other = "a" * 32, "b" * 32
        mine, theirs, old = "c" * 32, "d" * 32, "e" * 32
        await self.command(changes=[{"service": service, "user_id": "viewer", "allowed": True}
                                    for service in ("jellystat", "jellyfin")],
                           tv_changes=[{"user_id": "viewer", "jellyfin_profile": profile}])
        self.assertFalse(self.errors)
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = self.entry
        coordinator._locks, coordinator._cache = {}, {}
        self.hass.data["akurr"]["home"] = coordinator
        self.conn.user = self.viewer
        my_movie = {"UserId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "UserName": "Same name",
                    "NowPlayingItem": {"Id": mine, "Name": "Personal film"}}
        other_movie = {"UserId": other, "UserName": "Same name", "NowPlayingItem": {"Id": theirs, "Name": "Private film"}}
        mystery = {"UserName": "Same name", "NowPlayingItem": {"Id": theirs, "Name": "Unverified"}}
        shared = {"results": [
            {"UserId": other, "NowPlayingItemName": "Private history", "NowPlayingItemId": theirs},
            {"UserId": profile, "NowPlayingItemName": "My history", "NowPlayingItemId": mine},
        ]}
        personal = {"results": [
            {"UserId": profile, "NowPlayingItemName": "Older film", "NowPlayingItemId": old},
            {"UserId": other, "NowPlayingItemName": "Private history", "NowPlayingItemId": theirs},
            {"NowPlayingItemName": "Unverified"},
        ]}
        session = Session(Response([my_movie, other_movie, mystery]), Response(shared), Response(personal))
        client = JellystatClient(session, {"url": "https://stats.test", "api_key": "test"})
        client.poster = AsyncMock(return_value="poster")
        coordinator.clients = {"jellystat": client}
        data = {"sessions": await coordinator.playback_sessions(), "history": await client.history()}
        coordinator.data = {"services": {"jellystat": {"data": data}, "jellyfin": {}}}
        admin = COMMANDS.snapshot(coordinator, self.admin)["services"]["jellystat"]["data"]
        self.assertEqual(len(admin["sessions"]), 3)
        self.assertEqual(len(admin["history"]), 2)
        self.assertNotIn("_profile_id", json.dumps(admin))
        first = COMMANDS.snapshot(coordinator, self.viewer)["services"]["jellystat"]["data"]
        self.assertEqual([row["title"] for row in first["sessions"]], ["Personal film"])
        self.assertEqual([row["title"] for row in first["history"]], ["My history"])
        self.assertNotIn("_profile_id", json.dumps(first))
        self.assertNotIn(theirs, json.dumps(first))
        msg = {"id": 1, "entry_id": "home", "jellyfin_profile": other, "poster_ids": [mine, theirs, old]}
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "playback_sessions"})
        self.assertEqual(self.results[-1], first["sessions"])
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "playback_history"})
        self.assertEqual([row["title"] for row in self.results[-1]], ["Older film"])
        self.assertEqual(session.calls[-1][:2], ("POST", "https://stats.test/api/getUserHistory"))
        self.assertEqual(session.calls[-1][2]["json"], {"userid": profile})
        await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": "playback_posters"})
        self.assertEqual(self.results[-1], {mine: "poster", old: "poster"})
        self.assertFalse(self.errors)
        self.entry.data["tv_assignments"] = {}
        self.assertNotIn("jellystat", COMMANDS.snapshot(coordinator, self.viewer)["services"])
        for kind in ("playback_sessions", "playback_history", "playback_posters", "playback_stats"):
            await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": kind})
            self.assertEqual(self.errors[-1][1], "unauthorized")

    async def test_tv_assignments_require_an_active_viewer_and_both_ids(self):
        target = {"user_id": "family", "device_id": "bedroom", "jellyfin_profile": "a" * 32}
        for invalid in [{"user_id": "inactive"}, {"user_id": "admin"}, {"user_id": "viewer"},
                        {"device_id": ""}, {"jellyfin_profile": ""}, {"jellyfin_profile": "0" * 32}, {"app_source": "Jellyfin"},
                        {"tv_entity": "media_player.bedroom", "app_source": "Jellyfin", "wake_automation": "automation.tv"}]:
            await self.command(changes=[{"service": "seerr", "user_id": "viewer", "allowed": True}],
                               tv_changes=[{**target, **invalid}])
        await self.command(tv_changes=[target, target])
        self.assertEqual(len(self.errors), 9)
        self.hass.config_entries.async_update_entry.assert_not_called()

    async def test_assigned_tv_rejects_other_devices_profiles_and_override_fields_before_contacting_jellyfin(self):
        await self.assign_tv()
        self.coordinator.client = Mock()
        target = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "d" * 32}
        for invalid in [{"device_id": "lounge"}, {"jellyfin_profile": "b" * 32}, {"wake_automation": "automation.other"},
                        {"app_source": "Jellyfin"}, {"tv_entity": "media_player.lounge"},
                        {"action": "tv_playback_control", "device_id": "lounge"}, {"action": "delete_torrent"}]:
            await COMMANDS.ws_action(self.hass, self.conn, {**target, "action": "play_on_tv", **invalid})
        for kind in ("tv_playback_status", "tv_episode_neighbors", "jellyfin_resume_users", "jellyfin_resume",
                     "tv_player_options", "jellyfin_next_episode", "playback_sessions"):
            await COMMANDS.ws_data(self.hass, self.conn, {**target, "kind": kind, "device_id": "lounge", "jellyfin_profile": "b" * 32})
        self.assertEqual([err[1] for err in self.errors], ["unauthorized"] * 14)
        self.coordinator.client.assert_not_called()

    async def test_assigned_samsung_tv_wakes_launches_and_plays_only_under_the_matching_profile(self):
        entity = "media_player.samsung"
        await self.assign_tv(tv_entity=entity, app_source="Jellyfin")
        tv = SimpleNamespace(entity_id=entity, name="Bedroom", state="off", attributes={"source_list": ["HDMI", "Jellyfin"]})
        self.hass.entity_registry = SimpleNamespace(async_get=lambda key: SimpleNamespace(platform="samsungtv"))
        self.hass.states = SimpleNamespace(get={entity: tv}.get, async_all=lambda domain: [tv])

        async def service(domain, action, data, **kwargs):
            self.assertEqual(data["entity_id"], entity)
            self.assertEqual(kwargs["context"], "viewer")
            if action == "turn_on":
                tv.state = "on"
            else:
                tv.attributes["source"] = data["source"]

        self.hass.services = SimpleNamespace(async_call=AsyncMock(side_effect=service))
        movie = {"Id": "c" * 32, "Name": "Movie", "Type": "Movie", "UserData": {"PlaybackPositionTicks": 750000000}}
        player = {"Id": "bed", "DeviceId": "bedroom", "DeviceName": "Tizen", "UserId": "a" * 32, "SupportsMediaControl": True}
        wrong = {**player, "UserId": "b" * 32}
        session = Session(Response([player]), Response({"Items": [movie]}), Response([player]), Response(status=204, raw=""),
                          Response({"Items": [movie]}), Response([wrong]),
                          Response({"Items": [movie]}), Response([player, wrong]),
                          Response({"Items": [movie]}), Response([player]), Response(status=204, raw=""))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        options = await COMMANDS.tv_playback.player_options(self.hass, client)
        self.assertEqual(options["tvs"][0]["id"], entity)
        self.assertEqual(options["players"][0]["profile_id"], player["UserId"])
        action = {"id": 1, "entry_id": "home", "action": "play_on_tv", "device_id": "bedroom", "jellyfin_item": movie["Id"]}
        await COMMANDS.ws_action(self.hass, self.conn, action)
        self.assertFalse(self.errors)
        self.assertEqual([call.args[1] for call in self.hass.services.async_call.await_args_list], ["turn_on", "select_source"])
        self.assertEqual(tv.attributes["source"], "Jellyfin")
        self.assertEqual(session.calls[1][2]["params"]["userId"], player["UserId"])
        self.assertEqual(session.calls[2][2]["params"]["deviceId"], "bedroom")
        self.assertTrue(session.calls[3][1].endswith("/Sessions/bed/Playing"))
        self.assertNotIn("startPositionTicks", session.calls[3][2]["params"])
        for _ in range(2):
            await COMMANDS.ws_action(self.hass, self.conn, action)
            self.assertIn("switch to your own profile", self.errors[-1][2])
        self.assertEqual(sum(call[0] == "POST" for call in session.calls), 1)
        await COMMANDS.ws_action(self.hass, self.conn, {**action, "jellyfin_profile": player["UserId"]})
        self.assertEqual(session.calls[-1][2]["params"]["startPositionTicks"], 750000000)

    async def test_assigned_tv_hides_a_different_users_movie_and_blocks_remote_after_profile_switch(self):
        await self.assign_tv()
        active = {"Id": "bed", "DeviceId": "bedroom", "UserId": "a" * 32, "SupportsMediaControl": True,
                  "NowPlayingItem": {"Id": "c" * 32, "Name": "Film", "Type": "Movie"}}
        other = {**active, "UserId": "b" * 32}
        session = Session(Response([active]), Response([active]), Response(status=204, raw=""),
                          Response([other]), Response([other]), Response([other]))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        target = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "c" * 32, "playback_session": "bed"}
        status = {**target, "kind": "tv_playback_status"}
        pause = {**target, "action": "tv_playback_control", "playback_control": "pause"}
        await COMMANDS.ws_data(self.hass, self.conn, status)
        self.assertEqual(self.results[-1]["title"], "Film")
        self.assertNotIn("jellyfin_user_id", self.results[-1])
        await COMMANDS.ws_action(self.hass, self.conn, pause)
        self.assertTrue(session.calls[-1][1].endswith("/Sessions/bed/Playing/Pause"))
        await COMMANDS.ws_data(self.hass, self.conn, status)
        self.assertIsNone(self.results[-1])
        await COMMANDS.ws_action(self.hass, self.conn, pause)
        await COMMANDS.ws_data(self.hass, self.conn, {**target, "kind": "tv_episode_neighbors"})
        self.assertEqual(len(self.errors), 2)
        self.assertEqual(sum(call[0] == "POST" for call in session.calls), 1)

    async def test_turn_off_rechecks_assigned_tv_and_current_session_before_sending_only_power(self):
        entity = "media_player.samsung"
        await self.assign_tv(tv_entity=entity)
        tv = SimpleNamespace(state="on", attributes={"supported_features": 256})
        self.hass.entity_registry = SimpleNamespace(async_get=lambda key: SimpleNamespace(platform="samsungtv"))
        self.hass.states = SimpleNamespace(get={entity: tv}.get)
        self.hass.services = SimpleNamespace(async_call=AsyncMock())
        playing = {"Id": "bed", "DeviceId": "bedroom", "UserId": "a" * 32, "SupportsMediaControl": True,
                   "NowPlayingItem": {"Id": "c" * 32, "Name": "Film", "Type": "Movie"}}
        session = Session()
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        command = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "c" * 32,
                   "playback_session": "bed", "action": "tv_playback_control", "playback_control": "turn_off"}
        for extra in ({}, {"confirmed_tv": "media_player.lounge"}, {"confirmed_tv": entity, "device_id": "lounge"},
                      {"confirmed_tv": entity, "tv_entity": "media_player.lounge"}):
            await COMMANDS.ws_action(self.hass, self.conn, {**command, **extra})
        self.assertEqual(len(self.errors), 4)
        self.assertFalse(session.calls)
        command["confirmed_tv"] = entity
        for change in ({"UserId": "b" * 32}, {"Id": "other"}, {"NowPlayingItem": {"Id": "e" * 32}}):
            session.responses.append(Response([{**playing, **change}]))
            await COMMANDS.ws_action(self.hass, self.conn, command)
        self.assertEqual(len(self.errors), 7)
        self.hass.services.async_call.assert_not_awaited()
        self.errors.clear()
        session.responses.append(Response([playing]))
        await COMMANDS.ws_action(self.hass, self.conn, command)
        self.assertFalse(self.errors)
        self.assertEqual(self.results, [{"ok": True}])
        self.assertTrue(all(call[0] == "GET" for call in session.calls))
        self.hass.services.async_call.assert_awaited_once_with(
            "media_player", "turn_off", {"entity_id": entity}, blocking=True, context="viewer")

    async def test_tv_power_rejects_reassignment_unavailable_or_unsupported_devices_and_reports_errors(self):
        entity = "media_player.lg_tv"
        await self.assign_tv(tv_entity=entity)
        tv = SimpleNamespace(state="on", attributes={"supported_features": 256})
        entry = SimpleNamespace(platform="webostv")
        self.hass.entity_registry = SimpleNamespace(async_get=lambda key: entry)
        self.hass.states = SimpleNamespace(get={entity: tv}.get)
        self.hass.services = SimpleNamespace(async_call=AsyncMock())
        playing = {"jellyfin_user_id": "a" * 32}
        client = SimpleNamespace(now_playing=AsyncMock(return_value=playing))
        self.coordinator.client = lambda name: client
        command = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "c" * 32,
                   "playback_session": "bed", "action": "tv_playback_control", "playback_control": "turn_off",
                   "confirmed_tv": entity}
        for tv.state, entry.platform, features in (("off", "webostv", 256), ("unavailable", "webostv", 256),
                                                   ("on", "other", 256), ("on", "webostv", 4)):
            tv.attributes["supported_features"] = features
            await COMMANDS.ws_action(self.hass, self.conn, command)
        self.assertEqual(len(self.errors), 4)
        tv.attributes["supported_features"] = 256
        def reassign(*_):
            self.coordinator.entry.data["tv_assignments"].pop("viewer")
            return playing
        client.now_playing.side_effect = reassign
        await COMMANDS.ws_action(self.hass, self.conn, command)
        self.assertIn("permissions changed", self.errors[-1][2])
        self.hass.services.async_call.assert_not_awaited()
        self.conn.user = self.admin
        self.conn.context = lambda msg: self.admin.id
        client.now_playing.side_effect = None
        self.hass.services.async_call.side_effect = COMMANDS.tv_playback.HomeAssistantError("denied")
        await COMMANDS.ws_action(self.hass, self.conn, command)
        self.assertIn("power command", self.errors[-1][2])
        self.hass.services.async_call.assert_awaited_once_with(
            "media_player", "turn_off", {"entity_id": entity}, blocking=True, context=self.admin.id)

    async def test_tv_audio_tracks_use_active_version_and_native_jellyfin_command(self):
        await self.assign_tv()
        tracks = [
            {"Type": "Video", "Index": 0}, {"Type": "Subtitle", "Index": 1},
            {"Type": "Audio", "Index": 2, "DisplayTitle": "English · 5.1", "Path": "/private/file"},
            {"Type": "Audio", "Index": 7, "Language": "lit", "Codec": "aac", "Channels": 2},
            {"Type": "Audio", "Index": -1}, {"Type": "Audio", "Index": True}, {"Type": "Audio"},
        ]
        active = {
            "Id": "bed", "DeviceId": "bedroom", "UserId": "a" * 32, "SupportsMediaControl": True,
            "SupportedCommands": ["SetAudioStreamIndex"], "Client": "Jellyfin for webOS",
            "NowPlayingItem": {"Id": "c" * 32, "Type": "Episode", "Name": "Pilot",
                               "MediaSources": [{"Id": "other", "MediaStreams": [{"Type": "Audio", "Index": 9}]},
                                                {"Id": "playing", "MediaStreams": tracks}]},
            "PlayState": {"MediaSourceId": "playing", "AudioStreamIndex": 2, "CanSeek": False, "IsPaused": True},
        }
        session = Session(Response([active]), Response([active]), Response(status=204, raw=""))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        target = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "c" * 32}
        await COMMANDS.ws_data(self.hass, self.conn, {**target, "kind": "tv_playback_status"})
        result = self.results[-1]
        self.assertEqual(result["audio_index"], 2)
        self.assertEqual(result["audio_tracks"], [{"index": 2, "label": "English · 5.1"},
                                                  {"index": 7, "label": "Lithuanian · AAC · 2 ch"}])
        self.assertNotIn("/private", json.dumps(result))
        action = {**target, "action": "tv_playback_control", "playback_control": "set_audio",
                  "playback_session": "bed", "audio_index": 7, "audio_revision": result["audio_revision"]}
        await COMMANDS.ws_action(self.hass, self.conn, action)
        self.assertFalse(self.errors)
        self.assertEqual(session.calls[-1][:2], ("POST", "https://media.test/Sessions/bed/Command"))
        self.assertEqual(session.calls[-1][2]["json"], {"Name": "SetAudioStreamIndex", "Arguments": {"Index": "7"}})
        for invalid in (1, 9, True, None, -1, "7", 7.0):
            session.responses.append(Response([active]))
            await COMMANDS.ws_action(self.hass, self.conn, {**action, "audio_index": invalid})
            self.assertIn("available audio track", self.errors[-1][2])
        for change in ({"UserId": "b" * 32}, {"Id": "another"}, {"SupportedCommands": []},
                       {"NowPlayingItem": {"Id": "d" * 32}}, {"PlayState": {"MediaSourceId": "other"}},
                       {"NowPlayingItem": {"Id": "c" * 32, "MediaStreams": tracks},
                        "PlayState": {"MediaSourceId": "different-file"}}):
            before = len(self.errors)
            session.responses.append(Response([{**active, **change}]))
            await COMMANDS.ws_action(self.hass, self.conn, action)
            self.assertEqual(len(self.errors), before + 1)
        self.assertEqual(sum(call[0] == "POST" for call in session.calls), 1)

    async def test_movie_audio_uses_real_stream_indexes_and_requires_multiple_unambiguous_tracks(self):
        tracks = [{"Type": "Audio", "Index": 0, "DisplayLanguage": "English"},
                  {"Type": "Audio", "Index": 4, "Title": "Commentary"}]
        def playing(streams, **extra):
            return Response([{"Id": "session", "DeviceId": "screen", "SupportsMediaControl": True,
                              "NowPlayingItem": {"Id": "f" * 32, "Type": "Movie", "MediaStreams": streams}, **extra}])

        session = Session(playing(tracks, Capabilities={"SupportedCommands": ["SetAudioStreamIndex"]},
                                  PlayState={"AudioStreamIndex": 0}),
                          playing(tracks), playing(tracks[:1]), playing(tracks + tracks))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        supported = await client.now_playing("screen")
        self.assertEqual(supported["audio_index"], 0)
        self.assertTrue(supported["audio_revision"])
        unsupported = await client.now_playing("screen")
        self.assertIsNone(unsupported["audio_revision"])
        self.assertIsNone(unsupported["audio_index"])
        for _ in range(2):
            self.assertNotIn("audio_tracks", await client.now_playing("screen"))

    async def test_tv_subtitle_command_and_off_require_current_profile_source_and_stream(self):
        await self.assign_tv()
        streams = [
            {"Type": "Audio", "Index": 1, "Language": "eng"},
            {"Type": "Subtitle", "Index": 4, "DisplayTitle": "English (CC)", "Path": "/private/file.srt"},
            {"Type": "Subtitle", "Index": 9, "Language": "lit", "Codec": "srt", "IsForced": True},
            {"Type": "Subtitle", "Index": True}, {"Type": "Subtitle", "Index": -1},
        ]
        active = {
            "Id": "bed", "DeviceId": "bedroom", "UserId": "a" * 32, "SupportsMediaControl": True,
            "SupportedCommands": ["SetSubtitleStreamIndex"],
            "NowPlayingItem": {"Id": "c" * 32, "Type": "Episode", "Name": "Pilot",
                               "MediaSources": [{"Id": "other", "MediaStreams": [{"Type": "Subtitle", "Index": 8}]},
                                                {"Id": "playing", "MediaStreams": streams}]},
            "PlayState": {"MediaSourceId": "playing", "AudioStreamIndex": 1, "CanSeek": False, "IsPaused": True},
        }
        self.assertNotIn("subtitle_tracks", session_row(active))
        session = Session(Response([active]), Response([active]), Response(status=204, raw=""))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        target = {"id": 1, "entry_id": "home", "device_id": "bedroom", "jellyfin_item": "c" * 32}
        await COMMANDS.ws_data(self.hass, self.conn, {**target, "kind": "tv_playback_status"})
        result = self.results[-1]
        self.assertEqual(result["audio_label"], "English")
        self.assertNotIn("audio_tracks", result)
        self.assertEqual(result["subtitle_index"], -1)
        self.assertEqual(result["subtitle_tracks"], [{"index": 4, "label": "English (CC)"},
                                                     {"index": 9, "label": "Lithuanian · SRT · Forced"}])
        self.assertNotIn("/private", json.dumps(result))
        action = {**target, "action": "tv_playback_control", "playback_control": "set_subtitle",
                  "playback_session": "bed", "subtitle_index": 9, "subtitle_revision": result["subtitle_revision"]}
        await COMMANDS.ws_action(self.hass, self.conn, action)
        self.assertEqual(session.calls[-1][:2], ("POST", "https://media.test/Sessions/bed/Command"))
        self.assertEqual(session.calls[-1][2]["json"], {"Name": "SetSubtitleStreamIndex", "Arguments": {"Index": "9"}})
        active["PlayState"]["SubtitleStreamIndex"] = 9
        session.responses.extend([Response([active]), Response([active]), Response(status=204, raw="")])
        await COMMANDS.ws_action(self.hass, self.conn, action)
        await COMMANDS.ws_action(self.hass, self.conn, {**action, "subtitle_index": -1})
        self.assertFalse(self.errors)
        self.assertEqual(session.calls[-1][2]["json"], {"Name": "SetSubtitleStreamIndex", "Arguments": {"Index": "-1"}})
        for invalid in (1, 8, True, None, -2, "9", 4.0):
            session.responses.append(Response([active]))
            await COMMANDS.ws_action(self.hass, self.conn, {**action, "subtitle_index": invalid})
            self.assertIn("available subtitle track", self.errors[-1][2])
        for change in ({"UserId": "b" * 32}, {"Id": "another"}, {"SupportedCommands": ["SetAudioStreamIndex"]},
                       {"NowPlayingItem": {"Id": "d" * 32}}, {"PlayState": {"MediaSourceId": "other"}},
                       {"NowPlayingItem": {"Id": "c" * 32, "MediaStreams": streams},
                        "PlayState": {"MediaSourceId": "different-file"}}):
            before = len(self.errors)
            session.responses.append(Response([{**active, **change}]))
            await COMMANDS.ws_action(self.hass, self.conn, {**action, "subtitle_index": -1})
            self.assertEqual(len(self.errors), before + 1)
        self.assertEqual(sum(call[0] == "POST" for call in session.calls), 2)

    def test_subtitles_allow_one_stream_at_zero_and_guard_ambiguous_sources(self):
        track = {"Type": "Subtitle", "Index": 0, "DisplayLanguage": "English", "IsExternal": True}
        movie = {"Id": "f" * 32, "Type": "Movie", "MediaStreams": [track]}
        row = {"NowPlayingItem": movie, "PlayState": {"SubtitleStreamIndex": 0},
               "Capabilities": {"SupportedCommands": ["SetSubtitleStreamIndex"]}}
        live = session_row(row, tv_remote=True)
        self.assertEqual(live["subtitle_index"], 0)
        self.assertTrue(live["subtitle_revision"])
        self.assertEqual(live["subtitle_tracks"], [{"index": 0, "label": "English · External"}])
        self.assertIsNone(session_row({**row, "SupportedCommands": []}, tv_remote=True)["subtitle_revision"])
        for index in (None, -1):
            row["PlayState"]["SubtitleStreamIndex"] = index
            self.assertEqual(session_row(row, tv_remote=True)["subtitle_index"], -1)
        for source in ({"MediaStreams": []}, {"MediaStreams": [track, track]}, {"MediaSources": [{"Id": "a"}, {"Id": "b"}]}):
            self.assertNotIn("subtitle_tracks", session_row({**row, "NowPlayingItem": {**movie, **source}}, tv_remote=True))

    async def test_assigned_tv_limits_browsing_progress_and_next_episode_to_its_profile(self):
        await self.assign_tv()
        session = Session(Response({"Items": []}), Response({"Items": []}), Response({"Items": [], "TotalRecordCount": 0}),
                          Response({"Items": []}), Response({"Items": []}))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        self.coordinator.client = lambda name: client
        self.coordinator.cached = lambda key, ttl, function: function()
        msg = {"id": 1, "entry_id": "home", "jellyfin_profile": "a" * 32, "jellyfin_item": "d" * 32,
               "offset": 0, "movie_query": "", "movie_sort": "title"}
        for kind in ("jellyfin_options", "jellyfin_movies", "jellyfin_resume", "jellyfin_next_episode"):
            await COMMANDS.ws_data(self.hass, self.conn, {**msg, "kind": kind})
        self.assertFalse(self.errors)
        self.assertTrue(session.calls[0][1].endswith("/UserViews"))
        self.assertEqual([call[2]["params"]["userId"] for call in session.calls], ["a" * 32] * 5)

    async def test_assigned_tv_rechecks_permissions_after_launch_automation_before_playing(self):
        automation = "automation.open_bedroom"
        await self.assign_tv(wake_automation=automation)
        self.hass.states = {automation: SimpleNamespace(state="on")}
        self.hass.services = SimpleNamespace(async_call=AsyncMock())
        player = {"device_id": "bedroom", "session_id": "bed", "name": "TV", "user_id": "a" * 32}

        async def players(device):
            if self.hass.services.async_call.await_count:
                self.entry.data["tv_assignments"] = {}
                return [player]
            return []

        client = SimpleNamespace(library_item=AsyncMock(return_value={"id": "c" * 32}), players=players, play=AsyncMock())
        self.coordinator.client = lambda name: client
        await COMMANDS.ws_action(self.hass, self.conn, {
            "id": 1, "entry_id": "home", "action": "play_on_tv", "device_id": "bedroom",
            "jellyfin_item": "c" * 32, "media_type": "tv",
        })
        client.library_item.assert_awaited_once_with("c" * 32, "Episode", "a" * 32)
        self.hass.services.async_call.assert_awaited_once_with(
            "automation", "trigger", {"entity_id": automation, "skip_condition": False}, blocking=False, context="viewer",
        )
        self.assertIn("permissions changed", self.errors[-1][2])
        client.play.assert_not_awaited()

    async def test_admin_edits_existing_grants_and_updates_subscribers_without_exposing_secrets(self):
        await self.command()
        self.assertEqual(self.results[0], {
            "accounts": [{"id": "viewer", "name": "Viewer"}, {"id": "family", "name": "Family"}],
            "phones": ["mobile_app_alex"], "volume_phones": {}, "shared_phones": [], "own_player": {},
            "access": {"seerr": ["family"], "jellyfin": ["family"], "jellystat": []},
        })
        self.hass.config_entries.async_update_entry.assert_not_called()
        before = self.entry.data
        await self.command(changes=[
            {"service": "seerr", "user_id": "viewer", "allowed": True},
            {"service": "jellyfin", "user_id": "family", "allowed": False},
            {"service": "jellystat", "user_id": "viewer", "allowed": True},
        ])
        self.assertFalse(self.errors)
        self.assertEqual(self.entry.data["allowed_requesters"], ["family", "viewer"])
        self.assertEqual(before["connections"]["jellyfin"]["allowed_library_viewers"], ["family"])
        self.assertEqual(self.entry.data["connections"]["jellyfin"], {"allowed_library_viewers": [], "api_key": "private"})
        self.assertEqual(self.entry.data["connections"]["seerr"], before["connections"]["seerr"])
        self.assertEqual(self.entry.data["poll_interval"], 15)
        self.assertEqual(self.hass.data["akurr"]["other"].entry.data, {})
        self.coordinator.async_update_listeners.assert_called_once_with()
        state = COMMANDS.snapshot(self.coordinator, self.viewer)
        self.assertEqual(state["permissions"], {"request": True, "manage": False})
        self.assertEqual(self.results[-1]["access"]["jellystat"], ["viewer"])
        self.assertEqual(set(state["services"]), {"seerr"})  # No Jellyfin profile linked yet.
        self.assertNotIn("private", json.dumps(self.results))
        await self.command(changes=[{"service": "seerr", "user_id": "viewer", "allowed": False}])
        self.assertFalse(COMMANDS.permissions(self.coordinator, self.viewer)["request"])
        self.conn.user = self.viewer
        await COMMANDS.ws_action(self.hass, self.conn, {"id": 2, "entry_id": "home", "action": "request"})
        self.assertEqual(self.errors[-1][1], "unauthorized")

    async def test_requesters_viewers_and_inactive_admins_cannot_read_or_edit_permissions(self):
        for user in [self.viewer, SimpleNamespace(id="family", is_active=True, is_admin=False),
                     SimpleNamespace(id="disabled", is_active=False, is_admin=True)]:
            self.conn.user = user
            await self.command()
            await self.command(changes=[{"service": "seerr", "user_id": "viewer", "allowed": True}])
        self.assertFalse(self.results)
        self.assertEqual([err[1] for err in self.errors], ["unauthorized"] * 6)
        self.hass.auth.async_get_users.assert_not_awaited()
        self.hass.config_entries.async_update_entry.assert_not_called()

    async def test_invalid_or_disconnected_targets_reject_the_whole_batch(self):
        valid = {"service": "seerr", "user_id": "viewer", "allowed": True}
        del self.entry.data["connections"]["jellystat"]
        for fields in ({"user_id": "admin"}, {"user_id": "inactive"}, {"user_id": "system"}, {"user_id": "gone"},
                       {"service": "radarr"}, {"service": "jellystat"}, {"allowed": False}, {"allowed": "yes"}):
            await self.command(changes=[valid, {**valid, **fields}])
        await self.command(entry_id="unknown", changes=[valid])
        self.assertFalse(self.results)
        self.assertEqual(len(self.errors), 9)
        self.assertEqual(self.entry.data["allowed_requesters"], ["family"])
        self.hass.config_entries.async_update_entry.assert_not_called()
        self.coordinator.async_update_listeners.assert_not_called()

    async def test_reconfigure_keeps_latest_permissions_even_if_card_changes_mid_flow(self):
        flow = AkurrConfigFlow()
        flow.hass = self.hass
        flow._reconfigure_entry = self.entry
        flow._connections = dict(self.entry.data["connections"])
        flow.async_abort = Mock()
        await self.command(changes=[
            {"service": service, "user_id": "viewer", "allowed": True}
            for service in ("seerr", "jellyfin", "jellystat")
        ], tv_changes=[{"user_id": "viewer", "device_id": "bedroom", "jellyfin_profile": "a" * 32, "phone_player": "controls"},
                      {"user_id": "admin", "device_id": "living", "jellyfin_profile": "b" * 32, "phone_player": "details"}])
        await flow._next()
        self.assertEqual(self.entry.data["admin_players"]["admin"]["device_id"], "living")
        self.assertTrue(COMMANDS.permissions(self.coordinator, self.viewer)["request"])
        self.assertTrue(COMMANDS.can_view_playback(self.coordinator, self.viewer))
        self.assertTrue(COMMANDS.jellyfin_library.can_view_library(self.coordinator, self.viewer))
        self.hass.config_entries.async_reload.assert_awaited_once_with("home")
        self.assertEqual(self.entry.data["tv_assignments"]["viewer"]["device_id"], "bedroom")
        flow._connections["jellyfin"] = {"url": "https://different.test"}
        await flow._next()
        self.assertNotIn("tv_assignments", self.entry.data)
        self.assertFalse(COMMANDS.jellyfin_library.can_view_library(self.coordinator, self.viewer))
        self.assertFalse(COMMANDS.can_view_playback(self.coordinator, self.viewer))
        del flow._connections["jellyfin"]
        await flow._next()
        self.assertFalse(COMMANDS.can_view_playback(self.coordinator, self.viewer))


class PhonePlayerTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    def setUp(self):
        from akurr_test import media_player as platform

        self.platform = platform
        self.owner = SimpleNamespace(id="owner", name="Owner", is_admin=True, system_generated=False, is_active=True)
        self.member = SimpleNamespace(id="member", name="Guest", is_admin=False, system_generated=False, is_active=True)
        self.users = {u.id: u for u in (self.owner, self.member)}
        self.link = {"device_id": "lg", "jellyfin_profile": "a" * 32, "phone_player": "details",
                     "tv_entity": "media_player.tv"}
        self.other = {"device_id": "samsung", "jellyfin_profile": "b" * 32, "phone_player": "controls"}
        self.entry = SimpleNamespace(
            title="Akurr", entry_id="test", data={
                "connections": {"jellyfin": {"allowed_library_viewers": ["member"]}},
                "admin_players": {"owner": self.link}, "tv_assignments": {"member": self.other},
            }, async_on_unload=Mock(), add_update_listener=self.register,
        )
        self.movie = {
            "Id": "session", "DeviceId": "lg", "SupportsMediaControl": True, "UserId": "a" * 32,
            "NowPlayingItem": {"Id": "c" * 32, "Name": "Movie", "Type": "Movie", "RunTimeTicks": 1_200_000_000},
            "PlayState": {"PositionTicks": 300_000_000, "CanSeek": True},
        }
        self.episode = {
            "Id": "guest-session", "DeviceId": "samsung", "SupportsMediaControl": True, "UserId": "b" * 32,
            "NowPlayingItem": {"Id": "d" * 32, "Type": "Episode", "SeriesId": "e" * 32, "SeriesName": "Guest Show",
                               "Name": "Sample", "ParentIndexNumber": 1, "IndexNumber": 2, "RunTimeTicks": 1_200_000_000},
            "PlayState": {"PositionTicks": 500_000_000, "IsPaused": True, "CanSeek": False},
        }
        self.sessions = [self.movie, self.episode]
        self.client = JellyfinClient(Session(), {"url": "http://jellyfin.test", "api_key": "test-key"})
        self.client.request = AsyncMock(side_effect=lambda *a, **k: self.sessions)
        self.client.playstate = AsyncMock()
        self.client.poster = AsyncMock(return_value=("image/jpeg", b"picture"))
        self.hub = SimpleNamespace(entry=self.entry, clients={"jellyfin": self.client}, client=lambda _: self.client)
        self.registry = SimpleNamespace(records=[], async_get=lambda _: SimpleNamespace(platform="webostv"), async_remove=Mock())
        self.tv = SimpleNamespace(entity_id="media_player.tv", state="on",
                                  attributes={"supported_features": 1036, "volume_level": 0.3, "is_volume_muted": False})
        self.hass = SimpleNamespace(
            data={"akurr": {"test": self.hub}}, auth=SimpleNamespace(
                async_get_users=AsyncMock(side_effect=lambda: list(self.users.values())),
                async_get_user=AsyncMock(side_effect=self.users.get)),
            states=SimpleNamespace(get=lambda _: self.tv), services=SimpleNamespace(async_call=AsyncMock()),
            entity_registry=self.registry,
        )
        self.players = {}

    def register(self, method):
        self.sync = method

    async def setup_players(self):
        class Refresh:
            def __init__(self, hass, logger, **options):
                self.hass, self.read = hass, options["update_method"]
                self.listeners, self.data, self.last_update_success = [], None, True

            def async_update_listeners(self):
                for update in self.listeners:
                    update()

            async def async_refresh(self):
                self.data = await self.read()
                self.async_update_listeners()

            async_request_refresh = async_refresh

        def add(players):
            for player in players:
                self.players[player.owner.id] = player

        with patch.object(self.platform, "DataUpdateCoordinator", Refresh):
            await self.platform.async_setup_entry(self.hass, self.entry, add)
        for player in self.players.values():
            await player.async_added_to_hass()
            player._context = SimpleNamespace(user_id=player.owner.id)

    async def test_profile_only_needs_opt_in_and_never_starts_background_session_reads(self):
        self.link.pop("phone_player")
        self.other.pop("device_id")
        await self.setup_players()
        self.assertFalse(self.players)
        self.client.request.assert_not_awaited()
        self.link["phone_player"] = "controls"
        await self.sync(self.hass, self.entry)
        self.assertEqual(list(self.players), ["owner"])

    async def test_one_poll_for_two_tvs_controls_only_hides_art_and_title(self):
        await self.setup_players()
        self.client.request.assert_awaited_once()
        primary, guest = self.players["owner"], self.players["member"]
        self.assertEqual(primary._attr_name, "Akurr – Owner TV")
        self.assertNotEqual(primary._attr_unique_id, guest._attr_unique_id)
        self.assertEqual((primary._attr_state, primary._attr_media_title), ("playing", "Movie"))
        self.assertEqual((primary._attr_media_position, primary._attr_media_duration), (30, 120))
        self.assertIsNotNone(primary._attr_media_position_updated_at.tzinfo)
        self.assertEqual(primary._attr_volume_level, 0.3)
        self.assertTrue(primary._attr_supported_features & 2)
        self.assertEqual((guest._attr_state, guest._attr_media_title), ("paused", "TV playback"))
        self.assertEqual(guest._attr_media_artist, "Jellyfin")
        self.assertFalse(guest._attr_supported_features & 2)
        self.assertEqual(await guest.async_get_media_image(), (None, None))
        self.client.poster.assert_not_awaited()
        self.assertEqual(await primary.async_get_media_image(), (b"picture", "image/jpeg"))
        self.client.poster.assert_awaited_once_with("c" * 32)
        self.other["phone_player"] = "details"
        await self.sync(self.hass, self.entry)
        self.assertEqual((guest._attr_media_title, guest._attr_media_artist), ("Guest Show", "Jellyfin · S01E02 · Sample"))
        self.assertEqual(await guest.async_get_media_image(), (b"picture", "image/jpeg"))
        self.assertEqual(self.client.poster.await_args.args, ("e" * 32,))

    async def test_android_artist_follows_the_play_method_and_hides_private_episode_names(self):
        self.movie["PlayState"]["PlayMethod"] = "DirectPlay"
        self.episode["PlayState"]["PlayMethod"] = "DirectStream"
        await self.setup_players()
        player, guest = self.players["owner"], self.players["member"]
        self.assertEqual(player._attr_media_artist, "Direct Play")
        self.assertEqual(guest._attr_media_artist, "Direct Stream")
        self.assertEqual(guest._attr_media_title, "TV playback")
        self.movie["TranscodingInfo"] = {"IsAudioDirect": False, "IsVideoDirect": True}
        self.other["phone_player"] = "details"
        await self.sync(self.hass, self.entry)
        self.assertEqual(player._attr_media_artist, "Transcoding")
        self.assertEqual(guest._attr_media_artist, "Direct Stream · S01E02 · Sample")
        self.sessions.clear()
        await player.coordinator.async_refresh()
        self.assertIsNone(player._attr_media_artist)
        self.assertIsNone(guest._attr_media_artist)

    async def test_phone_buttons_seek_ten_seconds_from_live_position_and_clamp_at_both_ends(self):
        await self.setup_players()
        player, guest = self.players["owner"], self.players["member"]
        self.assertEqual(player._attr_supported_features & 48, 48)
        self.assertEqual(guest._attr_supported_features & 48, 0)
        for action, start, end in [(player.async_media_next_track, 42, 52), (player.async_media_previous_track, 39, 29),
                                   (player.async_media_next_track, 119, 120), (player.async_media_previous_track, 3, 0)]:
            self.movie["PlayState"]["PositionTicks"] = start * 10_000_000
            await action()
            self.client.playstate.assert_awaited_with("session", "Seek", seek_ticks=end * 10_000_000)
        self.movie["PlayState"]["CanSeek"] = False
        with self.assertRaises(self.platform.HomeAssistantError):
            await player.async_media_next_track()
        await player.coordinator.async_refresh()
        self.assertEqual(player._attr_supported_features & 48, 0)
        with self.assertRaises(self.platform.HomeAssistantError):
            await guest.async_media_previous_track()
        self.assertEqual(self.client.playstate.await_count, 4)

    async def test_episode_buttons_can_seek_or_navigate_without_changing_the_movie_shortcut(self):
        self.episode["PlayState"]["CanSeek"] = True
        self.client.adjacent_episodes = AsyncMock(return_value={"next": {"id": "1" * 32}, "previous": {"id": "2" * 32}})
        self.client.play = AsyncMock()
        await self.setup_players()
        guest = self.players["member"]
        await guest.async_media_next_track()
        self.client.playstate.assert_awaited_with("guest-session", "Seek", seek_ticks=600_000_000)
        self.client.adjacent_episodes.assert_not_awaited()
        self.other["phone_buttons"] = self.link["phone_buttons"] = "episodes"
        # A change in the assignment invalidates a command until the session refreshes.
        with self.assertRaises(self.platform.HomeAssistantError):
            await guest.async_media_next_track()
        await self.sync(self.hass, self.entry)
        await guest.async_media_previous_track()
        self.client.play.assert_awaited_with("guest-session", "2" * 32)
        await guest.async_media_next_track()
        self.client.play.assert_awaited_with("guest-session", "1" * 32)
        await self.players["owner"].async_media_next_track()
        self.client.playstate.assert_awaited_with("session", "Seek", seek_ticks=400_000_000)

    async def test_side_buttons_use_volume_steps_or_the_live_slider_when_no_step_exists(self):
        await self.setup_players()
        player = self.players["owner"]
        call = self.hass.services.async_call
        await player.async_volume_down()
        call.assert_awaited_with("media_player", "volume_down", {"entity_id": "media_player.tv"},
                                 context=player._context, blocking=True)
        self.tv.attributes.update(supported_features=4, volume_level=0.46)
        await player.coordinator.async_refresh()
        self.assertTrue(player._attr_supported_features & 1024)
        await player.async_volume_up()
        call.assert_awaited_with("media_player", "volume_set", {"entity_id": "media_player.tv", "volume_level": 0.47},
                                 context=player._context, blocking=True)
        self.tv.attributes["volume_level"] = 0.005
        await player.async_volume_down()
        self.assertEqual(call.await_args.args[2]["volume_level"], 0)
        self.tv.attributes["volume_level"] = None
        with self.assertRaises(self.platform.HomeAssistantError):
            await player.async_volume_up()
        self.tv.state = "off"
        with self.assertRaises(self.platform.HomeAssistantError):
            await player.async_volume_up()
        self.assertEqual(call.await_count, 3)

    async def setup_volume_notification(self):
        self.link["volume_phone"] = "mobile_app_lounge"
        self.registration = SimpleNamespace(data={"device_name": "Lounge", "user_id": "owner", "os_name": "Android"},
                                            disabled_by=None)
        self.hass.config_entries = SimpleNamespace(async_entries=lambda domain: [self.registration])
        self.hass.services.has_service = lambda domain, service: domain == "notify" and service == "mobile_app_lounge"
        self.unsubscribe = Mock()
        self.hass.bus = SimpleNamespace(async_listen=Mock(return_value=self.unsubscribe))
        self.tasks = []

        def create(coro):
            self.tasks.append(asyncio.create_task(coro))
            return self.tasks[-1]

        self.hass.async_create_task = create
        await self.setup_players()
        await asyncio.gather(*self.tasks)
        self.event_handler = self.hass.bus.async_listen.call_args.args[1]
        self.notice_calls = self.hass.services.async_call
        self.assertEqual(self.hass.bus.async_listen.call_args.args[0], "mobile_app_notification_action")
        return self.players["owner"]

    async def test_quiet_volume_actions_ignore_wrong_account_and_repeats_and_clear_on_stop(self):
        player = await self.setup_volume_notification()
        self.notice_calls.assert_awaited_once()
        domain, service, notice = self.notice_calls.await_args.args
        self.assertEqual((domain, service), ("notify", "mobile_app_lounge"))
        data = notice["data"]
        self.assertEqual((data["channel"], data["importance"]), ("Akurr TV volume", "low"))
        self.assertEqual([a["title"] for a in data["actions"]], ["Vol −", "Vol +"])
        for personal in ("Movie", "owner", "a" * 32, "c" * 32, "test-key", "media_player.tv"):
            self.assertNotIn(personal, json.dumps(notice))
        for ticks in [500_000_000, 700_000_000]:
            self.movie["PlayState"].update(PositionTicks=ticks, IsPaused=True)
            await player.coordinator.async_refresh()
        self.assertEqual(len(self.tasks), 1)
        event = SimpleNamespace(data={"action": data["actions"][1]["action"]}, context=SimpleNamespace(user_id="member"))
        await self.event_handler(event)
        self.notice_calls.assert_awaited_once()
        player._context = None
        event.context.user_id = "owner"
        await self.event_handler(event)
        self.assertEqual(self.notice_calls.await_count, 3)
        step = self.notice_calls.await_args_list[1]
        self.assertEqual(step.args, ("media_player", "volume_up", {"entity_id": "media_player.tv"}))
        self.assertIs(step.kwargs["context"], event.context)
        new_data = self.notice_calls.await_args.args[2]["data"]
        self.assertEqual(data["tag"], new_data["tag"])
        self.assertNotEqual(data["actions"], new_data["actions"])
        await self.event_handler(event)
        self.assertEqual(self.notice_calls.await_count, 3)
        self.sessions.clear()
        await player.coordinator.async_refresh()
        await asyncio.gather(*self.tasks)
        self.unsubscribe.assert_called_once()
        cleared = self.notice_calls.await_args.args[2]
        self.assertEqual((cleared["message"], cleared["data"]["tag"]), ("clear_notification", data["tag"]))
        event.data["action"] = new_data["actions"][0]["action"]
        await self.event_handler(event)
        self.assertEqual(self.notice_calls.await_count, 4)

    async def test_old_volume_buttons_fail_on_title_change_wrong_profile_or_unload(self):
        player = await self.setup_volume_notification()
        def button():
            action = self.notice_calls.await_args.args[2]["data"]["actions"][0]["action"]
            return SimpleNamespace(data={"action": action}, context=SimpleNamespace(user_id="owner"))
        old = button()
        self.movie["NowPlayingItem"]["Id"] = "f" * 32
        await player.coordinator.async_refresh()
        await asyncio.gather(*self.tasks)
        await self.event_handler(old)
        current = button()
        self.movie["UserId"] = "b" * 32
        await self.event_handler(current)
        self.assertEqual(self.notice_calls.await_count, 2)
        await player.async_will_remove_from_hass()
        self.assertEqual(self.notice_calls.await_args.args[2]["message"], "clear_notification")
        self.unsubscribe.assert_called_once()
        self.assertTrue(all(call.args[0] == "notify" for call in self.notice_calls.await_args_list))

    async def test_reassigning_a_phone_revokes_volume_actions_and_does_not_notify_the_new_owner(self):
        player = await self.setup_volume_notification()
        key = self.notice_calls.await_args.args[2]["data"]["actions"][0]["action"]
        self.registration.data["user_id"] = "member"
        await self.event_handler(SimpleNamespace(data={"action": key}, context=SimpleNamespace(user_id="owner")))
        await player.coordinator.async_refresh()
        await asyncio.gather(*self.tasks)
        self.unsubscribe.assert_called_once()
        self.notice_calls.assert_awaited_once()

    async def test_pause_resume_stop_seek_and_volume_only_reach_the_assigned_session(self):
        await self.setup_players()
        player = self.players["owner"]
        await player.async_media_pause()
        await player.async_media_play()
        await player.async_media_seek(200.5)
        await player.async_media_stop()
        self.assertEqual([c.args for c in self.client.playstate.await_args_list],
                         [("session", "Pause"), ("session", "Unpause"), ("session", "Seek"), ("session", "Stop")])
        self.assertEqual(self.client.playstate.await_args_list[2].kwargs, {"seek_ticks": 1_200_000_000})
        await player.async_set_volume_level(0.6)
        self.hass.services.async_call.assert_awaited_once_with(
            "media_player", "volume_set", {"entity_id": "media_player.tv", "volume_level": 0.6},
            context=player._context, blocking=True)
        guest = self.players["member"]
        await guest.async_media_play()
        self.client.playstate.assert_awaited_with("guest-session", "Unpause")
        with self.assertRaises(self.platform.HomeAssistantError):
            await guest.async_media_seek(10)
        with self.assertRaises(self.platform.HomeAssistantError):
            await guest.async_volume_up()
        self.hass.services.async_call.assert_awaited_once()

    async def test_refuse_wrong_account_stale_item_or_session_and_mismatched_profile(self):
        await self.setup_players()
        player = self.players["owner"]
        for uid in ("member", None):
            player._context = SimpleNamespace(user_id=uid)
            with self.assertRaises(self.platform.HomeAssistantError):
                await player.async_media_pause()
        self.client.request.assert_awaited_once()
        player._context = SimpleNamespace(user_id="owner")
        for changed in ({"UserId": "b" * 32}, {"DeviceId": "samsung"}, {"Id": "replacement"},
                        {"NowPlayingItem": {**self.movie["NowPlayingItem"], "Id": "d" * 32}}):
            self.sessions = [{**self.movie, **changed}]
            with self.assertRaises(self.platform.HomeAssistantError):
                await player.async_media_play()
            with self.assertRaises(self.platform.HomeAssistantError):
                await player.async_mute_volume(True)
            self.assertEqual(await player.async_get_media_image(), (None, None))
        self.client.playstate.assert_not_awaited()
        self.client.poster.assert_not_awaited()
        self.hass.services.async_call.assert_not_awaited()

    async def test_lost_profile_duplicate_sessions_or_stopped_movie_hide_the_player(self):
        await self.setup_players()
        player = self.players["owner"]
        for sessions in ([{**self.movie, "UserId": "b" * 32}], [self.movie, self.movie],
                         [{**self.movie, "NowPlayingItem": {"Id": "c" * 32, "Type": "Audio"}}], []):
            self.sessions = sessions
            await player.coordinator.async_refresh()
            self.assertEqual(player._attr_state, "off")
            self.assertIsNone(player._attr_media_title)
            self.assertIsNone(player._attr_media_image_hash)
            with self.assertRaises(self.platform.HomeAssistantError):
                await player.async_media_play()

    async def test_removed_account_stops_reporting_even_without_a_config_change(self):
        await self.setup_players()
        player = self.players["owner"]
        del self.users["owner"]
        with self.assertRaises(self.platform.HomeAssistantError):
            await player.async_media_pause()
        await player.coordinator.async_refresh()
        self.assertEqual(player._attr_state, "off")
        self.assertIsNone(player._attr_media_title)
        self.assertIsNone(player._attr_media_image_hash)
        self.assertEqual(self.players["member"]._attr_state, "paused")
        self.client.playstate.assert_not_awaited()

    async def test_revocation_during_a_command_and_dynamic_removal(self):
        await self.setup_players()
        guest = self.players["member"]
        self.registry.records = [SimpleNamespace(platform="akurr", domain="media_player", unique_id=guest._attr_unique_id,
                                                 entity_id="media_player.guest"),
                                 SimpleNamespace(platform="akurr", domain="sensor", unique_id="test_queue",
                                                 entity_id="sensor.queue")]

        async def revoke(*args, **kwargs):
            self.entry.data["connections"]["jellyfin"]["allowed_library_viewers"].clear()
            return self.sessions

        self.client.request.side_effect = revoke
        with self.assertRaises(self.platform.HomeAssistantError):
            await guest.async_media_play()
        self.client.playstate.assert_not_awaited()
        await self.sync(self.hass, self.entry)
        self.registry.async_remove.assert_called_once_with("media_player.guest")
        self.assertEqual(guest._attr_state, "off")


class PermissionAndCacheTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    def release_server(self):
        indexer = {"id": 7, "name": "LT", "protocol": "torrent", "enable": True,
                   "definitionName": "Torrent.ai", "fields": [{"value": "secret-cookie"}]}
        indexers = [
            indexer,
            {**indexer, "id": 9, "name": "Kino", "definitionName": "Kino", "capabilities": {
                "categories": [{"id": 2000, "name": "Movies", "subCategories": [
                    {"id": 2040, "name": "Movies/HD"}, {"id": 2045, "name": "Movies/UHD"}]},
                    {"id": 5000, "name": "TV", "subCategories": [{"id": 5070, "name": "TV/Anime"}]}]}},
            {**indexer, "id": 10, "enable": False},
            {**indexer, "id": 11, "protocol": "usenet"},
            {**indexer, "id": 12, "definitionName": "Music", "capabilities": {
                "categories": [{"id": 3000, "name": "Audio"}]}},
        ]
        client = SimpleNamespace(base="https://prowlarr.test", headers={"X-Api-Key": "private-key"}, ssl=None,
                                 request=AsyncMock(return_value=indexers), session=SimpleNamespace(get=Mock()))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(entry_id="entry", data={})
        coordinator.config = {"prowlarr": {"indexer_id": 7}}
        coordinator.clients = {"prowlarr": client}
        coordinator._locks, coordinator._cache = {}, {}
        coordinator._release_slots = asyncio.Semaphore(4)
        return coordinator, client

    def release_response(self, items):
        response = Response()
        response.read = AsyncMock(return_value=(
            '<rss xmlns:torznab="urn:test"><channel>' + items + '</channel></rss>').encode())
        return response

    async def test_release_catalog_is_admin_only_and_does_not_expose_prowlarr_settings(self):
        coordinator, client = self.release_server()
        hass = SimpleNamespace(data={"akurr": {"entry": coordinator}})
        user = SimpleNamespace(is_admin=False, is_active=True, id="member")
        conn = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        msg = {"id": 1, "kind": "release_indexers"}
        await COMMANDS.ws_data(hass, conn, msg)
        self.assertEqual(conn.send_error.call_args.args[1], "unauthorized")
        client.request.assert_not_awaited()
        user.is_admin = True
        await COMMANDS.ws_data(hass, conn, msg)
        entries = conn.send_result.call_args.args[1]
        self.assertEqual([s["name"] for s in entries], ["LT", "Kino"])
        self.assertTrue(entries[0]["default"])
        self.assertIn({"id": "100074", "tab": "movies", "label": "Filmai HD · LT"}, entries[0]["groups"])
        self.assertIn({"id": "5070", "tab": "animation", "label": "TV/Anime"}, entries[1]["groups"])
        self.assertNotRegex(json.dumps(entries), "private-key|secret-cookie|prowlarr.test|fields")
        self.assertRegex(entries[1]["id"], "^[0-9a-f]{32}$")
        await COMMANDS.ws_data(hass, conn, msg)
        client.request.assert_awaited_once_with("GET", "indexer")
        await COMMANDS.ws_data(hass, conn, {**msg, "refresh_indexers": True})
        self.assertEqual(client.request.await_count, 2)
        client.session.get.assert_not_called()
        user.is_admin = False
        await COMMANDS.ws_data(hass, conn, {"id": 2, "kind": "release_feed", "release_tabs": ["movies"],
                                          "release_sources": [{"id": "0"*32, "groups": ["2040"]}]})
        self.assertTrue(conn.send_result.call_args.args[1]["warnings"])
        client.session.get.assert_not_called()

    async def test_release_selection_default_native_categories_and_content_are_cached_independently(self):
        coordinator, client = self.release_server()
        info = await coordinator._read_service("prowlarr")
        self.assertTrue(info["on_demand"])
        client.session.get.assert_not_called()
        lt, kino = await coordinator.release_indexers()
        self.assertEqual(info["default_id"], lt)
        client.session.get.side_effect = [
            self.release_response("<item><title>Winter (2026) LT/EN</title><category>100074</category>"
                                  "<pubDate>Sat, 03 Jan 2026 10:00:00 GMT</pubDate></item>"),
            self.release_response("<item><title>Summer (2026) 1080p RU/EN</title><category>2000</category>"
                                  '<torznab:attr name="category" value="2040"/>'
                                  "<pubDate>Sun, 04 Jan 2026 10:00:00 GMT</pubDate></item>"
                                  "<item><title>Snow</title><category>2045</category><language>pol</language></item>"
                                  "<item><title>The English Patient (1996) 1080p</title></item>"),
        ]
        original = await coordinator.release_feed("movies", ["movies"], None)
        self.assertEqual([r["indexer_id"] for r in original["movies"]], [lt])
        selected = [{"id": lt, "groups": ["100074"]}, {"id": kino, "groups": ["2040"]}]
        page = await coordinator.release_feed("tv", ["movies"], selected)
        self.assertEqual(page["category"], "movies")
        self.assertEqual([r["languages"] for r in page["movies"]], [["RU", "EN"], ["LT", "EN"]])
        self.assertEqual(page["movies"][0]["group_ids"], ["2040"])
        self.assertEqual([call.args[0] for call in client.session.get.call_args_list],
                         ["https://prowlarr.test/7/api", "https://prowlarr.test/9/api"])
        page = await coordinator.release_feed("movies", ["movies"], [{"id": kino, "groups": ["2045"]}])
        self.assertEqual([r["languages"] for r in page["movies"]], [["PL"]])
        page = await coordinator.release_feed("movies", ["movies"], [{"id": kino, "groups": ["2000", "2040", "2045"]}])
        self.assertEqual(page["movies"][-1]["languages"], [])
        self.assertIsNone((await coordinator.release_feed("tv", [], selected))["category"])
        self.assertIsNone((await coordinator.release_feed("movies", ["movies"], []))["category"])
        self.assertEqual(client.session.get.call_count, 2)

    async def test_release_source_failure_keeps_other_indexers_and_tv_and_animation_are_separate(self):
        coordinator, client = self.release_server()
        lt, kino = await coordinator.release_indexers()
        client.session.get.side_effect = [
            Response(status=503),
            self.release_response("<item><title>Show S01E02 DE</title><category>5000</category></item>"
                                  "<item><title>Anime S01E01</title><category>5070</category></item>"),
            self.release_response("<item><title>Anime S01E01</title><category>5070</category></item>"),
        ]
        selected = [{"id": lt, "groups": ["100058"]}, {"id": kino, "groups": ["5000", "5070"]}]
        for _ in range(2):
            page = await coordinator.release_feed("tv", ["tv"], selected)
            self.assertEqual(len(page["warnings"]), 1)
            self.assertEqual([r["title"] for r in page["tv"]], ["Show S01E02 DE"])
        anime = await coordinator.release_feed("animation", ["animation"], selected)
        self.assertEqual([r["title"] for r in anime["animation"]], ["Anime S01E01"])
        self.assertEqual([c.kwargs["params"]["cat"] for c in client.session.get.call_args_list],
                         ["100058,100042,100059,100079,100056,100084", "5000", "5070"])

    async def test_release_grab_checks_access_and_resolves_the_selected_indexer(self):
        coordinator, client = self.release_server()
        _, kino = await coordinator.release_indexers()
        coordinator.clients["sonarr"] = object()
        coordinator.async_request_refresh = Mock(return_value=None)
        hass = SimpleNamespace(data={"akurr": {"entry": coordinator}}, async_create_task=Mock())
        user = SimpleNamespace(is_admin=False, is_active=True, id="member")
        conn = SimpleNamespace(user=user, send_result=Mock(), send_error=Mock())
        msg = {"id": 1, "action": "feed_grab", "indexer_id": kino,
               "release_id": "b"*64, "category": "tv", "service": "sonarr"}
        with patch.object(COMMANDS.feed, "grab", new_callable=AsyncMock) as grab:
            await COMMANDS.ws_action(hass, conn, msg)
            self.assertEqual(conn.send_error.call_args.args[1], "unauthorized")
            user.is_admin = True
            await COMMANDS.ws_action(hass, conn, {**msg, "indexer_id": "0"*32})
            grab.assert_not_awaited()
            await COMMANDS.ws_action(hass, conn, msg)
            grab.assert_awaited_once_with(client, 9, "tv", "b"*64, coordinator.clients["sonarr"], categories="5000")
            conn.send_result.assert_called_once_with(1, {"ok": True})

    async def test_jellyfin_library_pages_and_plays_the_exact_movie_without_tmdb_metadata(self):
        movie_id, library_id, genre_id = "a" * 32, "b" * 32, "c" * 32
        movie = {
            "Id": movie_id, "Type": "Movie", "Name": "Local movie",
            "Overview": "A movie added directly to Jellyfin.", "ProductionYear": 2024,
            "ImageTags": {"Primary": "image"}, "Genres": ["Comedy"], "RunTimeTicks": 56_400_000_000,
            "MediaStreams": [{"Type": "Video", "Codec": "hevc", "Width": 1920, "Height": 1080},
                             {"Type": "Audio", "DisplayLanguage": "Lithuanian", "Path": "/private/file"}],
        }
        player = {"Id": "tv-session", "DeviceId": "lg-device", "DeviceName": "Living room TV", "SupportsMediaControl": True}
        session = Session(
            Response({"Items": [movie], "TotalRecordCount": 49}),
            Response({"Items": [movie]}),
            Response({"Items": [movie]}),
            Response([player]),
            Response(status=204, raw=""),
        )
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        coordinator = SimpleNamespace(
            entry=SimpleNamespace(entry_id="entry-1", data={"connections": {"jellyfin": {"allowed_library_viewers": ["family"]}}}),
            client=lambda name: client,
        )
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        results, errors = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True), refresh_token_id="token",
            send_result=lambda *args: results.append(args), send_error=lambda *args: errors.append(args),
            context=lambda msg: None,
        )
        list_msg = {"id": 1, "kind": "jellyfin_movies", "offset": 48, "movie_query": " Local ",
                    "library_id": library_id, "genre_id": genre_id, "movie_sort": "added"}
        await COMMANDS.ws_data(hass, connection, list_msg)
        self.assertEqual(errors[0][1], "unauthorized")
        self.assertFalse(session.calls)
        connection.user.id = "family"
        await COMMANDS.ws_data(hass, connection, list_msg)
        result = results[0][1]
        self.assertEqual((result["offset"], result["total"], result["page_size"]), (48, 49, 48))
        self.assertEqual(result["movies"][0]["poster"], f"/api/akurr/entry-1/jellyfin/posters/{movie_id}?authSig=preview-signature")
        self.assertEqual(session.calls[0][2]["params"]["searchTerm"], "Local")
        self.assertEqual(session.calls[0][2]["params"]["parentId"], library_id)
        self.assertEqual(session.calls[0][2]["params"]["genreIds"], genre_id)
        await COMMANDS.ws_data(hass, connection, {"id": 2, "kind": "jellyfin_movie", "jellyfin_item": movie_id})
        detail = results[1][1]
        self.assertEqual(detail["minutes"], 94)
        self.assertEqual(detail["audio"], ["Lithuanian"])
        self.assertNotIn("/private/file", json.dumps(detail))
        self.assertEqual(session.calls[1][2]["params"]["ids"], movie_id)
        action = {"id": 3, "action": "play_on_tv", "device_id": "lg-device", "jellyfin_item": movie_id}
        await COMMANDS.ws_action(hass, connection, action)
        self.assertEqual(errors[-1][1], "unauthorized")
        connection.user.is_admin = True
        await COMMANDS.ws_action(hass, connection, action)
        self.assertEqual(results[-1], (3, {"device": "Living room TV", "item_id": movie_id}))
        self.assertEqual(session.calls[-1][2]["params"], {"playCommand": "PlayNow", "itemIds": movie_id})

    async def test_jellyfin_movie_details_include_credits_and_the_sizes_of_each_version(self):
        movie_id, person_id = "a" * 32, "b" * 32
        movie = {
            "Id": movie_id, "Type": "Movie", "Name": "Movie with two versions",
            "ProviderIds": {"Tmdb": "671", "Imdb": "tt0241527", "Other": "private-token"},
            "People": [
                {"Name": "A Director", "Type": "Director"},
                {"Name": "An Actor", "Role": "The lead", "Type": "Actor", "Id": person_id, "PrimaryImageTag": "image"},
            ],
            "MediaSources": [
                {"Id": movie_id, "Name": "1080p", "Size": 5_000_000_000, "Container": "mkv",
                 "Path": "/private/1080p.mkv", "DirectStreamUrl": "/stream?api_key=private-token",
                 "MediaStreams": [{"Type": "Audio", "DisplayLanguage": "Lithuanian"}]},
                {"Id": "c" * 32, "Name": "4K", "Size": 20_000_000_000,
                 "MediaStreams": [{"Type": "Video", "Codec": "hevc", "Width": 3840, "Height": 2160},
                                  {"Type": "Subtitle", "Language": "eng"}]},
            ],
        }
        session = Session(Response({"Items": [movie]}))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        coordinator = SimpleNamespace(
            entry=SimpleNamespace(entry_id="entry-1", data={"connections": {"jellyfin": {"allowed_library_viewers": ["family"]}}}),
            client=lambda name: client,
        )
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], {}
        connection = SimpleNamespace(
            user=SimpleNamespace(id="family", is_admin=False, is_active=True), refresh_token_id="token",
            send_result=results.__setitem__, send_error=lambda *args: errors.append(args),
        )
        await COMMANDS.ws_data(hass, connection, {"id": 1, "kind": "jellyfin_movie", "jellyfin_item": movie_id})
        self.assertEqual(errors, [])
        detail = results[1]
        self.assertEqual((detail["tmdb_id"], detail["imdb_id"], detail["directors"]), (671, "tt0241527", ["A Director"]))
        self.assertEqual(detail["cast"], [{
            "name": "An Actor", "character": "The lead",
            "portrait": f"/api/akurr/entry-1/jellyfin/posters/{person_id}?authSig=preview-signature",
        }])
        self.assertEqual([file["size"] for file in detail["files"]], [5_000_000_000, 20_000_000_000])
        self.assertEqual(detail["files"][0]["audio"], ["Lithuanian"])
        self.assertEqual(detail["files"][1]["subtitles"], ["eng"])
        self.assertEqual(detail["files"][1]["video"]["width"], 3840)
        self.assertNotIn("/private/", json.dumps(detail))
        self.assertNotIn("private-token", json.dumps(detail))
        self.assertTrue({"MediaSources", "People", "ProviderIds"}.issubset(session.calls[0][2]["params"]["fields"].split(",")))

    async def test_tv_remote_reads_and_controls_only_the_selected_movie_session(self):
        movie_id = "a" * 32
        active = {
            "Id": "tv-session", "DeviceId": "lg-device", "DeviceName": "Living room TV",
            "SupportsMediaControl": True, "IsActive": True,
            "NowPlayingItem": {
                "Id": movie_id, "Name": "Local movie", "RunTimeTicks": 900_000_000,
                "MediaStreams": [{"Type": "Video", "Codec": "hevc", "Width": 1920, "Height": 1080}],
            },
            "PlayState": {"PositionTicks": 30_000_000, "CanSeek": True, "PlayMethod": "Transcode"},
            "TranscodingInfo": {
                "IsVideoDirect": False, "IsAudioDirect": True, "VideoCodec": "h264", "Width": 1280,
                "Height": 720, "Bitrate": 3_600_000, "Framerate": 120,
                "TranscodeReasons": ["VideoCodecNotSupported"],
            },
        }
        other_title = {**active, "NowPlayingItem": {"Id": "b" * 32}}
        other_device = {**active, "DeviceId": "another-device"}
        session = Session(Response([other_title, other_device, active]))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        coordinator = SimpleNamespace(entry=SimpleNamespace(entry_id="entry-1", data={}), client=lambda name: client)
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        results, errors = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True), refresh_token_id="token",
            send_result=lambda *args: results.append(args), send_error=lambda *args: errors.append(args),
        )
        target = {"id": 1, "entry_id": "entry-1", "device_id": "lg-device", "jellyfin_item": movie_id}
        status = {**target, "kind": "tv_playback_status"}
        action = {**target, "action": "tv_playback_control", "playback_session": "tv-session", "playback_control": "pause"}
        await COMMANDS.ws_data(hass, connection, status)
        await COMMANDS.ws_action(hass, connection, action)
        await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "stop"})
        self.assertEqual([error[1] for error in errors], ["unauthorized"] * 3)
        self.assertFalse(session.calls)

        connection.user.is_admin = True
        await COMMANDS.ws_data(hass, connection, status)
        row = results[-1][1]
        self.assertEqual((row["id"], row["title"], row["position"], row["duration"]), ("tv-session", "Local movie", 3, 90))
        self.assertTrue(row["can_seek"])
        self.assertEqual(row["method"], "Transcoding")
        self.assertEqual(row["video"]["output"]["codec"], "h264")
        self.assertEqual(row["encoding_fps"], 120)
        self.assertEqual(row["transcode_reasons"], ["VideoCodecNotSupported"])
        self.assertEqual(row["poster"], f"/api/akurr/entry-1/jellyfin/posters/{movie_id}?authSig=preview-signature")

        session.responses.append(Response([other_device, active]))
        await COMMANDS.ws_data(hass, connection, {"id": 2, "entry_id": "entry-1", "kind": "tv_playback_status",
                                                "device_id": "lg-device", "cached_poster_id": movie_id})
        self.assertEqual(results[-1][1]["item_id"], movie_id)
        self.assertNotIn("poster", results[-1][1])

        for stale_row in (other_title, other_device, {**active, "Id": "new-session"}):
            for control in ("pause", "stop"):
                session.responses.append(Response([stale_row]))
                await COMMANDS.ws_action(hass, connection, {**action, "playback_control": control})
                self.assertIn("no longer playing", errors[-1][2])
        self.assertTrue(all(call[0] == "GET" for call in session.calls))

        for control, command, position, seek_ticks in (
            ("pause", "Pause", 3, None), ("resume", "Unpause", 3, None), ("stop", "Stop", 3, None),
            ("skip_back", "Seek", 3, 0), ("skip_forward", "Seek", 89, 900_000_000),
        ):
            with self.subTest(control=control):
                playing = {**active, "PlayState": {**active["PlayState"], "PositionTicks": position * 10_000_000}}
                session.responses.extend((Response([playing]), Response(status=204, raw="")))
                await COMMANDS.ws_action(hass, connection, {**action, "playback_control": control})
                method, url, kwargs = session.calls[-1]
                self.assertEqual((method, url), ("POST", f"https://media.test/Sessions/tv-session/Playing/{command}"))
                self.assertEqual(kwargs["params"], None if seek_ticks is None else {"seekPositionTicks": seek_ticks})

        for control, seconds, expected in (("skip_back", 17, 130_000_000), ("skip_forward", 45, 750_000_000),
                                           ("skip_forward", 75, 900_000_000)):
            playing = {**active, "PlayState": {**active["PlayState"], "PositionTicks": 300_000_000}}
            session.responses.extend((Response([playing]), Response(status=204, raw="")))
            await COMMANDS.ws_action(hass, connection, {**action, "playback_control": control, "skip_seconds": seconds})
            self.assertEqual(session.calls[-1][:2], ("POST", "https://media.test/Sessions/tv-session/Playing/Seek"))
            self.assertEqual(session.calls[-1][2]["params"], {"seekPositionTicks": expected})

        session.responses.append(Response([active]))
        await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "skip_back", "skip_seconds": 0})
        self.assertIn("Choose a positive number of seconds", errors[-1][2])
        self.assertEqual(session.calls[-1][0], "GET")

        for requested, expected in ((25, 250_000_000), (120, 900_000_000)):
            session.responses.extend((Response([active]), Response(status=204, raw="")))
            await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "seek", "position_seconds": requested})
            method, url, kwargs = session.calls[-1]
            self.assertEqual((method, url), ("POST", "https://media.test/Sessions/tv-session/Playing/Seek"))
            self.assertEqual(kwargs["params"], {"seekPositionTicks": expected})

        session.responses.append(Response([active]))
        await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "seek"})
        self.assertIn("Choose a valid playback position", errors[-1][2])
        self.assertEqual(session.calls[-1][0], "GET")

        no_seek = {**active, "PlayState": {**active["PlayState"], "CanSeek": False}}
        session.responses.append(Response([no_seek]))
        await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "skip_forward"})
        self.assertIn("does not currently allow seeking", errors[-1][2])
        self.assertEqual(session.calls[-1][0], "GET")
        self.assertTrue(all(call[2]["params"] == {"deviceId": "lg-device"} for call in session.calls if call[0] == "GET"))

    async def test_jellyfin_tv_shows_and_playable_season_episodes(self):
        show_id, season_id, episode_id = "1" * 32, "2" * 32, "3" * 32
        show = {"Id": show_id, "Type": "Series", "Name": "TV show"}
        season = {"Id": season_id, "Type": "Season", "IndexNumber": 1, "Name": "Season 1"}
        episode = {
            "Id": episode_id, "Type": "Episode", "Name": "Pilot",
            "SeriesId": show_id, "ParentIndexNumber": 1, "IndexNumber": 1, "SeriesName": "TV show",
        }
        session = Session(
            Response({"Items": [show], "TotalRecordCount": 1}),
            Response({"Items": [show]}),
            Response({"Items": [season]}),
            Response({"Items": [episode, {**episode, "Id": "4" * 32, "LocationType": "Virtual"}]}),
        )
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        page = await client.library_page(offset=0, query="TV", library_id=None, genre_id=None, sort="title", media_type="tv")
        self.assertEqual(page["shows"][0]["id"], show_id)
        self.assertEqual(session.calls[0][2]["params"]["includeItemTypes"], "Series")
        detail = await client.library_show(show_id)
        self.assertEqual(detail["seasons"], [{"id": season_id, "name": "Season 1", "number": 1}])
        self.assertTrue(session.calls[2][1].endswith(f"/Shows/{show_id}/Seasons"))
        episodes = await client.library_episodes(show_id, season_id)
        self.assertEqual([item["id"] for item in episodes], [episode_id])
        self.assertEqual(session.calls[3][2]["params"]["seasonId"], season_id)

    async def test_tv_episode_controls_use_jellyfin_order_and_recheck_the_active_episode(self):
        series_id, profile = "a" * 32, "b" * 32
        previous = {"Id": "c" * 32, "Type": "Episode", "Name": "Earlier episode", "SeriesId": series_id,
                    "ParentIndexNumber": 1, "IndexNumber": 6}
        current = {**previous, "Id": "d" * 32, "Name": "Season finale", "IndexNumber": 7}
        following = {**previous, "Id": "e" * 32, "Name": "New season", "ParentIndexNumber": 2, "IndexNumber": 1}
        other = {**previous, "Id": "f" * 32, "SeriesId": "1" * 32}
        active = {
            "Id": "tv-session", "DeviceId": "lg-device", "SupportsMediaControl": True, "UserId": profile,
            "NowPlayingItem": current, "PlayState": {"CanSeek": False},
        }
        wrong_episode = {**active, "NowPlayingItem": other}
        candidates = {"Items": [previous, current, other, following]}
        session = Session()
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        coordinator = SimpleNamespace(entry=SimpleNamespace(entry_id="entry-1", data={}), client=lambda name: client)
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True),
            send_result=lambda *args: results.append(args), send_error=lambda *args: errors.append(args),
        )
        target = {"id": 1, "entry_id": "entry-1", "device_id": "lg-device", "jellyfin_item": current["Id"],
                  "playback_session": "tv-session"}
        read = {**target, "kind": "tv_episode_neighbors"}
        action = {**target, "action": "tv_playback_control", "playback_control": "next_episode"}
        await COMMANDS.ws_data(hass, connection, read)
        await COMMANDS.ws_action(hass, connection, action)
        self.assertEqual([error[1] for error in errors], ["unauthorized", "unauthorized"])
        self.assertFalse(session.calls)

        connection.user.is_admin = True
        session.responses.extend((Response([active]), Response(candidates)))
        await COMMANDS.ws_data(hass, connection, read)
        neighbors = results[-1][1]
        self.assertEqual(neighbors["previous"]["id"], previous["Id"])
        self.assertEqual(neighbors["next"]["id"], following["Id"])
        self.assertEqual(session.calls[-1][:2], ("GET", f"https://media.test/Shows/{series_id}/Episodes"))
        self.assertEqual(session.calls[-1][2]["params"], {
            "adjacentTo": current["Id"], "userId": profile, "isMissing": "false",
            "enableImages": "false", "enableUserData": "false",
        })

        paused = {**active, "PlayState": {"CanSeek": False, "IsPaused": True}}
        session.responses.extend((Response([paused]), Response(status=204, raw="")))
        await COMMANDS.ws_action(hass, connection, {**action, "playback_control": "stop"})
        self.assertEqual(results[-1][1], {"ok": True})
        self.assertEqual(session.calls[-1][:2], ("POST", "https://media.test/Sessions/tv-session/Playing/Stop"))
        self.assertIsNone(session.calls[-1][2]["params"])

        for control, episode in (("next_episode", following), ("previous_episode", previous)):
            session.responses.extend((Response([active]), Response(candidates), Response([active]), Response(status=204, raw="")))
            await COMMANDS.ws_action(hass, connection, {**action, "playback_control": control})
            self.assertEqual(results[-1][1]["item_id"], episode["Id"])
            self.assertEqual(session.calls[-1][:2], ("POST", "https://media.test/Sessions/tv-session/Playing"))
            self.assertEqual(session.calls[-1][2]["params"], {"playCommand": "PlayNow", "itemIds": episode["Id"]})

        session.responses.extend((Response([active]), Response(candidates), Response([wrong_episode])))
        await COMMANDS.ws_action(hass, connection, action)
        self.assertIn("no longer playing", errors[-1][2])
        self.assertEqual(session.calls[-1][0], "GET")
        session.responses.extend((Response([active]), Response({"Items": [current, other]})))
        await COMMANDS.ws_action(hass, connection, action)
        self.assertIn("no next playable episode", errors[-1][2])
        self.assertEqual(session.calls[-1][0], "GET")
        self.assertFalse(session.responses)

    async def test_jellyfin_series_details_and_episode_files_use_local_metadata(self):
        series_id, season_id, actor_id = "a" * 32, "b" * 32, "c" * 32
        series = {
            "Type": "Series", "Id": series_id, "Name": "Local series", "ProviderIds": {"Tmdb": "1396"},
            "People": [{"Type": "Actor", "Id": actor_id, "Name": "An Actor", "Role": "The lead", "PrimaryImageTag": "image"}],
        }
        season = {"Type": "Season", "Id": season_id, "Name": "Season 1", "IndexNumber": 1}
        episode = {
            "Type": "Episode", "Id": "d" * 32, "Name": "First episode", "SeriesId": series_id,
            "MediaSources": [{"Name": "1080p", "Size": 500_000_000, "Path": "/private/file.mkv"}],
        }
        session = Session(Response({"Items": [series]}), Response({"Items": [season]}), Response({"Items": [episode]}))
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})
        coordinator = SimpleNamespace(entry=SimpleNamespace(entry_id="entry-1", data={}), client=lambda name: client)
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        results, errors = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="admin", is_admin=True, is_active=True), refresh_token_id="token",
            send_result=lambda *args: results.append(args), send_error=lambda *args: errors.append(args),
        )
        await COMMANDS.ws_data(hass, connection, {"id": 1, "kind": "jellyfin_show", "jellyfin_item": series_id})
        detail = results[-1][1]
        self.assertEqual(detail["tmdb_id"], 1396)
        self.assertEqual(detail["seasons"], [{"id": season_id, "name": "Season 1", "number": 1}])
        self.assertEqual(detail["cast"][0]["portrait"],
                         f"/api/akurr/entry-1/jellyfin/posters/{actor_id}?authSig=preview-signature")
        await COMMANDS.ws_data(hass, connection, {"id": 2, "kind": "jellyfin_episodes",
                                                "jellyfin_item": series_id, "jellyfin_season": season_id})
        self.assertEqual(results[-1][1][0]["files"][0]["size"], 500_000_000)
        self.assertNotIn("/private/", json.dumps(results))
        self.assertEqual(errors, [])

    async def test_jellyfin_resume_checks_profile_and_sends_the_saved_position(self):
        profile, episode_id, series_id = "c" * 32, "e" * 32, "a" * 32
        episode = {
            "Id": episode_id, "Type": "Episode", "Name": "Pilot",
            "SeriesId": series_id, "SeriesName": "TV show", "SeriesPrimaryImageTag": "cover",
            "UserData": {"PlaybackPositionTicks": 7_200_000_000}, "RunTimeTicks": 28_000_000_000,
        }
        latest_position = 8_100_000_000
        current = {**episode, "UserData": {"PlaybackPositionTicks": latest_position}}
        player = {"Id": "tv-session", "DeviceId": "lg-device", "SupportsMediaControl": True, "UserId": profile}
        session = Session(
            Response({"Items": [episode]}),
            Response({"Items": [current]}),
            Response([{**player, "UserId": "f" * 32}]),
            Response({"Items": [current]}),
            Response([player]),
            Response(status=204, raw=""),
        )
        client = JellyfinClient(session, {"url": "https://media.test", "api_key": "test-key"})

        async def cached(key, ttl, factory):
            return await factory()

        entry = SimpleNamespace(entry_id="entry-1", data={"connections": {"jellyfin": {"allowed_library_viewers": ["family"]}}})
        coordinator = SimpleNamespace(entry=entry, client=lambda name: client, cached=cached)
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        result, errors = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="family", is_admin=False, is_active=True), refresh_token_id="token",
            send_result=lambda *args: result.append(args), send_error=lambda *args: errors.append(args),
            context=lambda msg: None,
        )
        resume = {"id": 1, "kind": "jellyfin_resume", "jellyfin_profile": profile}
        await COMMANDS.ws_data(hass, connection, resume)
        self.assertEqual(errors[-1][1], "unauthorized")
        self.assertFalse(session.calls)
        connection.user.is_admin = True
        await COMMANDS.ws_data(hass, connection, resume)
        item = result[-1][1][0]
        self.assertEqual(item["played_seconds"], 720)
        self.assertIn(f"/posters/{series_id}?", item["poster"])
        self.assertTrue(session.calls[0][1].endswith("/UserItems/Resume"))
        self.assertEqual(session.calls[0][2]["params"]["userId"], profile)

        action = {"id": 2, "action": "play_on_tv", "device_id": "lg-device",
                  "jellyfin_item": episode_id, "media_type": "tv", "jellyfin_profile": profile}
        await COMMANDS.ws_action(hass, connection, action)
        self.assertIn("same Jellyfin profile", errors[-1][2])
        self.assertEqual(len(session.calls), 3)
        await COMMANDS.ws_action(hass, connection, action)
        self.assertEqual(session.calls[-1][2]["params"], {
            "playCommand": "PlayNow", "itemIds": episode_id, "startPositionTicks": latest_position,
        })

    def test_playback_data_is_visible_to_admins_and_selected_viewers(self):
        coordinator = SimpleNamespace(
            entry=SimpleNamespace(data={"connections": {"jellystat": {"allowed_viewers": ["family"]}}}),
            data={"services": {"jellystat": {"data": {"history": ["private title"]}}, "radarr": {"connected": True}}},
        )
        for user_id, is_admin, is_active, allowed in (("admin", True, True, True), ("family", False, True, True),
                                                      ("guest", False, True, False), ("family", False, False, False)):
            user = SimpleNamespace(id=user_id, is_admin=is_admin, is_active=is_active)
            state = COMMANDS.snapshot(coordinator, user)
            self.assertEqual("jellystat" in state["services"], allowed)
            self.assertIn("radarr", state["services"])
        self.assertIn("jellystat", coordinator.data["services"])

    async def test_posters_require_playback_access_and_an_item_in_the_current_snapshot(self):
        calls = []

        class Client:
            async def poster(self, item):
                calls.append(item)
                return "data:image/jpeg;base64,abc"

        item = "a" * 32
        unrelated = "b" * 32
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(data={"connections": {"jellystat": {"allowed_viewers": ["family"]}}})
        coordinator.clients = {"jellystat": Client()}
        coordinator.data = {"services": {"jellystat": {"data": {"sessions": []}}}}
        coordinator._cache = {"jellystat/sessions": (0, [{"poster_id": item}])}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        conn = SimpleNamespace(user=SimpleNamespace(id="guest", is_admin=False, is_active=True),
                               send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args))
        msg = {"id": 1, "kind": "playback_posters", "entry_id": "entry-1", "poster_ids": [item, unrelated, item]}
        await COMMANDS.ws_data(hass, conn, msg)
        self.assertEqual(errors[0][1], "unauthorized")
        self.assertEqual(calls, [])
        conn.user.id = "family"
        await COMMANDS.ws_data(hass, conn, msg)
        self.assertEqual(calls, [item])
        self.assertEqual(results, [(1, {item: "data:image/jpeg;base64,abc"})])

    async def test_manager_categories_share_the_library_and_match_configured_paths(self):
        radarr = Session(
            Response([
                {"title": "Nested", "path": "/media/movies/animation/Title", "rootFolderPath": "/media/movies",
                 "genres": ["Animation"]},
                {"title": "Similar prefix", "path": "/media/movies2/Another title"},
                {"title": "Other case", "path": "/media/Movies/Title"},
            ]),
            Response([{"path": "/media/movies"}, {"path": "/media/movies/animation/"}, {"path": "/media/movies-lt"}]),
            Response([]),
        )
        sonarr = Session(
            Response([{"title": "Series", "path": r"d:\Media\TV\Series", "genres": ["Comedy"]}]),
            Response([{"path": r"D:\media\tv"}, {"path": r"D:\media\anime"}]),
            Response([]),
        )
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {
            "radarr": JsonClient(radarr, {"url": "http://radarr.test"}, "radarr"),
            "sonarr": JsonClient(sonarr, {"url": "http://sonarr.test"}, "sonarr"),
        }
        coordinator._cache, coordinator._locks = {}, {}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], {}
        conn = SimpleNamespace(send_error=lambda *args: errors.append(args), send_result=results.__setitem__)
        msg = {"entry_id": "entry-1", "service": "radarr"}
        await COMMANDS.ws_data(hass, conn, {**msg, "id": 1, "kind": "library_details"})
        await COMMANDS.ws_data(hass, conn, {**msg, "id": 2, "kind": "library_options"})
        await COMMANDS.ws_data(hass, conn, {**msg, "id": 3, "kind": "library"})
        await COMMANDS.ws_data(hass, conn, {**msg, "id": 4, "kind": "library_details", "service": "sonarr"})
        self.assertEqual(errors, [])
        self.assertEqual({row["title"]: row["root_folder"] for row in results[1]["rows"]}, {
            "Nested": "/media/movies/animation/", "Similar prefix": "", "Other case": "",
        })
        self.assertEqual(results[2], {
            "root_folders": ["/media/movies", "/media/movies-lt", "/media/movies/animation/"], "genres": ["Animation"],
            "active_root_folders": ["/media/movies/animation/"],
        })
        self.assertEqual(results[1]["active_root_folders"], results[2]["active_root_folders"])
        self.assertEqual(results[3], [
            {key: value for key, value in row.items() if key != "root_folder"} for row in results[1]["rows"]
        ])
        self.assertEqual(results[4]["rows"][0]["root_folder"], r"D:\media\tv")
        self.assertEqual(results[4]["active_root_folders"], [r"D:\media\tv"])
        self.assertEqual([url.rsplit("/", 1)[-1] for _, url, _ in radarr.calls], ["movie", "rootfolder", "qualityprofile"])
        self.assertEqual([url.rsplit("/", 1)[-1] for _, url, _ in sonarr.calls], ["series", "rootfolder", "qualityprofile"])

    async def test_renamed_library_folders_do_not_create_empty_or_retired_categories(self):
        for service, name in (("radarr", "Movies"), ("sonarr", "TV")):
            with self.subTest(service=service):
                old = f"/media/{name}"
                new = old + " English"
                records = [
                    {"title": "Moved", "path": new + "/Moved", "rootFolderPath": old},
                    {"title": "Missing", "rootFolderPath": "/media/Filmai Lietuviski/", "monitored": False},
                    {"title": "Removed", "rootFolderPath": "/media/Lietuviski"},
                    {"title": "Offline", "path": new + "/Animation/Offline"},
                ]
                folders = [
                    {"path": old}, {"path": new}, {"path": new + "/", "accessible": True},
                    {"path": "/media/Filmai Lietuviski"}, {"path": new + "/Animation", "accessible": False},
                ]
                session = Session(Response(records), Response(folders), Response([]))
                coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
                coordinator.clients = {service: JsonClient(session, {"url": "http://manager.test"}, service)}
                coordinator._cache, coordinator._locks = {}, {}
                details = await coordinator.library_details(service)
                self.assertEqual(details["active_root_folders"], ["/media/Filmai Lietuviski", new + "/"])
                self.assertIn(old, details["root_folders"])
                self.assertNotIn("/media/Lietuviski", details["root_folders"])
                self.assertEqual({row["title"]: row["root_folder"] for row in details["rows"]}, {
                    "Moved": new + "/", "Missing": "/media/Filmai Lietuviski",
                    "Removed": "/media/Lietuviski", "Offline": new + "/Animation",
                })

    async def test_empty_configured_root_list_does_not_restore_retired_folders(self):
        session = Session(Response([{"title": "Sample", "rootFolderPath": "/media/old"}]), Response([]), Response([]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"radarr": JsonClient(session, {"url": "http://radarr.test"}, "radarr")}
        coordinator._cache, coordinator._locks = {}, {}
        result = await coordinator.library_details("radarr")
        self.assertEqual(result["active_root_folders"], [])
        self.assertEqual(result["rows"][0]["root_folder"], "/media/old")

    async def test_library_quality_profiles_use_the_assigned_id_and_service_and_refresh_after_edits(self):
        records = [
            {"id": 10, "title": "A", "qualityProfileId": 2, "hasFile": True,
             "movieFile": {"quality": {"quality": {"name": "WEBRip-1080p"}}}},
            {"id": 11, "title": "B", "qualityProfileId": 1},
            {"id": 12, "title": "C", "qualityProfileId": 99},
            {"id": 13, "title": "D", "qualityProfileId": True},
        ]
        profiles = [{"id": 1, "name": "Any"}, {"id": 2, "name": "  Any - Lietuviskai  ", "rules": "private"},
                    {"id": 3, "name": "Unassigned"}, None, {"id": 99, "name": " "}]
        radarr = Session(Response(records), Response([]), Response(profiles),
                         Response([{**records[0], "qualityProfileId": 1}]), Response([]), Response(profiles))
        sonarr = Session(Response(records[:1]), Response([]), Response([{"id": 2, "name": "Series HD"}]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {name: JsonClient(session, {"url": "http://manager.test"}, name)
                               for name, session in (("radarr", radarr), ("sonarr", sonarr))}
        coordinator._cache, coordinator._locks = {}, {}
        data = await coordinator.library_details("radarr")
        self.assertEqual([row.get("quality_profile") for row in data["rows"]], ["Any - Lietuviskai", "Any", None, None])
        self.assertNotIn("private", json.dumps(data))
        self.assertNotIn("Unassigned", json.dumps(data))
        self.assertEqual(await coordinator.library_details("radarr"), data)
        self.assertEqual(len(radarr.calls), 3)
        self.assertEqual((await coordinator.library_details("sonarr"))["rows"][0]["quality_profile"], "Series HD")
        coordinator.invalidate("radarr")
        self.assertEqual((await coordinator.library_details("radarr"))["rows"][0]["quality_profile"], "Any")

    async def test_unavailable_quality_profiles_do_not_block_browsing_or_guess_from_file_quality(self):
        for response in (Response(status=403), Response({"name": "Unknown"})):
            session = Session(Response([{"title": "Movie", "qualityProfileId": 1}]), Response([]), response)
            coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
            coordinator.clients = {"radarr": JsonClient(session, {"url": "http://radarr.test"}, "radarr")}
            coordinator._cache, coordinator._locks = {}, {}
            item, = (await coordinator.library_details("radarr"))["rows"]
            self.assertEqual(item["title"], "Movie")
            self.assertNotIn("quality_profile", item)

    async def test_manager_library_still_loads_if_root_folders_are_unavailable(self):
        session = Session(Response([{"title": "Sample", "rootFolderPath": "/media/movies"}]), Response(status=403), Response([]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"radarr": JsonClient(session, {"url": "http://radarr.test"}, "radarr")}
        coordinator._cache, coordinator._locks = {}, {}
        result = await coordinator.library_details("radarr")
        self.assertEqual(result["root_folders"], ["/media/movies"])
        self.assertEqual(result["active_root_folders"], ["/media/movies"])
        self.assertEqual(result["rows"][0]["root_folder"], "/media/movies")

    async def test_fast_playback_reads_share_the_session_cache_and_require_access(self):
        calls = []

        class Client:
            async def sessions(self):
                calls.append("sessions")
                await asyncio.sleep(0)
                return [{"title": "Live stream"}]

        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(data={"connections": {"jellystat": {"allowed_viewers": ["family"]}}})
        coordinator.clients = {"jellystat": Client()}
        coordinator._cache, coordinator._locks = {}, {}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        conn = SimpleNamespace(user=SimpleNamespace(id="guest", is_admin=False, is_active=True),
                               send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args))
        msg = {"id": 1, "kind": "playback_sessions", "entry_id": "entry-1"}
        await COMMANDS.ws_data(hass, conn, msg)
        self.assertEqual(errors[0][1], "unauthorized")
        self.assertEqual(calls, [])
        conn.user.id = "family"
        await asyncio.gather(COMMANDS.ws_data(hass, conn, msg), COMMANDS.ws_data(hass, conn, {**msg, "id": 2}))
        self.assertEqual(calls, ["sessions"])
        self.assertEqual(results, [(1, [{"title": "Live stream"}]), (2, [{"title": "Live stream"}])])

    async def test_discover_details_are_available_to_viewers_and_only_return_title_metadata(self):
        session = Session(
            Response({
                "runtime": 108, "overview": "Full synopsis", "voteAverage": 7.4, "imdbId": "tt34375721",
                "relatedVideos": [{"type": "Trailer", "site": "YouTube", "key": "Way9Dexny3w", "size": 1080}],
                "genres": [{"name": "Drama"}, {"name": "Thriller"}, {"name": "Drama"}],
                "credits": {
                    "cast": [None, {"name": "Actor", "character": "Role", "profilePath": "/portrait.jpg"},
                             {"name": "Actor", "character": "Duplicate"},
                             {"name": "Another actor", "profilePath": "//private.test/profile.jpg"}],
                    "crew": [{"job": "Director", "name": "Director Name"}, {"job": "Editor", "name": "Editor Name"}],
                },
                "releases": {"results": [
                    {"iso_3166_1": "US", "rating": "PG-13"},
                    {"iso_3166_1": "IE", "release_dates": [{"certification": "15A"}]},
                ]},
                "mediaInfo": {"requests": [{"requestedBy": {"jellyfinAuthToken": "private-token"}}]},
            }),
            Response({
                "episodeRunTime": [48, 42, 48, 0, None], "numberOfSeasons": 2, "numberOfEpisodes": 16,
                "relatedVideos": [{"type": "trailer", "site": "youtube", "key": "XZ8daibM3AE"}],
                "createdBy": [{"name": "Creator"}], "genres": [{"name": "Comedy"}], "externalIds": {"imdbId": "tt0903747"},
                "contentRatings": {"results": [{"iso_3166_1": "US", "rating": "TV-14"}]},
            }),
        )
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"seerr": SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})}
        hass = SimpleNamespace(config=SimpleNamespace(country="IE"), data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        connection = SimpleNamespace(user=SimpleNamespace(id="viewer", is_admin=False, is_active=True),
                                     send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args))
        message = {"id": 1, "kind": "seerr_details", "entry_id": "entry-1", "media_type": "movie", "media_id": 42}
        await COMMANDS.ws_data(hass, connection, message)
        await COMMANDS.ws_data(hass, connection, {**message, "id": 2, "media_type": "tv", "media_id": 43})
        self.assertEqual(errors, [])
        movie, show = (detail for _, detail in results)
        self.assertEqual(movie["youtube_trailer_id"], "Way9Dexny3w")
        self.assertEqual(show["youtube_trailer_id"], "XZ8daibM3AE")
        self.assertEqual(movie["runtime_minutes"], 108)
        self.assertEqual(movie["genres"], ["Drama", "Thriller"])
        self.assertEqual(movie["directors"], ["Director Name"])
        self.assertEqual(movie["cast"], [
            {"name": "Actor", "character": "Role", "portrait": "https://image.tmdb.org/t/p/w185/portrait.jpg"},
            {"name": "Another actor", "character": "", "portrait": None},
        ])
        self.assertEqual(movie["certification"], "15A (IE)")
        self.assertEqual(movie["imdb_id"], "tt34375721")
        self.assertNotIn("private-token", json.dumps(movie))
        self.assertEqual((show["episode_minutes"], show["seasons"], show["episodes"]), ([42, 48], 2, 16))
        self.assertEqual(show["creators"], ["Creator"])
        self.assertEqual(show["certification"], "TV-14 (US)")
        self.assertEqual(show["imdb_id"], "tt0903747")
        self.assertEqual([url.split("/api/v1/", 1)[1] for _, url, _ in session.calls], ["movie/42", "tv/43"])

    async def test_discover_radarr_ratings_use_the_exact_movie_and_return_only_valid_scores(self):
        session = Session(
            Response({"tmdbId": 42, "imdbId": "tt34375721", "ratings": {
                "imdb": {"value": 7.8, "votes": 200}, "tmdb": {"value": 6.9},
                "rottenTomatoes": {"value": 0, "type": "critic"}, "metacritic": {"value": 79},
                "trakt": {"value": 8.3}, "secret": "private-token",
            }}),
            Response({"tmdbId": 99, "imdbId": "tt15239678", "ratings": {"imdb": {"value": 8.9}}}),
            Response({"tmdbId": 43, "ratings": {
                "imdb": {"value": True}, "tmdb": {"value": 0}, "trakt": {"value": 14},
                "rottenTomatoes": {"value": 64, "type": "user"}, "metacritic": {"value": -1},
            }}),
            Response({"tmdbId": 44, "ratings": {"rottenTomatoes": {"value": 75}}}),
            Response(status=404),
        )
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"radarr": JsonClient(session, {"url": "http://radarr.test", "api_key": "secret"}, "radarr")}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True),
            send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args),
        )
        message = {"id": 1, "kind": "radarr_ratings", "entry_id": "entry-1", "media_id": 42}
        for index, media_id in enumerate((42, 42, 43, 44, 45), start=1):
            await COMMANDS.ws_data(hass, connection, {**message, "id": index, "media_id": media_id})
        self.assertEqual(errors, [])
        self.assertEqual([result for _, result in results], [
            {"imdbScore": 7.8, "tmdbScore": 6.9, "criticsScore": 0, "metacriticScore": 79, "traktScore": 8.3, "imdbId": "tt34375721"},
            {}, {"audienceScore": 64}, {"rottenTomatoesScore": 75}, {},
        ])
        self.assertEqual([url for _, url, _ in session.calls], ["http://radarr.test/api/v3/movie/lookup/tmdb"] * 5)
        self.assertEqual([params["params"]["tmdbId"] for _, _, params in session.calls], [42, 42, 43, 44, 45])
        self.assertTrue(all(method == "GET" for method, _, _ in session.calls))

    async def test_seerr_requests_require_request_permission_before_contacting_seerr(self):
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(data={"allowed_requesters": ["requester"]})
        read = AsyncMock(return_value={"page": 3, "total_pages": 4, "results": []})
        coordinator.clients = {"seerr": SimpleNamespace(request_history=read)}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True),
            send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args),
        )
        msg = {"id": 1, "kind": "seerr_requests", "entry_id": "entry-1", "media_type": "tv", "page": 3,
               "request_status": "pending", "request_sort": "modified"}
        await COMMANDS.ws_data(hass, connection, msg)
        self.assertEqual(errors[0][1], "unauthorized")
        read.assert_not_awaited()
        connection.user.id = "requester"
        personal = AsyncMock(return_value={"page": 3, "total_pages": 3, "results": []})
        coordinator.request_tracker = SimpleNamespace(page=personal)
        await COMMANDS.ws_data(hass, connection, {**msg, "personal": False, "jellyfin_profile": "a" * 32})
        read.assert_not_awaited()
        personal.assert_awaited_once_with(coordinator, "requester", 3, "tv", "modified", can_check=False, profile=None)
        self.assertEqual(results, [(1, personal.return_value)])
        connection.user.is_admin = True
        await COMMANDS.ws_data(hass, connection, msg)
        read.assert_awaited_once_with(3, "tv", "pending", "modified")
        self.assertEqual(results[-1], (1, read.return_value))

    async def test_seerr_explore_reuses_cached_pages_and_reads_past_the_shelf(self):
        def film(media_id):
            return {"id": media_id, "title": f"Film {media_id}", "secret": "private"}

        session = Session(
            Response({"totalPages": 3, "results": [film(1), film(2)]}),
            Response({"totalPages": 3, "results": [film(2), film(3)]}),
            Response({"totalPages": 3, "results": [film(4), film(5)]}),
        )
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"seerr": SeerrClient(session, {"url": "http://seerr.test", "api_key": "secret"})}
        coordinator._cache, coordinator._locks = {}, {}
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        errors, results = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="viewer", is_admin=False, is_active=True),
            send_error=lambda *args: errors.append(args), send_result=lambda *args: results.append(args),
        )
        await coordinator.seerr_popular_page("movie", 1)
        message = {"id": 1, "kind": "seerr_explore", "entry_id": "entry-1", "media_type": "movie", "explore_limit": 4}
        await COMMANDS.ws_data(hass, connection, message)
        self.assertEqual(errors, [])
        self.assertEqual([row["id"] for row in results[0][1]], [1, 2, 3, 4])
        self.assertTrue(all(row["media_type"] == "movie" and "secret" not in row for row in results[0][1]))
        self.assertEqual([url for _, url, _ in session.calls], ["http://seerr.test/api/v1/discover/movies"] * 3)
        self.assertEqual([params["params"]["page"] for _, _, params in session.calls], [1, 2, 3])
        await COMMANDS.ws_data(hass, connection, {**message, "id": 2, "explore_limit": 7})
        self.assertEqual([row["id"] for row in results[1][1]], [1, 2, 3, 4, 5])
        self.assertEqual(len(session.calls), 3)

    async def test_jellystat_session_error_preserves_history_and_last_known_streams(self):
        class Client:
            async def sessions(self):
                raise MediaError("Live sessions unavailable.")

            async def history(self):
                return [{"title": "Watched title"}]

        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.data = {"services": {"jellystat": {"data": {"sessions": [{"title": "Last known title"}]}}}}
        coordinator._cache, coordinator._locks = {}, {}
        coordinator.clients = {"jellystat": Client()}
        result = await coordinator._read_service("jellystat")
        self.assertEqual(result["sessions"], [{"title": "Last known title"}])
        self.assertEqual(result["sessions_error"], "Live sessions unavailable.")
        self.assertEqual(result["history"], [{"title": "Watched title"}])

    async def test_library_edits_move_only_the_reviewed_title_and_keep_fresh_manager_fields(self):
        for service, endpoint, source, target, suffix in (
            ("radarr", "movie/7", "/data/movies", "/data/Lietuviski", "/Movie (2026) [tmdb-123]"),
            ("sonarr", "series/7", r"D:\TV", r"F:\Animation", r"\Series (2024)"),
        ):
            with self.subTest(service=service):
                roots = [{"id": 11, "path": source}, {"id": 25, "path": target}]
                profiles = [{"id": 2, "name": "HD"}, {"id": 8, "name": "Ultra HD"}]
                item = {"id": 7, "path": source + suffix, "rootFolderPath": source,
                        "qualityProfileId": 2, "tmdbId": 123, "monitored": True, "tags": [1]}
                fresh = {**item, "monitored": False, "tags": [2, 4], "seasons": [{"seasonNumber": 1, "monitored": False}]}
                session = Session(Response(roots), Response(profiles), Response(item),
                                  Response(roots), Response(profiles), Response(fresh), Response(status=202, raw=""))
                client = JsonClient(session, {"url": "http://manager.test", "api_key": "private-key"}, service)
                coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
                coordinator.entry = SimpleNamespace(data={})
                coordinator.clients = {service: client}
                coordinator._cache, coordinator._locks = {service + "/library": (0, ([], []))}, {}
                coordinator.async_request_refresh = AsyncMock()
                tasks, results, errors = [], {}, []
                hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}}, async_create_task=tasks.append)
                conn = SimpleNamespace(user=SimpleNamespace(is_admin=True, is_active=True, id="admin"),
                                       send_result=results.__setitem__, send_error=lambda *args: errors.append(args))
                base = {"entry_id": "entry-1", "service": service, "media_id": 7}
                await COMMANDS.ws_data(hass, conn, {**base, "id": 1, "kind": "edit_options"})
                self.assertEqual(errors, [])
                options = results[1]
                self.assertEqual(options["profiles"], profiles)
                self.assertEqual((options["root_id"], options["profile_id"]), (11, 2))
                self.assertEqual(options["folders"][1]["destination"], target + suffix)
                self.assertNotIn("private-key", json.dumps(options))
                self.assertNotIn("tags", options)
                await COMMANDS.ws_action(hass, conn, {**base, "id": 2, "action": "update_title", "move_files": True,
                                                     "profile_id": 8, "root_id": 25, "edit_revision": options["revision"]})
                await asyncio.gather(*tasks)
                self.assertEqual(errors, [])
                self.assertEqual(results[2], {"ok": True, "move_requested": True})
                self.assertEqual(coordinator.async_request_refresh.await_count, 1)
                self.assertNotIn(service + "/library", coordinator._cache)
                method, url, kwargs = session.calls[-1]
                self.assertEqual((method, url), ("PUT", "http://manager.test/api/v3/" + endpoint))
                self.assertEqual(kwargs["params"], {"moveFiles": "true"})
                self.assertEqual(kwargs["json"], {**fresh, "qualityProfileId": 8, "rootFolderPath": target,
                                                  "path": target + suffix})

    async def test_profile_only_and_path_only_edits_never_request_a_move(self):
        roots = [{"id": 1, "path": "/tv"}, {"id": 2, "path": "/tv/Drama"}, {"id": 3, "path": "/shows"}]
        profiles = [{"id": 2, "name": "HD"}, {"id": 3, "name": "Any"}]
        item = {"id": 9, "path": "/tv/Drama/Custom name", "rootFolderPath": "/tv", "qualityProfileId": 2}
        for root, profile in ((2, 3), (3, 2)):
            session = Session(Response(roots), Response(profiles), Response(item),
                              Response(roots), Response(profiles), Response(item), Response({"id": 9}))
            client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
            options = await edit_options(client, 9)
            self.assertEqual(options["root_id"], 2)
            result = await update_title(client, 9, revision=options["revision"], root_id=root,
                                        profile_id=profile, move_files=False)
            self.assertFalse(result["move_requested"])
            kwargs = session.calls[-1][2]
            self.assertEqual(kwargs["params"], {"moveFiles": "false"})
            expected = {**item, "qualityProfileId": 3} if root == 2 else {
                **item, "path": "/shows/Custom name", "rootFolderPath": "/shows",
            }
            self.assertEqual(kwargs["json"], expected)

    async def test_title_edits_reject_stale_settings_invalid_choices_and_unconfirmed_moves(self):
        roots = [{"id": 1, "path": "/tv"}, {"id": 2, "path": "/new"}, {"id": 3, "path": "/tv/Show/child"}]
        profiles = [{"id": 3, "name": "Any"}]
        item = {"id": 9, "path": "/tv/Show", "qualityProfileId": 3, "tvdbId": 15}
        for current, folders, root, profile, move in (
            ({**item, "id": 10}, roots, 2, 3, True),
            ({**item, "tvdbId": 22}, roots, 2, 3, True),
            ({**item, "path": "/tv/Renamed"}, roots, 2, 3, True),
            ({**item, "path": "/tv/../Show"}, roots, 2, 3, True),
            ({**item, "pendingPath": "/new/Show"}, roots, 2, 3, True),
            (item, [{"id": 1, "path": "/tv"}, {"id": 2, "path": "/other"}], 2, 3, True),
            (item, roots, 2, 999, False), (item, roots, 999, 3, False),
            (item, roots, 3, 3, True), (item, roots, 1, 3, True), (item, roots, 1, 3, False),
            (item, roots, 2, 3, None),
        ):
            with self.subTest(current=current, folders=folders, root=root, profile=profile, move=move):
                session = Session(Response(roots), Response(profiles), Response(item),
                                  Response(folders), Response(profiles), Response(current))
                client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
                options = await edit_options(client, 9)
                self.assertEqual([f["id"] for f in options["folders"]], [1, 2])
                with self.assertRaises(MediaError):
                    await update_title(client, 9, revision=options["revision"], root_id=root, profile_id=profile, move_files=move)
                self.assertTrue(all(call[0] == "GET" for call in session.calls))

    async def test_library_editor_requires_admin_even_for_allowed_requesters(self):
        errors = []
        coordinator = SimpleNamespace(entry=SimpleNamespace(data={"allowed_requesters": ["family"]}))
        coordinator.client = lambda name: self.fail("An unauthorized read reached the manager")
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        conn = SimpleNamespace(user=SimpleNamespace(id="family", is_active=True, is_admin=False),
                               send_error=lambda *args: errors.append(args))
        msg = {"id": 1, "entry_id": "entry-1", "service": "sonarr", "media_id": 1}
        await COMMANDS.ws_data(hass, conn, {**msg, "kind": "edit_options"})
        await COMMANDS.ws_action(hass, conn, {**msg, "action": "update_title"})
        self.assertEqual([error[1] for error in errors], ["unauthorized", "unauthorized"])

    async def test_sonarr_pending_move_rechecks_library_and_reports_the_confirmed_folder(self):
        item = {"id": 1, "path": "/shows/Series", "pendingPath": "/tv/Series", "title": "Series"}
        session = Session(Response([item]), Response([{"path": "/shows"}, {"path": "/tv"}]), Response([]),
                          Response([{**item, "pendingPath": None, "path": "/tv/Series"}]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"sonarr": JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")}
        coordinator._cache, coordinator._locks = {}, {}
        data = await coordinator.library_details("sonarr")
        self.assertTrue(data["rows"][0]["moving"])
        self.assertEqual(data["rows"][0]["root_folder"], "/shows")
        stamp, cached = coordinator._cache["sonarr/library"]
        coordinator._cache["sonarr/library"] = (stamp - 16, cached)
        updated = await coordinator.library_details("sonarr")
        self.assertNotIn("moving", updated["rows"][0])
        self.assertEqual(updated["rows"][0]["root_folder"], "/tv")

    async def test_server_rejects_viewer_writes_before_calling_any_upstream_service(self):
        messages = []
        coordinator = SimpleNamespace(entry=SimpleNamespace(data={"allowed_requesters": []}))
        coordinator.client = lambda name: self.fail("An unauthorized write reached a media client")
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}})
        connection = SimpleNamespace(user=SimpleNamespace(id="viewer", is_active=True, is_admin=False),
                                     send_error=lambda *args: messages.append(args))
        actions = ("torrent", "delete_torrent", "grab", "feed_grab", "refresh", "request", "delete_movie_file", "play_on_tv")
        for action in actions:
            await COMMANDS.ws_action(hass, connection, {"id": 1, "action": action, "entry_id": "entry-1"})
        self.assertEqual(len(messages), len(actions))
        self.assertTrue(all(message[1] == "unauthorized" for message in messages))

    async def test_websocket_only_confirms_the_admins_warned_season_after_review(self):
        release = {"guid": "private", "indexerId": 7, "fullSeason": True, "episodeRequested": False,
                   "rejected": True, "rejections": ["Unknown Series"], "seasonNumbers": [1]}
        session = Session(Response([release]), Response([]), Response({}))
        client = JsonClient(session, {"url": "http://sonarr.test"}, "sonarr")
        coordinator = SimpleNamespace(entry=SimpleNamespace(data={}), client={"sonarr": client}.__getitem__,
                                      selections=ReleaseSelections(), invalidate=Mock(), async_request_refresh=AsyncMock())
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}}, async_create_task=asyncio.create_task)
        responses, errors = [], []
        connection = SimpleNamespace(user=SimpleNamespace(id="admin", is_active=True, is_admin=True),
                                     send_result=lambda _, value: responses.append(value),
                                     send_error=lambda *args: errors.append(args))
        base = {"id": 1, "entry_id": "entry-1", "service": "sonarr"}
        await COMMANDS.ws_data(hass, connection, {**base, "kind": "releases", "series_id": 42, "season_number": 1})
        [selected] = responses.pop()
        self.assertEqual(selected["rejections"], ["Unknown Series"])
        grab = {**base, "action": "grab", "token": selected["token"]}
        await COMMANDS.ws_action(hass, connection, grab)
        self.assertIn("Download anyway", errors.pop()[2])
        connection.user.is_admin = False
        await COMMANDS.ws_action(hass, connection, {**grab, "confirm_warning": True})
        self.assertEqual(errors.pop()[1], "unauthorized")
        connection.user.is_admin = True
        await COMMANDS.ws_action(hass, connection, {**grab, "confirm_warning": True})
        self.assertEqual(errors, [])
        self.assertEqual(responses, [{"ok": True}])
        self.assertEqual([call[0] for call in session.calls], ["GET", "GET", "POST"])
        self.assertEqual(session.calls[-1][2]["json"], {"seriesId": 42, "guid": "private", "indexerId": 7})
        coordinator.invalidate.assert_called_once_with("sonarr")

    async def test_torrent_actions_post_exact_hashes_and_keep_files_by_default(self):
        session = Session(Response(raw="Ok.", cookies="SID=test-session"), Response(raw="v5.1.0"),
                          Response(raw=""), Response(raw=""), Response(raw=""), Response(raw=""), Response(raw=""))
        client = QbitClient(session, {"url": "http://media.test/qbit"})
        coordinator = SimpleNamespace(
            entry=SimpleNamespace(data={}), client={"qbittorrent": client}.__getitem__,
            async_request_refresh=AsyncMock(),
        )
        refreshes = []
        hass = SimpleNamespace(data={"akurr": {"entry-1": coordinator}}, async_create_task=refreshes.append)
        results, errors = [], []
        connection = SimpleNamespace(
            user=SimpleNamespace(id="admin", is_active=True, is_admin=True),
            send_result=lambda *args: results.append(args), send_error=lambda *args: errors.append(args),
        )
        message = {"id": 1, "entry_id": "entry-1", "action": "delete_torrent"}
        first, second = "a" * 40, "B" * 64
        await COMMANDS.ws_action(hass, connection, {**message, "torrent_hash": first})
        await COMMANDS.ws_action(hass, connection, {**message, "id": 2, "torrent_hash": second, "delete_files": True})
        await COMMANDS.ws_action(hass, connection, {**message, "id": 3, "torrent_hashes": [first, second, first]})
        control = {**message, "action": "torrent", "torrent_hashes": [first, second]}
        await COMMANDS.ws_action(hass, connection, {**control, "id": 4, "torrent_action": "pause"})
        await COMMANDS.ws_action(hass, connection, {**control, "id": 5, "torrent_action": "resume"})
        await asyncio.gather(*refreshes)
        self.assertEqual(results, [(index, {"ok": True}) for index in range(1, 6)])
        self.assertEqual(errors, [])
        self.assertEqual(coordinator.async_request_refresh.await_count, 5)
        self.assertEqual([call[:2] for call in session.calls[2:]],
                         [("POST", f"http://media.test/qbit/api/v2/torrents/{name}")
                          for name in ("delete", "delete", "delete", "stop", "start")])
        self.assertEqual([call[2]["data"] for call in session.calls[2:]], [
            {"hashes": first, "deleteFiles": "false"},
            {"hashes": second, "deleteFiles": "true"},
            {"hashes": f"{first}|{second}", "deleteFiles": "false"},
            {"hashes": f"{first}|{second}"},
            {"hashes": f"{first}|{second}"},
        ])
        for invalid_hash in ("all", "a" * 40 + "|" + "b" * 40, "a" * 40 + "\n"):
            await COMMANDS.ws_action(hass, connection, {**message, "torrent_hash": invalid_hash, "delete_files": True})
        for invalid_batch in ([], [first, "all"], [f"{first}|{second}"]):
            await COMMANDS.ws_action(hass, connection, {**message, "torrent_hashes": invalid_batch, "delete_files": True})
        await COMMANDS.ws_action(hass, connection, {**control, "torrent_hashes": ["all"], "torrent_action": "pause"})
        self.assertEqual([error[1] for error in errors], ["media_error"] * 7)
        self.assertEqual(len(session.calls), 7)

    async def test_native_tv_playback_wakes_the_lg_and_waits_for_its_app_sources(self):
        movie_id = "d" * 32
        entity_id = "media_player.lg_tv"
        automation_id = "automation.wake_lg_tv"
        context = object()
        tv = SimpleNamespace(name="Living room TV", state="off", attributes={})
        events = []

        async def service(domain, action, data, **kwargs):
            events.append(action)
            if action in ("turn_on", "trigger"):
                loop = asyncio.get_running_loop()
                loop.call_soon(setattr, tv, "state", "on")
                loop.call_later(0.01, tv.attributes.update, {"source": "HDMI 1", "source_list": ["Jellyfin"]})
            else:
                self.assertEqual(tv.state, "on")
                self.assertIn("Jellyfin", tv.attributes["source_list"])

        async def players(device_id):
            events.append("find_player")
            return [{"session_id": "tv-session", "name": "Living room TV"}]

        async def play(session_id, item_id):
            events.append("play")
            self.assertEqual((session_id, item_id), ("tv-session", movie_id))

        call = AsyncMock(side_effect=service)
        hass = SimpleNamespace(
            states={entity_id: tv, automation_id: SimpleNamespace(state="on")},
            entity_registry=SimpleNamespace(async_get={entity_id: SimpleNamespace(platform="webostv")}.get),
            services=SimpleNamespace(async_call=call),
        )
        client = SimpleNamespace(library_movie=AsyncMock(return_value={"id": movie_id}), players=players, play=play)
        playback = {"item_id": movie_id, "device_id": "lg-device", "tv_entity": entity_id, "app_source": "Jellyfin"}
        for wake_automation in (None, automation_id):
            with self.subTest(wake_automation=wake_automation):
                tv.state = "off"
                tv.attributes.clear()
                events.clear()
                call.reset_mock()
                result = await COMMANDS.tv_playback.play_media(
                    hass, client, context, **playback, wake_automation=wake_automation,
                )
                self.assertEqual(result, {"device": "Living room TV", "item_id": movie_id})
                domain, action, data = call.await_args_list[0].args
                if wake_automation:
                    self.assertEqual((domain, action), ("automation", "trigger"))
                    self.assertEqual(data, {"entity_id": automation_id, "skip_condition": False})
                else:
                    self.assertEqual((domain, action), ("media_player", "turn_on"))
                    self.assertEqual(data, {"entity_id": entity_id})
                self.assertEqual(call.await_args_list[0].kwargs["context"], context)
                self.assertEqual(events, [action, "select_source", "find_player", "play"])
                self.assertEqual(call.await_args_list[1].args, (
                    "media_player", "select_source", {"entity_id": entity_id, "source": "Jellyfin"},
                ))

        tv.state = "off"
        call.reset_mock()
        with self.assertRaisesRegex(MediaError, "Automatic wake is off"):
            await COMMANDS.tv_playback.play_media(
                hass, client, context, **playback, wake_tv=False, wake_automation=automation_id,
            )
        call.assert_not_awaited()

    async def test_wake_automation_runs_when_the_jellyfin_player_needs_to_connect(self):
        movie_id = "d" * 32
        automation_id = "automation.wake_tv"
        player = {"session_id": "tv-session", "name": "Living room TV"}
        call = AsyncMock()
        hass = SimpleNamespace(
            states={automation_id: SimpleNamespace(state="on")},
            services=SimpleNamespace(async_call=call),
        )
        client = SimpleNamespace(
            library_movie=AsyncMock(return_value={"id": movie_id}),
            players=AsyncMock(side_effect=[[], [player], [player]]),
            play=AsyncMock(),
        )
        playback = {"item_id": movie_id, "device_id": "jellyfin-tv", "wake_automation": automation_id}
        result = await COMMANDS.tv_playback.play_media(hass, client, None, **playback)
        self.assertEqual(result, {"device": "Living room TV", "item_id": movie_id})
        call.assert_awaited_once_with(
            "automation", "trigger", {"entity_id": automation_id, "skip_condition": False},
            blocking=False, context=None,
        )
        client.play.assert_awaited_once_with("tv-session", movie_id)
        call.reset_mock()
        await COMMANDS.tv_playback.play_media(hass, client, None, **playback)
        call.assert_not_awaited()

        client.players.side_effect = None
        client.players.return_value = []
        hass.states[automation_id].state = "off"
        with self.assertRaisesRegex(MediaError, "Enable the selected wake automation"):
            await COMMANDS.tv_playback.play_media(hass, client, None, **playback)
        call.assert_not_awaited()

    async def test_native_tv_playback_launches_the_app_and_resolves_the_selected_movie_and_device(self):
        wrong_movie = {"Id": "a" * 32, "Type": "Movie", "Name": "Same title", "ProviderIds": {"Tmdb": "111"}}
        movie = {
            "Id": "b" * 32, "Type": "Movie", "Name": "Translated title", "ProviderIds": {"Tmdb": "222"},
            "Path": r"C:\Movies\Translated title.mkv",
        }
        version = {**movie, "Id": "c" * 32, "Path": "/data/movies/Second version.mkv"}
        player = {"Id": "current-tv-session", "DeviceId": "lg-device", "DeviceName": "Living room TV",
                  "Client": "Jellyfin for WebOS", "SupportsMediaControl": True, "IsActive": True}
        session = Session(
            Response({"Items": [wrong_movie, movie, version]}),
            Response({"Items": [version]}),
            Response([]),
            Response([{**player, "DeviceId": "other-device"}, player]),
            Response(status=204, raw=""),
        )
        client = JellyfinClient(session, {"url": "https://media.test/jellyfin", "api_key": "test-key"})
        coordinator = SimpleNamespace(entry=SimpleNamespace(data={}), client=lambda name: client)
        tv = SimpleNamespace(name="Living room TV", state="on", attributes={"source": "HDMI 1", "source_list": ["Jellyfin"]})
        open_app = AsyncMock()
        hass = SimpleNamespace(
            data={"akurr": {"entry-1": coordinator}},
            states={"media_player.lg_tv": tv},
            entity_registry=SimpleNamespace(async_get={"media_player.lg_tv": SimpleNamespace(platform="webostv")}.get),
            services=SimpleNamespace(async_call=open_app),
        )
        context = object()
        results = []
        conn = SimpleNamespace(
            user=SimpleNamespace(id="admin", is_admin=True, is_active=True),
            context=lambda msg: context, send_result=lambda *args: results.append(args),
            send_error=lambda *args: self.fail(args),
        )
        msg = {"id": 1, "entry_id": "entry-1", "action": "play_on_tv", "tmdb_id": 222, "device_id": "lg-device",
               "tv_entity": "media_player.lg_tv", "app_source": "Jellyfin"}
        await COMMANDS.ws_action(hass, conn, msg)
        open_app.assert_not_called()
        self.assertEqual(results[0][1]["movies"], [
            {"id": movie["Id"], "name": movie["Name"], "filename": "Translated title.mkv"},
            {"id": version["Id"], "name": version["Name"], "filename": "Second version.mkv"},
        ])
        await COMMANDS.ws_action(hass, conn, {**msg, "id": 2, "jellyfin_item": version["Id"]})
        open_app.assert_awaited_once_with(
            "media_player", "select_source",
            {"entity_id": "media_player.lg_tv", "source": "Jellyfin"}, blocking=True, context=context,
        )
        self.assertEqual(results[1], (2, {"device": "Living room TV · Jellyfin for WebOS", "item_id": version["Id"]}))
        for call in session.calls[2:4]:
            self.assertEqual(call[2]["params"], {"deviceId": "lg-device"})
        method, url, kwargs = session.calls[4]
        self.assertEqual((method, url), ("POST", "https://media.test/jellyfin/Sessions/current-tv-session/Playing"))
        self.assertEqual(kwargs["params"], {"playCommand": "PlayNow", "itemIds": version["Id"]})
        self.assertIn('Token="test-key"', kwargs["headers"]["Authorization"])
        self.assertFalse(kwargs["allow_redirects"])

    async def test_allowed_household_user_can_request_but_cannot_manage(self):
        entry = SimpleNamespace(data={"allowed_requesters": ["household"]})
        coordinator = SimpleNamespace(entry=entry)
        user = SimpleNamespace(id="household", is_active=True, is_admin=False)
        self.assertEqual(COMMANDS.permissions(coordinator, user), {"request": True, "manage": False})
        user.is_active = False
        self.assertEqual(COMMANDS.permissions(coordinator, user), {"request": False, "manage": False})
        user.is_active, user.is_admin = True, True
        self.assertEqual(COMMANDS.permissions(coordinator, user), {"request": True, "manage": True})

    async def test_offline_service_retains_stale_data_without_hiding_other_services(self):
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
        coordinator.clients = {"radarr": None, "seerr": None}
        coordinator.data = {"services": {"seerr": {"connected": True, "data": {"movies": [1]}}}}
        async def read(name):
            if name == "seerr":
                raise MediaError("Seerr is offline")
            return {"queue": {"total": 2}}
        coordinator._read_service = read
        state = await coordinator._async_update_data()
        self.assertTrue(state["services"]["radarr"]["connected"])
        self.assertFalse(state["services"]["seerr"]["connected"])
        self.assertEqual(state["services"]["seerr"]["data"], {"movies": [1]})

    async def test_torrent_covers_use_exact_hashes_for_movies_season_packs_and_old_seeders(self):
        film, pack, seeding, unrelated = "aB" * 20, "cD" * 32, "e" * 40, "f" * 40
        poster = "https://images.test/movie.jpg"
        movie = {"title": "Matched movie", "year": 2026, "id": 5, "remotePoster": poster,
                 "path": "/private/path", "overview": "Private metadata"}
        series = {"title": "A show", "id": 8, "images": [
            {"coverType": "poster", "remoteUrl": "https://images.test/series.jpg"}]}
        imported = {"eventType": "downloadFolderImported", "movie": movie, "downloadId": seeding.upper()}
        radarr = Session(
            Response({"records": [{"movie": movie, "downloadId": film.upper()}]}),
            Response({"records": [{"id": i} for i in range(20)] + [imported]}),
            Response({"records": []}), Response({"records": []}),
        )
        sonarr = Session(
            Response({"records": [{"series": series, "downloadId": pack.lower(),
                                   "episode": {"seasonNumber": 1, "episodeNumber": n}} for n in (1, 2)]}),
            Response({"records": []}), Response({"records": []}), Response({"records": []}),
        )
        rows = [{"hash": key, "state": state, "progress": progress, "name": "Matched movie"}
                for key, state, progress in [(film, "downloading", .45), (pack, "pausedDL", .2),
                                             (seeding, "stalledUP", 1), (unrelated, "uploading", 1)]]
        qb = SimpleNamespace(snapshot=AsyncMock(side_effect=[
            {"torrents": [dict(row) for row in rows]}, {"torrents": [dict(row) for row in reversed(rows)]},
        ]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
        coordinator.clients = {"qbittorrent": qb,
                               "radarr": JsonClient(radarr, {"url": "http://radarr.test"}, "radarr"),
                               "sonarr": JsonClient(sonarr, {"url": "http://sonarr.test"}, "sonarr")}
        coordinator.data = None
        coordinator._cache, coordinator._locks = {}, {}
        for poll in range(2):
            coordinator.data = await coordinator._async_update_data()
            services = coordinator.data["services"]
            self.assertTrue(all(result["connected"] for result in services.values()))
            torrents = {row["hash"]: row for row in services["qbittorrent"]["data"]["torrents"]}
            self.assertEqual(torrents[film]["media"], {"title": "Matched movie", "year": 2026,
                                                        "poster": poster, "service": "radarr"})
            self.assertEqual(torrents[seeding]["media"], torrents[film]["media"])
            self.assertEqual(torrents[pack]["media"]["poster"], "https://images.test/series.jpg")
            self.assertEqual(torrents[pack]["media"]["service"], "sonarr")
            self.assertNotIn("media", torrents[unrelated])
            self.assertNotIn(film.lower(), json.dumps(services["radarr"]).lower())
            self.assertNotIn(pack.lower(), json.dumps(services["sonarr"]).lower())
            if poll == 0:
                self.assertEqual(len(services["radarr"]["data"]["history"]["rows"]), 20)
                for service in ("radarr", "sonarr"):
                    key = f"{service}/history"
                    coordinator._cache[key] = (time.monotonic() - 60, coordinator._cache[key][1])
        for client in (radarr, sonarr):
            self.assertEqual(len(client.calls), 4)
            self.assertEqual([call[2]["params"]["pageSize"] for call in client.calls[1::2]], [100, 20])
        self.assertEqual(qb.snapshot.await_count, 2)

    async def test_torrent_covers_skip_ambiguous_matches_invalid_ids_and_unsafe_images(self):
        from akurr_test.manager import attach_torrent_media

        mixed, both, unsafe = "1" * 40, "2" * 40, "3" * 40
        movie = {"title": "One", "remotePoster": "https://images.test/one.jpg"}
        rows = [{"movie": movie, "downloadId": key} for key in ("invalid", mixed, both)]
        rows.append({"movie": {**movie, "title": "Two"}, "downloadId": mixed})
        rows.append({"movie": {**movie, "remotePoster": "https://images.test/one.jpg?token=secret"},
                     "downloadId": unsafe})
        matches = {}
        client = JsonClient(Session(Response({"records": rows}), Response({"records": []})),
                            {"url": "http://radarr.test"}, "radarr")
        await activity(client, torrent_media=matches)
        torrents = [{"hash": key} for key in ("invalid", mixed, both, unsafe)]
        attach_torrent_media(torrents, {"radarr": matches, "sonarr": {both: {"service": "sonarr"}}}, [])
        for row in torrents[:3]:
            self.assertNotIn("media", row)
        self.assertIsNone(torrents[-1]["media"]["poster"])
        self.assertNotIn("secret", json.dumps(torrents))

    async def test_new_radarr_download_appears_before_queue_scan_then_uses_live_torrent_progress(self):
        key = "aB" * 20
        movie = {"id": 42, "tmdbId": 321, "title": "New movie"}
        grabbed = {"id": 7, "eventType": "grabbed", "movie": movie, "downloadId": key.upper()}
        queued = {"id": 30, "movie": movie, "movieId": 42, "downloadId": key.upper(), "title": "New movie",
                  "status": "downloading", "trackedDownloadState": "downloading", "size": 100, "sizeleft": 95}
        transfer = {"hash": key.lower(), "state": "downloading", "name": "Different filename", "eta": 25, "num_seeds": 5}
        qb = SimpleNamespace(snapshot=AsyncMock(side_effect=[
            {"torrents": []}, {"torrents": [{**transfer, "progress": 0.45}]},
            {"torrents": [{**transfer, "progress": 0.65, "num_seeds": 0}]}, {"torrents": [{**transfer, "progress": 0.79}]},
            MediaError("Offline"), {"torrents": [{**transfer, "progress": 0.88}]},
        ]))
        queue, history, requests = [], [], []

        async def request(method, path, *, params=None):
            self.assertEqual(method, "GET")
            requests.append(path)
            if path == "queue":
                self.assertEqual((params["sortKey"], params["sortDirection"]), ("added", "descending"))
                return {"totalRecords": len(queue), "records": list(queue)}
            if path == "history":
                return {"totalRecords": len(history), "records": list(history)}
            if path == "movie":
                return [movie]
            self.fail(path)

        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
        coordinator.clients = {"radarr": SimpleNamespace(service="radarr", request=request), "qbittorrent": qb,
                               "seerr": SimpleNamespace(popular_page=AsyncMock(return_value={"results": []}))}
        coordinator.data = None
        coordinator._cache, coordinator._locks = {}, {}

        async def poll():
            coordinator.data = await coordinator._async_update_data()
            radarr = coordinator.data["services"]["radarr"]
            self.assertTrue(radarr["connected"])
            self.assertNotIn(key.lower(), json.dumps(radarr).lower())
            return radarr["data"]["queue"]

        self.assertEqual((await poll())["total"], 0)
        history.append(grabbed)
        early = await poll()
        self.assertEqual(early["total"], 1)
        self.assertEqual(early["movie_progress"], {"321": 45})
        row, = early["rows"]
        self.assertEqual((row["id"], row["title"], row["state"], row["eta"]),
                         (None, movie["title"], "waitingForRadarr", "0:00:25"))
        self.assertFalse(row["can_import"])
        self.assertEqual(row["connected_seeders"], 5)
        self.assertEqual(coordinator.data["services"]["radarr"]["data"]["history"]["rows"][0]["id"], 7)
        queue.append(queued)
        for expected in (65, 79):
            confirmed = await poll()
            self.assertEqual(confirmed["total"], 1)
            row, = confirmed["rows"]
            self.assertEqual((row["id"], row["state"], row["percent"]), (30, "downloading", expected))
            self.assertEqual(row["connected_seeders"], 0 if expected == 65 else 5)
            self.assertEqual(confirmed["movie_progress"], {"321": expected})

        fallback = await poll()
        self.assertFalse(coordinator.data["services"]["qbittorrent"]["connected"])
        self.assertEqual(fallback["rows"][0]["percent"], 5)
        self.assertNotIn("connected_seeders", fallback["rows"][0])
        queue[0] = {**queued, "status": "completed", "trackedDownloadState": "importPending", "sizeleft": 0}
        waiting = await poll()
        self.assertEqual(waiting["movie_progress"], {"321": 100})
        self.assertTrue(waiting["rows"][0]["can_import"])
        self.assertNotIn("connected_seeders", waiting["rows"][0])
        self.assertEqual(waiting["rows"][0]["state"], "importPending")
        self.assertEqual(qb.snapshot.await_count, 6)
        self.assertEqual(requests.count("queue"), 6)
        self.assertEqual(requests.count("history"), 2)
        self.assertEqual(requests.count("movie"), 1)

    async def test_live_queue_ignores_titles_stale_grabs_completed_downloads_and_partial_pages(self):
        key = "f" * 40
        grab = {"id": 8, "movieId": 2, "eventType": "grabbed", "sourceTitle": "Same title", "downloadId": key}
        torrent = {"name": "Same title", "state": "downloading", "progress": .65, "hash": key}
        cases = [
            ([grab], {**torrent, "hash": "e" * 40}, 0),
            ([{**grab, "downloadId": "invalid"}], {**torrent, "hash": "invalid"}, 0),
            ([{**grab, "eventType": "downloadFolderImported"}, grab], torrent, 0),
            ([{**grab, "eventType": "downloadFailed"}, grab], torrent, 0),
            ([grab], {**torrent, "state": "uploading", "progress": 1}, 0),
            ([grab], {**torrent, "state": "pausedDL"}, 0),
            ([grab], {**torrent, "progress": -1}, 0),
            ([grab], torrent, 30),
        ]
        for events, transfer, total in cases:
            with self.subTest(events=events, transfer=transfer, total=total):
                session = Session(Response({"records": [], "totalRecords": total}), Response({"records": events}))
                coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
                coordinator.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
                coordinator.clients = {"qbittorrent": SimpleNamespace(snapshot=AsyncMock(return_value={"torrents": [transfer]})),
                                       "radarr": JsonClient(session, {"url": "http://radarr.test"}, "radarr")}
                coordinator.data = None
                coordinator._cache, coordinator._locks = {}, {}
                service = (await coordinator._async_update_data())["services"]["radarr"]
                self.assertTrue(service["connected"])
                self.assertEqual(service["data"]["queue"], {"total": total, "rows": []})

    async def test_radarr_queue_without_hash_keeps_manager_progress_and_does_not_duplicate_movie(self):
        key = "a" * 40
        row = {"id": 80, "movieId": 2, "status": "downloading", "size": 200, "sizeleft": 180}
        grab = {"id": 30, "movieId": 2, "downloadId": key, "eventType": "grabbed"}
        session = Session(Response({"records": [row], "totalRecords": 1}), Response({"records": [grab]}))
        client = JsonClient(session, {"url": "http://radarr.test"}, "radarr")
        transfers = {key: {"group": "downloading", "progress": .65}}
        data = await activity(client, downloads=asyncio.sleep(0, result=transfers))
        self.assertEqual(data["queue"]["total"], 1)
        only, = data["queue"]["rows"]
        self.assertEqual((only["id"], only["percent"]), (80, 10))

    async def test_shared_torrent_updates_sonarr_episodes_without_creating_extra_rows(self):
        key = "ab" * 32
        queue = {"totalRecords": 2, "records": [
            {"id": i, "seriesId": 35, "episode": {"seasonNumber": 1, "episodeNumber": i},
             "downloadId": key.upper(), "status": "downloading", "size": 100, "sizeleft": 90} for i in (1, 2)
        ]}
        session = Session(Response(queue), Response({"records": []}), Response(queue))
        qb = SimpleNamespace(snapshot=AsyncMock(side_effect=[
            {"torrents": [{"hash": key, "state": "downloading", "progress": .5, "eta": 8640000}]},
            {"torrents": [{"hash": key, "state": "uploading", "progress": 1}]},
        ]))
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
        coordinator.clients = {"sonarr": JsonClient(session, {"url": "http://sonarr.test"}, "sonarr"), "qbittorrent": qb}
        coordinator.data = None
        coordinator._cache, coordinator._locks = {}, {}
        for percent in (50, 100):
            service = (await coordinator._async_update_data())["services"]["sonarr"]
            self.assertTrue(service["connected"])
            rows = service["data"]["queue"]["rows"]
            self.assertEqual([(r["episode"], r["percent"], r["eta"]) for r in rows],
                             [("S01E01", percent, None), ("S01E02", percent, None)])

    async def test_radarr_movie_progress_and_imported_status_are_matched_by_tmdb_id(self):
        class Radarr:
            service = "radarr"
            imported = False
            size_left = 150
            library_reads = 0

            async def request(self, method, path, *, params=None):
                queue_page = [{"movie": {"tmdbId": 1000 + i}} for i in range(20)]
                if path == "queue":
                    return {"totalRecords": 20 if self.imported else 21, "records": queue_page}
                if path == "queue/details":
                    return [*queue_page, {"movieId": 42, "movie": {"tmdbId": 321}, "size": 400, "sizeleft": self.size_left}]
                if path == "history":
                    return {"totalRecords": 0, "records": []}
                if path == "movie":
                    self.library_reads += 1
                    return [{"id": 42, "tmdbId": 321, "title": "Example", "hasFile": self.imported}]
                raise AssertionError(f"Unexpected Radarr request: {method} {path}")

        radarr = Radarr()
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator.clients = {"radarr": radarr, "seerr": None}
        coordinator._cache, coordinator._locks = {}, {}
        coordinator.data = None

        downloading = await coordinator._read_service("radarr")
        self.assertEqual(downloading["queue"]["movie_progress"]["321"], 62.5)
        self.assertNotIn("42", downloading["queue"]["movie_progress"])
        self.assertEqual(len(downloading["queue"]["rows"]), 20)
        self.assertEqual(downloading["downloaded_movie_ids"], [])
        coordinator.data = {"services": {"radarr": {"data": downloading}}}

        radarr.size_left = 0
        waiting_for_import = await coordinator._read_service("radarr")
        self.assertEqual(waiting_for_import["queue"]["movie_progress"]["321"], 100)
        self.assertEqual(waiting_for_import["downloaded_movie_ids"], [])
        self.assertEqual(radarr.library_reads, 1)
        coordinator.data = {"services": {"radarr": {"data": waiting_for_import}}}

        radarr.imported = True
        completed = await coordinator._read_service("radarr")
        self.assertNotIn("321", completed["queue"]["movie_progress"])
        self.assertEqual(completed["downloaded_movie_ids"], [321])
        self.assertEqual(radarr.library_reads, 2)

    async def test_shared_cache_coalesces_concurrent_card_reads(self):
        coordinator = object.__new__(COORDINATOR.AkurrCoordinator)
        coordinator._cache, coordinator._locks = {}, {}
        calls = []
        async def fetch():
            calls.append(1)
            await asyncio.sleep(0)
            return {"movies": [1]}
        a, b = await asyncio.gather(coordinator.cached("radarr/library", 120, fetch),
                                    coordinator.cached("radarr/library", 120, fetch))
        self.assertEqual(a, b)
        self.assertEqual(len(calls), 1)
        coordinator.invalidate("radarr")
        await coordinator.cached("radarr/library", 120, fetch)
        self.assertEqual(len(calls), 2)


if __name__ == "__main__":
    unittest.main()
