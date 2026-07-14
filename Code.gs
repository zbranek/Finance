/**
 * Google Apps Script Web App backend for the finance form.
 *
 * Set SPREADSHEET_ID and SHEET_NAME, then deploy as a Web App with access
 * granted to the people who will use the frontend. Use the /exec URL in app.js.
 */
const SPREADSHEET_ID = "PASTE_YOUR_SPREADSHEET_ID_HERE";
const SHEET_NAME = "Transactions";

const COLUMNS = [
  "TransactionID", "Timestamp", "Date", "Type", "Account", "Merchant",
  "Category", "Tag", "Amount", "Currency", "Note", "Source"
];

function doPost(e) {
  try {
    const data = parseRequest_(e);
    validateTransaction_(data);

    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error(`Sheet \"${SHEET_NAME}\" was not found.`);

    sheet.appendRow(COLUMNS.map((column) => data[column] ?? ""));
    return jsonResponse_({ success: true });
  } catch (error) {
    console.error(error);
    return jsonResponse_({
      success: false,
      error: error instanceof Error ? error.message : "Unable to save the transaction."
    });
  }
}

function doGet() {
  return jsonResponse_({ success: true, message: "Finance API is available." });
}

function parseRequest_(e) {
  if (!e?.postData?.contents) throw new Error("Request body is missing.");
  try {
    return JSON.parse(e.postData.contents);
  } catch {
    throw new Error("Request body must contain valid JSON.");
  }
}

function validateTransaction_(data) {
  const required = ["TransactionID", "Date", "Type", "Account", "Merchant", "Category", "Amount", "Currency", "Source"];
  const missing = required.filter((field) => data[field] === undefined || data[field] === null || data[field] === "");
  if (missing.length) throw new Error(`Missing required field(s): ${missing.join(", ")}.`);
  if (!Number.isFinite(Number(data.Amount)) || Number(data.Amount) <= 0) {
    throw new Error("Amount must be greater than 0.");
  }
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
