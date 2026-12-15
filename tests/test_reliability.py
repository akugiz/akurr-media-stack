"""Exercise subscription lifetimes across entry replacement and request progress."""
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

from test_backend import COMMANDS, stage_for


def coordinator(title):
    listeners = set()

    def add_listener(listener):
        listeners.add(listener)
        return lambda: listeners.remove(listener)

    return SimpleNamespace(
        entry=SimpleNamespace(entry_id="living", data={"connections": {}}),
        data={"title": title, "services": {}}, listeners=listeners, async_add_listener=add_listener,
    )


class SubscriptionTests(unittest.TestCase):
    def setUp(self):
        self.current = coordinator("First")
        self.hass = SimpleNamespace(data={"akurr": {"living": self.current}})
        self.events = []
        self.conn = SimpleNamespace(
            user=SimpleNamespace(is_active=True, is_admin=True, id="admin"),
            send_result=Mock(), send_message=lambda msg: self.events.append(msg["event"]),
            subscriptions={},
        )
        COMMANDS.ws_subscribe(self.hass, self.conn, {"id": 1})
        self.assertEqual(self.events[-1]["title"], "First")

    def test_reload_twice_replaces_listener_and_stops_old_updates(self):
        for name in ("Second", "Third"):
            old = self.hass.data["akurr"].pop("living")
            old_callback, = old.listeners
            COMMANDS.rebind_subscriptions(self.hass, "living", None)
            self.assertFalse(old.listeners)
            self.assertTrue(self.events[-1]["reloading"])
            self.assertFalse(self.events[-1]["permissions"]["manage"])
            active = self.hass.data["akurr"]["living"] = coordinator(name)
            COMMANDS.rebind_subscriptions(self.hass, "living", active)
            self.assertEqual(self.events[-1]["title"], name)
            count = len(self.events)
            old_callback()
            self.assertEqual(len(self.events), count)
            listener, = active.listeners
            listener()
            self.assertEqual(len(self.events), count + 1)
        self.conn.subscriptions[1]()
        self.assertFalse(active.listeners)
        self.assertFalse(self.hass.data[COMMANDS._SUBSCRIPTIONS])

    def test_unsubscribe_while_unloaded_cannot_reconnect_later(self):
        COMMANDS.rebind_subscriptions(self.hass, "living", None)
        self.conn.subscriptions[1]()
        new = self.hass.data["akurr"]["living"] = coordinator("New")
        COMMANDS.rebind_subscriptions(self.hass, "living", new)
        self.assertFalse(new.listeners)
        self.assertEqual(len(self.events), 2)

    def test_other_entries_and_dashboards_remain_independent(self):
        COMMANDS.ws_subscribe(self.hass, self.conn, {"id": 2, "entry_id": "living"})
        COMMANDS.rebind_subscriptions(self.hass, "other", None)
        self.assertEqual(len(self.current.listeners), 2)
        self.conn.subscriptions[1]()
        self.assertEqual(len(self.current.listeners), 1)
        self.conn.subscriptions[2]()
        self.assertFalse(self.current.listeners)


class ProgressTests(unittest.TestCase):
    def test_zero_bytes_in_queue_do_not_imply_finished(self):
        row = {"request_status": 2, "media_type": "movie", "id": 8, "is_4k": False}
        for status in ("queued", "downloading", "completed"):
            media = {"downloadStatus": [{"status": status, "size": 0, "sizeLeft": 0}]}
            expected = "importing" if status == "completed" else "downloading"
            self.assertEqual(stage_for(row, media, {}), {"stage": expected})
