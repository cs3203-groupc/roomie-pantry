class AllergyHelper:
    def __init__(self):
        self.allergies = set()

    def add(self, item):
        if not isinstance(item, str) or isinstance(item, bool):
            return False

        cleaned = item.strip()
        if len(cleaned) < 2:
            return False

        self.allergies.add(cleaned)
        return True
class AllergyHelper:
    def __init__(self):
        # Store allergies separately for each user.
        # This prevents all roommates' private allergy information
        # from being stored in one shared collection.
        self.allergies = {}

    def add(self, user_id, item):
        # Validate user ID to ensure an allergy is associated
        # with a valid user.
        if not isinstance(user_id, str) or not user_id.strip():
            return False

        # Validate allergy input to reject invalid data types.
        if not isinstance(item, str):
            return False

        cleaned = item.strip()

        # Reject empty or excessively short allergy names.
        if len(cleaned) < 2:
            return False

        # Create a separate allergy collection for each user.
        if user_id not in self.allergies:
            self.allergies[user_id] = set()

        # Add the allergy to that specific user's collection.
        self.allergies[user_id].add(cleaned)
        return True

    def get_all(self, owner_id, requester_id):
        # ================================================
        # CWE-200: Exposure of Sensitive Information
        # to an Unauthorized Actor
        # CWE-200 is a security weakness involving the exposure of sensitive information to unauthorized users. In my RoomiePantry project, 
        # I applied this concept to the Allergy Helper because users' allergy information should remain private. 
        # I implemented user-specific allergy storage and authorization checks to prevent roommates from accessing information that does not belong to them.
        #
        # SECURITY IMPLEMENTATION:
        # Allergy information is sensitive user information.
        # Before returning stored allergies, verify that the
        # person requesting the information is the owner.
        #
        # If the requester is not the owner, deny access
        # instead of exposing the user's private allergies.
        # ================================================

        if requester_id != owner_id:
            raise PermissionError(
                "Not authorized to access allergy information."
            )

        # Only return the owner's allergy information.
        # Using copy() prevents changes to the returned set
        # from modifying the original stored allergy data.
        return self.allergies.get(owner_id, set()).copy()
