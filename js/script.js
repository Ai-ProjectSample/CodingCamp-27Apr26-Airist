/* ============================================================
   EXPENSE & BUDGET VISUALIZER — script.js
   Vanilla JavaScript | No frameworks | LocalStorage
   ============================================================ */

/* ──────────────────────────────────────────────
   SECTION 1: DATA & STATE
   This is the single source of truth for the app.
   All data lives here and is synced to localStorage.
────────────────────────────────────────────── */

// The main array that holds all transaction objects.
// Loaded from localStorage on startup, saved on every change.
var transactions = [];

// Tracks which chart type is currently shown: "expense" or "income"
var activeChartType = "expense";

// Holds the Chart.js instance so we can destroy it before re-creating
var pieChartInstance = null;

// Emoji icons mapped to each category for visual flair
var categoryIcons = {
  // Expense categories
  "Food":          "🍔",
  "Transport":     "🚗",
  "Fun":           "🎉",
  "Shopping":      "🛍️",
  "Housing":       "🏠",
  "Healthcare":    "💊",
  "Entertainment": "🎬",
  "Education":     "📚",
  // Income categories
  "Salary":        "💼",
  "Freelance":     "💻",
  "Investment":    "📈",
  "Bonus":         "🎁",
  // Shared fallback
  "Other":         "📦"
};

// Categories grouped by transaction type.
// These populate the dropdown when the type changes.
var categoryOptions = {
  expense: ["Food", "Transport", "Fun", "Shopping", "Housing", "Healthcare", "Entertainment", "Education", "Other"],
  income:  ["Salary", "Freelance", "Investment", "Bonus", "Other"]
};

// A palette of colors used for the pie chart slices
var chartColors = [
  "#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#3b82f6",
  "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1"
];

// Fixed colors pinned to specific categories for consistency.
// Any category not listed here falls back to the chartColors palette.
var categoryColors = {
  // Expense
  "Food":          "#f59e0b",
  "Transport":     "#3b82f6",
  "Fun":           "#ec4899",
  "Shopping":      "#f97316",
  "Housing":       "#10b981",
  "Healthcare":    "#ef4444",
  "Entertainment": "#8b5cf6",
  "Education":     "#14b8a6",
  // Income
  "Salary":        "#4f46e5",
  "Freelance":     "#6366f1",
  "Investment":    "#10b981",
  "Bonus":         "#f59e0b",
  // Shared
  "Other":         "#6b7280"
};


/* ──────────────────────────────────────────────
   SECTION 2: DOM REFERENCES
   Grab all the HTML elements we need to interact with.
────────────────────────────────────────────── */

var form            = document.getElementById("transactionForm");
var inputDesc       = document.getElementById("description");
var inputAmount     = document.getElementById("amount");
var selectType      = document.getElementById("type");
var selectCategory  = document.getElementById("category");
var inputCustomCat  = document.getElementById("customCategory");
var inputDate       = document.getElementById("date");
var formError       = document.getElementById("formError");

var totalBalanceEl  = document.getElementById("totalBalance");
var totalIncomeEl   = document.getElementById("totalIncome");
var totalExpenseEl  = document.getElementById("totalExpense");

var transactionList = document.getElementById("transactionList");
var emptyState      = document.getElementById("emptyState");
var listFooter      = document.getElementById("listFooter");
var clearAllBtn     = document.getElementById("clearAllBtn");
var sortSelect      = document.getElementById("sortSelect");
var filterSelect    = document.getElementById("filterSelect");

var pieChartCanvas  = document.getElementById("pieChart");
var chartEmpty      = document.getElementById("chartEmpty");
var chartLegend     = document.getElementById("chartLegend");
var btnChartExpense = document.getElementById("btnChartExpense");
var btnChartIncome  = document.getElementById("btnChartIncome");

var darkModeToggle  = document.getElementById("darkModeToggle");

