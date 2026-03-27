// GOLGE Offscreen Document — handles video uploads
// This runs in extension context with full network access (no CORS)

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
  if (message.type === "offscreen-upload") {
    doUpload(message).then(sendResponse);
    return true;
  }
  if (message.type === "offscreen-upload-thumbnail") {
    doThumbnailUpload(message).then(sendResponse);
    return true;
  }
});

async function doUpload(message) {
  try {
    var serverUrl = message.serverUrl;
    var title = message.title || "Untitled Recording";
    var duration = message.duration || 0;

    // Reconstruct blob from base64
    var binary = atob(message.base64Data);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    var blob = new Blob([bytes], { type: "video/webm" });

    console.log("[GOLGE OFFSCREEN] Uploading", blob.size, "bytes to", serverUrl);

    var formData = new FormData();
    formData.append("file", blob, "recording.webm");
    formData.append("title", title);
    formData.append("duration", String(duration));

    var res = await fetch(serverUrl + "/api/videos", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) throw new Error("Server returned " + res.status);
    var video = await res.json();

    console.log("[GOLGE OFFSCREEN] Upload success:", video.id);
    return { success: true, video: video };
  } catch(err) {
    console.error("[GOLGE OFFSCREEN] Upload failed:", err);
    return { success: false, error: err.message };
  }
}

async function doThumbnailUpload(message) {
  try {
    var serverUrl = message.serverUrl;
    var binary = atob(message.base64Data);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    var blob = new Blob([bytes], { type: "image/jpeg" });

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
