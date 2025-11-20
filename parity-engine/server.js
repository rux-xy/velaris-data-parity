require("dotenv").config();
const express = require("express");
const axios = require("axios");
const { fetchVelarisContacts } = require("./velaris");
const { fetchHubSpotContacts } = require("./hubspot");
const { compareContacts } = require("./parity");

const app = express();
app.use(express.json());

app.post("/run-parity", async (req, res) => {
  try {
    console.log("🔄 Running parity check...");

    const velaris = await fetchVelarisContacts();
    const hubspot = await fetchHubSpotContacts();

    const anomalies = compareContacts(velaris, hubspot);

    // Send slack message if there are mismatches
    if (anomalies.length > 0) {
      await axios.post(process.env.SLACK_WEBHOOK_URL, {
        text:
          `⚠️ Velaris Data Parity Alert\nFound *${anomalies.length}* anomalies\nHere are samples:\n` +
          "```" +
          JSON.stringify(anomalies.slice(0, 5), null, 2) +
          "```",
      });
    }

    return res.json({
      velaris_count: velaris.length,
      hubspot_count: hubspot.length,
      anomalies: anomalies.length,
      sample_anomalies: anomalies.slice(0, 5),
    });
  } catch (err) {
    console.error("❌ Error running parity:", err);
    res.status(500).json({ error: "Failed to run parity check" });
  }
});

app.listen(3000, () => {
  console.log("🔥 Parity Engine running on http://localhost:3000");
});
