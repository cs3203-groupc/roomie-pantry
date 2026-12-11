
const AllergyHelper = require('./allergy_helper');

describe('AllergyHelper Add Tests', () => {
    let helper;

    // Creates a new AllergyHelper instance before each test
    // to make sure every test starts with an empty allergy list.
    beforeEach(() => {
        helper = new AllergyHelper();
    });

    test('valid allergy string', () => {
        // CWE-20: Checks that valid user input is accepted.
        // "Peanuts" is a valid allergy name, so add() should return true.
        expect(helper.add("Peanuts")).toBe(true);
    });

    test('invalid data types', () => {
        // CWE-20: Tests whether the application rejects invalid input types.
        // Booleans, null, and numbers should not be accepted as allergy names.
        expect(helper.add(true)).toBe(false);
        expect(helper.add(null)).toBe(false);
        expect(helper.add(123)).toBe(false);
    });

    test('boundary minimum characters', () => {
        // CWE-20: Tests boundary conditions for input validation.
        // A one-character allergy name is too short and should be rejected.
        expect(helper.add("A")).toBe(false);

        // A two-character string meets the minimum length requirement.
        expect(helper.add("Pe")).toBe(true);
    });

    test('edge empty and whitespace', () => {
        // CWE-20: Makes sure empty strings and whitespace-only inputs
        // are rejected instead of being stored as allergies.
        expect(helper.add("")).toBe(false);
        expect(helper.add("   ")).toBe(false);
    });
});