var modalOverlay    = document.getElementById("modalOverlay");
var modalBody       = document.getElementById("modalBody");
var modalConfirm    = document.getElementById("modalConfirm");
var modalCancel     = document.getElementById("modalCancel");


/* ──────────────────────────────────────────────
   SECTION 3: LOCALSTORAGE HELPERS
   Simple functions to read and write data.
────────────────────────────────────────────── */

/**
 * Save the transactions array to localStorage.
 * We convert the array to a JSON string because
 * localStorage can only store strings.
 */
function saveTransactions() {
  localStorage.setItem("transactions", JSON.stringify(transactions));
}

/**
 * Load transactions from localStorage on page load.
 * If nothing is saved yet, we start with an empty array.
 */
function loadTransactions() {
  var saved = localStorage.getItem("transactions");
  if (saved) {
    // JSON.parse converts the string back into a JavaScript array
    transactions = JSON.parse(saved);
  } else {
    transactions = [];
  }
}

/**
 * Save the dark mode preference to localStorage.
 */
function saveDarkMode(isDark) {
  localStorage.setItem("darkMode", isDark ? "enabled" : "disabled");
}

/**
 * Load dark mode preference and apply it on startup.
 */
function loadDarkMode() {
  var preference = localStorage.getItem("darkMode");
  if (preference === "enabled") {
    document.body.classList.add("dark");
  }
}


/* ──────────────────────────────────────────────
   SECTION 4: VALIDATION
   Check that the form inputs are valid before
   adding a transaction.
────────────────────────────────────────────── */

/**
 * Validate all form fields.
 * Returns an error message string if invalid,
 * or an empty string "" if everything is fine.
 */
function validateForm(desc, amount, category, date) {
  // Description must not be empty
  if (!desc || desc.trim() === "") {
    return "Please enter a description.";
  }

  // Description should not be just numbers
  if (desc.trim().length < 2) {
    return "Description must be at least 2 characters.";
  }

  // Amount must be a positive number
  if (!amount || isNaN(amount) || Number(amount) <= 0) {
    return "Please enter a valid amount greater than 0.";
  }

  // Amount should not be unrealistically large
  if (Number(amount) > 1000000000) {
    return "Amount is too large. Please enter a realistic value.";
  }

  // A category must be selected (either from dropdown or custom)
  if (!category || category.trim() === "") {
    return "Please select or enter a category.";
  }

  // Date must be provided
  if (!date) {
    return "Please select a date.";
  }

  // All good — return empty string (no error)
  return "";
}

/**
 * Show an error message in the form.
 */
function showError(message) {
  formError.textContent = message;
}

/**
 * Clear the error message.
 */
function clearError() {
  formError.textContent = "";
}


/* ──────────────────────────────────────────────
   SECTION 4b: DYNAMIC CATEGORY DROPDOWN
   Repopulate the category <select> whenever the
   transaction type changes (expense ↔ income).
────────────────────────────────────────────── */

/**
 * Fill the category dropdown with options that match
 * the currently selected transaction type.
 * @param {string} type - "expense" or "income"
 */
function populateCategoryDropdown(type) {
  // Get the list of categories for this type
  var options = categoryOptions[type] || [];

  // Clear all existing options
  selectCategory.innerHTML = "";

  // Add the placeholder option
  var placeholder = document.createElement("option");
  placeholder.value    = "";
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = "Select category";
  selectCategory.appendChild(placeholder);

  // Add one <option> per category
  options.forEach(function (cat) {
    var opt = document.createElement("option");
    opt.value       = cat;
    opt.textContent = cat;
    selectCategory.appendChild(opt);
  });
}

// When the user switches between Expense and Income,
// immediately update the category dropdown to match.
selectType.addEventListener("change", function () {
  populateCategoryDropdown(selectType.value);
});


/* ──────────────────────────────────────────────
   SECTION 5: ADD TRANSACTION
   Handle the form submit event.
────────────────────────────────────────────── */

