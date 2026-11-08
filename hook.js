// Runs inside the X page. Reads the tweet data X already downloads
// and passes every video's best mp4 link to content.js.
(() => {
  const isApi = (url) => /\/graphql\/|\/i\/api\//.test(String(url));

  function collect(node, out) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const n of node) collect(n, out); return; }
    const variants = node.video_info && node.video_info.variants;
    if (Array.isArray(variants) && node.media_url_https) {
      const best = variants
        .filter((v) => v.content_type === "video/mp4" && v.url)
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
      const m = String(node.expanded_url || "").match(/\/([^/]+)\/status\/(\d+)/);
      if (best) out.push({
        thumb: node.media_url_https,
        mediaId: node.id_str || "",
        mp4: best.url,
        user: m ? m[1] : "",
        tweetId: node.source_status_id_str || (m ? m[2] : ""),
      });
    }
    for (const k in node) collect(node[k], out);
  }

  function handle(data) {
    const out = [];
    collect(data, out);
    if (out.length) window.postMessage({ xvg: out }, location.origin);
  }

  const send = XMLHttpRequest.prototype.send;
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    this._xvgUrl = url;
    return open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (isApi(this._xvgUrl)) {
      this.addEventListener("load", () => {
        try {
          const t = this.responseType;
          if (t === "json") handle(this.response);
          else if (t === "" || t === "text") handle(JSON.parse(this.responseText));
        } catch (e) {}
      });
    }
    return send.apply(this, arguments);
  };

  const fetchOrig = window.fetch;
  window.fetch = function (input, init) {
    const p = fetchOrig.apply(this, arguments);
    const url = typeof input === "string" ? input : input && input.url;
    if (isApi(url)) {
      p.then((r) => r.clone().json()).then(handle).catch(() => {});
    }
    return p;
  };
})();
