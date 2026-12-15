"""Verify service isolation with malformed responses and a subsequent healthy poll."""

from datetime import UTC, datetime
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from test_backend import (
    COORDINATOR, JsonClient, MediaError, NoNetworkLoop, QbitClient, Response, SeerrClient, Session, activity,
)


def manager_client(service, *pages):
    session = Session(*(Response(page) for page in pages))
    return JsonClient(session, {"url": f"http://{service}.test"}, service)


def qbit_client(*responses):
    session = Session(Response(raw="Ok."), Response(raw="v5.1.0"), *(Response(data) for data in responses))
    return QbitClient(session, {"url": "http://qbittorrent.test"})


def coordinator(**clients):
    instance = object.__new__(COORDINATOR.AkurrCoordinator)
    instance.entry = SimpleNamespace(entry_id="entry-1", title="Test server")
    instance.clients = clients
    instance._cache, instance._locks = {}, {}
    instance.data = None
    return instance


class PollingTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = NoNetworkLoop

    async def test_invalid_queue_or_history_is_not_an_empty_page(self):
        empty = {"records": []}
        for invalid in (None, [], {}, {"records": None}, {"records": {}}, {"records": [None]},
                        {"records": [], "totalRecords": "2"}, {"records": [], "totalRecords": -1},
                        {"records": [{"episode": "bad"}]}, {"records": [{"movie": []}]},
                        {"records": [{"quality": {"quality": "bad"}}]}):
            for service, pages in (("radarr", [invalid, empty]), ("sonarr", [empty, invalid])):
                with self.subTest(service=service, invalid=invalid), self.assertRaises(MediaError):
                    await activity(manager_client(service, *pages))

    async def test_invalid_optional_queue_details_preserve_first_page_progress(self):
        page = {"totalRecords": 2, "records": [{"movie": {"tmdbId": 123}, "size": 20, "sizeleft": 15}]}
        for invalid in (None, [None], [{"movie": "bad"}]):
            with self.subTest(invalid=invalid):
                client = manager_client("radarr", page, invalid, {"records": []})
                result = await activity(client, with_movie_progress=True)
                self.assertEqual(result["queue"]["movie_progress"], {"123": 25})
                self.assertEqual(result["queue"]["total"], 2)

    async def test_invalid_torrent_rows_and_server_state_are_rejected(self):
        for info, torrents in (({}, [None]), ({}, [{"state": ["bad"]}]), ({"server_state": "bad"}, []),
                               ({"server_state": {"dl_info_speed": []}}, []), ({}, [{"progress": "bad"}])):
            with self.subTest(info=info, torrents=torrents), self.assertRaises(MediaError):
                await qbit_client(info, torrents).snapshot()

    async def test_unexpected_nested_data_is_isolated_at_service_boundary(self):
        broken = {"results": [{"id": 123, "mediaInfo": "unexpected"}]}
        instance = coordinator(
            seerr=SeerrClient(Session(Response(broken), Response({"results": []})), {"url": "http://seerr.test"}),
            qbittorrent=qbit_client({"server_state": {"dl_info_speed": 5}}, []),
        )
        services = (await instance._async_update_data())["services"]
        self.assertFalse(services["seerr"]["connected"])
        self.assertIsNone(services["seerr"]["data"])
        self.assertNotIn("last_success", services["seerr"])
        self.assertTrue(services["qbittorrent"]["connected"])
        self.assertEqual(services["qbittorrent"]["data"]["stats"]["dl_info_speed"], 5)

    async def test_last_success_changes_only_on_success_and_survives_repeated_failures(self):
        instance = coordinator(qbittorrent=qbit_client({}, [], {}, [None], {}, [None], {}, []))
        first = datetime(2026, 12, 15, 20, 1, tzinfo=UTC)
        recovered = datetime(2026, 12, 15, 20, 2, tzinfo=UTC)
        with patch.object(COORDINATOR, "datetime") as clock:
            clock.now.side_effect = [first, recovered]
            for connected, timestamp in ((True, first), (False, first), (False, first), (True, recovered)):
                instance.data = await instance._async_update_data()
                service = instance.data["services"]["qbittorrent"]
                self.assertEqual(service["connected"], connected)
                self.assertEqual(service["last_success"], timestamp.isoformat())
            clock.now.assert_called_with(UTC)

    async def test_malformed_history_and_torrents_do_not_cancel_other_services(self):
        empty = {"records": []}
        key = "a" * 40
        transfer = {"hash": key, "state": "downloading", "progress": .6}
        queue = {"records": [{"downloadId": key, "size": 100, "sizeleft": 80}]}
        instance = coordinator(
            qbittorrent=qbit_client({}, [None], {}, [transfer]),
            radarr=manager_client("radarr", queue, empty, queue),
            sonarr=manager_client("sonarr", empty, {"records": [None]}, empty, empty),
        )
        previous = {"qbittorrent": {"torrents": [{**transfer, "progress": .9, "group": "downloading"}]},
                    "sonarr": {"history": {"total": 7}}}
        instance.data = {"services": {name: {"data": data} for name, data in previous.items()}}
        instance.data = await instance._async_update_data()
        services = instance.data["services"]
        for name, data in previous.items():
            self.assertFalse(services[name]["connected"])
            self.assertEqual(services[name]["data"], data)
        self.assertTrue(services["radarr"]["connected"])
        self.assertEqual(services["radarr"]["data"]["queue"]["rows"][0]["percent"], 20)
        self.assertNotIn("sonarr/history", instance._cache)

        services = (await instance._async_update_data())["services"]
        self.assertTrue(all(service["connected"] for service in services.values()))
        self.assertEqual(services["radarr"]["data"]["queue"]["rows"][0]["percent"], 60)
        self.assertEqual(services["sonarr"]["data"]["history"]["rows"], [])
