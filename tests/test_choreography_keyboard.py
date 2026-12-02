import unittest
from unittest.mock import patch

from scripts.choreography_keyboard import ApiError, run, transition_for_key


class TransitionKeyMapping(unittest.TestCase):
    def setUp(self):
        self.snapshot = {
            "outgoing_transitions": [
                {"id": "first", "label": "First"},
                {"id": "second", "label": "Second"},
                {"id": "tenth", "label": "Tenth"},
            ]
        }

    def test_numeric_keys_select_api_ordered_transitions(self):
        self.assertEqual(transition_for_key(self.snapshot, "1")["id"], "first")
        self.assertEqual(transition_for_key(self.snapshot, "3")["id"], "tenth")

    def test_key_without_transition_or_non_numeric_key_is_ignored(self):
        self.assertIsNone(transition_for_key(self.snapshot, "4"))
        self.assertIsNone(transition_for_key(self.snapshot, "q"))

    def test_non_interactive_input_does_not_start_a_run(self):
        with patch("scripts.choreography_keyboard.sys.stdin.isatty", return_value=False), \
                patch("scripts.choreography_keyboard.ApiClient.request") as request:
            with self.assertRaises(ApiError):
                run("aaaaaaaa", "http://localhost:7000")
        request.assert_not_called()


if __name__ == "__main__":
    unittest.main()
