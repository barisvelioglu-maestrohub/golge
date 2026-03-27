// ===== DOM =====
const tabs = document.querySelectorAll(".tab");
const camRow = document.getElementById("camRow");
const camSelect = document.getElementById("camSelect");
const micSelect = document.getElementById("micSelect");
const camToggle = document.getElementById("camToggle");
const micToggle = document.getElementById("micToggle");
const startBtn = document.getElementById("startBtn");
const settingsToggle = document.getElementById("settingsToggle");
const settingsPanel = document.getElementById("settingsPanel");
const closeBtn = document.getElementById("closeBtn");
const serverUrlInput = document.getElementById("serverUrl");
const saveBtn = document.getElementById("saveBtn");
const testBtn = document.getElementById("testBtn");
const statusEl = document.getElementById("status");
const openAppLink = document.getElementById("openApp");

let mode = "screen-cam";
let cameraOn = true;
let micOn = true;

// ===== TABS =====
tabs.forEach(function(tab) {
  tab.addEventListener("click", function() {
    tabs.forEach(function(t) { t.classList.remove("active"); });
    tab.classList.add("active");
    mode = tab.dataset.mode;
    camRow.style.display = mode === "screen" ? "none" : "flex";
  });
});

// ===== TOGGLES =====
camToggle.addEventListener("click", function() {
  cameraOn = !cameraOn;
  camToggle.classList.toggle("on", cameraOn);
  camSelect.disabled = !cameraOn;
});

micToggle.addEventListener("click", function() {
  micOn = !micOn;
  micToggle.classList.toggle("on", micOn);
  micSelect.disabled = !micOn;
});

// ===== SETTINGS =====
settingsToggle.addEventListener("click", function() {
  settingsPanel.classList.toggle("show");
});

closeBtn.addEventListener("click", function() { window.close(); });

// ===== LOAD SETTINGS =====
chrome.storage.sync.get({ serverUrl: "http://localhost:3000" }, function(items) {
  serverUrlInput.value = items.serverUrl;
  openAppLink.href = items.serverUrl;
});

saveBtn.addEventListener("click", function() {
  var url = serverUrlInput.value.replace(/\/$/, "");
  chrome.storage.sync.set({ serverUrl: url }, function() {
    openAppLink.href = url;
    showStatus("Settings saved!", "success");
  });
});

testBtn.addEventListener("click", function() {
  testBtn.textContent = "Testing...";
  testBtn.disabled = true;
  chrome.runtime.sendMessage({ type: "test-connection" }, function(r) {
    testBtn.textContent = "Test Connection";
    testBtn.disabled = false;
    if (r && r.success) {
      showStatus("Connected to " + r.serverUrl, "success");
    } else {
      showStatus("Failed: " + (r ? r.error : "Unknown"), "error");
    }
  });
});

openAppLink.addEventListener("click", function(e) {
  e.preventDefault();
  chrome.tabs.create({ url: openAppLink.href });
});

// ===== LOAD DEVICES =====
async function loadDevices() {
  camSelect.innerHTML = "<option>Detecting...</option>";
  micSelect.innerHTML = "<option>Detecting...</option>";

  try {
    // Request both permissions separately to maximize success
    try {
      var vs = await navigator.mediaDevices.getUserMedia({ video: true });
      vs.getTracks().forEach(function(t) { t.stop(); });
    } catch(e) { console.log("cam permission:", e.message); }

    try {
      var as = await navigator.mediaDevices.getUserMedia({ audio: true });
      as.getTracks().forEach(function(t) { t.stop(); });
    } catch(e) { console.log("mic permission:", e.message); }

    var devices = await navigator.mediaDevices.enumerateDevices();
    var cams = devices.filter(function(d) { return d.kind === "videoinput"; });
    var mics = devices.filter(function(d) { return d.kind === "audioinput"; });

    if (cams.length > 0) {
      camSelect.innerHTML = cams.map(function(d, i) {
        var label = d.label || ("Camera " + (i + 1));
        return '<option value="' + d.deviceId + '">' + label + '</option>';
      }).join("");
    } else {
      camSelect.innerHTML = '<option value="">No cameras found</option>';
    }

    if (mics.length > 0) {
      micSelect.innerHTML = mics.map(function(d, i) {
        var label = d.label || ("Microphone " + (i + 1));
        return '<option value="' + d.deviceId + '">' + label + '</option>';
      }).join("");
    } else {
      micSelect.innerHTML = '<option value="">No microphones found</option>';
    }
  } catch(e) {
    console.error("Device error:", e);
    camSelect.innerHTML = '<option value="">Default Camera</option>';
    micSelect.innerHTML = '<option value="">Default Microphone</option>';
  }
}

// Listen for device plug/unplug
if (navigator.mediaDevices) {
  navigator.mediaDevices.addEventListener("devicechange", loadDevices);
}

loadDevices();

// ===== START RECORDING =====
startBtn.addEventListener("click", async function() {
  startBtn.textContent = "Starting...";
  startBtn.disabled = true;

  try {
    var queryResult = await chrome.tabs.query({ active: true, currentWindow: true });
    var tab = queryResult[0];

    if (!tab || !tab.id) {
      showStatus("No active tab found", "error");
      resetStartBtn();
      return;
    }

    // Can't inject into chrome:// pages
    if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://") || tab.url.startsWith("edge://"))) {
      showStatus("Cannot record browser pages. Go to a website.", "error");
      resetStartBtn();
      return;
    }

    // Inject content script
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content/content.js"],
      });
    } catch(e) {
      console.log("Injection:", e.message);
    }

    try {
      await chrome.scripting.insertCSS({
        target: { tabId: tab.id },
        files: ["content/content.css"],
      });
    } catch(e) {
      console.log("CSS:", e.message);
    }

    // Wait for script to load
    await new Promise(function(r) { setTimeout(r, 500); });

    // Send start message
    chrome.tabs.sendMessage(tab.id, {
      type: "start-recording",
      mode: mode,
      cameraOn: cameraOn,
      micOn: micOn,
      cameraDevice: camSelect.value || "",
      micDevice: micSelect.value || "",
    }, function(response) {
      if (chrome.runtime.lastError) {
        console.error("Message error:", chrome.runtime.lastError.message);
        showStatus("Failed. Try reloading the page first.", "error");
        resetStartBtn();
        return;
      }
      window.close();
    });
  } catch(e) {
    console.error("Start error:", e);
    showStatus("Error: " + e.message, "error");
    resetStartBtn();
  }
});

function resetStartBtn() {
  startBtn.innerHTML = '<svg viewBox="0 0 24 24" style="width:16px;height:16px;fill:white"><circle cx="12" cy="12" r="10"/></svg> Start recording';
  startBtn.disabled = false;
}

function showStatus(msg, type) {
  statusEl.textContent = msg;
  statusEl.className = "status " + type;
  setTimeout(function() { statusEl.className = "status"; }, 5000);
}
