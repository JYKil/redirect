"use strict";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function serializeForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function normalizeFallbackDelayMs(fallbackDelayMs) {
  const delay = Number(fallbackDelayMs);

  if (!Number.isFinite(delay) || delay < 0) {
    return 1200;
  }

  return Math.floor(delay);
}

function renderRedirectPage({ targetUrl, fallbackDelayMs }) {
  const safeTargetUrl = String(targetUrl);
  const safeFallbackDelayMs = normalizeFallbackDelayMs(fallbackDelayMs);
  const escapedTargetUrl = escapeHtml(safeTargetUrl);

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>이동 중</title>
  <style>
    :root {
      color-scheme: light dark;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: Canvas;
      color: CanvasText;
    }

    main {
      width: min(92vw, 420px);
      padding: 24px;
      text-align: center;
    }

    p {
      margin: 0 0 16px;
      line-height: 1.5;
    }

    a {
      color: LinkText;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
  </style>
</head>
<body>
  <main>
    <p>Amazon으로 이동 중입니다.</p>
    <p>자동으로 이동하지 않으면 <a href="${escapedTargetUrl}" rel="noreferrer">여기를 눌러 이동하세요</a>.</p>
    <noscript>
      <p>JavaScript가 꺼져 있어 자동 이동할 수 없습니다. 위 링크를 눌러 이동하세요.</p>
    </noscript>
  </main>
  <script>
    (function () {
      "use strict";

      var targetUrl = ${serializeForScript(safeTargetUrl)};
      var fallbackDelayMs = ${serializeForScript(safeFallbackDelayMs)};
      var userAgent = navigator.userAgent || "";
      var isAndroid = userAgent.indexOf("Android") !== -1;
      var isIos = /iPhone|iPad|iPod/.test(userAgent);

      function navigate(url) {
        window.location.href = url;
      }

      function buildAppCandidates(url) {
        var parsed;

        try {
          parsed = new URL(url);
        } catch (error) {
          return [];
        }

        var path = parsed.host + parsed.pathname + parsed.search + parsed.hash;

        if (isAndroid) {
          return [
            "intent://" + path + "#Intent;scheme=https;package=com.amazon.mShop.android.shopping;S.browser_fallback_url=" + encodeURIComponent(url) + ";end",
            "com.amazon.mobile.shopping.web://" + path
          ];
        }

        if (isIos) {
          return [
            "com.amazon.mobile.shopping://" + path,
            "amazon://" + path
          ];
        }

        return [];
      }

      function startRedirect() {
        if (!isAndroid && !isIos) {
          navigate(targetUrl);
          return;
        }

        var candidates = buildAppCandidates(targetUrl);

        window.setTimeout(function () {
          navigate(targetUrl);
        }, fallbackDelayMs);

        if (candidates.length > 0) {
          navigate(candidates[0]);
        }
      }

      startRedirect();
    }());
  </script>
</body>
</html>`;
}

module.exports = {
  renderRedirectPage,
};
