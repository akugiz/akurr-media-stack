"""Recovery of Android volume controls after transient service failures."""

import asyncio
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import test_backend
from akurr_test import phone_volume


class VolumeRecoveryTests(unittest.IsolatedAsyncioTestCase):
    loop_factory = test_backend.NoNetworkLoop

    def setUp(self):
        self.fixture = test_backend.PhonePlayerTests()
        self.fixture.setUp()
        self.calls = self.fixture.hass.services.async_call
        self.clock = self.enterContext(patch.object(phone_volume, "monotonic", return_value=0))

    async def poll(self, player, seconds):
        self.clock.return_value = seconds
        await player.coordinator.async_refresh()
        await asyncio.gather(*self.fixture.tasks)

    def button(self):
        action = self.calls.await_args.args[2]["data"]["actions"][1]["action"]
        return SimpleNamespace(data={"action": action}, context=SimpleNamespace(user_id="owner"))

    async def test_failed_step_replaces_buttons_without_repeating_the_command(self):
        player = await self.fixture.setup_volume_notification()
        old = self.button()
        self.calls.side_effect = phone_volume.HomeAssistantError("TV temporarily offline")
        await self.fixture.event_handler(old)
        self.calls.side_effect = None
        await self.poll(player, 5)
        new = self.button()
        self.assertNotEqual(old.data, new.data)
        await self.fixture.event_handler(old)
        await self.poll(player, 90)
        self.assertEqual([call.args[0] for call in self.calls.await_args_list], ["notify", "media_player", "notify"])
        await self.fixture.event_handler(new)
        self.assertEqual(self.calls.await_args_list[3].args[:2], ("media_player", "volume_up"))

    async def test_failed_notification_backs_off_until_sent_on_the_same_title(self):
        self.calls.side_effect = TimeoutError()
        with self.assertLogs(phone_volume.__name__, level="WARNING"):
            player = await self.fixture.setup_volume_notification()
            await self.poll(player, 4)
            self.assertEqual(self.calls.await_count, 1)
            await self.poll(player, 5)
            self.assertEqual(self.calls.await_count, 2)
        self.calls.side_effect = None
        await self.poll(player, 10)
        self.assertEqual(self.calls.await_count, 2)
        await self.poll(player, 15)
        await self.poll(player, 120)
        self.assertEqual(self.calls.await_count, 3)
        notices = [call.args[2]["data"] for call in self.calls.await_args_list]
        self.assertEqual(len({notice["tag"] for notice in notices}), 1)
        self.assertEqual(len({item["action"] for notice in notices for item in notice["actions"]}), 6)

    async def test_phone_reassignment_cancels_pending_retry(self):
        player = await self.fixture.setup_volume_notification()
        self.calls.side_effect = TimeoutError()
        await self.fixture.event_handler(self.button())
        self.calls.side_effect = None
        self.fixture.registration.data["user_id"] = "member"
        await self.poll(player, 5)
        await self.poll(player, 120)
        self.assertEqual(self.calls.await_count, 2)
        self.fixture.unsubscribe.assert_called_once()
