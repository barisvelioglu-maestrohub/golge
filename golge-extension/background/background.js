// GOLGE Background Service Worker
// Handles uploads (has full network access via host_permissions)

var DEFAULT_SERVER = "http://localhost:3000";

async function getServerUrl() {
  var result = await chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER });
  return result.serverUrl.replace(/\/$/, "");
}

// Convert base64 to Blob
function base64ToBlob(base64, mimeType) {
  var sliceSize = 512;
  var byteChars = atob(base64);
  var byteArrays = [];

  for (var offset = 0; offset < byteChars.length; offset += sliceSize) {
    var slice = byteChars.slice(offset, offset + sliceSize);
    var byteNumbers = new Array(slice.length);
    for (var i = 0; i < slice.length; i++) {
      byteNumbers[i] = slice.charCodeAt(i);
    }
    byteArrays.push(new Uint8Array(byteNumbers));
  }

  return new Blob(byteArrays, { type: mimeType });
}

// Handle messages
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {

  if (message.type === "get-server-url") {
    getServerUrl().then(function(url) { sendResponse({ serverUrl: url }); });
    return true;
  }

  if (message.type === "test-connection") {
    testConnection().then(sendResponse);
    return true;
  }

  if (message.type === "upload-base64") {
    uploadVideo(message, sender.tab ? sender.tab.id : null).then(sendResponse);
    return true;
  }

  if (message.type === "upload-thumb-base64") {
    uploadThumbnail(message).then(sendResponse);
    return true;
  }

  if (message.type === "notify") {
    try {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/icon-128.svg",
        title: message.title || "GOLGE",
        message: message.message || "",
      });
    } catch(e) {}
    sendResponse({ ok: true });
  }
});

// Upload video
async function uploadVideo(message, tabId) {
  try {
    var serverUrl = await getServerUrl();

    console.log("[GOLGE BG] Uploading video to", serverUrl);

    var blob = base64ToBlob(message.base64, message.mimeType || "video/webm");

    var formData = new FormData();
    formData.append("file", blob, "recording.webm");
    formData.append("title", message.title || "Untitled Recording");
    formData.append("duration", String(message.duration || 0));

    var res = await fetch(serverUrl + "/api/videos", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      var text = await res.text();
      throw new Error("Server " + res.status + ": " + text.substring(0, 100));
    }

    var video = await res.json();
    console.log("[GOLGE BG] Upload success:", video.id);

    // Notification
    try {
      chrome.notifications.create("upload-" + video.id, {
        type: "basic",
        iconUrl: "icons/icon-128.svg",
        title: "Recording uploaded!",
        message: video.title + " is ready to share.",
      });
    } catch(e) {}

    // Open watch page
    if (tabId) {
      chrome.tabs.create({ url: serverUrl + "/watch/" + video.id });
    }

    return { success: true, video: video };
  } catch(err) {
    console.error("[GOLGE BG] Upload error:", err);
    return { success: false, error: err.message };
  }
}

// Upload thumbnail
async function uploadThumbnail(message) {
  try {
    var serverUrl = await getServerUrl();
    var blob = base64ToBlob(message.base64, "image/jpeg");

    var formData = new FormData();
    formData.append("thumbnail", blob, "thumb.jpg");
    if (message.duration) formData.append("duration", String(message.duration));

    await fetch(serverUrl + "/api/videos/" + message.videoId + "/thumbnail", {
      method: "POST",
      body: formData,
    });

    return { success: true };
  } catch(err) {
    return { success: false, error: err.message };
  }
}

// Keyboard shortcut
chrome.commands.onCommand.addListener(function(command) {
  if (command === "toggle-recorder") {
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      if (tabs[0] && tabs[0].id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: "toggle-widget" });
      }
    });
  }
});

// Test connection
async function testConnection() {
  try {
    var serverUrl = await getServerUrl();
    var res = await fetch(serverUrl + "/api/videos");
    if (!res.ok) throw new Error("Server returned " + res.status);
    return { success: true, serverUrl: serverUrl };
  } catch(err) {
    return { success: false, error: err.message };
  }
}
