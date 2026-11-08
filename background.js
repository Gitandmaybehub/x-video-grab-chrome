// Icon click: ask the page which video is on screen, then download it.

function badge(tabId, text, color, title) {
  chrome.action.setBadgeText({ tabId, text });
  chrome.action.setBadgeBackgroundColor({ tabId, color });
  chrome.action.setTitle({ tabId, title });
  if (text !== "...") setTimeout(() => chrome.action.setBadgeText({ tabId, text: "" }), 4000);
}

async function ask(tabId) {
  try {
    return await chrome.tabs.sendMessage(tabId, "xvg-find");
  } catch (e) {
    // Tab was open before the extension was installed.
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
    return chrome.tabs.sendMessage(tabId, "xvg-find");
  }
}

// Backup source: X's public embed data for a single tweet.
async function lookup(tweetId, mediaId) {
  const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=${token}&lang=en`);
  if (!r.ok) return null;
  const d = await r.json();
  const media = [...(d.mediaDetails || []), ...((d.quoted_tweet && d.quoted_tweet.mediaDetails) || [])]
    .filter((m) => m.video_info);
  const pick = media.find((m) => m.id_str === mediaId) || media[0];
  if (!pick) return null;
  const best = pick.video_info.variants
    .filter((v) => v.content_type === "video/mp4")
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
  return best ? { url: best.url, user: d.user && d.user.screen_name } : null;
}

async function grab(tab) {
  if (!/^https:\/\/(x|twitter)\.com\//.test(tab.url || "")) {
    return badge(tab.id, "X", "#d93025", "Open a video on x.com first");
  }
  badge(tab.id, "...", "#1d9bf0", "Finding the video");
  try {
    let v = await ask(tab.id);
    if (!v || v.error) throw new Error(v ? v.error : "No video on screen");
    if (!v.url && v.tweetId) {
      const found = await lookup(v.tweetId, v.mediaId);
      if (found) v = { ...v, ...found, user: v.user || found.user };
    }
    if (!v.url) throw new Error("Could not find this video. Reload the page and try again.");
    const name = `X video ${v.user || "x"} ${v.tweetId || Date.now()}.mp4`.replace(/[^\w .-]/g, "");
    await chrome.downloads.download({ url: v.url, filename: name });
    badge(tab.id, "✓", "#00ba7c", "Downloading " + name);
  } catch (e) {
    badge(tab.id, "!", "#d93025", e.message);
  }
}

chrome.action.onClicked.addListener(grab);
self.grab = grab;
