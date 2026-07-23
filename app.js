/* Paste the deployed Google Apps Script Web App URL here before deployment. */
const APP_CONFIG = {
  apiUrl: "https://script.google.com/macros/s/AKfycbxUXnt_nVM58YmdJrMi3U8crUYcNtauw0srqb9-fYat73dJL_rw7AKTI0S_4F0U10lR2g/exec",
  defaultAccount: "Cash",
  defaultCurrency: "CZK",
  source: "Manual"
};

/* Keep these lists here so categories can be adjusted without changing the form markup. */
const CATEGORIES_BY_TYPE = {
  Expense: [
    "Potraviny", "Restaurace", "Bydlení", "Doprava", "Auto", "Zábava",
    "Oblečení", "Zdraví", "Cestování", "Elektronika", "Předplatné",
    "Investice", "Ostatní"
  ],
  Income: [
    "Mzda", "Hudba", "Busking", "Vystoupení", "Prodej", "Vrácení peněz",
    "Ostatní příjem"
  ]
};

/* Reserved for values loaded from existing transactions when autocomplete is added. */
const MERCHANT_SUGGESTIONS = [];

const form = document.querySelector("#transactionForm");
const messageBox = document.querySelector("#formMessage");
const saveButton = document.querySelector("#saveButton");
const dateInput = document.querySelector("#transactionDate");
const merchantInput = document.querySelector("#merchant");
const categoryInput = document.querySelector("#category");
const amountInput = document.querySelector("#amount");
const merchantSuggestions = document.querySelector("#merchantSuggestions");
const transactionsMessage = document.querySelector("#transactionsMessage");
const transactionList = document.querySelector("#transactionList");
const filterFrom = document.querySelector("#filterFrom");
const filterTo = document.querySelector("#filterTo");
const filterType = document.querySelector("#filterType");
const filterCategory = document.querySelector("#filterCategory");
const filterTag = document.querySelector("#filterTag");
const filterAccount = document.querySelector("#filterAccount");
const summaryIncome = document.querySelector("#summaryIncome");
const summaryExpenses = document.querySelector("#summaryExpenses");
const summaryBalance = document.querySelector("#summaryBalance");

let transactions = [];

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

function populateCategoryOptions() {
  const selectedType = form.elements.type.value;
  const categories = CATEGORIES_BY_TYPE[selectedType] || [];
  categoryInput.replaceChildren(new Option("Select a category", "", true, true));
  categories.forEach((category) => categoryInput.add(new Option(category, category)));
}

function populateMerchantSuggestions() {
  merchantSuggestions.replaceChildren(
    ...MERCHANT_SUGGESTIONS.map((merchant) => new Option(merchant))
  );
}

function getTransactionsUrl() {
  const separator = APP_CONFIG.apiUrl.includes("?") ? "&" : "?";
  return `${APP_CONFIG.apiUrl}${separator}action=transactions`;
}

function getTransactionDateKey(value) {
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function normalizeTransaction(transaction) {
  return {
    ...transaction,
    Date: getTransactionDateKey(transaction.Date),
    Amount: Number(transaction.Amount)
  };
}

async function fetchTransactions() {
  if (!APP_CONFIG.apiUrl) throw new Error("Google Apps Script URL is not configured.");
  const response = await fetch(getTransactionsUrl(), { method: "GET", mode: "cors" });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The server returned an invalid response while loading transactions.");
  }
  if (!response.ok || !result?.success) {
    throw new Error(result?.error || "Transactions could not be loaded.");
  }
  if (!Array.isArray(result.transactions)) {
    throw new Error("The server returned an invalid transactions list.");
  }
  return result.transactions.map(normalizeTransaction);
}

function populateFilterOptions(select, values, label) {
  const selectedValue = select.value;
  select.replaceChildren(new Option(`All ${label}`, ""));
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "cs"))
    .forEach((value) => select.add(new Option(value, value)));
  select.value = [...select.options].some((option) => option.value === selectedValue) ? selectedValue : "";
}

function populateTransactionFilters() {
  populateFilterOptions(filterType, transactions.map((item) => item.Type), "types");
  populateFilterOptions(filterCategory, transactions.map((item) => item.Category), "categories");
  populateFilterOptions(filterTag, transactions.map((item) => item.Tag), "tags");
  populateFilterOptions(filterAccount, transactions.map((item) => item.Account), "accounts");
}

function getFilteredTransactions() {
  return transactions.filter((transaction) => {
    const dateMatches = (!filterFrom.value || transaction.Date >= filterFrom.value)
      && (!filterTo.value || transaction.Date <= filterTo.value);
    return dateMatches
      && (!filterType.value || transaction.Type === filterType.value)
      && (!filterCategory.value || transaction.Category === filterCategory.value)
      && (!filterTag.value || transaction.Tag === filterTag.value)
      && (!filterAccount.value || transaction.Account === filterAccount.value);
  }).sort((a, b) => b.Date.localeCompare(a.Date));
}

