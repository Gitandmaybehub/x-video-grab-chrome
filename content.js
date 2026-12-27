// Keeps the video links hook.js finds, and when the icon is clicked
// works out which video is on screen right now.
if (!window.__xvg) {
  window.__xvg = true;
  const byMedia = new Map();
  const byTweet = new Map();

  const ALLOWED_VIDEO_URL = /^https:\/\/(?:video|[a-z0-9-]+)\.twimg\.com\//;
  const isAllowedVideoUrl = (u) => typeof u === "string" && ALLOWED_VIDEO_URL.test(u);

  // "https://pbs.twimg.com/ext_tw_video_thumb/123/pu/img/abc.jpg?x" -> "ext_tw_video_thumb/123/pu/img/abc"
  const thumbKey = (u) => {
    try { return new URL(u).pathname.replace(/^\/|\.\w+$/g, ""); } catch (e) { return ""; }
  };

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || !Array.isArray(e.data.xvg)) return;
    for (const v of e.data.xvg) {
      if (!v || typeof v !== "object" || !isAllowedVideoUrl(v.mp4)) continue;
      const key = thumbKey(v.thumb);
      if (key) byMedia.set(key, v);
      const tid = typeof v.tweetId === "string" && /^\d+$/.test(v.tweetId) ? v.tweetId : "";
      if (tid && !byTweet.has(tid)) byTweet.set(tid, v);
    }
  });

  function visibleArea(el) {
    const r = el.getBoundingClientRect();
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  }

  function tweetOf(el) {
    // The tweet link with a time stamp is the tweet this video sits in.
    const art = el.closest("article");
    const links = art ? art.querySelectorAll('a[href*="/status/"]') : [];
    for (const a of links) {
      const m = a.getAttribute("href").match(/^\/([^/]+)\/status\/(\d+)/);
      if (m && a.querySelector("time")) return { user: m[1], tweetId: m[2] };
    }
    const m = location.pathname.match(/^\/([^/]+)\/status\/(\d+)/);
    return m ? { user: m[1], tweetId: m[2] } : {};
  }

  function findVideo() {
    const videos = [...document.querySelectorAll("video")]
      .map((v) => ({ v, area: visibleArea(v) }))
      .filter((x) => x.area > 0)
      .sort((a, b) => b.area - a.area);
    if (!videos.length) {
      const t = tweetOf(document.body);
      return t.tweetId ? t : { error: "No video on screen" };
    }
    const video = videos[0].v;
    const t = tweetOf(video);
    // GIFs play straight from an mp4 link.
    const src = video.currentSrc || video.src;
    if (isAllowedVideoUrl(src) && /\.mp4(?:[?#]|$)/.test(src)) {
      return { ...t, url: src };
    }
    const poster = video.getAttribute("poster") || "";
    const hit = byMedia.get(thumbKey(poster)) || (t.tweetId && byTweet.get(t.tweetId));
    const mediaId = (poster.match(/_thumb\/(\d+)\//) || [])[1] || "";
    if (hit && isAllowedVideoUrl(hit.mp4)) return { user: t.user || hit.user, tweetId: t.tweetId || hit.tweetId, url: hit.mp4 };
    return { ...t, mediaId };
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg === "xvg-find") reply(findVideo());
  });
}
