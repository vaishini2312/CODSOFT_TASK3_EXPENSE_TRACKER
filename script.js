(() => {
  "use strict";

  const STORAGE = {
    transactions: "pennywise.transactions.v1",
    budgets: "pennywise.budgets.v1",
    settings: "pennywise.settings.v1"
  };
  const EXPENSE_CATEGORIES = ["Food", "Shopping", "Transportation", "Education", "Healthcare", "Entertainment", "Bills & Utilities", "Rent", "Travel", "Other Expenses"];
  const INCOME_CATEGORIES = ["Salary", "Freelance", "Business", "Investments", "Other Income"];
  const CATEGORY_COLORS = ["#6c8cf5", "#f29b73", "#42b883", "#aa87eb", "#e7bb55", "#63b6cf", "#ed7d9c", "#88a963", "#a38d80", "#72819a"];
  const CATEGORY_ICONS = {
    Salary: "briefcase-business", Freelance: "laptop", Business: "store", Investments: "chart-no-axes-combined", "Other Income": "circle-dollar-sign",
    Food: "utensils", Shopping: "shopping-bag", Transportation: "car-front", Education: "book-open", Healthcare: "heart-pulse",
    Entertainment: "clapperboard", "Bills & Utilities": "receipt-text", Rent: "house", Travel: "plane", "Other Expenses": "ellipsis"
  };
  const $ = (id) => document.getElementById(id);
  const currentMonth = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  };
  const localDateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const categoriesFor = (type) => type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const allCategories = () => [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
  const clone = (value) => JSON.parse(JSON.stringify(value));

  const storageRead = (key, fallback) => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? { value: fallback, missing: true } : { value: JSON.parse(raw), missing: false };
    } catch (error) {
      return { value: fallback, missing: false, error };
    }
  };
  const transactionStorage = storageRead(STORAGE.transactions, null);
  const budgetStorage = storageRead(STORAGE.budgets, {});
  const settingsStorage = storageRead(STORAGE.settings, {});
  const currencyList = ["INR", "USD", "EUR", "GBP", "CAD", "AUD", "JPY", "SGD"];
  const state = {
    transactions: Array.isArray(transactionStorage.value) ? transactionStorage.value.filter(isValidStoredTransaction) : [],
    budgets: normalizeBudgets(budgetStorage.value),
    settings: {
      currency: currencyList.includes(settingsStorage.value && settingsStorage.value.currency) ? settingsStorage.value.currency : "INR",
      theme: settingsStorage.value && settingsStorage.value.theme === "dark" ? "dark" : "light"
    },
    month: currentMonth(),
    page: "dashboard",
    transactionPage: 1,
    pageSize: 8,
    charts: {},
    demoExists: false
  };
  state.demoExists = state.transactions.some((transaction) => transaction.isDemo);

  function isValidStoredTransaction(item) {
    return item && typeof item === "object" && typeof item.id === "string" &&
      typeof item.title === "string" && Number.isFinite(Number(item.amount)) && Number(item.amount) > 0 &&
      (item.type === "income" || item.type === "expense") && typeof item.category === "string" &&
      typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date);
  }

  function normalizeBudgets(value) {
    const result = { monthly: {}, categories: {} };
    if (!value || typeof value !== "object") return result;
    if (value.monthly && typeof value.monthly === "object") {
      Object.entries(value.monthly).forEach(([month, amount]) => {
        if (/^\d{4}-\d{2}$/.test(month) && Number.isFinite(Number(amount)) && Number(amount) >= 0) result.monthly[month] = Number(amount);
      });
    }
    if (value.categories && typeof value.categories === "object") {
      Object.entries(value.categories).forEach(([category, amount]) => {
        if (EXPENSE_CATEGORIES.includes(category) && Number.isFinite(Number(amount)) && Number(amount) > 0) result.categories[category] = Number(amount);
      });
    }
    return result;
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      notify("Could not save your changes. Check available browser storage.", "error");
      return false;
    }
  }

  function persistTransactions() { return save(STORAGE.transactions, state.transactions); }
  function persistBudgets() { return save(STORAGE.budgets, state.budgets); }
  function persistSettings() { return save(STORAGE.settings, state.settings); }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function amount(value) {
    const number = Number(value) || 0;
    try {
      return new Intl.NumberFormat(navigator.language || "en-IN", {
        style: "currency",
        currency: state.settings.currency,
        maximumFractionDigits: state.settings.currency === "JPY" ? 0 : 2
      }).format(number);
    } catch (error) {
      return `${state.settings.currency} ${number.toFixed(2)}`;
    }
  }

  function currencySymbol() {
    try {
      return new Intl.NumberFormat(navigator.language || "en-IN", { style: "currency", currency: state.settings.currency })
        .formatToParts(0).find((part) => part.type === "currency").value;
    } catch (error) {
      return state.settings.currency;
    }
  }

  function notify(message, type) {
    const toast = document.createElement("div");
    toast.className = `toast ${type || "success"}`;
    const icon = type === "error" ? "circle-alert" : type === "info" ? "info" : "circle-check";
    toast.innerHTML = `<i data-lucide="${icon}"></i><span>${escapeHtml(message)}</span>`;
    $("toastRegion").appendChild(toast);
    renderIcons(toast);
    window.setTimeout(() => toast.remove(), 4000);
  }

  function renderIcons(target) {
    if (window.lucide) window.lucide.createIcons({ root: target || document });
  }

  function categoryIcon(category) {
    return CATEGORY_ICONS[category] || "circle-dollar-sign";
  }

  function iconMarkup(category) {
    return `<i data-lucide="${categoryIcon(category)}"></i>`;
  }

  function sortTransactions(list) {
    return [...list].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  function monthTransactions(month, type) {
    return state.transactions.filter((transaction) => transaction.date.slice(0, 7) === month && (!type || transaction.type === type));
  }

  function total(list, type) {
    return list.reduce((sum, transaction) => sum + (type && transaction.type !== type ? 0 : Number(transaction.amount)), 0);
  }

  function aggregateByCategory(transactions) {
    const grouped = {};
    transactions.filter((item) => item.type === "expense").forEach((item) => {
      grouped[item.category] = (grouped[item.category] || 0) + Number(item.amount);
    });
    return Object.entries(grouped).sort((a, b) => b[1] - a[1]);
  }

  function monthLabel(month, options) {
    const [year, monthNumber] = month.split("-").map(Number);
    return new Intl.DateTimeFormat(navigator.language || "en-IN", options || { month: "short", year: "2-digit" })
      .format(new Date(year, monthNumber - 1, 1));
  }

  function relativeMonth(month, offset) {
    const [year, monthNumber] = month.split("-").map(Number);
    const date = new Date(year, monthNumber - 1 + offset, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function compareText(current, previous, label) {
    if (!previous && !current) return "No activity this month";
    if (!previous) return `${label}: new activity`;
    const percentage = ((current - previous) / previous) * 100;
    if (!Number.isFinite(percentage)) return `${label}: new activity`;
    const direction = percentage > 0 ? "up" : percentage < 0 ? "down" : "unchanged";
    return `${Math.abs(percentage).toFixed(0)}% ${direction} vs last month`;
  }

  function setComparison(id, text, favorableWhenUp, current, previous) {
    const element = $(id);
    if (!element) return;
    element.textContent = text;
    element.className = "trend-neutral";
    if (previous > 0 && current !== previous) {
      const favorable = (current > previous) === favorableWhenUp;
      element.className = favorable ? "trend-positive" : "trend-negative";
    }
  }

  function init() {
    const corrupted = [transactionStorage, budgetStorage, settingsStorage].some((item) => item.error);
    if (transactionStorage.missing) {
      state.transactions = createDemoTransactions();
      state.demoExists = true;
      persistTransactions();
    } else if (!Array.isArray(transactionStorage.value)) {
      state.transactions = [];
      persistTransactions();
    }
    bindEvents();
    initializeControls();
    applyTheme();
    renderAll();
    setText("todayLabel", new Intl.DateTimeFormat(navigator.language || "en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date()));
    setText("pageTitle", greeting());
    if (corrupted) notify("Some saved data was unreadable. The app opened safely with available data.", "error");
    if (state.demoExists && transactionStorage.missing) notify("A few sample transactions are ready to explore. Remove them any time in Settings.", "info");
  }

  function greeting() {
    const hour = new Date().getHours();
    const phrase = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    return `${phrase} ✦`;
  }

  function createDemoTransactions() {
    const today = new Date();
    const createDate = (offset, day) => {
      const date = new Date(today.getFullYear(), today.getMonth() + offset, Math.min(day, new Date(today.getFullYear(), today.getMonth() + offset + 1, 0).getDate()));
      return localDateString(date);
    };
    const samples = [
      ["Monthly salary", "Salary", 72000, "income", 0, 1, "Bank transfer", "Monthly take-home pay"],
      ["Apartment rent", "Rent", 18000, "expense", 0, 3, "Bank transfer", ""],
      ["Grocery run", "Food", 2450, "expense", 0, 5, "UPI", "Weekly groceries"],
      ["Freelance project", "Freelance", 12500, "income", 0, 9, "Bank transfer", "Website design"],
      ["Metro card", "Transportation", 850, "expense", 0, 10, "UPI", ""],
      ["Electricity bill", "Bills & Utilities", 1680, "expense", 0, 12, "UPI", ""],
      ["Dinner with friends", "Food", 1240, "expense", 0, 14, "Card", ""],
      ["Book purchase", "Education", 890, "expense", -1, 8, "Card", ""],
      ["Monthly salary", "Salary", 72000, "income", -1, 1, "Bank transfer", ""],
      ["Weekend trip", "Travel", 3400, "expense", -2, 17, "Card", ""],
      ["Monthly salary", "Salary", 68000, "income", -2, 1, "Bank transfer", ""]
    ];
    return samples.map(([title, category, value, type, offset, day, payment, description], index) => ({
      id: `demo-${Date.now()}-${index}`,
      title, category, amount: value, type, date: createDate(offset, day), payment, description, isDemo: true,
      createdAt: new Date().toISOString()
    }));
  }

  function initializeControls() {
    ["dashboardMonth", "budgetMonth", "analyticsMonth", "insightsMonth"].forEach((id) => { $(id).value = state.month; });
    $("reportYear").value = String(new Date().getFullYear());
    $("currencySelect").value = state.settings.currency;
    $("themeSelect").value = state.settings.theme;
    $("formCurrencySymbol").textContent = currencySymbol();
    $("budgetCurrencySymbol").textContent = currencySymbol();
    populateTransactionCategories("expense");
    populateCategoryFilter();
    populateBudgetCategorySelect();
    updateDemoControls();
  }

  function bindEvents() {
    document.addEventListener("click", (event) => {
      const pageButton = event.target.closest("[data-page]");
      if (pageButton) {
        event.preventDefault();
        navigate(pageButton.dataset.page);
        return;
      }
      const actionButton = event.target.closest("[data-action]");
      if (actionButton && actionButton.dataset.action === "add") {
        openTransactionModal();
        return;
      }
      const closeButton = event.target.closest("[data-close-modal]");
      if (closeButton) closeModals();
    });
    $("themeToggle").addEventListener("click", toggleTheme);
    $("themeToggleMobile").addEventListener("click", toggleTheme);
    $("menuToggle").addEventListener("click", () => document.body.classList.add("nav-open"));
    $("mobileScrim").addEventListener("click", () => document.body.classList.remove("nav-open"));
    $("transactionForm").addEventListener("submit", submitTransaction);
    document.querySelectorAll(".type-option").forEach((button) => button.addEventListener("click", () => setTransactionType(button.dataset.type)));
    $("searchInput").addEventListener("input", resetAndRenderTransactions);
    ["typeFilter", "categoryFilter", "dateFrom", "dateTo"].forEach((id) => $(id).addEventListener("change", resetAndRenderTransactions));
    $("clearFilters").addEventListener("click", clearFilters);
    $("transactionRows").addEventListener("click", handleTransactionAction);
    $("prevPage").addEventListener("click", () => changePage(-1));
    $("nextPage").addEventListener("click", () => changePage(1));
    ["dashboardMonth", "budgetMonth", "analyticsMonth", "insightsMonth"].forEach((id) => {
      $(id).addEventListener("change", (event) => {
        if (!event.target.value) event.target.value = currentMonth();
        if (id === "dashboardMonth") {
          state.month = event.target.value;
          $("budgetMonth").value = state.month;
          renderDashboard();
          renderBudgets();
        }
        if (id === "budgetMonth") {
          state.month = event.target.value;
          $("dashboardMonth").value = state.month;
          renderDashboard();
          renderBudgets();
        }
        if (id === "analyticsMonth") renderAnalytics(event.target.value);
        if (id === "insightsMonth") renderInsights(event.target.value);
      });
    });
    $("editTotalBudget").addEventListener("click", () => openBudgetModal("monthly"));
    $("addCategoryBudget").addEventListener("click", () => openBudgetModal("category"));
    $("categoryBudgetsList").addEventListener("click", handleCategoryBudgetAction);
    $("budgetForm").addEventListener("submit", saveBudget);
    $("currencySelect").addEventListener("change", changeCurrency);
    $("themeSelect").addEventListener("change", (event) => setTheme(event.target.value));
    $("exportCsv").addEventListener("click", exportTransactionsCsv);
    $("exportJson").addEventListener("click", exportBackup);
    $("restoreJson").addEventListener("click", () => $("restoreFile").click());
    $("restoreFile").addEventListener("change", restoreBackup);
    $("clearData").addEventListener("click", clearTransactions);
    $("removeDemo").addEventListener("click", removeDemoData);
    $("monthlyReport").addEventListener("click", exportMonthlyReport);
    $("yearlyReport").addEventListener("click", exportYearlyReport);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeModals();
        document.body.classList.remove("nav-open");
      }
    });
    ["transactionModal", "budgetModal"].forEach((id) => $(id).addEventListener("click", (event) => {
      if (event.target === $(id)) closeModals();
    }));
  }

  function navigate(page) {
    const validPages = ["dashboard", "transactions", "budgets", "analytics", "insights", "settings"];
    if (!validPages.includes(page)) return;
    state.page = page;
    document.querySelectorAll(".page-section").forEach((section) => section.classList.toggle("active", section.id === `page-${page}`));
    document.querySelectorAll(".nav-link[data-page]").forEach((button) => button.classList.toggle("active", button.dataset.page === page));
    const titles = {
      dashboard: ["YOUR FINANCES AT A GLANCE", greeting()],
      transactions: ["YOUR ACTIVITY", "Transactions"],
      budgets: ["A PLAN FOR YOUR MONEY", "Budgets"],
      analytics: ["UNDERSTAND YOUR PATTERNS", "Analytics"],
      insights: ["A LITTLE MORE CLARITY", "Financial insights"],
      settings: ["YOUR PREFERENCES", "Settings"]
    };
    $("pageEyebrow").textContent = titles[page][0];
    $("pageTitle").textContent = titles[page][1];
    document.body.classList.remove("nav-open");
    if (page === "transactions") renderTransactions();
    if (page === "budgets") renderBudgets();
    if (page === "analytics") renderAnalytics($("analyticsMonth").value || state.month);
    if (page === "insights") renderInsights($("insightsMonth").value || state.month);
    renderIcons();
  }

  function renderAll() {
    renderDashboard();
    renderTransactions();
    renderBudgets();
    renderAnalytics($("analyticsMonth").value || state.month);
    renderInsights($("insightsMonth").value || state.month);
    updateDemoControls();
    renderIcons();
  }

  function renderDashboard() {
    const allIncome = total(state.transactions, "income");
    const allExpenses = total(state.transactions, "expense");
    const balance = allIncome - allExpenses;
    setText("balanceValue", amount(balance));
    setText("incomeValue", amount(allIncome));
    setText("expenseValue", amount(allExpenses));
    setText("savingsValue", amount(balance));
    const previousMonth = relativeMonth(state.month, -1);
    const currentIncome = total(monthTransactions(state.month), "income");
    const previousIncome = total(monthTransactions(previousMonth), "income");
    const currentExpenses = total(monthTransactions(state.month), "expense");
    const previousExpenses = total(monthTransactions(previousMonth), "expense");
    setComparison("incomeChange", compareText(currentIncome, previousIncome, "Income"), true, currentIncome, previousIncome);
    setComparison("expenseChange", compareText(currentExpenses, previousExpenses, "Spending"), false, currentExpenses, previousExpenses);
    setText("balanceChange", `${monthLabel(state.month, { month: "long", year: "numeric" })} net: ${amount(currentIncome - currentExpenses)}`);
    setText("savingsChange", "Income minus expenses");
    renderIncomeExpenseChart();
    renderCategoryChart();
    renderRecentTransactions();
    renderBudgetPreview();
    renderIcons();
  }

  function renderIncomeExpenseChart() {
    const labels = [];
    const income = [];
    const expenses = [];
    for (let offset = -5; offset <= 0; offset += 1) {
      const month = relativeMonth(state.month, offset);
      labels.push(monthLabel(month));
      income.push(total(monthTransactions(month), "income"));
      expenses.push(total(monthTransactions(month), "expense"));
    }
    const hasData = income.some((value) => value > 0) || expenses.some((value) => value > 0);
    setChartEmpty("incomeChartEmpty", "incomeExpenseChart", !hasData);
    if (!hasData || !window.Chart) return;
    const chartColors = chartTextColors();
    const data = {
      labels,
      datasets: [
        { label: "Income", data: income, backgroundColor: "#71c592", borderRadius: 5, maxBarThickness: 19 },
        { label: "Expenses", data: expenses, backgroundColor: "#f29388", borderRadius: 5, maxBarThickness: 19 }
      ]
    };
    const options = {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${amount(context.raw)}` } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: chartColors.muted, font: { size: 9 } }, border: { display: false } },
        y: { beginAtZero: true, grid: { color: chartColors.grid }, ticks: { color: chartColors.muted, font: { size: 9 }, maxTicksLimit: 5, callback: compactAmount }, border: { display: false } }
      }
    };
    updateChart("incomeExpense", $("incomeExpenseChart"), { type: "bar", data, options });
  }

  function renderCategoryChart() {
    const grouped = aggregateByCategory(monthTransactions(state.month));
    const labels = grouped.map(([category]) => category);
    const values = grouped.map(([, value]) => value);
    const hasData = values.length > 0;
    setChartEmpty("categoryChartEmpty", "categoryChart", !hasData);
    $("categoryLegend").innerHTML = grouped.slice(0, 4).map(([category, value], index) => `
      <div class="legend-row"><span class="legend-name"><span class="legend-color" style="background:${CATEGORY_COLORS[index % CATEGORY_COLORS.length]}"></span>${escapeHtml(category)}</span><strong>${amount(value)}</strong></div>`).join("");
    if (!hasData || !window.Chart) return;
    updateChart("category", $("categoryChart"), {
      type: "doughnut",
      data: { labels, datasets: [{ data: values, backgroundColor: labels.map((_, index) => CATEGORY_COLORS[index % CATEGORY_COLORS.length]), borderWidth: 0, hoverOffset: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "74%", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => `${context.label}: ${amount(context.raw)}` } } } }
    });
  }

  function renderRecentTransactions() {
    const recent = sortTransactions(state.transactions).slice(0, 4);
    $("recentTransactions").innerHTML = recent.length ? recent.map((transaction) => `
      <div class="recent-item"><span class="transaction-avatar">${iconMarkup(transaction.category)}</span><span class="transaction-summary"><strong>${escapeHtml(transaction.title)}</strong><span>${escapeHtml(transaction.category)} · ${formatDate(transaction.date)}</span></span><strong class="transaction-amount ${transaction.type}">${transaction.type === "income" ? "+" : "−"}${amount(transaction.amount)}</strong></div>`).join("") :
      `<div class="empty-recent">Nothing here yet. Add a transaction to get started.</div>`;
  }

  function renderBudgetPreview() {
    $("budgetPreviewMonth").textContent = monthLabel(state.month, { month: "long", year: "numeric" });
    const budget = state.budgets.monthly[state.month] || 0;
    const spent = total(monthTransactions(state.month), "expense");
    if (!budget) {
      $("budgetPreviewContent").innerHTML = `<div class="budget-empty"><p>Give your spending a helpful monthly limit.</p><button class="button button-secondary" data-page="budgets"><i data-lucide="plus"></i>Set a budget</button></div>`;
    } else {
      const percentage = spent / budget * 100;
      const stateClass = percentage >= 100 ? "over" : percentage >= 80 ? "warning" : "";
      const remaining = budget - spent;
      $("budgetPreviewContent").innerHTML = `<div class="budget-preview-body"><div class="budget-preview-title"><strong>${amount(budget)}</strong><span>${percentage.toFixed(0)}% used</span></div><div class="progress-track"><span class="${stateClass}" style="width:${Math.min(percentage, 100)}%"></span></div><div class="budget-preview-foot"><span>${amount(spent)} spent</span><strong>${remaining >= 0 ? `${amount(remaining)} left` : `${amount(Math.abs(remaining))} over`}</strong></div></div>`;
    }
    renderIcons();
  }

  function renderTransactions() {
    const query = $("searchInput").value.trim().toLocaleLowerCase();
    const type = $("typeFilter").value;
    const category = $("categoryFilter").value;
    const dateFrom = $("dateFrom").value;
    const dateTo = $("dateTo").value;
    const filtered = sortTransactions(state.transactions).filter((transaction) =>
      (!query || `${transaction.title} ${transaction.category} ${transaction.description || ""} ${transaction.payment || ""}`.toLocaleLowerCase().includes(query)) &&
      (type === "all" || transaction.type === type) &&
      (category === "all" || transaction.category === category) &&
      (!dateFrom || transaction.date >= dateFrom) &&
      (!dateTo || transaction.date <= dateTo)
    );
    const pageCount = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    state.transactionPage = Math.min(state.transactionPage, pageCount);
    const start = (state.transactionPage - 1) * state.pageSize;
    const current = filtered.slice(start, start + state.pageSize);
    $("transactionRows").innerHTML = current.map((transaction) => `
      <tr>
        <td><span class="table-transaction"><span class="transaction-avatar">${iconMarkup(transaction.category)}</span><span><strong>${escapeHtml(transaction.title)}</strong><small>${escapeHtml(transaction.description || (transaction.isDemo ? "Sample transaction" : ""))}</small></span></span></td>
        <td>${escapeHtml(transaction.category)}</td><td>${formatDate(transaction.date)}</td><td>${escapeHtml(transaction.payment || "Other")}</td>
        <td><span class="type-pill ${transaction.type}">${transaction.type === "income" ? "Income" : "Expense"}</span></td>
        <td class="amount-cell ${transaction.type}">${transaction.type === "income" ? "+" : "−"}${amount(transaction.amount)}</td>
        <td><span class="row-actions"><button class="row-action" data-edit="${escapeHtml(transaction.id)}" aria-label="Edit ${escapeHtml(transaction.title)}" title="Edit">${iconMarkup("Other Expenses").replace("ellipsis", "pencil")}</button><button class="row-action delete" data-delete="${escapeHtml(transaction.id)}" aria-label="Delete ${escapeHtml(transaction.title)}" title="Delete"><i data-lucide="trash-2"></i></button></span></td>
      </tr>`).join("");
    $("transactionEmpty").classList.toggle("hidden", filtered.length > 0);
    $("transactionRows").closest("table").classList.toggle("hidden", filtered.length === 0);
    setText("transactionCount", `${filtered.length} transaction${filtered.length === 1 ? "" : "s"}`);
    setText("pageIndicator", `${state.transactionPage} / ${pageCount}`);
    $("prevPage").disabled = state.transactionPage <= 1;
    $("nextPage").disabled = state.transactionPage >= pageCount;
    $("prevPage").style.opacity = $("prevPage").disabled ? ".45" : "1";
    $("nextPage").style.opacity = $("nextPage").disabled ? ".45" : "1";
    renderIcons();
  }

  function populateCategoryFilter() {
    const selected = $("categoryFilter").value || "all";
    $("categoryFilter").innerHTML = `<option value="all">All categories</option>${allCategories().map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}`;
    $("categoryFilter").value = allCategories().includes(selected) ? selected : "all";
  }

  function resetAndRenderTransactions() {
    state.transactionPage = 1;
    renderTransactions();
  }

  function clearFilters() {
    $("searchInput").value = "";
    $("typeFilter").value = "all";
    $("categoryFilter").value = "all";
    $("dateFrom").value = "";
    $("dateTo").value = "";
    resetAndRenderTransactions();
  }

  function changePage(delta) {
    state.transactionPage += delta;
    renderTransactions();
  }

  function handleTransactionAction(event) {
    const edit = event.target.closest("[data-edit]");
    const remove = event.target.closest("[data-delete]");
    if (edit) {
      const transaction = state.transactions.find((item) => item.id === edit.dataset.edit);
      if (transaction) openTransactionModal(transaction);
    } else if (remove) {
      const transaction = state.transactions.find((item) => item.id === remove.dataset.delete);
      if (transaction && window.confirm(`Delete “${transaction.title}”? This cannot be undone.`)) {
        state.transactions = state.transactions.filter((item) => item.id !== transaction.id);
        persistTransactions();
        state.demoExists = state.transactions.some((item) => item.isDemo);
        renderAll();
        notify("Transaction deleted.");
      }
    }
  }

  function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);
    return new Intl.DateTimeFormat(navigator.language || "en-IN", { day: "numeric", month: "short", year: "numeric" })
      .format(new Date(year, month - 1, day));
  }

  function populateTransactionCategories(type, selected) {
    $("transactionCategory").innerHTML = `<option value="">Select category</option>${categoriesFor(type).map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("")}`;
    if (selected && categoriesFor(type).includes(selected)) $("transactionCategory").value = selected;
  }

  function setTransactionType(type) {
    $("transactionType").value = type;
    document.querySelectorAll(".type-option").forEach((button) => button.classList.toggle("active", button.dataset.type === type));
    populateTransactionCategories(type);
    clearValidation();
  }

  function openTransactionModal(transaction) {
    $("transactionForm").reset();
    clearValidation();
    $("transactionId").value = transaction ? transaction.id : "";
    $("modalTitle").textContent = transaction ? "Edit transaction" : "Add transaction";
    $("submitTransactionLabel").textContent = transaction ? "Save changes" : "Save transaction";
    $("transactionTitle").value = transaction ? transaction.title : "";
    $("transactionAmount").value = transaction ? transaction.amount : "";
    $("transactionDate").value = transaction ? transaction.date : localDateString(new Date());
    $("transactionPayment").value = transaction ? transaction.payment || "Other" : "UPI";
    $("transactionDescription").value = transaction ? transaction.description || "" : "";
    $("formCurrencySymbol").textContent = currencySymbol();
    const type = transaction ? transaction.type : "expense";
    $("transactionType").value = type;
    document.querySelectorAll(".type-option").forEach((button) => button.classList.toggle("active", button.dataset.type === type));
    populateTransactionCategories(type, transaction && transaction.category);
    $("transactionModal").classList.remove("hidden");
    window.setTimeout(() => $("transactionTitle").focus(), 40);
  }

  function clearValidation() {
    ["titleError", "amountError", "categoryError", "dateError"].forEach((id) => setText(id, ""));
  }

  function validateTransaction() {
    clearValidation();
    let valid = true;
    const title = $("transactionTitle").value.trim();
    const amountValue = Number($("transactionAmount").value);
    const category = $("transactionCategory").value;
    const date = $("transactionDate").value;
    if (!title) { setText("titleError", "Please enter a transaction name."); valid = false; }
    if (!Number.isFinite(amountValue) || amountValue <= 0) { setText("amountError", "Amount must be greater than zero."); valid = false; }
    if (!categoriesFor($("transactionType").value).includes(category)) { setText("categoryError", "Please choose a category."); valid = false; }
    if (!date || !isValidDate(date)) { setText("dateError", "Please choose a valid date."); valid = false; }
    return valid;
  }

  function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function submitTransaction(event) {
    event.preventDefault();
    if (!validateTransaction()) return;
    const id = $("transactionId").value;
    const existing = id ? state.transactions.find((item) => item.id === id) : null;
    const transaction = {
      id: existing ? existing.id : `txn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: $("transactionTitle").value.trim(),
      amount: Number(Number($("transactionAmount").value).toFixed(2)),
      type: $("transactionType").value,
      category: $("transactionCategory").value,
      date: $("transactionDate").value,
      payment: $("transactionPayment").value,
      description: $("transactionDescription").value.trim(),
      isDemo: false,
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };
    if (existing) state.transactions = state.transactions.map((item) => item.id === existing.id ? transaction : item);
    else state.transactions.push(transaction);
    persistTransactions();
    state.demoExists = state.transactions.some((item) => item.isDemo);
    closeModals();
    renderAll();
    notify(existing ? "Transaction updated." : "Transaction added.");
  }

  function closeModals() {
    $("transactionModal").classList.add("hidden");
    $("budgetModal").classList.add("hidden");
  }

  function renderBudgets() {
    const month = $("budgetMonth").value || state.month;
    const budget = Number(state.budgets.monthly[month] || 0);
    const spent = total(monthTransactions(month), "expense");
    const percentage = budget > 0 ? spent / budget * 100 : 0;
    const remaining = budget - spent;
    setText("budgetTotalAmount", budget ? amount(budget) : "Not set");
    setText("budgetSpentAmount", amount(spent));
    setText("budgetSpentLabel", `${amount(spent)} spent`);
    setText("budgetRemainingLabel", budget ? (remaining >= 0 ? `${amount(remaining)} remaining` : `${amount(Math.abs(remaining))} over budget`) : "Set a budget to track");
    setText("budgetUtilization", budget ? `${percentage.toFixed(0)}%` : "—");
    setText("budgetUtilizationHint", budget ? "Of your monthly spending budget" : "Set a budget to see utilization");
    const progress = $("totalBudgetProgress");
    progress.style.width = `${Math.min(percentage, 100)}%`;
    progress.className = percentage >= 100 ? "over" : percentage >= 80 ? "warning" : "";
    const alert = $("budgetAlert");
    if (budget && percentage >= 80) {
      alert.classList.remove("hidden");
      alert.classList.toggle("over", percentage >= 100);
      alert.textContent = percentage >= 100
        ? `You’ve exceeded this budget by ${amount(spent - budget)}.`
        : `You’ve used ${percentage.toFixed(0)}% of this budget. ${amount(remaining)} remains.`;
    } else {
      alert.classList.add("hidden");
    }
    $("editTotalBudget").innerHTML = `${budget ? "Edit budget" : "Set budget"} <i data-lucide="pencil"></i>`;
    renderCategoryBudgets(month);
    renderIcons();
  }

  function renderCategoryBudgets(month) {
    const configured = Object.entries(state.budgets.categories).sort((a, b) => a[0].localeCompare(b[0]));
    if (!configured.length) {
      $("categoryBudgetsList").innerHTML = `<div class="empty-category-budgets">No category limits yet. Add one to keep a closer eye on a specific kind of spending.</div>`;
      return;
    }
    $("categoryBudgetsList").innerHTML = configured.map(([category, limit]) => {
      const spent = total(monthTransactions(month).filter((item) => item.category === category), "expense");
      const percentage = spent / limit * 100;
      const stateClass = percentage >= 100 ? "over" : percentage >= 80 ? "warning" : "";
      return `<div class="category-budget-row"><div class="category-budget-name">${escapeHtml(category)}<small>${percentage >= 100 ? "Limit exceeded" : percentage >= 80 ? "Approaching limit" : "Monthly limit"}</small></div><div class="category-budget-bar"><div class="progress-track"><span class="${stateClass}" style="width:${Math.min(percentage, 100)}%"></span></div></div><div class="category-budget-amount">${amount(spent)}<small>of ${amount(limit)}</small></div><button class="row-action category-budget-action" data-edit-budget="${escapeHtml(category)}" aria-label="Edit ${escapeHtml(category)} budget">${iconMarkup("Other Expenses").replace("ellipsis", "pencil")}</button></div>`;
    }).join("");
    renderIcons();
  }

  function populateBudgetCategorySelect() {
    const current = $("budgetCategorySelect").value;
    const available = EXPENSE_CATEGORIES.filter((category) => !state.budgets.categories[category] || category === $("budgetCategoryKey").value);
    $("budgetCategorySelect").innerHTML = available.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("");
    if (available.includes(current)) $("budgetCategorySelect").value = current;
  }

  function openBudgetModal(mode, category) {
    $("budgetForm").reset();
    $("budgetAmountError").textContent = "";
    $("budgetCategoryKey").value = category || "";
    const isCategory = mode === "category";
    $("categoryBudgetField").classList.toggle("hidden", !isCategory);
    $("budgetCurrencySymbol").textContent = currencySymbol();
    $("budgetAmountInput").value = category ? state.budgets.categories[category] || "" : (state.budgets.monthly[$("budgetMonth").value || state.month] || "");
    if (isCategory) {
      populateBudgetCategorySelect();
      if (category) $("budgetCategorySelect").value = category;
      $("budgetModalTitle").textContent = category ? "Edit category limit" : "Add category limit";
      $("budgetModalDescription").textContent = "Set a monthly spending limit for this category.";
      $("budgetAmountLabel").textContent = "Category limit amount";
    } else {
      $("budgetModalTitle").textContent = "Monthly spending budget";
      $("budgetModalDescription").textContent = `Set your spending target for ${monthLabel($("budgetMonth").value || state.month, { month: "long", year: "numeric" })}.`;
      $("budgetAmountLabel").textContent = "Monthly budget amount";
    }
    $("budgetModal").classList.remove("hidden");
    window.setTimeout(() => $("budgetAmountInput").focus(), 40);
  }

  function saveBudget(event) {
    event.preventDefault();
    const value = Number($("budgetAmountInput").value);
    if (!Number.isFinite(value) || value < 0) {
      $("budgetAmountError").textContent = "Please enter a valid amount.";
      return;
    }
    const categoryMode = !$("categoryBudgetField").classList.contains("hidden");
    if (categoryMode) {
      const category = $("budgetCategoryKey").value || $("budgetCategorySelect").value;
      if (!EXPENSE_CATEGORIES.includes(category)) {
        $("budgetAmountError").textContent = "Please choose an expense category.";
        return;
      }
      if (value === 0) delete state.budgets.categories[category];
      else state.budgets.categories[category] = value;
    } else {
      const month = $("budgetMonth").value || state.month;
      if (value === 0) delete state.budgets.monthly[month];
      else state.budgets.monthly[month] = value;
    }
    persistBudgets();
    closeModals();
    renderAll();
    notify(value ? "Budget saved." : "Budget removed.");
  }

  function handleCategoryBudgetAction(event) {
    const button = event.target.closest("[data-edit-budget]");
    if (!button) return;
    openBudgetModal("category", button.dataset.editBudget);
  }

  function renderAnalytics(month) {
    if (!month) month = state.month;
    const expenses = monthTransactions(month, "expense");
    const groups = aggregateByCategory(expenses);
    const expenseTotal = total(expenses);
    const previousTotal = total(monthTransactions(relativeMonth(month, -1), "expense"));
    setText("analyticsExpenseTotal", amount(expenseTotal));
    if (groups.length) {
      setText("highestCategory", groups[0][0]);
      setText("highestCategoryAmount", `${amount(groups[0][1])} · ${expenseTotal ? (groups[0][1] / expenseTotal * 100).toFixed(1) : 0}% of spending`);
      setText("lowestCategory", groups[groups.length - 1][0]);
      setText("lowestCategoryAmount", `${amount(groups[groups.length - 1][1])} · ${expenseTotal ? (groups[groups.length - 1][1] / expenseTotal * 100).toFixed(1) : 0}% of spending`);
    } else {
      setText("highestCategory", "—");
      setText("highestCategoryAmount", "No expenses recorded");
      setText("lowestCategory", "—");
      setText("lowestCategoryAmount", "No expenses recorded");
    }
    const comparison = $("monthlyComparison");
    const hint = $("monthlyComparisonHint");
    if (previousTotal > 0) {
      const difference = (expenseTotal - previousTotal) / previousTotal * 100;
      comparison.textContent = `${difference > 0 ? "+" : ""}${difference.toFixed(0)}%`;
      comparison.style.color = difference > 0 ? "var(--red)" : difference < 0 ? "var(--green)" : "var(--text-strong)";
      hint.textContent = `${difference > 0 ? "More" : difference < 0 ? "Less" : "Same"} spending than ${monthLabel(relativeMonth(month, -1), { month: "short", year: "numeric" })}`;
    } else if (expenseTotal > 0) {
      comparison.textContent = "New activity";
      comparison.style.color = "var(--text-strong)";
      hint.textContent = "No previous-month expenses to compare";
    } else {
      comparison.textContent = "—";
      comparison.style.color = "var(--text-strong)";
      hint.textContent = "Requires transaction data";
    }
    $("analyticsCategoryList").innerHTML = groups.map(([category, value], index) => `
      <div class="analytics-category-item"><span class="category-name"><span class="legend-color" style="background:${CATEGORY_COLORS[index % CATEGORY_COLORS.length]}"></span>${escapeHtml(category)}</span><strong>${amount(value)}</strong><span class="category-percent">${(value / expenseTotal * 100).toFixed(1)}%</span></div>`).join("");
    setChartEmpty("analyticsChartEmpty", "analyticsCategoryChart", !groups.length);
    if (groups.length && window.Chart) {
      updateChart("analyticsCategory", $("analyticsCategoryChart"), {
        type: "doughnut",
        data: { labels: groups.map(([category]) => category), datasets: [{ data: groups.map(([, value]) => value), backgroundColor: groups.map((_, index) => CATEGORY_COLORS[index % CATEGORY_COLORS.length]), borderWidth: 0, hoverOffset: 4 }] },
        options: { responsive: true, maintainAspectRatio: false, cutout: "70%", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => `${context.label}: ${amount(context.raw)}` } } } }
      });
    }
    renderTrendChart(month);
  }

  function renderTrendChart(month) {
    const months = [];
    for (let offset = -5; offset <= 0; offset += 1) months.push(relativeMonth(month, offset));
    const incomes = months.map((item) => total(monthTransactions(item), "income"));
    const expenses = months.map((item) => total(monthTransactions(item), "expense"));
    const hasData = incomes.some((value) => value > 0) || expenses.some((value) => value > 0);
    setChartEmpty("trendChartEmpty", "trendChart", !hasData);
    if (!hasData || !window.Chart) return;
    const colors = chartTextColors();
    updateChart("trend", $("trendChart"), {
      type: "line",
      data: { labels: months.map((item) => monthLabel(item)), datasets: [
        { label: "Income", data: incomes, borderColor: "#40b878", backgroundColor: "#40b87818", tension: .35, fill: true, pointRadius: 3, pointHoverRadius: 5 },
        { label: "Expenses", data: expenses, borderColor: "#ec716b", backgroundColor: "#ec716b14", tension: .35, fill: true, pointRadius: 3, pointHoverRadius: 5 }
      ] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { color: colors.muted, usePointStyle: true, pointStyle: "circle", boxWidth: 7, boxHeight: 7, padding: 18, font: { size: 9 } } }, tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${amount(context.raw)}` } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: colors.muted, font: { size: 9 } }, border: { display: false } },
          y: { beginAtZero: true, grid: { color: colors.grid }, ticks: { color: colors.muted, font: { size: 9 }, maxTicksLimit: 5, callback: compactAmount }, border: { display: false } }
        }
      }
    });
  }

  function renderInsights(month) {
    const transactions = monthTransactions(month);
    const income = total(transactions, "income");
    const expenses = total(transactions, "expense");
    const previousExpenses = total(monthTransactions(relativeMonth(month, -1), "expense"));
    const grouped = aggregateByCategory(transactions);
    const current = month === currentMonth();
    const [year, monthNumber] = month.split("-").map(Number);
    const numberOfDays = current ? new Date().getDate() : new Date(year, monthNumber, 0).getDate();
    const average = numberOfDays ? expenses / numberOfDays : 0;
    const savingsPercent = income > 0 ? (income - expenses) / income * 100 : null;

    if (!transactions.length) {
      $("insightsHighlight").innerHTML = `<span class="highlight-icon"><i data-lucide="sparkles"></i></span><div><h3>Nothing to analyze just yet</h3><p>Add transactions for ${escapeHtml(monthLabel(month, { month: "long", year: "numeric" }))} and your insights will appear here. No sample statistics or guesses.</p></div>`;
      $("insightsGrid").innerHTML = "";
      $("suggestionsList").innerHTML = `<div class="no-insights">There isn’t enough transaction data for recommendations for this month.</div>`;
      renderIcons();
      return;
    }
    let highlightTitle = "A good start: your activity is being tracked.";
    let highlightText = `${transactions.length} transaction${transactions.length === 1 ? "" : "s"} recorded in ${monthLabel(month, { month: "long", year: "numeric" })}.`;
    if (expenses > income && income > 0) {
      highlightTitle = "Your spending is higher than your income this month.";
      highlightText = `Expenses are ${amount(expenses - income)} more than recorded income. Review your category breakdown and budget to spot changes you can make.`;
    } else if (grouped.length) {
      highlightTitle = `${grouped[0][0]} is your biggest spending category.`;
      highlightText = `${amount(grouped[0][1])} went to ${grouped[0][0]} — ${expenses ? (grouped[0][1] / expenses * 100).toFixed(0) : 0}% of recorded expenses this month.`;
    } else if (income > 0) {
      highlightTitle = "Income is coming in, with no expenses recorded yet.";
      highlightText = `You’ve recorded ${amount(income)} in income for ${monthLabel(month, { month: "long", year: "numeric" })}. Add expenses to see a fuller financial picture.`;
    }
    $("insightsHighlight").innerHTML = `<span class="highlight-icon"><i data-lucide="${expenses > income && income > 0 ? "scale" : "sparkles"}"></i></span><div><h3>${escapeHtml(highlightTitle)}</h3><p>${escapeHtml(highlightText)}</p></div>`;
    const spendingComparison = previousExpenses > 0 ? `${expenses > previousExpenses ? "+" : ""}${((expenses - previousExpenses) / previousExpenses * 100).toFixed(0)}%` : (expenses > 0 ? "New" : "—");
    const comparisonDescription = previousExpenses > 0 ? `Compared with ${monthLabel(relativeMonth(month, -1), { month: "short" })}` : "No previous-month comparison";
    const insights = [
      ["Monthly income", amount(income), "Recorded income this month", "trending-up"],
      ["Monthly expenses", amount(expenses), "Recorded expenses this month", "trending-down"],
      ["Average daily expenses", amount(average), `Across ${numberOfDays} day${numberOfDays === 1 ? "" : "s"} in this month`, "calendar-days"],
      ["Savings rate", savingsPercent === null ? "—" : `${savingsPercent.toFixed(1)}%`, savingsPercent === null ? "Add income to calculate a rate" : "Income minus expenses, as % of income", "piggy-bank"],
      ["Spending vs last month", spendingComparison, comparisonDescription, "chart-no-axes-combined"],
      ["Top category", grouped.length ? grouped[0][0] : "—", grouped.length ? `${amount(grouped[0][1])} spent` : "No expenses recorded", "tag"]
    ];
    $("insightsGrid").innerHTML = insights.map(([label, value, description, icon]) => `<article class="panel insight-card"><div class="insight-card-top"><span>${escapeHtml(label)}</span><i data-lucide="${icon}"></i></div><strong>${escapeHtml(value)}</strong><p>${escapeHtml(description)}</p></article>`).join("");
    const suggestions = [];
    if (expenses > income && income > 0) suggestions.push("Your recorded expenses exceed income. Consider reviewing optional expenses and checking that all transactions are categorized correctly.");
    if (grouped.length && expenses > 0 && grouped[0][1] / expenses >= .4) suggestions.push(`${grouped[0][0]} accounts for ${Math.round(grouped[0][1] / expenses * 100)}% of your recorded spending. A category limit could help you keep it visible.`);
    const budget = Number(state.budgets.monthly[month] || 0);
    if (budget > 0 && expenses / budget >= .8) suggestions.push(`You’ve used ${Math.round(expenses / budget * 100)}% of your monthly budget. There is ${amount(Math.max(0, budget - expenses))} remaining.`);
    if (!expenses && income > 0) suggestions.push("No expenses are recorded for this month yet. Add them as they happen for more useful insights.");
    if (!suggestions.length && previousExpenses > 0 && expenses < previousExpenses) suggestions.push(`Recorded spending is down ${Math.round((previousExpenses - expenses) / previousExpenses * 100)}% from last month. Keep reviewing your trends to see what’s working.`);
    if (!suggestions.length) suggestions.push("Keep recording transactions consistently. More history makes month-to-month patterns and budget suggestions more useful.");
    $("suggestionsList").innerHTML = suggestions.map((suggestion) => `<div class="suggestion-row"><i data-lucide="check-circle-2"></i><span>${escapeHtml(suggestion)}</span></div>`).join("");
    renderIcons();
  }

  function chartTextColors() {
    const styles = getComputedStyle(document.body);
    return { muted: styles.getPropertyValue("--muted").trim() || "#8490a3", grid: styles.getPropertyValue("--line").trim() || "#e9edf3" };
  }

  function compactAmount(value) {
    const numeric = Number(value);
    if (numeric >= 10000000) return `${(numeric / 10000000).toFixed(1)}Cr`;
    if (numeric >= 100000) return `${(numeric / 100000).toFixed(1)}L`;
    if (numeric >= 1000) return `${(numeric / 1000).toFixed(0)}k`;
    return String(numeric);
  }

  function updateChart(key, canvas, config) {
    if (state.charts[key]) {
      state.charts[key].data = config.data;
      state.charts[key].options = config.options;
      state.charts[key].update("none");
    } else {
      state.charts[key] = new window.Chart(canvas.getContext("2d"), config);
    }
  }

  function setChartEmpty(emptyId, canvasId, empty) {
    const emptyElement = $(emptyId);
    const canvas = $(canvasId);
    emptyElement.classList.toggle("hidden", !empty);
    canvas.style.visibility = empty ? "hidden" : "visible";
  }

  function applyTheme() {
    document.body.classList.toggle("dark", state.settings.theme === "dark");
    const icon = state.settings.theme === "dark" ? "sun" : "moon";
    ["themeToggle", "themeToggleMobile"].forEach((id) => {
      $(id).innerHTML = `<i data-lucide="${icon}"></i>`;
      $(id).title = state.settings.theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    });
    $("themeSelect").value = state.settings.theme;
    document.querySelector('meta[name="theme-color"]').content = state.settings.theme === "dark" ? "#0c111b" : "#f5f7fb";
    renderIcons();
  }

  function setTheme(theme) {
    state.settings.theme = theme === "dark" ? "dark" : "light";
    persistSettings();
    applyTheme();
    renderDashboard();
    renderAnalytics($("analyticsMonth").value || state.month);
  }

  function toggleTheme() {
    setTheme(state.settings.theme === "dark" ? "light" : "dark");
  }

  function changeCurrency(event) {
    const currency = event.target.value;
    if (!currencyList.includes(currency)) return;
    state.settings.currency = currency;
    persistSettings();
    $("formCurrencySymbol").textContent = currencySymbol();
    $("budgetCurrencySymbol").textContent = currencySymbol();
    renderAll();
    notify("Currency preference updated.");
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(value) {
    let text = String(value == null ? "" : value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function rowsToCsv(rows) {
    return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  }

  function exportTransactionsCsv() {
    const rows = [["Date", "Name", "Type", "Category", "Amount", "Currency", "Payment method", "Description"]];
    sortTransactions(state.transactions).forEach((transaction) => rows.push([
      transaction.date, transaction.title, transaction.type, transaction.category,
      Number(transaction.amount).toFixed(2), state.settings.currency, transaction.payment || "", transaction.description || ""
    ]));
    downloadFile("pennywise-transactions.csv", rowsToCsv(rows), "text/csv");
    notify("Transaction CSV downloaded.");
  }

  function exportBackup() {
    const backup = {
      app: "Pennywise",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      transactions: state.transactions,
      budgets: state.budgets,
      settings: state.settings
    };
    downloadFile(`pennywise-backup-${localDateString(new Date())}.json`, JSON.stringify(backup, null, 2), "application/json");
    notify("Your JSON backup is ready.");
  }

  async function restoreBackup(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Backup files must be smaller than 5 MB.");
      const backup = JSON.parse(await file.text());
      const validated = validateBackup(backup);
      if (!window.confirm(`Restore ${validated.transactions.length} transactions from this backup? This replaces your current transactions and budgets.`)) return;
      state.transactions = validated.transactions;
      state.budgets = validated.budgets;
      state.settings = validated.settings;
      persistTransactions();
      persistBudgets();
      persistSettings();
      state.demoExists = state.transactions.some((item) => item.isDemo);
      initializeControls();
      applyTheme();
      renderAll();
      notify("Backup restored successfully.");
    } catch (error) {
      notify(error instanceof SyntaxError ? "That file is not valid JSON." : error.message || "Could not restore this backup.", "error");
    } finally {
      event.target.value = "";
    }
  }

  function validateBackup(backup) {
    if (!backup || typeof backup !== "object" || !Array.isArray(backup.transactions) || backup.transactions.length > 10000) {
      throw new Error("This is not a valid Pennywise backup.");
    }
    const ids = new Set();
    const transactions = backup.transactions.map((transaction) => {
      if (!isValidStoredTransaction(transaction) || !categoriesFor(transaction.type).includes(transaction.category) ||
        !isValidDate(transaction.date) || transaction.title.trim().length === 0 || transaction.title.length > 70 ||
        !Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) > 1000000000000 ||
        typeof transaction.payment !== "string" || (transaction.description != null && typeof transaction.description !== "string") ||
        ids.has(transaction.id)) {
        throw new Error("The backup contains an invalid transaction. Nothing was changed.");
      }
      ids.add(transaction.id);
      return {
        id: transaction.id, title: transaction.title, amount: Number(transaction.amount), type: transaction.type,
        category: transaction.category, date: transaction.date, payment: transaction.payment,
        description: transaction.description || "", isDemo: Boolean(transaction.isDemo), createdAt: transaction.createdAt || ""
      };
    });
    const settings = backup.settings && typeof backup.settings === "object" ? backup.settings : {};
    return {
      transactions,
      budgets: normalizeBudgets(backup.budgets),
      settings: {
        currency: currencyList.includes(settings.currency) ? settings.currency : "INR",
        theme: settings.theme === "dark" ? "dark" : "light"
      }
    };
  }

  function exportMonthlyReport() {
    const month = $("analyticsMonth").value || currentMonth();
    const monthItems = sortTransactions(monthTransactions(month));
    const income = total(monthItems, "income");
    const expenses = total(monthItems, "expense");
    const rows = [
      ["Pennywise monthly report", monthLabel(month, { month: "long", year: "numeric" })],
      ["Income", income.toFixed(2), state.settings.currency],
      ["Expenses", expenses.toFixed(2), state.settings.currency],
      ["Net savings", (income - expenses).toFixed(2), state.settings.currency],
      [],
      ["Category", "Expense amount", "Currency"]
    ];
    aggregateByCategory(monthItems).forEach(([category, value]) => rows.push([category, value.toFixed(2), state.settings.currency]));
    rows.push([], ["Date", "Name", "Type", "Category", "Amount", "Currency", "Payment method", "Description"]);
    monthItems.forEach((transaction) => rows.push([transaction.date, transaction.title, transaction.type, transaction.category, Number(transaction.amount).toFixed(2), state.settings.currency, transaction.payment || "", transaction.description || ""]));
    downloadFile(`pennywise-monthly-report-${month}.csv`, rowsToCsv(rows), "text/csv");
    notify("Monthly report downloaded.");
  }

  function exportYearlyReport() {
    const year = Number($("reportYear").value);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      notify("Choose a year between 2000 and 2100.", "error");
      return;
    }
    const rows = [["Month", "Income", "Expenses", "Net savings", "Currency"]];
    let annualIncome = 0;
    let annualExpenses = 0;
    for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
      const month = `${year}-${String(monthNumber).padStart(2, "0")}`;
      const records = monthTransactions(month);
      const income = total(records, "income");
      const expenses = total(records, "expense");
      annualIncome += income;
      annualExpenses += expenses;
      rows.push([monthLabel(month, { month: "long", year: "numeric" }), income.toFixed(2), expenses.toFixed(2), (income - expenses).toFixed(2), state.settings.currency]);
    }
    rows.push(["Annual total", annualIncome.toFixed(2), annualExpenses.toFixed(2), (annualIncome - annualExpenses).toFixed(2), state.settings.currency]);
    downloadFile(`pennywise-yearly-report-${year}.csv`, rowsToCsv(rows), "text/csv");
    notify("Yearly report downloaded.");
  }

  function updateDemoControls() {
    const demoCount = state.transactions.filter((transaction) => transaction.isDemo).length;
    $("removeDemo").disabled = demoCount === 0;
    $("removeDemo").style.opacity = demoCount === 0 ? ".5" : "1";
    $("demoDataHint").textContent = demoCount ? `${demoCount} sample transaction${demoCount === 1 ? "" : "s"} included in your history` : "No sample transactions in your history";
  }

  function removeDemoData() {
    const demoCount = state.transactions.filter((transaction) => transaction.isDemo).length;
    if (!demoCount) {
      notify("There are no demo transactions to remove.", "info");
      return;
    }
    if (!window.confirm(`Remove ${demoCount} sample transaction${demoCount === 1 ? "" : "s"}? Your own transactions will stay.`)) return;
    state.transactions = state.transactions.filter((transaction) => !transaction.isDemo);
    state.demoExists = false;
    persistTransactions();
    renderAll();
    notify("Sample transactions removed.");
  }

  function clearTransactions() {
    if (!state.transactions.length) {
      notify("There are no transactions to clear.", "info");
      return;
    }
    if (!window.confirm("Clear all transactions? This cannot be undone. Your budget and preferences will be kept.")) return;
    state.transactions = [];
    state.demoExists = false;
    persistTransactions();
    renderAll();
    notify("All transactions cleared.");
  }

  init();
})();
