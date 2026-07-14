/* Paste the deployed Google Apps Script Web App URL here before deployment. */
const APP_CONFIG = {
  apiUrl: "https://script.google.com/macros/s/AKfycbxUXnt_nVM58YmdJrMi3U8crUYcNtauw0srqb9-fYat73dJL_rw7AKTI0S_4F0U10lR2g/exec",
  defaultAccount: "Cash",
  defaultCurrency: "CZK",
  source: "Manual"
};

const form = document.querySelector("#transactionForm");
const messageBox = document.querySelector("#formMessage");
const saveButton = document.querySelector("#saveButton");
const dateInput = document.querySelector("#transactionDate");
const merchantInput = document.querySelector("#merchant");
const categoryInput = document.querySelector("#category");
const amountInput = document.querySelector("#amount");

function getLocalDateString() {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function createTransactionId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = (Math.random() * 16) | 0;
    return (character === "x" ? random : (random & 0x3) | 0x8).toString(16);
  });
}

function showMessage(message, type) {
  messageBox.textContent = message;
  messageBox.className = `form-message ${type}`;
  messageBox.hidden = false;
}

function clearMessage() {
  messageBox.hidden = true;
  messageBox.textContent = "";
  messageBox.className = "form-message";
}

function buildTransaction() {
  const values = new FormData(form);
  return {
    transactionId: createTransactionId(),
    timestamp: new Date().toISOString(),
    date: values.get("date"), type: values.get("type"), account: values.get("account"),
    merchant: values.get("merchant").trim(), category: values.get("category").trim(),
    tag: values.get("tag").trim(), amount: Number(values.get("amount")),
    currency: values.get("currency"), note: values.get("note").trim(), source: APP_CONFIG.source
  };
}

function validateTransaction(data) {
  const errors = [];
  [merchantInput, categoryInput, amountInput].forEach((input) => input.removeAttribute("aria-invalid"));
  if (!data.merchant) { errors.push("Merchant / source is required."); merchantInput.setAttribute("aria-invalid", "true"); }
  if (!data.category) { errors.push("Category is required."); categoryInput.setAttribute("aria-invalid", "true"); }
  if (!Number.isFinite(data.amount) || data.amount <= 0) { errors.push("Amount must be greater than 0."); amountInput.setAttribute("aria-invalid", "true"); }
  return errors;
}

/* Keeps the browser model independent from the Google Sheet column labels. */
function toSheetPayload(transaction) {
  return {
    TransactionID: transaction.transactionId,
    Timestamp: transaction.timestamp,
    Date: transaction.date,
    Type: transaction.type,
    Account: transaction.account,
    Merchant: transaction.merchant,
    Category: transaction.category,
    Tag: transaction.tag,
    Amount: transaction.amount,
    Currency: transaction.currency,
    Note: transaction.note,
    Source: transaction.source
  };
}

async function saveTransaction(transaction) {
  if (!APP_CONFIG.apiUrl) throw new Error("Google Apps Script URL is not configured. Set APP_CONFIG.apiUrl in app.js.");
  const response = await fetch(APP_CONFIG.apiUrl, {
    method: "POST",
    mode: "cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(toSheetPayload(transaction))
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The server returned an invalid response. Please try again.");
  }

  if (!response.ok) {
    throw new Error(result?.error || "The transaction could not be saved. Please try again.");
  }

  if (!result || result.success !== true) {
    throw new Error(result?.error || "The transaction was not saved. Please try again.");
  }

  return result;
}

function resetForm() {
  form.reset();
  dateInput.value = getLocalDateString();
  document.querySelector("#account").value = APP_CONFIG.defaultAccount;
  document.querySelector("#currency").value = APP_CONFIG.defaultCurrency;
  merchantInput.focus();
}

async function handleSubmit(event) {
  event.preventDefault();
  clearMessage();
  const transaction = buildTransaction();
  const errors = validateTransaction(transaction);
  if (errors.length) return showMessage(errors.join(" "), "error");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  try {
    await saveTransaction(transaction);
    resetForm();
    showMessage("Transaction saved successfully.", "success");
  } catch (error) {
    showMessage(error.message || "An unexpected error occurred.", "error");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save transaction";
  }
}

function initializeApp() {
  dateInput.value = getLocalDateString();
  form.addEventListener("submit", handleSubmit);
}

initializeApp();
