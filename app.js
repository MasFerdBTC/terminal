
/* =====================================================
   MASFERDBITCOIN TERMINAL
   FILE: app.js
   CORE: MATRIX + BITCOIN BLOCKCHAIN API
   VERSION: WEIGHTED BLOCK ANALYTICS + BLOCK INSPECTOR
            + ADDRESS HISTORY
===================================================== */

"use strict";

/* =====================================================
   1. CONFIGURATION
===================================================== */

const API_ENDPOINTS = [
  "https://masferd-btc-api.yeseetoy.workers.dev"
];

const REFRESH_INTERVAL = 60000;
const API_TIMEOUT = 30000;
const ADDRESS_TX_LIMIT = 25;
const BLOCK_TX_LIMIT = 25;

let activeApi = API_ENDPOINTS[0];
let currentHeight = null;
let isRefreshing = false;

let currentAddress = null;
let currentAddressHistory = [];
let currentAddressHasMore = false;
let currentAddressLoading = false;

let currentBlockHash = null;
let currentBlockHeight = null;
let currentBlockTransactions = [];
let currentBlockHasMore = false;
let currentBlockLoading = false;

/* =====================================================
   2. DOM ELEMENTS
===================================================== */

const elements = {
  matrix: document.getElementById("matrix"),
  blockHeight: document.getElementById("block-height"),
  blockHash: document.getElementById("block-hash"),
  apiStatus: document.getElementById("api-status"),
  apiDetail: document.getElementById("api-detail"),
  blocksBody: document.getElementById("blocks-body"),
  refreshButton: document.getElementById("refresh-button"),
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  searchStatus: document.getElementById("search-status"),
  searchResult: document.getElementById("search-result"),
  currentYear: document.getElementById("current-year")
};

/* =====================================================
   3. MATRIX DIGITAL RAIN
===================================================== */

function initializeMatrix() {
  const canvas = elements.matrix;
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const characters =
    "01₿アイウエオカキクケコサシスセソABCDEFGHIJKLMNOPQRSTUVWXYZ#$%&";

  const fontSize = 15;
  let columns = 0;
  let drops = [];

  function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(window.innerWidth * ratio);
    canvas.height = Math.floor(window.innerHeight * ratio);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    columns = Math.ceil(window.innerWidth / fontSize);
    drops = Array.from(
      { length: columns },
      () => Math.random() * -100
    );
  }

  function drawMatrix() {
    ctx.fillStyle = "rgba(2, 8, 6, 0.10)";
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    ctx.font = fontSize + "px monospace";

    for (let i = 0; i < drops.length; i++) {
      const character = characters.charAt(
        Math.floor(Math.random() * characters.length)
      );

      const x = i * fontSize;
      const y = drops[i] * fontSize;

      ctx.fillStyle = Math.random() > 0.97
        ? "#ffffff"
        : "#16d879";

      ctx.fillText(character, x, y);

      if (
        y > window.innerHeight &&
        Math.random() > 0.975
      ) {
        drops[i] = 0;
      }

      drops[i]++;
    }
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  window.setInterval(drawMatrix, 45);
}

/* =====================================================
   4. API REQUEST SYSTEM
===================================================== */

async function requestFromApi(path, apiBase) {
  const controller = new AbortController();

  const timeout = window.setTimeout(
    () => controller.abort(),
    API_TIMEOUT
  );

  try {
    const response = await fetch(apiBase + path, {
      method: "GET",
      headers: {
        "Accept": "application/json, text/plain"
      },
      signal: controller.signal,
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }

    return await response.text();

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("API request timed out.");
    }

    throw error;

  } finally {
    window.clearTimeout(timeout);
  }
}

