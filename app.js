/* =====================================================
   MASFERDBITCOIN TERMINAL
   FILE: app.js
   CORE: MATRIX + BITCOIN BLOCKCHAIN API
   VERSION: BLOCK INSPECTOR + ADDRESS HISTORY
            + WEIGHTED BLOCK ANALYTICS
            + MEMPOOL MONITOR + MEMPOOL ANALYTICS
   + API SOURCE TRANSPARENCY + STALE DATA RETENTION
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

const MEMPOOL_REFRESH_INTERVAL = 20000;
const MEMPOOL_RECENT_LIMIT = 5;
const MEMPOOL_ACTIVITY_LIMIT = 60;

let activeApi = API_ENDPOINTS[0];
let currentHeight = null;
let isRefreshing = false;

let latestApiMetadata = null;
let lastSuccessfulApiMetadata = null;
let lastGoodBlocks = null;
let mempoolHasGoodData = false;

let currentAddress = null;
let currentAddressHistory = [];
let currentAddressHasMore = false;
let currentAddressLoading = false;

let currentBlockHash = null;
let currentBlockHeight = null;
let currentBlockTransactions = [];
let currentBlockHasMore = false;
let currentBlockLoading = false;

let mempoolRefreshing = false;
let mempoolActivitySamples = [];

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
    "01011010010101100110100101101010₿$#<>/{}[]();:=+-*";

  let fontSize = 15;
  let columns = 0;
  let drops = [];

  let animationFrame = null;
  let lastFrameTime = 0;

  const isMobile = () => window.innerWidth <= 760;

  const FRAME_INTERVAL = () =>
    isMobile() ? 1000 / 24 : 1000 / 30;

  const RAIN_SPEED = () =>
    isMobile() ? 1.55 : 1.45;

  function resizeCanvas() {
    const mobile = isMobile();

    fontSize = mobile ? 16 : 15;

    const ratio = Math.min(
      window.devicePixelRatio || 1,
      mobile ? 1.5 : 2
    );

    const width = window.innerWidth;
    const height = window.innerHeight;

    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);

    canvas.style.width = width + "px";
    canvas.style.height = height + "px";

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    columns = Math.ceil(width / fontSize);

    drops = Array.from(
      { length: columns },
      () => Math.random() * -100
    );

    ctx.clearRect(0, 0, width, height);
  }

  function drawMatrix(deltaTime) {
    const width = window.innerWidth;
    const height = window.innerHeight;

    const frameScale = Math.min(
      deltaTime / FRAME_INTERVAL(),
      2
    );

    ctx.fillStyle = "rgba(2, 8, 6, 0.09)";
    ctx.fillRect(0, 0, width, height);

    ctx.font = "400 " + fontSize + "px monospace";
    ctx.shadowBlur = 0;

    for (let i = 0; i < drops.length; i++) {
      const character = characters.charAt(
        Math.floor(Math.random() * characters.length)
      );

      const x = i * fontSize;
      const y = drops[i] * fontSize;

      ctx.fillStyle = Math.random() > 0.975
        ? "#d7ffe8"
        : "rgba(56, 255, 156, 0.88)";

      ctx.fillText(character, x, y);

      if (
        y > height &&
        Math.random() > 0.975
      ) {
        drops[i] = Math.random() * -20;
      }

      drops[i] += RAIN_SPEED() * frameScale;
    }
  }

  function animate(timestamp) {
    if (document.hidden) {
      animationFrame = null;
      return;
    }

    animationFrame = window.requestAnimationFrame(animate);

    if (!lastFrameTime) {
      lastFrameTime = timestamp;
      return;
    }

    const deltaTime = timestamp - lastFrameTime;

    if (deltaTime < FRAME_INTERVAL()) return;

    lastFrameTime = timestamp;
    drawMatrix(deltaTime);
  }

  function startMatrix() {
    if (animationFrame !== null || document.hidden) return;

    lastFrameTime = 0;
    animationFrame = window.requestAnimationFrame(animate);
  }

  function stopMatrix() {
    if (animationFrame !== null) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }

    lastFrameTime = 0;
  }

  resizeCanvas();

  window.addEventListener("resize", resizeCanvas);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopMatrix();
    } else {
      startMatrix();
    }
  });

  startMatrix();
}



/* =====================================================
   4. API REQUEST SYSTEM
===================================================== */

function readApiMetadata(response) {
  const updatedAt = response.headers.get("X-Masferd-Updated-At") || "";
  const responseTime = Number(
    response.headers.get("X-Masferd-Response-Time-Ms")
  );

  return {
    provider: response.headers.get("X-Masferd-Provider") || "Unknown",
    providerId: response.headers.get("X-Masferd-Provider-Id") || "unknown",
    fallback: response.headers.get("X-Masferd-Fallback") === "true",
    responseTimeMs: Number.isFinite(responseTime) ? responseTime : null,
    updatedAt: updatedAt,
    upstreamStatus: response.headers.get("X-Masferd-Upstream-Status") || String(response.status),
    receivedAt: Date.now()
  };
}

