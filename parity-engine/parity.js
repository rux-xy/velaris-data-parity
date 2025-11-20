function normalizeContact(c) {
  return {
    id: c.id || null,
    email: c.email?.trim()?.toLowerCase() || null,
    firstname: c.firstname?.trim() || null,
  };
}

function compareContacts(velaris, hubspot) {
  const anomalies = [];

  // Key = email
  const velMap = new Map(velaris.map((c) => [c.email, normalizeContact(c)]));
  const hubMap = new Map(hubspot.map((c) => [c.email, normalizeContact(c)]));

  const allEmails = new Set([...velMap.keys(), ...hubMap.keys()]);

  for (let email of allEmails) {
    const v = velMap.get(email);
    const h = hubMap.get(email);

    if (v && !h) {
      anomalies.push({ type: "missing_in_hubspot", email });
      continue;
    }

    if (!v && h) {
      anomalies.push({ type: "missing_in_velaris", email });
      continue;
    }

    // Now both exist
    const diff = {};

    if (v.firstname !== h.firstname) {
      diff.firstname = { velaris: v.firstname, hubspot: h.firstname };
    }

    if (Object.keys(diff).length > 0) {
      anomalies.push({
        type: "field_mismatch",
        email,
        diff,
      });
    }
  }

  return anomalies;
}

module.exports = { compareContacts };