form.addEventListener("submit", function (event) {
  // Prevent the page from reloading (default form behavior)
  event.preventDefault();

  // Read values from the form fields
  var desc       = inputDesc.value.trim();
  var amount     = parseFloat(inputAmount.value);
  var type       = selectType.value;
  var date       = inputDate.value;

  // Determine the category:
  // If the user typed a custom category, use that.
  // Otherwise use the selected dropdown value.
  var customCat  = inputCustomCat.value.trim();
  var category   = customCat !== "" ? customCat : selectCategory.value;

  // Validate — if there's an error, show it and stop
  var error = validateForm(desc, amount, category, date);
  if (error !== "") {
    showError(error);
    return; // Stop here, don't add the transaction
  }

  // No errors — clear any previous error message
  clearError();

  // Build the transaction object
  var newTransaction = {
    id:          Date.now(),   // Unique ID using current timestamp
    description: desc,
    amount:      amount,
    type:        type,         // "income" or "expense"
    category:    category,
    date:        date
  };

  // Add to the beginning of the array (newest first by default)
  transactions.unshift(newTransaction);

  // Save to localStorage
  saveTransactions();

  // Update the UI
  renderAll();

  // Reset the form fields
  form.reset();

  // Re-populate the category dropdown for the current type
  // (form.reset() clears the selected value but doesn't rebuild the options)
  populateCategoryDropdown(selectType.value);

  // Set today's date again after reset (convenient UX)
  setTodayDate();
});


/* ──────────────────────────────────────────────
   SECTION 6: DELETE TRANSACTION
   Remove a single transaction by its ID.
────────────────────────────────────────────── */

/**
 * Called when the user clicks a delete button.
 * Opens a confirmation modal before actually deleting.
 */
function confirmDeleteTransaction(id) {
  var transaction = transactions.find(function (t) { return t.id === id; });
  if (!transaction) return;

  openModal(
    "Delete \"" + transaction.description + "\"?",
    "This action cannot be undone.",
    function () {
      deleteTransaction(id);
    }
  );
}

/**
 * Actually remove the transaction from the array and update everything.
 */
function deleteTransaction(id) {
  // Filter out the transaction with the matching ID
  transactions = transactions.filter(function (t) {
    return t.id !== id;
  });

  // Save the updated array to localStorage
  saveTransactions();

  // Re-render the UI
  renderAll();
}


/* ──────────────────────────────────────────────
   SECTION 7: CLEAR ALL TRANSACTIONS
────────────────────────────────────────────── */

clearAllBtn.addEventListener("click", function () {
  openModal(
    "Clear all transactions?",
    "This will permanently delete all " + transactions.length + " transaction(s). This cannot be undone.",
    function () {
      transactions = [];
      saveTransactions();
      renderAll();
    }
  );
});


/* ──────────────────────────────────────────────
   SECTION 8: RENDER — TRANSACTION LIST
   Build and display the list of transactions.
────────────────────────────────────────────── */

/**
 * Render the transaction list based on current sort and filter settings.
 */
