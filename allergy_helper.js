
class AllergyHelper {
    constructor() {
        // Initialize an empty Set to store allergies.
        // A Set prevents duplicate allergy entries.
        this.allergies = new Set();
    }

    add(item) {
        // CWE-20: Improper Input Validation
        // Check that the input is a string before processing it.
        // This prevents invalid data types from being added.
        if (typeof item !== "string") {
            return false;
        }

        // Remove unnecessary whitespace from the beginning and end.
        const cleaned = item.trim();

        // Validate that the allergy name contains at least 2 characters.
        // This prevents empty or meaningless entries.
        if (cleaned.length < 2) {
            return false;
        }

        // Add the validated allergy to the Set.
        // Duplicate entries are automatically prevented.
        this.allergies.add(cleaned);

        // Return true to indicate the allergy was successfully added.
        return true;
    }
}

// Export the class so it can be imported and used in other files.
module.exports = AllergyHelper;