function formatApiMetadata(metadata, state = "LIVE") {
  if (!metadata) return state + " | SOURCE: Metadata unavailable";

  const provider = metadata.provider || "Unknown";
  const responseTime = metadata.responseTimeMs == null
    ? "Unavailable"
    : metadata.responseTimeMs + " ms";
  const date = metadata.updatedAt ? new Date(metadata.updatedAt) : null;
  const updated = date && Number.isFinite(date.getTime())
    ? date.toLocaleString()
    : "Unavailable";
  const sourceState = state === "STALE"
    ? "STALE"
    : metadata.fallback
      ? "FALLBACK"
      : "LIVE";

  return sourceState +
    " | SOURCE: " + provider +
    " | RESPONSE: " + responseTime +
    " | UPDATED: " + updated;
}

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

    const metadata = readApiMetadata(response);
    latestApiMetadata = metadata;

    if (response.ok && metadata.provider !== "none") {
      lastSuccessfulApiMetadata = metadata;
    }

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
  } else if (status === "CONNECTING" || status === "STALE") {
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

    lastGoodBlocks = blocks;
    const sourceMetadata = lastSuccessfulApiMetadata || latestApiMetadata;

    renderLatestBlocks(blocks);

    setApiStatus(
      "CONNECTED",
      "Bitcoin Mainnet | " + activeApi + " | " +
      formatApiMetadata(sourceMetadata)
    );

  } catch (error) {
    console.error("Blockchain API error:", error);

    if (lastGoodBlocks) {
      setApiStatus(
        "STALE",
        error.message + " | Showing last successful blockchain snapshot | " +
        formatApiMetadata(lastSuccessfulApiMetadata, "STALE")
      );
    } else {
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
          "Unable to load blockchain data. No successful snapshot is available.";

        row.appendChild(cell);
        elements.blocksBody.appendChild(row);
      }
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
    showSearchStatus("Search completed | " + formatApiMetadata(lastSuccessfulApiMetadata));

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

    totalOutput += outputValue;

    if (outputValue > largestOutput) {
      largestOutput = outputValue;

      largestTransaction = {
        txid: tx.txid || null,
        value: outputValue,
        coinbase: isCoinbase
      };
    }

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

    if (validFee && validWeight) {
      const virtualSize = Math.ceil(weight / 4);

      if (virtualSize > 0) {
        feeForRate += fee;
        totalFeeVirtualSize += virtualSize;
      }
    }
  });

  addResultRow(metrics, "Total Output Value", formatBTC(totalOutput));

  addResultRow(
    metrics,
    "Standard Transaction Output",
    formatBTC(totalStandardOutput)
  );

  addResultRow(
    metrics,
    "Total Transaction Fees",
    feeCount > 0 ? formatBTC(totalFees) : "Unavailable"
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

  addResultRow(metrics, "Standard Transactions Analyzed", standardCount);

  if (largestTransaction) {
    addResultRow(
      metrics,
      "Largest Transaction Output",
      formatBTC(largestTransaction.value)
    );

    addResultRow(
      metrics,
      "Largest Transaction Type",
      largestTransaction.coinbase ? "COINBASE" : "STANDARD"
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

  renderBlockAnalytics(container);

  if (result.transactionError) {
    addResultRow(
      container,
      "Transaction List",
      "Unable to retrieve transactions: " + result.transactionError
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
    addResultRow(item, "Block Height", formatNumber(tx.status.block_height));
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
    tx.fee == null ? "Unavailable" : formatBTC(tx.fee)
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

  addResultRow(container, "Transaction Count", formatNumber(data.tx_count));

  addResultRow(
    container,
    "Block Size",
    data.size == null ? "Unavailable" : formatNumber(data.size) + " bytes"
  );

  addResultRow(
    container,
    "Block Weight",
    data.weight == null ? "Unavailable" : formatNumber(data.weight) + " WU"
  );

  addResultRow(container, "Version", data.version);
  addResultRow(container, "Merkle Root", data.merkle_root);
  addResultRow(container, "Previous Block Hash", data.previousblockhash);
  addResultRow(container, "Median Time", formatDate(data.mediantime));
  addResultRow(container, "Bits", data.bits);

  addResultRow(
    container,
    "Nonce",
    data.nonce == null ? "Unavailable" : formatNumber(data.nonce)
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
    validFee && virtualSize !== null && virtualSize > 0
      ? fee / virtualSize
      : null;

  addResultRow(container, "TXID", data.txid);
  addResultRow(container, "Version", data.version);
  addResultRow(container, "Locktime", data.locktime);

  addResultRow(
    container,
    "Size",
    data.size == null ? "Unavailable" : formatNumber(data.size) + " bytes"
  );

  addResultRow(
    container,
    "Weight",
    data.weight == null ? "Unavailable" : formatNumber(data.weight) + " WU"
  );

  addResultRow(
    container,
    "Virtual Size",
    virtualSize === null ? "Unavailable" : formatNumber(virtualSize) + " vB"
  );

  addResultRow(container, "Input Count", inputs.length);
  addResultRow(container, "Output Count", outputs.length);
  addResultRow(container, "Transaction Type", isCoinbase ? "COINBASE" : "STANDARD");

  addResultRow(
    container,
    "Total Input",
    isCoinbase ? "Coinbase transaction" : formatBTC(totalInput)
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
      input.prevout?.value == null ? "Unavailable" : formatBTC(input.prevout.value)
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

  const confirmedBalance = confirmedReceived - confirmedSent;
  const unconfirmedBalance = unconfirmedReceived - unconfirmedSent;
  const currentBalance = confirmedBalance + unconfirmedBalance;

  addResultRow(container, "Address", result.address);
  addResultRow(container, "Confirmed Received", formatBTC(confirmedReceived));
  addResultRow(container, "Confirmed Sent", formatBTC(confirmedSent));
  addResultRow(container, "Confirmed Balance", formatBTC(confirmedBalance));
  addResultRow(container, "Unconfirmed Received", formatBTC(unconfirmedReceived));
  addResultRow(container, "Unconfirmed Sent", formatBTC(unconfirmedSent));
  addResultRow(container, "Unconfirmed Balance", formatBTC(unconfirmedBalance));
  addResultRow(container, "Current Balance", formatBTC(currentBalance));

  addResultRow(container, "Confirmed Transactions", data.chain_stats?.tx_count);
  addResultRow(container, "Unconfirmed Transactions", data.mempool_stats?.tx_count);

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
===================================================== */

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
  subtitle.style.cssText = "font-size:12px;color:#8aa99a;";

  const status = document.createElement("p");
  status.id = "mempool-status";
  status.textContent = "INITIALIZING...";
  status.style.color = "#f7931a";

  const metrics = document.createElement("div");
  metrics.id = "mempool-metrics";
  metrics.style.cssText = `
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(180px,1fr));
    gap:12px;
    margin:20px 0;
  `;

  const fees = document.createElement("div");
  fees.id = "mempool-fees";
  fees.style.cssText = `
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
    gap:12px;
    margin:20px 0;
  `;

  const recentHeading = document.createElement("h3");
  recentHeading.textContent = "RECENT UNCONFIRMED TRANSACTIONS";
  recentHeading.style.color = "#38ff9c";

  const recentNote = document.createElement("p");
  recentNote.textContent =
    "Latest transactions returned by the mempool API. This is a sample, not the complete mempool.";
  recentNote.style.cssText = "font-size:11px;color:#8aa99a;";

  const recent = document.createElement("div");
  recent.id = "mempool-recent";

  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.textContent = "↻ REFRESH MEMPOOL";

  refresh.style.cssText = `
    padding:10px 15px;
    margin:10px 0;
    border:1px solid #38ff9c;
    background:#0b2419;
    color:#38ff9c;
    cursor:pointer;
    font-family:monospace;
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
    padding:15px;
    border:1px solid rgba(56,255,156,0.25);
    background:rgba(11,36,25,0.55);
    min-width:0;
  `;

  const title = document.createElement("p");
  title.textContent = label;
  title.style.cssText = "font-size:11px;color:#8aa99a;margin:0 0 10px;";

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
   12C. MEMPOOL API DATA
===================================================== */

async function loadMempoolStats() {
  return await apiJson("/mempool");
}

async function loadMempoolFees() {
  return await apiJson("/v1/fees/recommended");
}

async function loadRecentMempoolTransactions() {
  return await apiJson("/mempool/recent");
}

/* =====================================================
   12D. RENDER MEMPOOL STATISTICS
===================================================== */

function renderMempoolStats(data) {
  const container = document.getElementById("mempool-metrics");
  if (!container) return;

  container.replaceChildren();

  const count = Number(data.count);
  const vsize = Number(data.vsize);
  const totalFee = Number(data.total_fee);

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

  container.appendChild(
    createMempoolMetric(
      "REPORTED TOTAL FEES",
      Number.isFinite(totalFee)
        ? (totalFee / 100000000).toFixed(8) + " BTC"
        : "Unavailable"
    )
  );
}

/* =====================================================
   12E. RENDER FEE ESTIMATES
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
      padding:15px;
      border:1px solid ${level.color};
      background:rgba(11,36,25,0.45);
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
   12F. RENDER RECENT TRANSACTIONS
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

  transactions.slice(0, MEMPOOL_RECENT_LIMIT).forEach((tx, index) => {
    const item = document.createElement("div");

    item.style.cssText = `
      padding:12px;
      margin:10px 0;
      border:1px solid rgba(56,255,156,0.2);
      background:rgba(11,36,25,0.3);
      overflow-wrap:anywhere;
    `;

    const heading = document.createElement("p");
    heading.textContent = "TRANSACTION #" + (index + 1);
    heading.style.color = "#38ff9c";

    const txid = document.createElement("p");
    txid.textContent = "TXID: ";
    txid.appendChild(createTransactionButton(tx.txid));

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
      (feeRate === null ? "Unavailable" : feeRate.toFixed(2) + " sat/vB");

    const sizeLine = document.createElement("p");
    sizeLine.textContent =
      "Virtual Size: " +
      (Number.isFinite(vsize) ? vsize.toLocaleString("en-US") + " vB" : "Unavailable");

    const valueLine = document.createElement("p");
    valueLine.textContent =
      "Transaction Value: " +
      (Number.isFinite(value) ? formatBTC(value) : "Unavailable");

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
   13. MEMPOOL ANALYTICS
===================================================== */

/* =====================================================
   13A. CREATE ANALYTICS INTERFACE
===================================================== */

function initializeMempoolAnalytics() {
  if (document.getElementById("mempool-analytics")) return;

  const panel = document.createElement("section");

  panel.id = "mempool-analytics";

  panel.style.cssText = `
    margin:30px 0;
    padding:20px;
    background:rgba(2,12,8,0.96);
    border:1px solid rgba(56,255,156,0.55);
    color:#d7ffe9;
    font-family:monospace;
    overflow:hidden;
  `;

  const heading = document.createElement("h2");
  heading.textContent = "MEMPOOL ANALYTICS";
  heading.style.color = "#38ff9c";

  const subtitle = document.createElement("p");
  subtitle.textContent =
    "BITCOIN MAINNET // FEE DISTRIBUTION, NETWORK PRESSURE AND ACTIVITY";
  subtitle.style.cssText = "font-size:11px;color:#8aa99a;";

  const distribution = document.createElement("div");
  distribution.id = "mempool-fee-distribution";

  const density = document.createElement("div");
  density.id = "mempool-density";

  const pressure = document.createElement("div");
  pressure.id = "mempool-fee-pressure";

  const activity = document.createElement("div");
  activity.id = "mempool-activity";

  [distribution, density, pressure, activity].forEach(section => {
    section.style.cssText = `
      margin:22px 0;
      padding:15px;
      border:1px solid rgba(56,255,156,0.2);
      background:rgba(11,36,25,0.25);
    `;
  });

  const activityNote = document.createElement("p");
  activityNote.id = "mempool-activity-note";
  activityNote.textContent =
    "Activity history starts collecting when this page is opened.";
  activityNote.style.cssText = "font-size:11px;color:#8aa99a;";

  activity.appendChild(activityNote);

  panel.appendChild(heading);
  panel.appendChild(subtitle);
  panel.appendChild(distribution);
  panel.appendChild(density);
  panel.appendChild(pressure);
  panel.appendChild(activity);

  const monitor = document.getElementById("mempool-monitor");

  if (monitor?.parentElement) {
    monitor.insertAdjacentElement("afterend", panel);
  } else {
    document.body.appendChild(panel);
  }

  renderEmptyMempoolAnalytics();
}

/* =====================================================
   13B. ANALYTICS UI HELPERS
===================================================== */

function createAnalyticsHeading(text) {
  const heading = document.createElement("h3");
  heading.textContent = text;
  heading.style.cssText = `
    color:#38ff9c;
    font-size:15px;
    margin:0 0 15px;
  `;
  return heading;
}

function createAnalyticsText(text) {
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  paragraph.style.cssText = `
    color:#a9c7b6;
    font-size:12px;
    line-height:1.6;
    overflow-wrap:anywhere;
  `;
  return paragraph;
}

function createAnalyticsMetric(label, value) {
  const card = document.createElement("div");

  card.style.cssText = `
    padding:12px;
    border:1px solid rgba(56,255,156,0.25);
    background:rgba(2,12,8,0.6);
    min-width:0;
  `;

  const title = document.createElement("p");
  title.textContent = label;
  title.style.cssText = `
    color:#8aa99a;
    font-size:10px;
    margin:0 0 8px;
  `;

  const result = document.createElement("strong");
  result.textContent = value;
  result.style.cssText = `
    display:block;
    color:#38ff9c;
    font-size:18px;
    overflow-wrap:anywhere;
  `;

  card.appendChild(title);
  card.appendChild(result);

  return card;
}

function createAnalyticsGrid() {
  const grid = document.createElement("div");

  grid.style.cssText = `
    display:grid;
    grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
    gap:10px;
  `;

  return grid;
}

function renderEmptyMempoolAnalytics() {
  const distribution = document.getElementById("mempool-fee-distribution");
  const density = document.getElementById("mempool-density");
  const pressure = document.getElementById("mempool-fee-pressure");
  const activity = document.getElementById("mempool-activity");

  if (distribution) {
    distribution.replaceChildren(
      createAnalyticsHeading("FEE RATE DISTRIBUTION"),
      createAnalyticsText("Waiting for mempool histogram data...")
    );
  }

  if (density) {
    density.replaceChildren(
      createAnalyticsHeading("MEMPOOL DENSITY"),
      createAnalyticsText("Waiting for mempool statistics...")
    );
  }

  if (pressure) {
    pressure.replaceChildren(
      createAnalyticsHeading("FEE PRESSURE"),
      createAnalyticsText("Waiting for fee estimates...")
    );
  }

  if (activity) {
    const note = activity.querySelector("#mempool-activity-note");
    activity.replaceChildren(
      createAnalyticsHeading("MEMPOOL ACTIVITY"),
      createAnalyticsText("Collecting initial network sample...")
    );

    if (note) activity.appendChild(note);
  }
}

/* =====================================================
   13C. FEE RATE DISTRIBUTION
   API FORMAT:
   fee_histogram = [[feerate, vsize], ...]
   SECOND VALUE IS VIRTUAL SIZE, NOT TX COUNT.
===================================================== */

function renderFeeRateDistribution(data) {
  const container = document.getElementById("mempool-fee-distribution");
  if (!container) return;

  container.replaceChildren();
  container.appendChild(
    createAnalyticsHeading("FEE RATE DISTRIBUTION")
  );

  const histogram = Array.isArray(data.fee_histogram)
    ? data.fee_histogram
    : [];

  if (!histogram.length) {
    container.appendChild(
      createAnalyticsText("Fee histogram is not available from the API.")
    );
    return;
  }

  const buckets = [
    { label: "≥ 1 sat/vB", min: 1, max: Infinity, vsize: 0 },
    { label: "0.5 – 1 sat/vB", min: 0.5, max: 1, vsize: 0 },
    { label: "0.2 – 0.5 sat/vB", min: 0.2, max: 0.5, vsize: 0 },
    { label: "> 0.1 – 0.2 sat/vB", min: 0.1, max: 0.2, vsize: 0 },
    { label: "≤ 0.1 sat/vB", min: -Infinity, max: 0.1, vsize: 0 }
  ];

  let histogramVsize = 0;

  histogram.forEach(entry => {
    if (!Array.isArray(entry) || entry.length < 2) return;

    const feeRate = Number(entry[0]);
    const vsize = Number(entry[1]);

    if (
      !Number.isFinite(feeRate) ||
      !Number.isFinite(vsize) ||
      vsize < 0
    ) {
      return;
    }

    histogramVsize += vsize;

    const bucket = buckets.find(item => {
      if (item.label === "≥ 1 sat/vB") {
        return feeRate >= 1;
      }

      if (item.label === "0.5 – 1 sat/vB") {
        return feeRate >= 0.5 && feeRate < 1;
      }

      if (item.label === "0.2 – 0.5 sat/vB") {
        return feeRate >= 0.2 && feeRate < 0.5;
      }

      if (item.label === "> 0.1 – 0.2 sat/vB") {
        return feeRate > 0.1 && feeRate < 0.2;
      }

      return feeRate <= 0.1;
    });

    if (bucket) {
      bucket.vsize += vsize;
    }
  });

  const maxVsize = Math.max(
    1,
    ...buckets.map(bucket => bucket.vsize)
  );

  buckets.forEach(bucket => {
    const row = document.createElement("div");
    row.style.margin = "14px 0";

    const label = document.createElement("div");
    label.style.cssText = `
      display:flex;
      justify-content:space-between;
      gap:10px;
      flex-wrap:wrap;
      font-size:11px;
      margin-bottom:6px;
    `;

    const name = document.createElement("span");
    name.textContent = bucket.label;
    name.style.color = "#d7ffe9";

    const amount = document.createElement("span");
    amount.textContent =
      (bucket.vsize / 1000000).toFixed(2) +
      " MB | " +
      (
        histogramVsize > 0
          ? (bucket.vsize / histogramVsize * 100).toFixed(2)
          : "0.00"
      ) +
      "%";

    amount.style.color = "#38ff9c";

    label.appendChild(name);
    label.appendChild(amount);

    const track = document.createElement("div");
    track.style.cssText = `
      height:12px;
      width:100%;
      background:#102219;
      border:1px solid rgba(56,255,156,0.15);
      overflow:hidden;
    `;

    const bar = document.createElement("div");
    bar.style.cssText = `
      height:100%;
      width:${(bucket.vsize / maxVsize) * 100}%;
      background:#16d879;
      box-shadow:0 0 8px rgba(56,255,156,0.3);
    `;

    track.appendChild(bar);
    row.appendChild(label);
    row.appendChild(track);

    container.appendChild(row);
  });

  container.appendChild(
    createAnalyticsText(
      "Distribution is calculated from reported virtual size (vB) grouped by fee rate. Percentages represent each bucket's share of the reported histogram virtual size, not transaction count."
    )
  );

  container.appendChild(
    createAnalyticsText(
      "Reported histogram virtual size: " +
      (histogramVsize / 1000000).toFixed(2) +
      " MB."
    )
  );
}

/* =====================================================
   13D. MEMPOOL DENSITY
===================================================== */

function renderMempoolDensity(data) {
  const container = document.getElementById("mempool-density");
  if (!container) return;

  container.replaceChildren();
  container.appendChild(
    createAnalyticsHeading("MEMPOOL DENSITY")
  );

  const count = Number(data.count);
  const vsize = Number(data.vsize);
  const totalFee = Number(data.total_fee);

  const grid = createAnalyticsGrid();

  grid.appendChild(
    createAnalyticsMetric(
      "TRANSACTION COUNT",
      Number.isFinite(count)
        ? count.toLocaleString("en-US")
        : "Unavailable"
    )
  );

  grid.appendChild(
    createAnalyticsMetric(
      "TOTAL VIRTUAL SIZE",
      Number.isFinite(vsize)
        ? (vsize / 1000000).toFixed(2) + " MB"
        : "Unavailable"
    )
  );

  grid.appendChild(
    createAnalyticsMetric(
      "AVERAGE VIRTUAL SIZE / TX",
      Number.isFinite(count) &&
      Number.isFinite(vsize) &&
      count > 0
        ? (vsize / count).toFixed(2) + " vB"
        : "Unavailable"
    )
  );

  grid.appendChild(
    createAnalyticsMetric(
      "REPORTED TOTAL FEES",
      Number.isFinite(totalFee)
        ? (totalFee / 100000000).toFixed(8) + " BTC"
        : "Unavailable"
    )
  );

  container.appendChild(grid);

  container.appendChild(
    createAnalyticsText(
      "Mempool density describes the reported number of unconfirmed transactions and their combined virtual size. Total fees are the API-reported fee aggregate, not transaction value."
    )
  );
}

/* =====================================================
   13E. FEE PRESSURE
===================================================== */

function renderFeePressure(data) {
  const container = document.getElementById("mempool-fee-pressure");
  if (!container) return;

  container.replaceChildren();
  container.appendChild(
    createAnalyticsHeading("FEE PRESSURE")
  );

  const fastest = Number(data.fastestFee);
  const halfHour = Number(data.halfHourFee);
  const hour = Number(data.hourFee);

  let classification = "UNAVAILABLE";
  let explanation = "Fee estimates are not available.";
  let color = "#8aa99a";

  if (Number.isFinite(fastest) && fastest >= 0) {
    if (fastest <= 2) {
      classification = "LOW";
      explanation =
        "The current high-priority fee estimate is relatively low.";
      color = "#38ff9c";
    } else if (fastest <= 10) {
      classification = "MODERATE";
      explanation =
        "The current high-priority fee estimate indicates moderate fee pressure.";
      color = "#f7931a";
    } else if (fastest <= 30) {
      classification = "HIGH";
      explanation =
        "The current high-priority fee estimate indicates elevated fee pressure.";
      color = "#ff9a45";
    } else {
      classification = "VERY HIGH";
      explanation =
        "The current high-priority fee estimate indicates substantial fee pressure.";
      color = "#ff6464";
    }
  }

  const status = document.createElement("div");
  status.style.cssText = `
    padding:16px;
    margin-bottom:14px;
    border:1px solid ${color};
    background:rgba(2,12,8,0.6);
  `;

  const label = document.createElement("p");
  label.textContent = "CURRENT FEE PRESSURE";
  label.style.cssText = "font-size:11px;color:#8aa99a;";

  const value = document.createElement("strong");
  value.textContent = classification;
  value.style.cssText = `
    display:block;
    color:${color};
    font-size:26px;
    margin:8px 0;
  `;

  const detail = createAnalyticsText(explanation);

  status.appendChild(label);
  status.appendChild(value);
  status.appendChild(detail);

  container.appendChild(status);

  const grid = createAnalyticsGrid();

  [
    ["FASTEST FEE", fastest],
    ["HALF-HOUR FEE", halfHour],
    ["ONE-HOUR FEE", hour]
  ].forEach(([labelText, fee]) => {
    grid.appendChild(
      createAnalyticsMetric(
        labelText,
        Number.isFinite(fee)
          ? fee.toLocaleString("en-US") + " sat/vB"
          : "Unavailable"
      )
    );
  });

  container.appendChild(grid);

  container.appendChild(
    createAnalyticsText(
      "Classification is a heuristic based on the fastest fee estimate: ≤2 LOW, >2–10 MODERATE, >10–30 HIGH, and >30 VERY HIGH sat/vB. These labels are analytical indicators, not protocol-defined Bitcoin network states or guaranteed confirmation times."
    )
  );
}

/* =====================================================
   13F. MEMPOOL ACTIVITY SAMPLING
===================================================== */

function recordMempoolActivity(data) {
  const count = Number(data.count);
  const vsize = Number(data.vsize);

  if (
    !Number.isFinite(count) ||
    !Number.isFinite(vsize) ||
    count < 0 ||
    vsize < 0
  ) {
    return;
  }

  const now = Date.now();

  const lastSample =
    mempoolActivitySamples[mempoolActivitySamples.length - 1];

  // Avoid duplicate samples recorded in the same refresh cycle.
  if (lastSample && now - lastSample.time < 5000) {
    return;
  }

  mempoolActivitySamples.push({
    time: now,
    count: count,
    vsize: vsize
  });

  if (mempoolActivitySamples.length > MEMPOOL_ACTIVITY_LIMIT) {
    mempoolActivitySamples.shift();
  }

  renderMempoolActivity();
}

/* =====================================================
   13G. ACTIVITY CHART
===================================================== */

function createActivityChart(samples, key, label, unit) {
  const wrapper = document.createElement("div");
  wrapper.style.margin = "18px 0";

  const heading = document.createElement("p");
  heading.textContent = label;
  heading.style.cssText = `
    color:#38ff9c;
    font-size:12px;
    margin-bottom:8px;
  `;

  wrapper.appendChild(heading);

  if (samples.length < 2) {
    wrapper.appendChild(
      createAnalyticsText(
        "Waiting for another sample. Data refreshes approximately every 20 seconds."
      )
    );

    return wrapper;
  }

  const values = samples.map(sample => sample[key]);

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const range = Math.max(1, maxValue - minValue);

  const width = 700;
  const height = 150;
  const padding = 12;

  const points = values.map((value, index) => {
    const x = padding +
      (index / Math.max(1, values.length - 1)) *
      (width - padding * 2);

    const y = height - padding -
      ((value - minValue) / range) *
      (height - padding * 2);

    return {
      x: x,
      y: y
    };
  });

  const svgNS = "http://www.w3.org/2000/svg";

  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "150");
  svg.style.display = "block";
  svg.style.background = "rgba(2,12,8,0.65)";
  svg.style.border = "1px solid rgba(56,255,156,0.2)";

  const polyline = document.createElementNS(svgNS, "polyline");

  polyline.setAttribute(
    "points",
    points.map(point => `${point.x},${point.y}`).join(" ")
  );

  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke", "#38ff9c");
  polyline.setAttribute("stroke-width", "2");
  polyline.setAttribute("stroke-linejoin", "round");
  polyline.setAttribute("stroke-linecap", "round");

  svg.appendChild(polyline);

  const latest = points[points.length - 1];

  const circle = document.createElementNS(svgNS, "circle");
  circle.setAttribute("cx", latest.x);
  circle.setAttribute("cy", latest.y);
  circle.setAttribute("r", "4");
  circle.setAttribute("fill", "#ffffff");

  svg.appendChild(circle);
  wrapper.appendChild(svg);

  const rangeText = createAnalyticsText(
    "MIN: " +
    minValue.toLocaleString("en-US") +
    " " + unit +
    " | MAX: " +
    maxValue.toLocaleString("en-US") +
    " " + unit +
    " | CURRENT: " +
    values[values.length - 1].toLocaleString("en-US") +
    " " + unit
  );

  wrapper.appendChild(rangeText);

  return wrapper;
}

function renderMempoolActivity() {
  const container = document.getElementById("mempool-activity");
  if (!container) return;

  container.replaceChildren();

  container.appendChild(
    createAnalyticsHeading("MEMPOOL ACTIVITY")
  );

  const samples = mempoolActivitySamples;

  const note = createAnalyticsText(
    "Samples collected: " +
    samples.length +
    " / " +
    MEMPOOL_ACTIVITY_LIMIT +
    ". Sampling interval: approximately 20 seconds. Historical data begins when this page is opened."
  );

  container.appendChild(note);

  if (!samples.length) {
    container.appendChild(
      createAnalyticsText("Waiting for the first valid mempool sample...")
    );
    return;
  }

  container.appendChild(
    createActivityChart(
      samples,
      "count",
      "UNCONFIRMED TRANSACTION COUNT",
      "transactions"
    )
  );

  container.appendChild(
    createActivityChart(
      samples,
      "vsize",
      "MEMPOOL VIRTUAL SIZE",
      "vB"
    )
  );

  if (samples.length >= 2) {
    const first = samples[0];
    const last = samples[samples.length - 1];

    const countChange = last.count - first.count;
    const vsizeChange = last.vsize - first.vsize;

    const summary = document.createElement("div");
    summary.style.cssText = `
      padding:12px;
      margin-top:12px;
      border:1px solid rgba(56,255,156,0.25);
      background:rgba(11,36,25,0.4);
    `;

    addResultRow(
      summary,
      "Transaction Count Change",
      (countChange > 0 ? "+" : "") +
      countChange.toLocaleString("en-US")
    );

    addResultRow(
      summary,
      "Virtual Size Change",
      (vsizeChange > 0 ? "+" : "") +
      vsizeChange.toLocaleString("en-US") +
      " vB"
    );

    container.appendChild(summary);
  }
}

/* =====================================================
   13H. UPDATE ALL ANALYTICS
===================================================== */

function updateMempoolAnalytics(stats, fees) {
  if (stats && typeof stats === "object") {
    renderFeeRateDistribution(stats);
    renderMempoolDensity(stats);
    recordMempoolActivity(stats);
  }

  if (fees && typeof fees === "object") {
    renderFeePressure(fees);
  }
}

/* =====================================================
   14. MEMPOOL DATA REFRESH
===================================================== */

async function loadMempoolData() {
  if (mempoolRefreshing) return;

  mempoolRefreshing = true;

  setMempoolStatus(
    "UPDATING MEMPOOL DATA...",
    "#f7931a"
  );

  try {
    const results = await Promise.allSettled([
      loadMempoolStats(),
      loadMempoolFees(),
      loadRecentMempoolTransactions()
    ]);

    let successCount = 0;

    let statsData = null;
    let feesData = null;

    if (results[0].status === "fulfilled") {
      statsData = results[0].value;
      renderMempoolStats(statsData);
      successCount++;
      mempoolHasGoodData = true;
    } else {
      console.error("Mempool stats error:", results[0].reason);
    }

    if (results[1].status === "fulfilled") {
      feesData = results[1].value;
      renderMempoolFees(feesData);
      successCount++;
      mempoolHasGoodData = true;
    } else {
      console.error("Mempool fee error:", results[1].reason);
    }

    if (results[2].status === "fulfilled") {
      renderRecentMempoolTransactions(results[2].value);
      successCount++;
      mempoolHasGoodData = true;
    } else {
      console.error("Mempool recent transactions error:", results[2].reason);
    }

    try {
      updateMempoolAnalytics(statsData, feesData);
    } catch (analyticsError) {
      console.error("Mempool analytics error:", analyticsError);
    }

    if (successCount === 3) {
      setMempoolStatus(
        "CONNECTED | MEMPOOL DATA LIVE | " +
        formatApiMetadata(lastSuccessfulApiMetadata),
        "#38ff9c"
      );
    } else if (successCount > 0) {
      setMempoolStatus(
        "PARTIAL DATA | SOME ENDPOINTS UNAVAILABLE | " +
        formatApiMetadata(lastSuccessfulApiMetadata),
        "#f7931a"
      );
    } else if (mempoolHasGoodData) {
      setMempoolStatus(
        "STALE | REFRESH FAILED | LAST GOOD DATA RETAINED",
        "#f7931a"
      );
    } else {
      setMempoolStatus(
        "ERROR | UNABLE TO LOAD MEMPOOL DATA",
        "#ff6464"
      );
    }

  } catch (error) {
    console.error("Mempool refresh error:", error);

    setMempoolStatus(
      mempoolHasGoodData
        ? "STALE | " + error.message + " | LAST GOOD DATA RETAINED"
        : "ERROR | " + error.message,
      mempoolHasGoodData ? "#f7931a" : "#ff6464"
    );

  } finally {
    mempoolRefreshing = false;
  }
}

/* =====================================================
   15. MEMPOOL INITIALIZATION
===================================================== */

initializeMempoolMonitor();
initializeMempoolAnalytics();

loadMempoolData();

window.setInterval(
  loadMempoolData,
  MEMPOOL_REFRESH_INTERVAL
);

/* =====================================================
   16. BITCOIN HALVING RADAR
===================================================== */

async function updateHalvingRadar() {
  const targetHeight = 1050000;
  const halvingInterval = 210000;
  const genesisSubsidy = 50;

  const elements = {
    status: document.getElementById("halving-status"),
    current: document.getElementById("halving-current"),
    remaining: document.getElementById("halving-remaining"),
    percent: document.getElementById("halving-percent"),
    time: document.getElementById("halving-time"),
    progress: document.getElementById("halving-progress-bar")
  };

  if (!elements.current) return;

  try {
    const heightText = await apiRequest("/blocks/tip/height");
    const currentHeight = Number(heightText.trim());

    if (!Number.isSafeInteger(currentHeight) || currentHeight < 0) {
      throw new Error("Invalid block height");
    }

    const nextHalving =
      (Math.floor(currentHeight / halvingInterval) + 1) *
      halvingInterval;

    const remaining = Math.max(0, nextHalving - currentHeight);

    const progress = Math.min(
      100,
      (currentHeight % halvingInterval) / halvingInterval * 100
    );

    const nextSubsidy =
      genesisSubsidy / Math.pow(2, nextHalving / halvingInterval);

    const estimatedMilliseconds =
      remaining * 10 * 60 * 1000;

    const estimatedDate = new Date(
      Date.now() + estimatedMilliseconds
    );

    const years = Math.floor(
      estimatedMilliseconds / (365.25 * 24 * 60 * 60 * 1000)
    );

    const days = Math.floor(
      (estimatedMilliseconds % (365.25 * 24 * 60 * 60 * 1000)) /
      (24 * 60 * 60 * 1000)
    );

    elements.current.textContent =
      currentHeight.toLocaleString("en-US");

    elements.remaining.textContent =
      remaining.toLocaleString("en-US");

    elements.percent.textContent =
      progress.toFixed(4) + "%";

    elements.time.textContent =
      years + "Y " + days + "D";

    elements.progress.style.width = progress + "%";

    document.getElementById("halving-target").textContent =
      nextHalving.toLocaleString("en-US");

    document.querySelector(
      ".halving-footer div:first-child strong"
    ).textContent = nextSubsidy.toFixed(8) + " BTC";

    elements.status.textContent = "LIVE BLOCK DATA";

  } catch (error) {
    elements.status.textContent = "STALE / DATA UNAVAILABLE";
    console.error("Halving Radar:", error);
  }
}

updateHalvingRadar();

window.setInterval(updateHalvingRadar, 60000);
