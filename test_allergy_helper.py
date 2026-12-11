
import unittest
from allergy_helper import AllergyHelper

class TestAllergyHelperAdd(unittest.TestCase):

    def setUp(self):
        # Creates a new AllergyHelper instance before each test
        # so every test starts with an empty allergy list.
        self.helper = AllergyHelper()

    def test_valid_allergy_string(self):
        # CWE-20: Checks that valid user input is accepted.
        # "Peanuts" is a valid allergy name, so add() should return True.
        self.assertTrue(self.helper.add("Peanuts"))

    def test_invalid_data_types(self):
        # CWE-20: Tests input validation by checking that
        # invalid data types are rejected.
        # Booleans, None, and integers should not be accepted
        # as allergy names.
        self.assertFalse(self.helper.add(True))
        self.assertFalse(self.helper.add(None))
        self.assertFalse(self.helper.add(123))

    def test_boundary_min_characters(self):
        # CWE-20: Tests boundary conditions for input validation.
        # A one-character string is too short and should be rejected.
        self.assertFalse(self.helper.add("A"))

        # A two-character string meets the minimum length requirement.
        self.assertTrue(self.helper.add("Pe"))

    def test_edge_empty_and_whitespace(self):
        # CWE-20: Makes sure empty strings and whitespace-only
        # inputs are rejected instead of being stored as allergies.
        self.assertFalse(self.helper.add(""))
        self.assertFalse(self.helper.add("   "))


if __name__ == '__main__':
    # Runs all unit tests when this file is executed directly.
    unittest.main()
