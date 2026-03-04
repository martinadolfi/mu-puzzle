(function () {
  "use strict";

  // ── State ──────────────────────────────────────────
  // Each node: { str, parentIdx, rule }
  // parentIdx: index into nodes array (-1 for axiom)
  // rule: 0 = axiom, 1-4 = rule number
  var nodes = [];
  var activeIdx = 0; // index of the currently selected node

  var STORAGE_KEY = "mu_puzzle_state";

  // ── DOM refs ───────────────────────────────────────
  var currentStringEl = document.getElementById("current-string");
  var historyListEl = document.getElementById("history-list");
  var historyCountEl = document.getElementById("history-count");
  var ruleBtns = document.querySelectorAll(".rule-btn");
  var btnRestart = document.getElementById("btn-restart");
  var btnClear = document.getElementById("btn-clear");
  var modalOverlay = document.getElementById("modal-overlay");
  var modalOptions = document.getElementById("modal-options");
  var modalCancel = document.getElementById("modal-cancel");
  var modalTitle = document.getElementById("modal-title");

  // ── Helpers ────────────────────────────────────────
  function colorize(str) {
    return str
      .split("")
      .map(function (ch) {
        return '<span class="char-' + ch + '">' + ch + "</span>";
      })
      .join("");
  }

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ nodes: nodes, activeIdx: activeIdx })
      );
    } catch (_) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && Array.isArray(data.nodes) && data.nodes.length > 0) {
          nodes = data.nodes;
          activeIdx = typeof data.activeIdx === "number" ? data.activeIdx : 0;
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  // ── Rule applicability ─────────────────────────────
  function canApply(rule, str) {
    switch (rule) {
      case 1:
        return str.charAt(str.length - 1) === "I";
      case 2:
        return str.length >= 2 && str.charAt(0) === "M";
      case 3:
        return str.indexOf("III") !== -1;
      case 4:
        return str.indexOf("UU") !== -1;
    }
    return false;
  }

  // ── Apply rule (returns array of possible results) ─
  function applyRule(rule, str) {
    var results = [];
    switch (rule) {
      case 1:
        results.push(str + "U");
        break;
      case 2:
        results.push("M" + str.slice(1) + str.slice(1));
        break;
      case 3:
        // find all positions of III
        for (var i = 0; i <= str.length - 3; i++) {
          if (str.substring(i, i + 3) === "III") {
            results.push(str.substring(0, i) + "U" + str.substring(i + 3));
          }
        }
        break;
      case 4:
        for (var j = 0; j <= str.length - 2; j++) {
          if (str.substring(j, j + 2) === "UU") {
            results.push(str.substring(0, j) + str.substring(j + 2));
          }
        }
        break;
    }
    // dedupe
    var seen = {};
    return results.filter(function (r) {
      if (seen[r]) return false;
      seen[r] = true;
      return true;
    });
  }

  // Build a highlighted string showing where the rule applies
  function highlightApplication(rule, str, resultStr) {
    // We'll show the result with the changed part highlighted
    switch (rule) {
      case 3: {
        // Find which III was replaced: compare str and resultStr
        for (var i = 0; i <= str.length - 3; i++) {
          if (str.substring(i, i + 3) === "III") {
            var candidate = str.substring(0, i) + "U" + str.substring(i + 3);
            if (candidate === resultStr) {
              return (
                escapeHtml(str.substring(0, i)) +
                '<span class="highlight">III&rarr;U</span>' +
                escapeHtml(str.substring(i + 3))
              );
            }
          }
        }
        return escapeHtml(resultStr);
      }
      case 4: {
        for (var j = 0; j <= str.length - 2; j++) {
          if (str.substring(j, j + 2) === "UU") {
            var cand = str.substring(0, j) + str.substring(j + 2);
            if (cand === resultStr) {
              return (
                escapeHtml(str.substring(0, j)) +
                '<span class="highlight">UU&rarr;&empty;</span>' +
                escapeHtml(str.substring(j + 2))
              );
            }
          }
        }
        return escapeHtml(resultStr);
      }
      default:
        return escapeHtml(resultStr);
    }
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ── Find or add node, returns index ────────────────
  function findOrAddNode(str, parentIdx, rule) {
    // Check if this exact derivation exists already
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].str === str) {
        return i;
      }
    }
    nodes.push({ str: str, parentIdx: parentIdx, rule: rule });
    return nodes.length - 1;
  }

  // ── Get derivation path ────────────────────────────
  function getPath(idx) {
    var path = [];
    var cur = idx;
    while (cur >= 0) {
      var n = nodes[cur];
      path.unshift({ str: n.str, rule: n.rule });
      cur = n.parentIdx;
    }
    return path;
  }

  // ── Rule label ─────────────────────────────────────
  function ruleLabel(r) {
    var labels = { 0: "Axiom", 1: "Rule I", 2: "Rule II", 3: "Rule III", 4: "Rule IV" };
    return labels[r] || "";
  }

  // ── Render ─────────────────────────────────────────
  function render() {
    var currentStr = nodes[activeIdx].str;

    // Current string
    currentStringEl.innerHTML = colorize(currentStr);
    currentStringEl.classList.remove("pulse");
    // trigger reflow
    void currentStringEl.offsetWidth;
    currentStringEl.classList.add("pulse");

    // Rule buttons
    for (var i = 0; i < ruleBtns.length; i++) {
      var rule = parseInt(ruleBtns[i].getAttribute("data-rule"), 10);
      ruleBtns[i].disabled = !canApply(rule, currentStr);
    }

    // History
    renderHistory();
    save();
  }

  function renderHistory() {
    historyCountEl.textContent = "(" + nodes.length + ")";

    // Build HTML
    var html = "";
    for (var i = nodes.length - 1; i >= 0; i--) {
      var n = nodes[i];
      var isActive = i === activeIdx;
      var path = getPath(i);
      var stepsCount = path.length - 1;

      // Path HTML
      var pathHtml = "";
      for (var p = 0; p < path.length; p++) {
        if (p > 0) {
          pathHtml +=
            '<span class="path-arrow">&rarr;</span>' +
            '<span class="path-rule">' +
            ruleLabel(path[p].rule) +
            "</span> ";
        }
        pathHtml += '<span class="path-step">' + colorize(path[p].str) + "</span> ";
      }

      html +=
        '<div class="history-item' +
        (isActive ? " active" : "") +
        '" data-idx="' +
        i +
        '">' +
        '<div class="history-row">' +
        '<span class="history-string">' +
        colorize(n.str) +
        "</span>" +
        '<span class="history-badge">' +
        stepsCount +
        (stepsCount === 1 ? " step" : " steps") +
        "</span>" +
        '<span class="history-toggle">&#9654;</span>' +
        "</div>" +
        '<div class="history-path">' +
        pathHtml +
        "</div>" +
        "</div>";
    }
    historyListEl.innerHTML = html;
  }

  // ── Modal ──────────────────────────────────────────
  function showModal(rule, options, sourceStr) {
    modalTitle.textContent =
      "Choose where to apply " + ruleLabel(rule) + ":";
    modalOptions.innerHTML = "";

    options.forEach(function (resultStr) {
      var btn = document.createElement("button");
      btn.className = "modal-option";
      btn.innerHTML = highlightApplication(rule, sourceStr, resultStr);
      btn.addEventListener("click", function () {
        hideModal();
        commitRule(rule, resultStr);
      });
      modalOptions.appendChild(btn);
    });

    modalOverlay.classList.remove("hidden");
  }

  function hideModal() {
    modalOverlay.classList.add("hidden");
  }

  // ── Commit a rule application ──────────────────────
  function commitRule(rule, resultStr) {
    var idx = findOrAddNode(resultStr, activeIdx, rule);
    activeIdx = idx;
    render();
  }

  // ── Event handlers ─────────────────────────────────
  ruleBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var rule = parseInt(btn.getAttribute("data-rule"), 10);
      var currentStr = nodes[activeIdx].str;
      if (!canApply(rule, currentStr)) return;

      var results = applyRule(rule, currentStr);
      if (results.length === 0) return;

      if (results.length === 1) {
        commitRule(rule, results[0]);
      } else {
        showModal(rule, results, currentStr);
      }
    });
  });

  modalCancel.addEventListener("click", hideModal);
  modalOverlay.addEventListener("click", function (e) {
    if (e.target === modalOverlay) hideModal();
  });

  // History click delegation
  historyListEl.addEventListener("click", function (e) {
    var item = e.target.closest(".history-item");
    if (!item) return;
    var idx = parseInt(item.getAttribute("data-idx"), 10);

    // Toggle expand/collapse
    var toggle = e.target.closest(".history-toggle");
    var badge = e.target.closest(".history-badge");
    if (toggle || badge) {
      item.classList.toggle("expanded");
      return;
    }

    // Select this string as active
    if (idx !== activeIdx) {
      activeIdx = idx;
      render();
    } else {
      // If already active, toggle expand
      item.classList.toggle("expanded");
    }
  });

  btnRestart.addEventListener("click", function () {
    activeIdx = 0;
    render();
  });

  btnClear.addEventListener("click", function () {
    if (!confirm("Clear all progress and start fresh?")) return;
    localStorage.removeItem(STORAGE_KEY);
    init();
  });

  // Keyboard: Escape closes modal
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") hideModal();
  });

  // ── Init ───────────────────────────────────────────
  function init() {
    if (!load()) {
      nodes = [{ str: "MI", parentIdx: -1, rule: 0 }];
      activeIdx = 0;
    }
    render();
  }

  init();
})();
