function compareSalesforceVelarisOpportunities() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const mappingSheet = ss.getSheetByName("Mapping");
  const sfSheet = ss.getSheetByName("Salesforce opportunities");
  const velarisOppSheet = ss.getSheetByName("Velaris opportunities");
  const velarisAccSheet = ss.getSheetByName("Velaris accounts");

  // === Read Mapping ===
  const mappingData = mappingSheet.getDataRange().getValues();
  const sfToVelarisMap = {};
  for (let i = 1; i < mappingData.length; i++) {
    const sfField = mappingData[i][1]; // Salesforce field
    const velField = mappingData[i][6]; // Velaris field
    if (sfField && velField) sfToVelarisMap[sfField] = velField;
  }

  // === Read Salesforce Opportunities ===
  const sfData = sfSheet.getDataRange().getValues();
  const sfHeaders = sfData[0].map(h => String(h).trim());
  const sfRows = sfData.slice(1);

  // === Read Velaris Opportunities ===
  const velOppData = velarisOppSheet.getDataRange().getValues();
  const velOppHeaders = velOppData[0].map(h => String(h).trim());
  const velOppRows = velOppData.slice(1);

  // === Read Velaris Accounts ===
  const velAccData = velarisAccSheet.getDataRange().getValues();
  const velAccHeaders = velAccData[0].map(h => String(h).trim());
  const velAccRows = velAccData.slice(1);

  // === Indexes ===
  const sfIdIndex = sfHeaders.findIndex(h => h.toLowerCase() === "opportunity 18 digit id");
  const sfAccountIdIndex = sfHeaders.findIndex(h => h.toLowerCase() === "account 18 digit id");

  if (sfIdIndex === -1) throw new Error("Salesforce Opportunity ID column not found.");
  if (sfAccountIdIndex === -1) throw new Error("Salesforce Account ID column not found.");

  const velarisIdField = sfToVelarisMap[sfHeaders[sfIdIndex]] || "Salesforce Opportunity ID";
  const velOppIdIndex = velOppHeaders.indexOf(velarisIdField);
  if (velOppIdIndex === -1) throw new Error(`Velaris Opportunity ID '${velarisIdField}' not found.`);

  const velAccIdIndex = velAccHeaders.findIndex(h => h.toLowerCase() === "salesforce account 18 id");
  if (velAccIdIndex === -1) throw new Error("Velaris Accounts: Salesforce Account 18 ID column not found.");

  // === Build Maps ===
  const velarisOppMap = new Map();
  velOppRows.forEach(r => {
    const id = String(r[velOppIdIndex] || "").trim();
    if (id) velarisOppMap.set(id.toLowerCase(), r);
  });

  const velarisAccSet = new Set();
  velAccRows.forEach(r => {
    const id = String(r[velAccIdIndex] || "").trim();
    if (id) velarisAccSet.add(id.toLowerCase());
  });

  const sfIdSet = new Set(sfRows.map(r => String(r[sfIdIndex] || "").trim().toLowerCase()));

  // === Reports ===
  const mismatchResults = [["Opportunity ID", "Mismatched Attribute", "Salesforce Value", "Velaris Value"]];
  const missingRecords = [["Opportunity ID", "Account ID", "Status"]];
  const extraRecords = [["Velaris Opportunity ID", "Opportunity Name", "Note"]];

  // === Helpers ===
  const normalizeList = (val) => {
    if (!val) return [];
    val = String(val).replace(/""/g, '"').replace(/\s+/g, ' ').trim();
    try {
      if (val.startsWith("[")) return JSON.parse(val).map(v => v.toString().trim().toLowerCase());
    } catch (e) {}
    return val.replace(/[\[\]"]/g, "").split(",").map(v => v.trim().toLowerCase()).filter(v => v.length > 0);
  };
  const isLikelyList = (val) =>
    typeof val === "string" && (val.includes("[") || val.includes(",") || val.includes("\""));

  // === Compare Salesforce → Velaris ===
  sfRows.forEach(sfRow => {
    const sfId = String(sfRow[sfIdIndex] || "").trim();
    const sfIdKey = sfId.toLowerCase();
    const sfAccId = String(sfRow[sfAccountIdIndex] || "").trim();
    const sfAccIdKey = sfAccId.toLowerCase();

    if (!sfId) return;

    const velRow = velarisOppMap.get(sfIdKey);

    if (!velRow) {
      // Missing record logic using Velaris Accounts
      if (velarisAccSet.has(sfAccIdKey)) {
        missingRecords.push([sfId, sfAccId, "Missing Opportunity — Account exists in Velaris"]);
      } else {
        missingRecords.push([sfId, sfAccId, "Missing Opportunity AND Account not in Velaris"]);
      }
      return;
    }

    // Compare fields only when both rows exist
    for (const [sfField, velField] of Object.entries(sfToVelarisMap)) {
      if (sfField.toLowerCase() === "opportunity 18 digit id") continue;

      const sfIndex = sfHeaders.indexOf(sfField);
      const velIndex = velOppHeaders.indexOf(velField);
      if (sfIndex === -1 || velIndex === -1) continue;

      let sfValue = sfRow[sfIndex];
      let velValue = velRow[velIndex];

      if (isLikelyList(sfValue) || isLikelyList(velValue)) {
        const sfList = normalizeList(sfValue);
        const velList = normalizeList(velValue);
        const missingInVelaris = sfList.filter(x => !velList.includes(x));
        if (missingInVelaris.length > 0) {
          mismatchResults.push([
            sfId,
            sfField,
            `Missing in Velaris: ${missingInVelaris.join(", ")}`,
            velList.join(", ")
          ]);
        }
      } else if (String(sfValue).trim() !== String(velValue).trim()) {
        mismatchResults.push([sfId, sfField, sfValue, velValue]);
      }
    }
  });

  // === Find Extra Velaris Opportunities ===
  velOppRows.forEach(vRow => {
    const vId = String(vRow[velOppIdIndex] || "").trim();
    if (!vId) return;
    if (!sfIdSet.has(vId.toLowerCase())) {
      const oppNameIndex = velOppHeaders.indexOf("Pipeline"); // or use "Opportunity Name" if exists
      const oppName = oppNameIndex !== -1 ? vRow[oppNameIndex] : "";
      extraRecords.push([vId, oppName, "Extra in Velaris, not in Salesforce"]);
    }
  });



  // === Write Reports ===
  // Mismatch
  let mismatchSheet = ss.getSheetByName("Mismatch_Report");
  if (mismatchSheet) ss.deleteSheet(mismatchSheet);
  mismatchSheet = ss.insertSheet("Mismatch_Report");
  mismatchSheet.getRange(1, 1, mismatchResults.length, mismatchResults[0].length).setValues(mismatchResults);
  mismatchSheet.getRange("A1:D1").setFontWeight("bold");
  mismatchSheet.autoResizeColumns(1, 4);

  // Missing
  let missingSheet = ss.getSheetByName("Missing_Records_in_Velaris");
  if (missingSheet) ss.deleteSheet(missingSheet);
  missingSheet = ss.insertSheet("Missing_Records_in_Velaris");
  missingSheet.getRange(1, 1, missingRecords.length, missingRecords[0].length).setValues(missingRecords);
  missingSheet.getRange("A1:C1").setFontWeight("bold");
  missingSheet.autoResizeColumns(1, 3);

  // Extra
  let extraSheet = ss.getSheetByName("Extra_Records_in_Velaris");
  if (extraSheet) ss.deleteSheet(extraSheet);
  extraSheet = ss.insertSheet("Extra_Records_in_Velaris");
  extraSheet.getRange(1, 1, extraRecords.length, extraRecords[0].length).setValues(extraRecords);
  extraSheet.getRange("A1:C1").setFontWeight("bold");
  extraSheet.autoResizeColumns(1, 3);

// === Send alerts if issues found ===
let hasMismatch = mismatchResults.length > 1;
let hasMissing = missingRecords.length > 1;
let hasExtra = extraRecords.length > 1;

if (hasMismatch || hasMissing || hasExtra) {
  
  let alertMessage = `
    <h3>Velaris | Salesforce Sync Alert</h3>
    <p>The automated comparison has detected issues:</p>
    <ul>
      ${hasMismatch ? "<li><b>Mismatches found</b></li>" : ""}
      ${hasMissing ? "<li><b>Missing records found</b></li>" : ""}
      ${hasExtra ? "<li><b>Extra records found</b></li>" : ""}
    </ul>
    <p>Please check the Google Sheet for details.</p>
  `;

  sendEmailAlert("🚨 Velaris Sync Alert | Issues Detected", alertMessage);
}


}

//Time trigger automatically

function createTimeDrivenTrigger() {
  ScriptApp.newTrigger("compareSalesforceVelarisOpportunities")
    .timeBased()
    .everyMinutes(15)  //every 15 minutes
    .create();
}

//Delete ALL triggers (safety tool)
function deleteAllTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => ScriptApp.deleteTrigger(t));
}

