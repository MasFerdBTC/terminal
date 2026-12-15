
/* =====================================================
   MASFERDBITCOIN TERMINAL
   FILE: app.js
   CORE: MATRIX + BITCOIN BLOCKCHAIN API
   VERSION: ENHANCED ADDRESS DETAILS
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

let activeApi = API_ENDPOINTS[0];
let currentHeight = null;
let isRefreshing = false;

let currentAddress = null;
let currentAddressHistory = [];
let currentAddressHasMore = false;
let currentAddressLoading = false;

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
      elements.blocksBody.innerHTML =
        '<tr><td colspan="4" class="empty-state">' +
        "Unable to load blockchain data. Please try again." +
        "</td></tr>";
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
  const value = query.trim();

  if (!value) {
    showSearchStatus("Enter a block height, TXID, or address.");
    return;
  }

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

async function searchBlockHeight(height) {
  const hash = (await apiRequest(
    "/block-height/" + height
  )).trim();

  if (!/^[a-fA-F0-9]{64}$/.test(hash)) {
    throw new Error("Block not found.");
  }

  const block = await apiJson("/block/" + hash);

  return {
    type: "BLOCK",
    data: block
  };
}

async function searchTransaction(txid) {
  const transaction = await apiJson("/tx/" + txid);

  return {
    type: "TRANSACTION",
    data: transaction
  };
}

/* =====================================================
   8A. ADDRESS SEARCH + TRANSACTION HISTORY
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
   8B. LOAD MORE ADDRESS TRANSACTIONS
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
        const item = createAddressTransactionItem(
          tx,
          currentAddressHistory.length -
          newTransactions.length +
          index +
          1
        );

        historyContainer.appendChild(item);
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

    if (!newTransactions.length && button) {
      button.remove();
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
   9. SEARCH RESULT DISPLAY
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

/* =====================================================
   9A. BTC FORMATTER
===================================================== */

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

/* =====================================================
   9B. RESULT ROW BUILDER
===================================================== */

function addResultRow(container, label, value) {
  const row = document.createElement("p");

  const strong = document.createElement("strong");
  strong.textContent = label + ": ";

  const text = document.createElement("span");
  text.textContent = value == null
    ? "Unavailable"
    : String(value);

  row.appendChild(strong);
  row.appendChild(text);

  container.appendChild(row);
}

/* =====================================================
   9C. TRANSACTION STATUS
===================================================== */

function getTransactionStatus(tx) {
  if (tx.status?.confirmed) {
    return "CONFIRMED";
  }

  return "UNCONFIRMED / MEMPOOL";
}