function renderTransactionList() {
  // Get current sort and filter values
  var sortValue   = sortSelect.value;
  var filterValue = filterSelect.value;

  // Start with a copy of the transactions array (don't mutate the original)
  var list = transactions.slice();

  // ── Filter ──
  if (filterValue !== "all") {
    list = list.filter(function (t) {
      return t.type === filterValue;
    });
  }

  // ── Sort ──
  list.sort(function (a, b) {
    if (sortValue === "date-desc") {
      // Newest first: compare dates as strings (ISO format sorts correctly)
      return b.date.localeCompare(a.date);
    }
    if (sortValue === "date-asc") {
      return a.date.localeCompare(b.date);
    }
    if (sortValue === "amount-desc") {
      return b.amount - a.amount;
    }
    if (sortValue === "amount-asc") {
      return a.amount - b.amount;
    }
    if (sortValue === "name-asc") {
      return a.description.localeCompare(b.description);
    }
    return 0;
  });

  // ── Show/hide empty state ──
  if (list.length === 0) {
    emptyState.hidden = false;
    transactionList.hidden = true;
  } else {
    emptyState.hidden = true;
    transactionList.hidden = false;
  }

  // ── Show/hide "Clear All" button ──
  // Only show it when there are transactions (regardless of filter)
  if (transactions.length > 0) {
    listFooter.hidden = false;
  } else {
    listFooter.hidden = true;
  }

  // ── Build the list HTML ──
  // Clear the current list
  transactionList.innerHTML = "";

  // Loop through each transaction and create a list item
  list.forEach(function (transaction) {
    var li = document.createElement("li");
    li.className = "transaction-item transaction-item--" + transaction.type;

    // Pick an emoji icon for the category
    var icon = categoryIcons[transaction.category] || "💳";

    // Format the amount with 2 decimal places
    var amountFormatted = formatCurrency(transaction.amount);

    // Format the date to be more readable (e.g. "Jan 15, 2026")
    var dateFormatted = formatDate(transaction.date);

    // Prefix: + for income, - for expense
    var amountPrefix = transaction.type === "income" ? "+" : "-";

    // Build the inner HTML for this list item
    li.innerHTML =
      '<div class="transaction-icon">' + icon + '</div>' +
      '<div class="transaction-info">' +
        '<p class="transaction-desc">' + escapeHTML(transaction.description) + '</p>' +
        '<p class="transaction-meta">' +
          '<span class="transaction-category">' + escapeHTML(transaction.category) + '</span>' +
          dateFormatted +
        '</p>' +
      '</div>' +
      '<p class="transaction-amount">' + amountPrefix + amountFormatted + '</p>' +
      '<button class="transaction-delete" aria-label="Delete ' + escapeHTML(transaction.description) + '">✕</button>';

    // Attach the delete button click handler
    var deleteBtn = li.querySelector(".transaction-delete");
    deleteBtn.addEventListener("click", function () {
      confirmDeleteTransaction(transaction.id);
    });

    transactionList.appendChild(li);
  });
}


/* ──────────────────────────────────────────────
   SECTION 9: RENDER — SUMMARY (BALANCE)
   Calculate and display totals.
────────────────────────────────────────────── */

function renderSummary() {
  var totalIncome  = 0;
  var totalExpense = 0;

  // Loop through all transactions and add up income and expenses
  transactions.forEach(function (t) {
    if (t.type === "income") {
      totalIncome += t.amount;
    } else {
      totalExpense += t.amount;
    }
  });

  var balance = totalIncome - totalExpense;

  // Update the DOM elements
  totalBalanceEl.textContent = formatCurrency(balance);
  totalIncomeEl.textContent  = formatCurrency(totalIncome);
  totalExpenseEl.textContent = formatCurrency(totalExpense);

  // Change balance color: blue if positive/zero, red if negative
  if (balance < 0) {
    totalBalanceEl.style.color = "#ef4444";
  } else {
    totalBalanceEl.style.color = "";  // Reset to CSS default (blue)
  }
}


/* ──────────────────────────────────────────────
   SECTION 10: RENDER — PIE CHART
   Build the Chart.js pie chart from category totals.
────────────────────────────────────────────── */