// Add menu button inside Google Sheets
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Velaris Validator")
    .addItem("Run Validation", "compareSalesforceVelarisOpportunities")
    .addItem("Create Timer Trigger", "createTimeDrivenTrigger")
    .addItem("Delete All Triggers", "deleteAllTriggers")
    .addToUi();
}

// Send email alerts
function sendEmailAlert() {

  const subject = "🚨 Velaris–Salesforce Sync Alert: Data Issues Detected";

  const message = `
    <h2>🚨 Velaris – Salesforce Sync Alert</h2>

    <p>The automated opportunity comparison has completed, and one or more issues were detected.</p>

    <p><b>Summary:</b></p>
    <ul>
      <li><b>Mismatched fields</b> between Salesforce and Velaris</li>
      <li><b>Missing opportunity records</b> in Velaris</li>
      <li><b>Extra opportunity records</b> found only in Velaris</li>
    </ul>

    <p>Please review the generated reports in your Google Sheet:</p>
    <ul>
      <li><b>Mismatch_Report</b></li>
      <li><b>Missing_Records_in_Velaris</b></li>
      <li><b>Extra_Records_in_Velaris</b></li>
    </ul>

    <p style="margin-top:15px;">
      ⚙️ <i>This alert was automatically generated by the Velaris Automation Script.</i>
    </p>
  `;

  MailApp.sendEmail({
    to: "your-email@example.com",
    subject: subject,
    htmlBody: message
  });
}



function logRun() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const logSheet = ss.getSheetByName("Run_Logs") || ss.insertSheet("Run_Logs");
  logSheet.appendRow([new Date(), "Validation Script Executed"]);
}