/* =====================================================
   9D. ADDRESS TRANSACTION ITEM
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

  const txidButton = document.createElement("button");

  txidButton.type = "button";
  txidButton.textContent = tx.txid || "Unavailable";
  txidButton.style.background = "transparent";
  txidButton.style.border = "none";
  txidButton.style.padding = "0";
  txidButton.style.color = "#38ff9c";
  txidButton.style.cursor = "pointer";
  txidButton.style.textAlign = "left";
  txidButton.style.overflowWrap = "anywhere";

  txidButton.addEventListener("click", () => {
    if (!tx.txid) return;

    if (elements.searchInput) {
      elements.searchInput.value = tx.txid;
    }

    searchBlockchain(tx.txid);
  });

  txidLabel.appendChild(txidButton);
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
    const blockHeight = document.createElement("p");

    blockHeight.textContent =
      "Block Height: " +
      Number(tx.status.block_height).toLocaleString("en-US");

    item.appendChild(blockHeight);
  }

  const time = document.createElement("p");

  if (confirmed && tx.status.block_time) {
    time.textContent =
      "Block Time: " +
      new Date(
        tx.status.block_time * 1000
      ).toLocaleString();
  } else {
    time.textContent = "Block Time: Pending confirmation";
  }

  item.appendChild(time);

  const inputs = Array.isArray(tx.vin) ? tx.vin : [];
  const outputs = Array.isArray(tx.vout) ? tx.vout : [];

  const received = outputs.reduce((sum, output) => {
    if (
      output.scriptpubkey_address === currentAddress
    ) {
      return sum + Number(output.value || 0);
    }

    return sum;
  }, 0);

  const spent = inputs.reduce((sum, input) => {
    if (
      input.prevout?.scriptpubkey_address === currentAddress
    ) {
      return sum + Number(input.prevout.value || 0);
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

  const fee = document.createElement("p");

  fee.textContent =
    "Transaction Fee: " +
    (
      tx.fee == null
        ? "Unavailable"
        : formatBTC(tx.fee)
    );

  item.appendChild(fee);

  return item;
}

/* =====================================================
   9E. ADDRESS HISTORY RENDERER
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

  if (result.history.length >= ADDRESS_TX_LIMIT) {
    const button = document.createElement("button");

    button.type = "button";
    button.textContent = "LOAD MORE TRANSACTIONS";

    button.style.margin = "12px 0";
    button.style.padding = "10px 16px";
    button.style.background = "#0b2419";
    button.style.border = "1px solid #38ff9c";
    button.style.color = "#38ff9c";
    button.style.cursor = "pointer";

    button.addEventListener("click", () => {
      loadMoreAddressTransactions(button);
    });

    container.appendChild(button);
  }
}

/* =====================================================
   9F. ADVANCED SEARCH RESULT RENDERER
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

  const data = result.data;

  /* ================================================
     BLOCK DETAILS
  ================================================ */

  if (result.type === "BLOCK") {
    addResultRow(container, "Block Height", data.height);
    addResultRow(container, "Block Hash", data.id);

    addResultRow(
      container,
      "Timestamp",
      data.timestamp
        ? new Date(data.timestamp * 1000).toLocaleString()
        : "Unavailable"
    );

    addResultRow(container, "Transactions", data.tx_count);
    addResultRow(container, "Size", data.size + " bytes");
    addResultRow(container, "Weight", data.weight);
    addResultRow(container, "Previous Block", data.previousblockhash);
  }

  /* ================================================
     ADVANCED TRANSACTION DETAILS
  ================================================ */

  else if (result.type === "TRANSACTION") {
    const inputs = Array.isArray(data.vin) ? data.vin : [];
    const outputs = Array.isArray(data.vout) ? data.vout : [];

    const totalInput = inputs.reduce((sum, input) => {
      return sum + Number(input.prevout?.value || 0);
    }, 0);

    const totalOutput = outputs.reduce((sum, output) => {
      return sum + Number(output.value || 0);
    }, 0);

    const isCoinbase = inputs.some(input => input.is_coinbase);

    const fee = Number(data.fee);
    const weight = Number(data.weight);

    const virtualSize = Number.isFinite(weight)
      ? Math.ceil(weight / 4)
      : null;

    const feeRate =
      Number.isFinite(fee) &&
      Number.isFinite(virtualSize) &&
      virtualSize > 0
        ? fee / virtualSize
        : null;

    addResultRow(container, "TXID", data.txid);
    addResultRow(container, "Version", data.version);
    addResultRow(container, "Locktime", data.locktime);

    addResultRow(container, "Size", data.size + " bytes");
    addResultRow(container, "Weight", data.weight);

    addResultRow(
      container,
      "Virtual Size",
      virtualSize === null
        ? "Unavailable"
        : virtualSize + " vB"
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
      isCoinbase ? "Coinbase transaction" : formatBTC(totalInput)
    );

    addResultRow(
      container,
      "Total Output",
      formatBTC(totalOutput)
    );

    addResultRow(
      container,
      "Transaction Fee",
      isCoinbase
        ? "Not applicable (coinbase)"
        : formatBTC(fee)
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
      addResultRow(
        container,
        "Block Height",
        data.status.block_height
      );

      addResultRow(
        container,
        "Block Hash",
        data.status.block_hash
      );

      addResultRow(
        container,
        "Block Time",
        data.status.block_time
          ? new Date(
              data.status.block_time * 1000
            ).toLocaleString()
          : "Unavailable"
      );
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
        addResultRow(
          container,
          "Input #" + number,
          "COINBASE"
        );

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
      addResultRow(
        container,
        "Additional Inputs",
        inputs.length - 10
      );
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
      addResultRow(
        container,
        "Additional Outputs",
        outputs.length - 10
      );
    }
  }

  /* ================================================
     ENHANCED BITCOIN ADDRESS DETAILS
  ================================================ */

  else if (result.type === "ADDRESS") {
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

    addResultRow(
      container,
      "Confirmed Received",
      formatBTC(confirmedReceived)
    );

    addResultRow(
      container,
      "Confirmed Sent",
      formatBTC(confirmedSent)
    );

    addResultRow(
      container,
      "Confirmed Balance",
      formatBTC(confirmedBalance)
    );

    addResultRow(
      container,
      "Unconfirmed Received",
      formatBTC(unconfirmedReceived)
    );

    addResultRow(
      container,
      "Unconfirmed Sent",
      formatBTC(unconfirmedSent)
    );

    addResultRow(
      container,
      "Unconfirmed Balance",
      formatBTC(unconfirmedBalance)
    );

    addResultRow(
      container,
      "Current Balance",
      formatBTC(currentBalance)
    );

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
