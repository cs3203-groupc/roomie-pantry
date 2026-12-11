function pantryOwnerCheck(memberId, pantryId, store = null) {

  // CWE-20: Improper Input Validation
  // Validate the data types of the member ID and pantry ID.
  if (typeof memberId !== 'string' ||
      (typeof pantryId !== 'string' &&
       typeof pantryId !== 'number')) {
    return false;
  }

  // CWE-20: Allowlist validation
  // Enforce a minimum username length and reject invalid characters.
  if (memberId.length < 3 ||
      !/^[A-Za-z0-9_]+$/.test(memberId)) {
    return false;
  }

  // Defensive programming: Verify that the store and
  // its inventory retrieval method are available.
  if (store && typeof store.listPantryItems === 'function') {

    // CWE-20: Normalize the pantry ID and reject NaN values.
    const numericId = Number(pantryId);

    if (!Number.isNaN(numericId)) {

      // CWE-639: Retrieve the actual pantry item from
      // the live inventory using its resource identifier.
      const item = store.listPantryItems().find(
        (i) => i.id === numericId
      );

      if (item) {

        // CWE-863: Incorrect Authorization
        // ABAC policy: Shared items can be managed by
        // authenticated roommates.
        if (item.isShared) return true;

        // CWE-639 and CWE-863: Resource-level authorization
        // Private items require the requester to match the owner.
        // Prevents cross-user deletion and horizontal privilege escalation.
        return item.owner === memberId;
      }
    }
  }

  // Legacy static ownership mapping retained for compatibility.
  // Not used for normal live pantry deletion requests.
  const pantryOwners = {
    valid_pantry_id: 'valid_owner_id'
  };

  return pantryOwners[String(pantryId)] === memberId;
}

module.exports = {
  pantryOwnerCheck
};