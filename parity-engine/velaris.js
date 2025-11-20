const axios = require("axios");

async function fetchVelarisContacts() {
  try {
    const response = await axios.get(process.env.VELARIS_CONTACTS_URL, {
      headers: {
        Authorization: `Bearer ${process.env.VELARIS_API_KEY}`,
      },
    });

    return response.data.contacts || [];
  } catch (err) {
    console.error("❌ Error fetching Velaris data:", err.message);
    return [];
  }
}

module.exports = { fetchVelarisContacts };
