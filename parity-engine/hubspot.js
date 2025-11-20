const axios = require("axios");

async function fetchHubSpotContacts() {
  try {
    const url = "https://api.hubapi.com/crm/v3/objects/contacts?limit=100";

    const response = await axios.get(url, {
      headers: { Authorization: `Bearer ${process.env.HUBSPOT_API_KEY}` },
    });

    return response.data.results.map((c) => ({
      id: c.id,
      email: c.properties.email,
      firstname: c.properties.firstname,
    }));
  } catch (err) {
    console.error("❌ Error fetching HubSpot data:", err.message);
    return [];
  }
}

module.exports = { fetchHubSpotContacts };