function renderChart() {
  // Group transactions by category for the active chart type
  var categoryTotals = {};

  transactions.forEach(function (t) {
    if (t.type !== activeChartType) return; // Skip the other type

    if (categoryTotals[t.category] === undefined) {
      categoryTotals[t.category] = 0;
    }
    categoryTotals[t.category] += t.amount;
  });

  var labels = Object.keys(categoryTotals);
  var values = Object.values(categoryTotals);
  var total  = values.reduce(function (sum, v) { return sum + v; }, 0);

  // ── No data state ──
  if (labels.length === 0) {
    chartEmpty.classList.add("visible");
    pieChartCanvas.style.display = "none";
    chartLegend.innerHTML = "";
    // Destroy any existing chart
    if (pieChartInstance) {
      pieChartInstance.destroy();
      pieChartInstance = null;
    }
    return;
  }

  // We have data — hide the empty message, show the canvas
  chartEmpty.classList.remove("visible");
  pieChartCanvas.style.display = "block";

  // Assign colors: use the fixed category color if available,
  // otherwise fall back to the rotating palette for custom categories.
  var colors = labels.map(function (label, index) {
    return categoryColors[label] || chartColors[index % chartColors.length];
  });

  // ── Destroy old chart before creating a new one ──
  // This is important! Chart.js will stack canvases if you don't do this.
  if (pieChartInstance) {
    pieChartInstance.destroy();
    pieChartInstance = null;
  }

  // ── Create the new pie chart ──
  pieChartInstance = new Chart(pieChartCanvas, {
    type: "doughnut",  // "doughnut" looks cleaner than "pie"
    data: {
      labels: labels,
      datasets: [{
        data:            values,
        backgroundColor: colors,
        borderWidth:     2,
        borderColor:     "transparent",
        hoverOffset:     8
      }]
    },
    options: {
      responsive:          true,
      maintainAspectRatio: true,
      cutout:              "60%",  // The hole in the middle
      plugins: {
        legend: {
          display: false  // We build our own legend below
        },
        tooltip: {
          callbacks: {
            // Custom tooltip: show category, amount, and percentage
            label: function (context) {
              var value = context.parsed;
              var pct   = total > 0 ? ((value / total) * 100).toFixed(1) : 0;
              return " " + context.label + ": " + formatCurrency(value) + " (" + pct + "%)";
            }
          }
        }
      }
    }
  });

  // ── Build the custom legend ──
  renderChartLegend(labels, values, colors, total);
}

/**
 * Build the legend list below the chart.
 */
function renderChartLegend(labels, values, colors, total) {
  chartLegend.innerHTML = "";

  labels.forEach(function (label, index) {
    var value = values[index];
    var pct   = total > 0 ? ((value / total) * 100).toFixed(1) : 0;

    var li = document.createElement("li");
    li.className = "chart-legend-item";

    li.innerHTML =
      '<span class="legend-dot" style="background-color:' + colors[index] + '"></span>' +
      '<span class="legend-label">' + escapeHTML(label) + '</span>' +
      '<span class="legend-value">' + formatCurrency(value) + '</span>' +
      '<span class="legend-pct">' + pct + '%</span>';

    chartLegend.appendChild(li);
  });
}


/* ──────────────────────────────────────────────
   SECTION 11: RENDER ALL
   Call all render functions together.
   This is the main "refresh" function.
────────────────────────────────────────────── */

function renderAll() {
  renderSummary();
  renderTransactionList();
  renderChart();
}


/* ──────────────────────────────────────────────
   SECTION 12: SORT & FILTER CONTROLS
────────────────────────────────────────────── */

// Re-render the list whenever sort or filter changes
sortSelect.addEventListener("change", function () {
  renderTransactionList();
});

filterSelect.addEventListener("change", function () {
  renderTransactionList();
});


/* ──────────────────────────────────────────────
   SECTION 13: CHART TYPE TOGGLE (Expense / Income)
────────────────────────────────────────────── */

btnChartExpense.addEventListener("click", function () {
  activeChartType = "expense";
  // Update active button styles
  btnChartExpense.classList.add("btn--active");
  btnChartIncome.classList.remove("btn--active");
  renderChart();
});

btnChartIncome.addEventListener("click", function () {
  activeChartType = "income";
  btnChartIncome.classList.add("btn--active");
  btnChartExpense.classList.remove("btn--active");
  renderChart();
});


/* ──────────────────────────────────────────────
   SECTION 14: DARK MODE TOGGLE
────────────────────────────────────────────── */