function calculateSummary(filteredTransactions) {
  const totals = { Income: new Map(), Expense: new Map() };
  filteredTransactions.forEach((transaction) => {
    if (!totals[transaction.Type] || !Number.isFinite(transaction.Amount)) return;
    const currency = transaction.Currency || APP_CONFIG.defaultCurrency;
    totals[transaction.Type].set(currency, (totals[transaction.Type].get(currency) || 0) + transaction.Amount);
  });
  const balance = new Map(totals.Income);
  totals.Expense.forEach((amount, currency) => balance.set(currency, (balance.get(currency) || 0) - amount));
  return { income: totals.Income, expenses: totals.Expense, balance };
}

function formatTotals(totals) {
  if (!totals.size) return `0.00 ${APP_CONFIG.defaultCurrency}`;
  return [...totals.entries()].map(([currency, amount]) =>
    `${new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)} ${currency}`
  ).join(" + ");
}

function renderSummary(summary) {
  summaryIncome.textContent = formatTotals(summary.income);
  summaryExpenses.textContent = formatTotals(summary.expenses);
  summaryBalance.textContent = formatTotals(summary.balance);
}

function renderTransactions(filteredTransactions) {
  transactionList.replaceChildren();
  if (!filteredTransactions.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "No transactions match the selected filters.";
    transactionList.append(emptyState);
    return;
  }

  filteredTransactions.forEach((transaction) => {
    const item = document.createElement("article");
    item.className = "transaction-item";
    const details = document.createElement("div");
    const merchant = document.createElement("strong");
    merchant.textContent = transaction.Merchant || "—";
    const metadata = document.createElement("p");
    metadata.textContent = [transaction.Date, transaction.Category, transaction.Tag].filter(Boolean).join(" · ");
    details.append(merchant, metadata);
    const amount = document.createElement("strong");
    amount.className = transaction.Type === "Income" ? "amount income" : "amount expense";
    amount.textContent = `${transaction.Type === "Income" ? "+" : "−"}${new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(transaction.Amount)} ${transaction.Currency || ""}`;
    item.append(details, amount);
    transactionList.append(item);
  });
}

function renderTransactionModule() {
  const filteredTransactions = getFilteredTransactions();
  renderSummary(calculateSummary(filteredTransactions));
  renderTransactions(filteredTransactions);
}

function showTransactionsMessage(message, type) {
  transactionsMessage.textContent = message;
  transactionsMessage.className = `form-message ${type}`;
  transactionsMessage.hidden = false;
}

function clearTransactionsMessage() {
  transactionsMessage.hidden = true;
  transactionsMessage.textContent = "";
  transactionsMessage.className = "form-message";
}

async function loadTransactions() {
  clearTransactionsMessage();
  transactionList.textContent = "Loading transactions…";
  try {
    transactions = await fetchTransactions();
    populateTransactionFilters();
    renderTransactionModule();
  } catch (error) {
    transactionList.replaceChildren();
    renderSummary(calculateSummary([]));
    showTransactionsMessage(error.message || "Transactions could not be loaded.", "error");
  }
}

function formatInputDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function setQuickPeriod(period) {
  const today = new Date();
  let from;
  let to = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (period === "last-month") {
    from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    to = new Date(today.getFullYear(), today.getMonth(), 0);
  } else if (period === "this-year") {
    from = new Date(today.getFullYear(), 0, 1);
  } else {
    from = new Date(today.getFullYear(), today.getMonth(), 1);
  }
  filterFrom.value = formatInputDate(from);
  filterTo.value = formatInputDate(to);
  renderTransactionModule();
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
  populateCategoryOptions();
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
    loadTransactions();
  } catch (error) {
    showMessage(error.message || "An unexpected error occurred.", "error");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save transaction";
  }
}

function initializeApp() {
  dateInput.value = getLocalDateString();
  populateCategoryOptions();
  populateMerchantSuggestions();
  form.elements.type.forEach((input) => input.addEventListener("change", populateCategoryOptions));
  form.addEventListener("submit", handleSubmit);
  [filterFrom, filterTo, filterType, filterCategory, filterTag, filterAccount]
    .forEach((input) => input.addEventListener("change", renderTransactionModule));
  document.querySelectorAll("[data-period]").forEach((button) => {
    button.addEventListener("click", () => setQuickPeriod(button.dataset.period));
  });
  setQuickPeriod("this-month");
  loadTransactions();
}

initializeApp();