async function apiRequest(path) {
  const endpoints = [
    activeApi,
    ...API_ENDPOINTS.filter(api => api !== activeApi)
  ];

  let lastError = null;

  for (const apiBase of endpoints) {
    try {
      const result = await requestFromApi(path, apiBase);
      activeApi = apiBase;
      return result;

    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("All API endpoints failed.");
}

async function apiJson(path) {
  const result = await apiRequest(path);

  try {
    return JSON.parse(result);
  } catch {
    throw new Error("Invalid JSON response from API.");
  }
}

/* =====================================================
   5. STATUS DISPLAY
===================================================== */

function setApiStatus(status, detail) {
  if (elements.apiStatus) {
    elements.apiStatus.textContent = status;
  }

  if (elements.apiDetail) {
    elements.apiDetail.textContent = detail || "";
  }

  if (!elements.apiStatus) return;

  if (status === "CONNECTED") {
    elements.apiStatus.style.color = "#38ff9c";
  } else if (status === "CONNECTING") {
    elements.apiStatus.style.color = "#f7931a";
  } else {
    elements.apiStatus.style.color = "#ff6464";
  }
}

/* =====================================================
   6. BLOCKCHAIN DASHBOARD
===================================================== */

async function loadBlockchainData() {
  if (isRefreshing) return;

  isRefreshing = true;

  setApiStatus(
    "CONNECTING",
    "Contacting Bitcoin Mainnet API..."
  );

  try {
    const heightText = await apiRequest("/blocks/tip/height");
    const height = Number(heightText.trim());

    if (!Number.isSafeInteger(height) || height < 0) {
      throw new Error("Invalid Bitcoin block height.");
    }

    const hash = (await apiRequest(
      "/block-height/" + height
    )).trim();

    if (!/^[a-fA-F0-9]{64}$/.test(hash)) {
      throw new Error("Invalid latest block hash.");
    }

    const blocks = await apiJson("/blocks");

    if (!Array.isArray(blocks)) {
      throw new Error("Invalid latest blocks response.");
    }

    currentHeight = height;

    if (elements.blockHeight) {
      elements.blockHeight.textContent =
        height.toLocaleString("en-US");
    }

    if (elements.blockHash) {
      elements.blockHash.textContent = hash;
      elements.blockHash.title = hash;
    }

    renderLatestBlocks(blocks);

    setApiStatus(
      "CONNECTED",
      "Bitcoin Mainnet | " + activeApi
    );

  } catch (error) {
    console.error("Blockchain API error:", error);

    setApiStatus(
      "ERROR",
      error.message || "Unable to connect to Bitcoin API."
    );

    if (elements.blocksBody) {
      elements.blocksBody.replaceChildren();

      const row = document.createElement("tr");
      const cell = document.createElement("td");

      cell.colSpan = 4;
      cell.className = "empty-state";
      cell.textContent =
        "Unable to load blockchain data. Please try again.";

      row.appendChild(cell);
      elements.blocksBody.appendChild(row);
    }

  } finally {
    isRefreshing = false;
  }
}

/* =====================================================
   7. LATEST BLOCKS RENDERER
===================================================== */

function renderLatestBlocks(blocks) {
  if (!elements.blocksBody) return;

  elements.blocksBody.replaceChildren();

  if (!blocks.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 4;
    cell.className = "empty-state";
    cell.textContent = "No block data available.";

    row.appendChild(cell);
    elements.blocksBody.appendChild(row);
    return;
  }

  blocks.slice(0, 10).forEach(block => {
    const row = document.createElement("tr");

    const heightCell = document.createElement("td");
    const heightButton = document.createElement("button");

    heightButton.type = "button";
    heightButton.textContent =
      Number(block.height).toLocaleString("en-US");

    heightButton.style.border = "none";
    heightButton.style.background = "transparent";
    heightButton.style.color = "#38ff9c";
    heightButton.style.cursor = "pointer";

    heightButton.addEventListener("click", () => {
      if (elements.searchInput) {
        elements.searchInput.value = block.height;
      }

      searchBlockchain(String(block.height));
    });

    heightCell.appendChild(heightButton);

    const hashCell = document.createElement("td");
    hashCell.textContent = block.id || "Unavailable";

    const timeCell = document.createElement("td");
    const date = new Date(Number(block.timestamp) * 1000);

    timeCell.textContent = Number.isFinite(date.getTime())
      ? date.toLocaleString()
      : "Unavailable";

    const txCell = document.createElement("td");
    txCell.textContent =
      Number.isFinite(Number(block.tx_count))
        ? Number(block.tx_count).toLocaleString("en-US")
        : "Unavailable";

    row.appendChild(heightCell);
    row.appendChild(hashCell);
    row.appendChild(timeCell);
    row.appendChild(txCell);

    elements.blocksBody.appendChild(row);
  });
}

/* =====================================================
   8. SEARCH BLOCKCHAIN
===================================================== */

async function searchBlockchain(query) {
  const value = String(query).trim();

  if (!value) {
    showSearchStatus("Enter a block height, TXID, or address.");
    return;
  }

  resetExplorerState();

  showSearchStatus("Searching Bitcoin Mainnet...");
  clearSearchResult();

  try {
    let result;

    if (/^\d+$/.test(value)) {
      result = await searchBlockHeight(value);
    } else if (/^[a-fA-F0-9]{64}$/.test(value)) {
      result = await searchTransaction(value);
    } else {
      result = await searchAddress(value);
    }

    displaySearchResult(result);
    showSearchStatus("Search completed | " + activeApi);

  } catch (error) {
    console.error("Search error:", error);
    showSearchStatus("Search failed: " + error.message);
  }
}

function resetExplorerState() {
  currentAddress = null;
  currentAddressHistory = [];
  currentAddressHasMore = false;
  currentAddressLoading = false;

  currentBlockHash = null;
  currentBlockHeight = null;
  currentBlockTransactions = [];
  currentBlockHasMore = false;
  currentBlockLoading = false;
}

/* =====================================================
   8A. BLOCK SEARCH
===================================================== */

async function searchBlockHeight(height) {
  const blockHeight = Number(height);

  if (!Number.isSafeInteger(blockHeight) || blockHeight < 0) {
    throw new Error("Invalid block height.");
  }

  const hash = (await apiRequest(
    "/block-height/" + blockHeight
  )).trim();

  if (!/^[a-fA-F0-9]{64}$/.test(hash)) {
    throw new Error("Block not found.");
  }

  const block = await apiJson("/block/" + hash);

  let transactions = [];
  let transactionError = null;

  try {
    transactions = await apiJson(
      "/block/" + hash + "/txs"
    );

    if (!Array.isArray(transactions)) {
      throw new Error("Invalid block transaction response.");
    }

  } catch (error) {
    console.error("Block transactions error:", error);
    transactionError = error.message;
  }

  let nextBlockHash = null;

  try {
    nextBlockHash = (await apiRequest(
      "/block-height/" + (blockHeight + 1)
    )).trim();

    if (!/^[a-fA-F0-9]{64}$/.test(nextBlockHash)) {
      nextBlockHash = null;
    }

  } catch {
    nextBlockHash = null;
  }

  currentBlockHash = hash;
  currentBlockHeight = blockHeight;
  currentBlockTransactions = transactions;

  currentBlockHasMore =
    transactions.length < Number(block.tx_count || 0) &&
    transactions.length >= BLOCK_TX_LIMIT;

  return {
    type: "BLOCK",
    data: block,
    hash: hash,
    transactions: transactions,
    transactionError: transactionError,
    nextBlockHash: nextBlockHash
  };
}

/* =====================================================
   8B. BLOCK TRANSACTION PAGINATION
===================================================== */

async function loadMoreBlockTransactions(button) {
  if (
    currentBlockLoading ||
    !currentBlockHash ||
    !currentBlockTransactions.length
  ) {
    return;
  }

  const startIndex = currentBlockTransactions.length;

  currentBlockLoading = true;

  if (button) {
    button.disabled = true;
    button.textContent = "LOADING...";
  }

  try {
    const path =
      "/block/" +
      currentBlockHash +
      "/txs/" +
      startIndex;

    const transactions = await apiJson(path);

    if (!Array.isArray(transactions)) {
      throw new Error("Invalid block transaction response.");
    }

    const existingIds = new Set(
      currentBlockTransactions.map(tx => tx.txid)
    );

    const newTransactions = transactions.filter(
      tx => tx.txid && !existingIds.has(tx.txid)
    );

    currentBlockTransactions = [
      ...currentBlockTransactions,
      ...newTransactions
    ];

    const totalTransactions = Number(
      document.getElementById("block-total-transactions")?.dataset.total || 0
    );

    currentBlockHasMore =
      currentBlockTransactions.length < totalTransactions &&
      transactions.length >= BLOCK_TX_LIMIT;

    const list = elements.searchResult?.querySelector(
      "#block-transaction-list"
    );

    if (list) {
      newTransactions.forEach((tx, index) => {
        list.appendChild(
          createBlockTransactionItem(
            tx,
            startIndex + index + 1
          )
        );
      });
    }

    // Update only the loaded transaction number.
    // Keep the total transaction label intact.
    const loadedCount = elements.searchResult?.querySelector(
      "#block-loaded-count-value"
    );

    if (loadedCount) {
      loadedCount.textContent =
        currentBlockTransactions.length.toLocaleString("en-US");
    }

    updateBlockAnalytics();

    if (button) {
      if (currentBlockHasMore && newTransactions.length) {
        button.disabled = false;
        button.textContent = "LOAD MORE TRANSACTIONS";
      } else {
        button.remove();
      }
    }

  } catch (error) {
    console.error("Block pagination error:", error);

    if (button) {
      button.disabled = false;
      button.textContent = "RETRY LOADING";
    }

    showSearchStatus(
      "Unable to load block transactions: " + error.message
    );

  } finally {
    currentBlockLoading = false;
  }
}

/* =====================================================
   8C. TRANSACTION SEARCH
===================================================== */

async function searchTransaction(txid) {
  const transaction = await apiJson("/tx/" + txid);

  return {
    type: "TRANSACTION",
    data: transaction
  };
}

/* =====================================================
   8D. ADDRESS SEARCH + TRANSACTION HISTORY
===================================================== */

async function searchAddress(address) {
  const encodedAddress = encodeURIComponent(address);

  const data = await apiJson(
    "/address/" + encodedAddress
  );

  let history = [];
  let historyError = null;

  try {
    history = await apiJson(
      "/address/" + encodedAddress + "/txs"
    );

    if (!Array.isArray(history)) {
      throw new Error("Invalid address transaction history.");
    }

  } catch (error) {
    console.error("Address history error:", error);
    historyError = error.message;
  }

  currentAddress = address;
  currentAddressHistory = history;

  currentAddressHasMore =
    history.length >= ADDRESS_TX_LIMIT;

  return {
    type: "ADDRESS",
    data: data,
    address: address,
    history: history,
    historyError: historyError
  };
}

/* =====================================================
   8E. LOAD MORE ADDRESS TRANSACTIONS
===================================================== */

async function loadMoreAddressTransactions(button) {
  if (
    currentAddressLoading ||
    !currentAddress ||
    !currentAddressHistory.length
  ) {
    return;
  }

  const lastTransaction =
    currentAddressHistory[currentAddressHistory.length - 1];

  if (!lastTransaction?.txid) return;

  currentAddressLoading = true;

  if (button) {
    button.disabled = true;
    button.textContent = "LOADING...";
  }

  try {
    const path =
      "/address/" +
      encodeURIComponent(currentAddress) +
      "/txs/chain/" +
      encodeURIComponent(lastTransaction.txid);

    const transactions = await apiJson(path);

    if (!Array.isArray(transactions)) {
      throw new Error("Invalid transaction response.");
    }

    const existingIds = new Set(
      currentAddressHistory.map(tx => tx.txid)
    );

    const newTransactions = transactions.filter(
      tx => tx.txid && !existingIds.has(tx.txid)
    );

    const startIndex = currentAddressHistory.length;

    currentAddressHistory = [
      ...currentAddressHistory,
      ...newTransactions
    ];

    currentAddressHasMore =
      transactions.length >= ADDRESS_TX_LIMIT;

    const historyContainer =
      elements.searchResult?.querySelector(
        "#address-history-list"
      );

    if (historyContainer) {
      newTransactions.forEach((tx, index) => {
        historyContainer.appendChild(
          createAddressTransactionItem(
            tx,
            startIndex + index + 1
          )
        );
      });
    }

    const count = elements.searchResult?.querySelector(
      "#address-history-count"
    );

    if (count) {
      count.textContent =
        currentAddressHistory.length.toLocaleString("en-US");
    }

    if (button) {
      if (currentAddressHasMore && newTransactions.length) {
        button.disabled = false;
        button.textContent = "LOAD MORE TRANSACTIONS";
      } else {
        button.remove();
      }
    }

  } catch (error) {
    console.error("Load more transactions error:", error);

    if (button) {
      button.disabled = false;
      button.textContent = "RETRY LOADING";
    }

    showSearchStatus(
      "Unable to load more transactions: " + error.message
    );

  } finally {
    currentAddressLoading = false;
  }
}

/* =====================================================
   9. SEARCH RESULT UTILITIES
===================================================== */

function showSearchStatus(message) {
  if (elements.searchStatus) {
    elements.searchStatus.textContent = message;
  }
}

function clearSearchResult() {
  if (elements.searchResult) {
    elements.searchResult.replaceChildren();
    elements.searchResult.hidden = false;
    elements.searchResult.removeAttribute("hidden");
  }
}

function formatBTC(sats) {
  const value = Number(sats);

  if (!Number.isFinite(value)) {
    return "Unavailable";
  }

  return (
    (value / 100000000).toFixed(8) +
    " BTC (" +
    value.toLocaleString("en-US") +
    " sats)"
  );
}

function formatNumber(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString("en-US")
    : "Unavailable";
}

function formatDate(timestamp) {
  const value = Number(timestamp);

  if (!Number.isFinite(value) || value <= 0) {
    return "Unavailable";
  }

  const date = new Date(value * 1000);

  return Number.isFinite(date.getTime())
    ? date.toLocaleString()
    : "Unavailable";
}

function addResultRow(container, label, value) {
  const row = document.createElement("p");

  const strong = document.createElement("strong");
  strong.textContent = label + ": ";

  const text = document.createElement("span");
  text.textContent = value == null || value === ""
    ? "Unavailable"
    : String(value);

  row.appendChild(strong);
  row.appendChild(text);
  container.appendChild(row);
}

function getTransactionStatus(tx) {
  return tx.status?.confirmed
    ? "CONFIRMED"
    : "UNCONFIRMED / MEMPOOL";
}

/* =====================================================
   9A. REUSABLE BUTTON BUILDERS
===================================================== */

function createActionButton(label, callback) {
  const button = document.createElement("button");

  button.type = "button";
  button.textContent = label;

  button.style.margin = "6px 6px 6px 0";
  button.style.padding = "10px 14px";
  button.style.background = "#0b2419";
  button.style.border = "1px solid #38ff9c";
  button.style.color = "#38ff9c";
  button.style.cursor = "pointer";

  button.addEventListener("click", callback);

  return button;
}

function createTransactionButton(txid) {
  const button = document.createElement("button");

  button.type = "button";
  button.textContent = txid || "Unavailable";

  button.style.background = "transparent";
  button.style.border = "none";
  button.style.padding = "0";
  button.style.color = "#38ff9c";
  button.style.cursor = "pointer";
  button.style.textAlign = "left";
  button.style.overflowWrap = "anywhere";

  button.addEventListener("click", () => {
    if (!txid) return;

    if (elements.searchInput) {
      elements.searchInput.value = txid;
    }

    searchBlockchain(txid);
  });

  return button;
}

/* =====================================================
   9B. BLOCK NAVIGATION
===================================================== */

function renderBlockNavigation(container, result) {
  const navigation = document.createElement("div");

  navigation.style.margin = "18px 0";
  navigation.style.display = "flex";
  navigation.style.flexWrap = "wrap";
  navigation.style.gap = "8px";

  const height = Number(result.data.height);

  if (height > 0) {
    navigation.appendChild(
      createActionButton("← PREVIOUS BLOCK", () => {
        if (elements.searchInput) {
          elements.searchInput.value = height - 1;
        }

        searchBlockchain(String(height - 1));
      })
    );
  }

  if (result.nextBlockHash) {
    navigation.appendChild(
      createActionButton("NEXT BLOCK →", () => {
        if (elements.searchInput) {
          elements.searchInput.value = height + 1;
        }

        searchBlockchain(String(height + 1));
      })
    );
  }

  container.appendChild(navigation);
}

/* =====================================================
   9C. BLOCK TRANSACTION ITEM
===================================================== */

function createBlockTransactionItem(tx, index) {
  const item = document.createElement("div");

  item.style.border = "1px solid rgba(56,255,156,0.25)";
  item.style.padding = "12px";
  item.style.margin = "10px 0";
  item.style.overflowWrap = "anywhere";

  const title = document.createElement("p");
  const strong = document.createElement("strong");

  strong.textContent = "TRANSACTION #" + index;
  title.appendChild(strong);
  item.appendChild(title);

  const txidLine = document.createElement("p");
  txidLine.textContent = "TXID: ";

  txidLine.appendChild(
    createTransactionButton(tx.txid)
  );

  item.appendChild(txidLine);

  const inputs = Array.isArray(tx.vin) ? tx.vin : [];
  const outputs = Array.isArray(tx.vout) ? tx.vout : [];

  const totalOutput = outputs.reduce((sum, output) => {
    const value = Number(output.value);

    return sum + (
      Number.isFinite(value) && value >= 0 ? value : 0
    );
  }, 0);

  const isCoinbase = inputs.some(input => input.is_coinbase);

  addResultRow(
    item,
    "Type",
    isCoinbase ? "COINBASE" : "STANDARD"
  );

  addResultRow(item, "Inputs", inputs.length);
  addResultRow(item, "Outputs", outputs.length);
  addResultRow(item, "Total Output", formatBTC(totalOutput));

  addResultRow(
    item,
    "Fee",
    isCoinbase || tx.fee == null
      ? "Not applicable / Unavailable"
      : formatBTC(tx.fee)
  );

  return item;
}

/* =====================================================
   9D. BLOCK TRANSACTION ANALYTICS
===================================================== */

function renderBlockAnalytics(container) {
  const panel = document.createElement("div");

  panel.id = "block-analytics";

  panel.style.border = "1px solid rgba(56,255,156,0.45)";
  panel.style.padding = "15px";
  panel.style.margin = "18px 0";
  panel.style.background = "rgba(11,36,25,0.45)";

  const heading = document.createElement("h4");
  heading.textContent = "BLOCK TRANSACTION ANALYTICS";
  panel.appendChild(heading);

  const scope = document.createElement("p");
  scope.id = "block-analytics-scope";
  panel.appendChild(scope);

  const metrics = document.createElement("div");
  metrics.id = "block-analytics-metrics";
  panel.appendChild(metrics);

  container.appendChild(panel);

  updateBlockAnalytics();
}

function updateBlockAnalytics() {
  const panel = document.getElementById("block-analytics");
  if (!panel) return;

  const metrics = panel.querySelector(
    "#block-analytics-metrics"
  );

  const scope = panel.querySelector(
    "#block-analytics-scope"
  );

  if (!metrics || !scope) return;

  metrics.replaceChildren();

  const transactions = currentBlockTransactions;
  const totalLoaded = transactions.length;

  const totalBlock = Number(
    document.getElementById(
      "block-total-transactions"
    )?.dataset.total || 0
  );

  scope.textContent =
    "ANALYSIS SCOPE: " +
    totalLoaded.toLocaleString("en-US") +
    " / " +
    totalBlock.toLocaleString("en-US") +
    " transactions loaded";

  if (!totalLoaded) {
    addResultRow(metrics, "Status", "No transaction data.");
    return;
  }

  let totalOutput = 0;
  let totalStandardOutput = 0;
  let totalFees = 0;

  let totalSize = 0;
  let totalWeight = 0;

  // Fee-rate numerator and denominator use matching transactions.
  let feeForRate = 0;
  let totalFeeVirtualSize = 0;

  let feeCount = 0;
  let sizeCount = 0;
  let weightCount = 0;
  let standardCount = 0;

  let largestTransaction = null;
  let largestOutput = -1;

  transactions.forEach(tx => {
    const inputs = Array.isArray(tx.vin)
      ? tx.vin
      : [];

    const outputs = Array.isArray(tx.vout)
      ? tx.vout
      : [];

    const isCoinbase = inputs.some(
      input => input.is_coinbase
    );

    const outputValue = outputs.reduce((sum, output) => {
      const value = Number(output.value);

      if (!Number.isFinite(value) || value < 0) {
        return sum;
      }

      return sum + value;
    }, 0);

    // Total output includes coinbase and standard transactions.
    totalOutput += outputValue;

    // Largest transaction is selected from all loaded transactions.
    if (outputValue > largestOutput) {
      largestOutput = outputValue;

      largestTransaction = {
        txid: tx.txid || null,
        value: outputValue,
        coinbase: isCoinbase
      };
    }

    // Coinbase is excluded from standard transaction metrics.
    if (isCoinbase) return;

    standardCount++;
    totalStandardOutput += outputValue;

    const fee = Number(tx.fee);
    const validFee =
      tx.fee != null &&
      Number.isFinite(fee) &&
      fee >= 0;

    if (validFee) {
      totalFees += fee;
      feeCount++;
    }

    const weight = Number(tx.weight);
    const validWeight =
      tx.weight != null &&
      Number.isFinite(weight) &&
      weight > 0;

    if (validWeight) {
      totalWeight += weight;
      weightCount++;
    }

    const size = Number(tx.size);
    const validSize =
      tx.size != null &&
      Number.isFinite(size) &&
      size > 0;

    if (validSize) {
      totalSize += size;
      sizeCount++;
    }

    // Weighted fee rate:
    // Sum of fees for transactions with valid fee and weight
    // divided by the sum of their virtual sizes.
    if (validFee && validWeight) {
      const virtualSize = Math.ceil(weight / 4);

      if (virtualSize > 0) {
        feeForRate += fee;
        totalFeeVirtualSize += virtualSize;
      }
    }
  });

  addResultRow(
    metrics,
    "Total Output Value",
    formatBTC(totalOutput)
  );

  addResultRow(
    metrics,
    "Standard Transaction Output",
    formatBTC(totalStandardOutput)
  );

  addResultRow(
    metrics,
    "Total Transaction Fees",
    feeCount > 0
      ? formatBTC(totalFees)
      : "Unavailable"
  );

  addResultRow(
    metrics,
    "Average Fee / Transaction",
    feeCount > 0
      ? formatBTC(totalFees / feeCount)
      : "Unavailable"
  );

  const averageFeeRate =
    totalFeeVirtualSize > 0
      ? feeForRate / totalFeeVirtualSize
      : null;

  addResultRow(
    metrics,
    "Average Fee Rate",
    averageFeeRate !== null
      ? averageFeeRate.toFixed(2) + " sat/vB"
      : "Unavailable"
  );

  addResultRow(
    metrics,
    "Average Transaction Size",
    sizeCount > 0
      ? (totalSize / sizeCount).toFixed(2) + " bytes"
      : "Unavailable"
  );

  addResultRow(
    metrics,
    "Average Transaction Weight",
    weightCount > 0
      ? (totalWeight / weightCount).toFixed(2) + " WU"
      : "Unavailable"
  );

  addResultRow(
    metrics,
    "Standard Transactions Analyzed",
    standardCount
  );

  if (largestTransaction) {
    addResultRow(
      metrics,
      "Largest Transaction Output",
      formatBTC(largestTransaction.value)
    );

    addResultRow(
      metrics,
      "Largest Transaction Type",
      largestTransaction.coinbase
        ? "COINBASE"
        : "STANDARD"
    );

    const txidRow = document.createElement("p");

    const label = document.createElement("strong");
    label.textContent = "Largest Transaction TXID: ";

    txidRow.appendChild(label);

    if (largestTransaction.txid) {
      txidRow.appendChild(
        createTransactionButton(largestTransaction.txid)
      );
    } else {
      const unavailable = document.createElement("span");
      unavailable.textContent = "Unavailable";
      txidRow.appendChild(unavailable);
    }

    metrics.appendChild(txidRow);
  }
}

/* =====================================================
   9E. BLOCK TRANSACTION LIST
===================================================== */

function renderBlockTransactions(container, result) {
  const heading = document.createElement("h4");
  heading.textContent = "BLOCK TRANSACTIONS";
  container.appendChild(heading);

  const total = Number(result.data.tx_count || 0);

  const count = document.createElement("p");
  count.id = "block-loaded-count";

  // Separate loaded count from total label.
  // Pagination updates the first span only.
  const loadedLabel = document.createElement("span");
  loadedLabel.id = "block-loaded-count-value";
  loadedLabel.textContent =
    currentBlockTransactions.length.toLocaleString("en-US");

  const totalLabel = document.createElement("span");
  totalLabel.id = "block-total-count-label";
  totalLabel.textContent =
    " / " + total.toLocaleString("en-US") + " transactions loaded";

  count.appendChild(loadedLabel);
  count.appendChild(totalLabel);
  container.appendChild(count);

  const totalData = document.createElement("span");
  totalData.id = "block-total-transactions";
  totalData.dataset.total = String(total);
  totalData.hidden = true;
  container.appendChild(totalData);

  // Total metadata must exist before analytics runs.
  renderBlockAnalytics(container);

  if (result.transactionError) {
    addResultRow(
      container,
      "Transaction List",
      "Unable to retrieve transactions: " +
      result.transactionError
    );

    return;
  }

  if (!result.transactions || !result.transactions.length) {
    addResultRow(
      container,
      "Transactions",
      "No transactions returned by API."
    );

    return;
  }

  const list = document.createElement("div");
  list.id = "block-transaction-list";
  container.appendChild(list);

  result.transactions.forEach((tx, index) => {
    list.appendChild(
      createBlockTransactionItem(tx, index + 1)
    );
  });

  if (currentBlockHasMore) {
    const button = createActionButton(
      "LOAD MORE TRANSACTIONS",
      () => loadMoreBlockTransactions(button)
    );

    button.style.marginTop = "12px";
    container.appendChild(button);
  }
}

/* =====================================================
   9F. ADDRESS TRANSACTION ITEM
===================================================== */

function createAddressTransactionItem(tx, index) {
  const item = document.createElement("div");

  item.style.border = "1px solid rgba(56,255,156,0.25)";
  item.style.padding = "12px";
  item.style.margin = "10px 0";
  item.style.overflowWrap = "anywhere";

  const title = document.createElement("p");
  const label = document.createElement("strong");

  label.textContent = "TRANSACTION #" + index;
  title.appendChild(label);
  item.appendChild(title);

  const txidLabel = document.createElement("p");
  txidLabel.textContent = "TXID: ";

  txidLabel.appendChild(
    createTransactionButton(tx.txid)
  );

  item.appendChild(txidLabel);

  const confirmed = Boolean(tx.status?.confirmed);
  const status = document.createElement("p");

  status.textContent =
    "Status: " + getTransactionStatus(tx);

  status.style.color = confirmed
    ? "#38ff9c"
    : "#f7931a";

  item.appendChild(status);

  if (confirmed) {
    addResultRow(
      item,
      "Block Height",
      formatNumber(tx.status.block_height)
    );
  }

  addResultRow(
    item,
    "Block Time",
    confirmed
      ? formatDate(tx.status.block_time)
      : "Pending confirmation"
  );

  const inputs = Array.isArray(tx.vin) ? tx.vin : [];
  const outputs = Array.isArray(tx.vout) ? tx.vout : [];

  const received = outputs.reduce((sum, output) => {
    if (output.scriptpubkey_address === currentAddress) {
      const value = Number(output.value);

      return sum + (
        Number.isFinite(value) && value >= 0 ? value : 0
      );
    }

    return sum;
  }, 0);

  const spent = inputs.reduce((sum, input) => {
    if (
      input.prevout?.scriptpubkey_address === currentAddress
    ) {
      const value = Number(input.prevout.value);

      return sum + (
        Number.isFinite(value) && value >= 0 ? value : 0
      );
    }

    return sum;
  }, 0);

  const netValue = received - spent;
  const net = document.createElement("p");

  net.textContent =
    "Net Value: " +
    (netValue > 0 ? "+" : "") +
    formatBTC(netValue);

  net.style.color = netValue >= 0
    ? "#38ff9c"
    : "#ff6464";

  item.appendChild(net);

  addResultRow(
    item,
    "Transaction Fee",
    tx.fee == null
      ? "Unavailable"
      : formatBTC(tx.fee)
  );

  return item;
}

/* =====================================================
   9G. ADDRESS HISTORY RENDERER
===================================================== */

function renderAddressHistory(container, result) {
  const heading = document.createElement("h4");
  heading.textContent = "ADDRESS TRANSACTION HISTORY";
  container.appendChild(heading);

  const count = document.createElement("p");
  count.id = "address-history-count";
  count.textContent =
    currentAddressHistory.length.toLocaleString("en-US");

  container.appendChild(count);

  const historyList = document.createElement("div");
  historyList.id = "address-history-list";
  container.appendChild(historyList);

  if (result.historyError) {
    addResultRow(
      container,
      "History Status",
      "Unable to retrieve history: " + result.historyError
    );

    return;
  }

  if (!result.history || !result.history.length) {
    addResultRow(
      container,
      "History",
      "No transaction history returned by API."
    );

    return;
  }

  result.history.forEach((tx, index) => {
    historyList.appendChild(
      createAddressTransactionItem(tx, index + 1)
    );
  });

  if (currentAddressHasMore) {
    const button = createActionButton(
      "LOAD MORE TRANSACTIONS",
      () => loadMoreAddressTransactions(button)
    );

    button.style.marginTop = "12px";
    container.appendChild(button);
  }
}

/* =====================================================
   9H. BLOCK INSPECTOR RENDERER
===================================================== */

function renderBlockInspector(container, result) {
  const data = result.data;

  const height = Number(data.height);
  const tip = Number(currentHeight);

  addResultRow(container, "Block Height", formatNumber(height));
  addResultRow(container, "Block Hash", result.hash || data.id);
  addResultRow(container, "Timestamp", formatDate(data.timestamp));

  addResultRow(
    container,
    "Confirmations",
    Number.isFinite(tip) && tip >= height
      ? formatNumber(tip - height + 1)
      : "Unavailable"
  );

  addResultRow(
    container,
    "Transaction Count",
    formatNumber(data.tx_count)
  );

  addResultRow(
    container,
    "Block Size",
    data.size == null
      ? "Unavailable"
      : formatNumber(data.size) + " bytes"
  );

  addResultRow(
    container,
    "Block Weight",
    data.weight == null
      ? "Unavailable"
      : formatNumber(data.weight) + " WU"
  );

  addResultRow(container, "Version", data.version);
  addResultRow(container, "Merkle Root", data.merkle_root);
  addResultRow(container, "Previous Block Hash", data.previousblockhash);
  addResultRow(container, "Median Time", formatDate(data.mediantime));
  addResultRow(container, "Bits", data.bits);

  addResultRow(
    container,
    "Nonce",
    data.nonce == null
      ? "Unavailable"
      : formatNumber(data.nonce)
  );

  addResultRow(
    container,
    "Difficulty",
    data.difficulty == null
      ? "Unavailable"
      : Number(data.difficulty).toLocaleString("en-US")
  );

  renderBlockNavigation(container, result);
  renderBlockTransactions(container, result);
}

/* =====================================================
   9I. ADVANCED TRANSACTION RENDERER
===================================================== */

function renderTransactionInspector(container, data) {
  const inputs = Array.isArray(data.vin) ? data.vin : [];
  const outputs = Array.isArray(data.vout) ? data.vout : [];

  const totalInput = inputs.reduce((sum, input) => {
    const value = Number(input.prevout?.value);

    return sum + (
      Number.isFinite(value) && value >= 0 ? value : 0
    );
  }, 0);

  const totalOutput = outputs.reduce((sum, output) => {
    const value = Number(output.value);

    return sum + (
      Number.isFinite(value) && value >= 0 ? value : 0
    );
  }, 0);

  const isCoinbase = inputs.some(input => input.is_coinbase);

  const fee = Number(data.fee);
  const weight = Number(data.weight);

  const validFee =
    data.fee != null &&
    Number.isFinite(fee) &&
    fee >= 0;

  const virtualSize =
    data.weight != null &&
    Number.isFinite(weight) &&
    weight > 0
      ? Math.ceil(weight / 4)
      : null;

  const feeRate =
    validFee &&
    virtualSize !== null &&
    virtualSize > 0
      ? fee / virtualSize
      : null;

  addResultRow(container, "TXID", data.txid);
  addResultRow(container, "Version", data.version);
  addResultRow(container, "Locktime", data.locktime);

  addResultRow(
    container,
    "Size",
    data.size == null
      ? "Unavailable"
      : formatNumber(data.size) + " bytes"
  );

  addResultRow(
    container,
    "Weight",
    data.weight == null
      ? "Unavailable"
      : formatNumber(data.weight) + " WU"
  );

  addResultRow(
    container,
    "Virtual Size",
    virtualSize === null
      ? "Unavailable"
      : formatNumber(virtualSize) + " vB"
  );

  addResultRow(container, "Input Count", inputs.length);
  addResultRow(container, "Output Count", outputs.length);

  addResultRow(
    container,
    "Transaction Type",
    isCoinbase ? "COINBASE" : "STANDARD"
  );

  addResultRow(
    container,
    "Total Input",
    isCoinbase
      ? "Coinbase transaction"
      : formatBTC(totalInput)
  );

  addResultRow(container, "Total Output", formatBTC(totalOutput));

  addResultRow(
    container,
    "Transaction Fee",
    isCoinbase
      ? "Not applicable (coinbase)"
      : validFee
        ? formatBTC(fee)
        : "Unavailable"
  );

  addResultRow(
    container,
    "Fee Rate",
    isCoinbase
      ? "Not applicable (coinbase)"
      : feeRate === null
        ? "Unavailable"
        : feeRate.toFixed(2) + " sat/vB"
  );

  addResultRow(
    container,
    "Confirmed",
    data.status?.confirmed ? "YES" : "NO"
  );

  if (data.status?.confirmed) {
    addResultRow(container, "Block Height", data.status.block_height);
    addResultRow(container, "Block Hash", data.status.block_hash);
    addResultRow(container, "Block Time", formatDate(data.status.block_time));
  }

  const inputHeading = document.createElement("h4");
  inputHeading.textContent = "TRANSACTION INPUTS";
  container.appendChild(inputHeading);

  if (!inputs.length) {
    addResultRow(container, "Inputs", "No input data available.");
  }

  inputs.slice(0, 10).forEach((input, index) => {
    const number = index + 1;

    if (input.is_coinbase) {
      addResultRow(container, "Input #" + number, "COINBASE");
      return;
    }

    addResultRow(
      container,
      "Input #" + number + " Address",
      input.prevout?.scriptpubkey_address || "Address unavailable"
    );

    addResultRow(
      container,
      "Input #" + number + " Value",
      input.prevout?.value == null
        ? "Unavailable"
        : formatBTC(input.prevout.value)
    );

    addResultRow(
      container,
      "Input #" + number + " TXID",
      input.txid || "Unavailable"
    );
  });

  if (inputs.length > 10) {
    addResultRow(container, "Additional Inputs", inputs.length - 10);
  }

  const outputHeading = document.createElement("h4");
  outputHeading.textContent = "TRANSACTION OUTPUTS";
  container.appendChild(outputHeading);

  if (!outputs.length) {
    addResultRow(container, "Outputs", "No output data available.");
  }

  outputs.slice(0, 10).forEach((output, index) => {
    const number = index + 1;

    addResultRow(
      container,
      "Output #" + number + " Address",
      output.scriptpubkey_address || "Address unavailable"
    );

    addResultRow(
      container,
      "Output #" + number + " Value",
      formatBTC(output.value)
    );

    addResultRow(
      container,
      "Output #" + number + " Type",
      output.scriptpubkey_type || "Unavailable"
    );
  });

  if (outputs.length > 10) {
    addResultRow(container, "Additional Outputs", outputs.length - 10);
  }
}

/* =====================================================
   9J. ADDRESS INSPECTOR RENDERER
===================================================== */

function renderAddressInspector(container, result) {
  const data = result.data;

  const confirmedReceived =
    Number(data.chain_stats?.funded_txo_sum || 0);

  const confirmedSent =
    Number(data.chain_stats?.spent_txo_sum || 0);

  const unconfirmedReceived =
    Number(data.mempool_stats?.funded_txo_sum || 0);

  const unconfirmedSent =
    Number(data.mempool_stats?.spent_txo_sum || 0);

  const confirmedBalance =
    confirmedReceived - confirmedSent;

  const unconfirmedBalance =
    unconfirmedReceived - unconfirmedSent;

  const currentBalance =
    confirmedBalance + unconfirmedBalance;

  addResultRow(container, "Address", result.address);
  addResultRow(container, "Confirmed Received", formatBTC(confirmedReceived));
  addResultRow(container, "Confirmed Sent", formatBTC(confirmedSent));
  addResultRow(container, "Confirmed Balance", formatBTC(confirmedBalance));
  addResultRow(container, "Unconfirmed Received", formatBTC(unconfirmedReceived));
  addResultRow(container, "Unconfirmed Sent", formatBTC(unconfirmedSent));
  addResultRow(container, "Unconfirmed Balance", formatBTC(unconfirmedBalance));
  addResultRow(container, "Current Balance", formatBTC(currentBalance));

  addResultRow(
    container,
    "Confirmed Transactions",
    data.chain_stats?.tx_count
  );

  addResultRow(
    container,
    "Unconfirmed Transactions",
    data.mempool_stats?.tx_count
  );

  renderAddressHistory(container, result);
}

/* =====================================================
   9K. MAIN SEARCH RESULT RENDERER
===================================================== */

function displaySearchResult(result) {
  const container = elements.searchResult;
  if (!container) return;

  container.hidden = false;
  container.removeAttribute("hidden");
  container.replaceChildren();

  const heading = document.createElement("h3");
  heading.textContent = "SEARCH RESULT // " + result.type;
  container.appendChild(heading);

  if (result.type === "BLOCK") {
    renderBlockInspector(container, result);
  } else if (result.type === "TRANSACTION") {
    renderTransactionInspector(container, result.data);
  } else if (result.type === "ADDRESS") {
    renderAddressInspector(container, result);
  }
}

/* =====================================================
   10. EVENT LISTENERS
===================================================== */

if (elements.searchForm) {
  elements.searchForm.addEventListener("submit", event => {
    event.preventDefault();
    searchBlockchain(elements.searchInput.value);
  });
}

if (elements.refreshButton) {
  elements.refreshButton.addEventListener("click", () => {
    loadBlockchainData();
  });
}

/* =====================================================
   11. INITIALIZATION
===================================================== */

function initializeTerminal() {
  initializeMatrix();

  if (elements.currentYear) {
    elements.currentYear.textContent =
      new Date().getFullYear();
  }

  loadBlockchainData();

  window.setInterval(() => {
    loadBlockchainData();
  }, REFRESH_INTERVAL);
}

initializeTerminal();

/* =====================================================
   12. MEMPOOL MONITOR
   CORE: MEMPOOL STATS + FEE ESTIMATES
         + RECENT UNCONFIRMED TRANSACTIONS
===================================================== */

const MEMPOOL_REFRESH_INTERVAL = 20000;
const MEMPOOL_RECENT_LIMIT = 10;

let mempoolRefreshing = false;

/* =====================================================
   12A. CREATE MEMPOOL INTERFACE
===================================================== */

function initializeMempoolMonitor() {
  if (document.getElementById("mempool-monitor")) return;

  const panel = document.createElement("section");

  panel.id = "mempool-monitor";

  panel.style.cssText = `
    margin: 30px 0;
    padding: 20px;
    background: rgba(2, 12, 8, 0.94);
    border: 1px solid rgba(56,255,156,0.45);
    color: #d7ffe9;
    font-family: monospace;
    overflow: hidden;
  `;

  const heading = document.createElement("h2");
  heading.textContent = "MEMPOOL MONITOR";
  heading.style.color = "#38ff9c";

  const subtitle = document.createElement("p");
  subtitle.textContent =
    "BITCOIN MAINNET // UNCONFIRMED TRANSACTION ANALYTICS";

  subtitle.style.cssText =
    "font-size:12px;color:#8aa99a;";

  const status = document.createElement("p");
  status.id = "mempool-status";
  status.textContent = "INITIALIZING...";
  status.style.color = "#f7931a";

  const metrics = document.createElement("div");
  metrics.id = "mempool-metrics";

  metrics.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit,minmax(180px,1fr));
    gap: 12px;
    margin: 20px 0;
  `;

  const fees = document.createElement("div");
  fees.id = "mempool-fees";

  fees.style.cssText = `
    display: grid;
    grid-template-columns: repeat(auto-fit,minmax(150px,1fr));
    gap: 12px;
    margin: 20px 0;
  `;

  const recentHeading = document.createElement("h3");
  recentHeading.textContent = "RECENT UNCONFIRMED TRANSACTIONS";
  recentHeading.style.color = "#38ff9c";

  const recentNote = document.createElement("p");
  recentNote.textContent =
    "Latest transactions returned by the mempool API. This is a sample, not the complete mempool.";
  recentNote.style.cssText =
    "font-size:11px;color:#8aa99a;";

  const recent = document.createElement("div");
  recent.id = "mempool-recent";

  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.textContent = "↻ REFRESH MEMPOOL";

  refresh.style.cssText = `
    padding: 10px 15px;
    margin: 10px 0;
    border: 1px solid #38ff9c;
    background: #0b2419;
    color: #38ff9c;
    cursor: pointer;
    font-family: monospace;
  `;

  refresh.addEventListener("click", loadMempoolData);

  panel.appendChild(heading);
  panel.appendChild(subtitle);
  panel.appendChild(status);
  panel.appendChild(refresh);
  panel.appendChild(metrics);
  panel.appendChild(document.createElement("hr"));
  panel.appendChild(fees);
  panel.appendChild(document.createElement("hr"));
  panel.appendChild(recentHeading);
  panel.appendChild(recentNote);
  panel.appendChild(recent);

  /*
    Place the panel after the latest blocks section
    when possible. Otherwise, insert it before search.
  */

  const blocksSection =
    elements.blocksBody?.closest("section") ||
    elements.blocksBody?.closest(".panel") ||
    elements.blocksBody?.closest(".card") ||
    elements.blocksBody?.parentElement?.parentElement;

  if (blocksSection?.parentElement) {
    blocksSection.insertAdjacentElement("afterend", panel);
  } else if (elements.searchForm?.parentElement) {
    elements.searchForm.parentElement.insertAdjacentElement(
      "beforebegin",
      panel
    );
  } else {
    document.body.appendChild(panel);
  }
}

/* =====================================================
   12B. MEMPOOL UI HELPERS
===================================================== */

function createMempoolMetric(label, value) {
  const card = document.createElement("div");

  card.style.cssText = `
    padding: 15px;
    border: 1px solid rgba(56,255,156,0.25);
    background: rgba(11,36,25,0.55);
    min-width: 0;
  `;

  const title = document.createElement("p");
  title.textContent = label;
  title.style.cssText =
    "font-size:11px;color:#8aa99a;margin:0 0 10px;";

  const result = document.createElement("strong");
  result.textContent = value;
  result.style.cssText = `
    display:block;
    color:#38ff9c;
    font-size:20px;
    overflow-wrap:anywhere;
  `;

  card.appendChild(title);
  card.appendChild(result);

  return card;
}

function setMempoolStatus(message, color = "#38ff9c") {
  const status = document.getElementById("mempool-status");

  if (!status) return;

  status.textContent = message;
  status.style.color = color;
}

/* =====================================================
   12C. MEMPOOL STATISTICS
===================================================== */

async function loadMempoolStats() {
  return await apiJson("/mempool");
}

/* =====================================================
   12D. FEE ESTIMATES
===================================================== */

async function loadMempoolFees() {
  return await apiJson("/v1/fees/recommended");
}

/* =====================================================
   12E. RECENT UNCONFIRMED TRANSACTIONS
===================================================== */

async function loadRecentMempoolTransactions() {
  return await apiJson("/mempool/recent");
}

/* =====================================================
   12F. RENDER MEMPOOL STATISTICS
===================================================== */

function renderMempoolStats(data) {
  const container = document.getElementById("mempool-metrics");
  if (!container) return;

  container.replaceChildren();

  const count = Number(data.count);
  const vsize = Number(data.vsize);

  container.appendChild(
    createMempoolMetric(
      "UNCONFIRMED TRANSACTIONS",
      Number.isFinite(count)
        ? count.toLocaleString("en-US")
        : "Unavailable"
    )
  );

  container.appendChild(
    createMempoolMetric(
      "MEMPOOL VIRTUAL SIZE",
      Number.isFinite(vsize)
        ? (vsize / 1000000).toFixed(2) + " MB"
        : "Unavailable"
    )
  );

  container.appendChild(
    createMempoolMetric(
      "MEMPOOL VIRTUAL BYTES",
      Number.isFinite(vsize)
        ? vsize.toLocaleString("en-US") + " vB"
        : "Unavailable"
    )
  );
}

/* =====================================================
   12G. RENDER FEE ESTIMATES
===================================================== */

function renderMempoolFees(data) {
  const container = document.getElementById("mempool-fees");
  if (!container) return;

  container.replaceChildren();

  const feeLevels = [
    {
      label: "HIGH PRIORITY",
      key: "fastestFee",
      description: "Next block target",
      color: "#ff6464"
    },
    {
      label: "MEDIUM PRIORITY",
      key: "halfHourFee",
      description: "Approximately 30 minutes",
      color: "#f7931a"
    },
    {
      label: "LOW PRIORITY",
      key: "hourFee",
      description: "Approximately 60 minutes",
      color: "#38ff9c"
    }
  ];

  feeLevels.forEach(level => {
    const card = document.createElement("div");

    card.style.cssText = `
      padding: 15px;
      border: 1px solid ${level.color};
      background: rgba(11,36,25,0.45);
    `;

    const title = document.createElement("p");
    title.textContent = level.label;
    title.style.color = level.color;

    const value = Number(data[level.key]);

    const fee = document.createElement("strong");
    fee.textContent = Number.isFinite(value)
      ? value.toLocaleString("en-US") + " sat/vB"
      : "Unavailable";

    fee.style.cssText =
      "display:block;font-size:20px;margin:10px 0;";

    const description = document.createElement("small");
    description.textContent = level.description;
    description.style.color = "#8aa99a";

    card.appendChild(title);
    card.appendChild(fee);
    card.appendChild(description);

    container.appendChild(card);
  });
}

/* =====================================================
   12H. RENDER RECENT TRANSACTIONS
===================================================== */

function renderRecentMempoolTransactions(transactions) {
  const container = document.getElementById("mempool-recent");
  if (!container) return;

  container.replaceChildren();

  if (!Array.isArray(transactions) || !transactions.length) {
    const empty = document.createElement("p");
    empty.textContent = "No recent unconfirmed transactions available.";
    empty.style.color = "#8aa99a";

    container.appendChild(empty);
    return;
  }

  transactions
    .slice(0, MEMPOOL_RECENT_LIMIT)
    .forEach((tx, index) => {

      const item = document.createElement("div");

      item.style.cssText = `
        padding: 12px;
        margin: 10px 0;
        border: 1px solid rgba(56,255,156,0.2);
        background: rgba(11,36,25,0.3);
        overflow-wrap: anywhere;
      `;

      const heading = document.createElement("p");
      heading.textContent = "TRANSACTION #" + (index + 1);
      heading.style.color = "#38ff9c";

      const txid = document.createElement("p");
      txid.textContent = "TXID: ";

      const txButton = createTransactionButton(tx.txid);

      txid.appendChild(txButton);

      const fee = Number(tx.fee);
      const vsize = Number(tx.vsize);
      const value = Number(tx.value);

      const feeRate =
        Number.isFinite(fee) &&
        Number.isFinite(vsize) &&
        vsize > 0
          ? fee / vsize
          : null;

      const feeLine = document.createElement("p");
      feeLine.textContent =
        "Fee Rate: " +
        (feeRate === null
          ? "Unavailable"
          : feeRate.toFixed(2) + " sat/vB");

      const sizeLine = document.createElement("p");
      sizeLine.textContent =
        "Virtual Size: " +
        (Number.isFinite(vsize)
          ? vsize.toLocaleString("en-US") + " vB"
          : "Unavailable");

      const valueLine = document.createElement("p");
      valueLine.textContent =
        "Transaction Value: " +
        (Number.isFinite(value)
          ? formatBTC(value)
          : "Unavailable");

      const status = document.createElement("p");
      status.textContent = "Status: UNCONFIRMED";
      status.style.color = "#f7931a";

      item.appendChild(heading);
      item.appendChild(txid);
      item.appendChild(feeLine);
      item.appendChild(sizeLine);
      item.appendChild(valueLine);
      item.appendChild(status);

      container.appendChild(item);
    });
}

/* =====================================================
   12I. MEMPOOL DATA REFRESH
===================================================== */

async function loadMempoolData() {
  if (mempoolRefreshing) return;

  mempoolRefreshing = true;

  setMempoolStatus(
    "UPDATING MEMPOOL DATA...",
    "#f7931a"
  );

  const results = await Promise.allSettled([
    loadMempoolStats(),
    loadMempoolFees(),
    loadRecentMempoolTransactions()
  ]);

  let successCount = 0;

  if (results[0].status === "fulfilled") {
    renderMempoolStats(results[0].value);
    successCount++;
  } else {
    console.error("Mempool stats error:", results[0].reason);
  }

  if (results[1].status === "fulfilled") {
    renderMempoolFees(results[1].value);
    successCount++;
  } else {
    console.error("Mempool fee error:", results[1].reason);
  }

  if (results[2].status === "fulfilled") {
    renderRecentMempoolTransactions(results[2].value);
    successCount++;
  } else {
    console.error("Mempool recent transactions error:", results[2].reason);
  }

  if (successCount === 3) {
    setMempoolStatus(
      "CONNECTED | MEMPOOL DATA LIVE",
      "#38ff9c"
    );
  } else if (successCount > 0) {
    setMempoolStatus(
      "PARTIAL DATA | SOME ENDPOINTS UNAVAILABLE",
      "#f7931a"
    );
  } else {
    setMempoolStatus(
      "ERROR | UNABLE TO LOAD MEMPOOL DATA",
      "#ff6464"
    );
  }

  mempoolRefreshing = false;
}

/* =====================================================
   12J. MEMPOOL INITIALIZATION
===================================================== */

initializeMempoolMonitor();

loadMempoolData();

window.setInterval(
  loadMempoolData,
  MEMPOOL_REFRESH_INTERVAL
);