darkModeToggle.addEventListener("click", function () {
  // Toggle the "dark" class on the body element
  var isDark = document.body.classList.toggle("dark");
  // Save the preference so it persists on next visit
  saveDarkMode(isDark);
});


/* ──────────────────────────────────────────────
   SECTION 15: MODAL (Confirmation Dialog)
   A reusable confirm dialog for delete actions.
────────────────────────────────────────────── */

// Stores the function to call when the user confirms
var pendingConfirmAction = null;

/**
 * Open the modal with a custom message and confirm callback.
 * @param {string}   title    - The modal heading
 * @param {string}   message  - The body text
 * @param {Function} onConfirm - Called when user clicks "Confirm"
 */
function openModal(title, message, onConfirm) {
  document.getElementById("modalTitle").textContent = title;
  modalBody.textContent    = message;
  pendingConfirmAction      = onConfirm;
  modalOverlay.hidden       = false;
}

/**
 * Close the modal without doing anything.
 */
function closeModal() {
  modalOverlay.hidden      = true;
  pendingConfirmAction      = null;
}

// "Confirm" button — run the pending action then close
modalConfirm.addEventListener("click", function () {
  if (pendingConfirmAction) {
    pendingConfirmAction();
  }
  closeModal();
});

// "Cancel" button — just close
modalCancel.addEventListener("click", closeModal);

// Clicking the dark overlay background also closes the modal
modalOverlay.addEventListener("click", function (event) {
  // Only close if the click was on the overlay itself, not the modal box
  if (event.target === modalOverlay) {
    closeModal();
  }
});

// Pressing Escape closes the modal
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape" && !modalOverlay.hidden) {
    closeModal();
  }
});


/* ──────────────────────────────────────────────
   SECTION 16: UTILITY FUNCTIONS
   Small helper functions used throughout the code.
────────────────────────────────────────────── */

/**
 * Format a number as a dollar currency string.
 * e.g. 1234.5 → "$1,234.50"
 */
function formatCurrency(amount) {
  return "$" + Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Format an ISO date string (YYYY-MM-DD) into a readable format.
 * e.g. "2026-05-01" → "May 1, 2026"
 *
 * We add "T00:00:00" to avoid timezone offset issues that can
 * cause the date to appear one day earlier in some browsers.
 */
function formatDate(isoDate) {
  var date = new Date(isoDate + "T00:00:00");
  return date.toLocaleDateString("en-US", {
    year:  "numeric",
    month: "short",
    day:   "numeric"
  });
}

/**
 * Escape special HTML characters to prevent XSS.
 * This is important when inserting user-typed text into innerHTML.
 * e.g. "<script>" becomes "&lt;script&gt;"
 */
function escapeHTML(str) {
  var div = document.createElement("div");
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

/**
 * Set the date input to today's date.
 * This is a convenience so the user doesn't have to pick a date every time.
 */
function setTodayDate() {
  var today = new Date();
  // Format as YYYY-MM-DD (required by <input type="date">)
  var yyyy  = today.getFullYear();
  var mm    = String(today.getMonth() + 1).padStart(2, "0"); // Months are 0-indexed
  var dd    = String(today.getDate()).padStart(2, "0");
  inputDate.value = yyyy + "-" + mm + "-" + dd;
}


/* ──────────────────────────────────────────────
   SECTION 17: INITIALISE THE APP
   This runs once when the page first loads.
────────────────────────────────────────────── */

function init() {
  // 1. Apply dark mode preference before anything renders (avoids flash)
  loadDarkMode();

  // 2. Load saved transactions from localStorage
  loadTransactions();

  // 3. Set today's date in the form
  setTodayDate();

  // 4. Populate the category dropdown for the default type ("expense")
  populateCategoryDropdown(selectType.value);

  // 5. Render everything
  renderAll();
}

// Kick off the app
init();
