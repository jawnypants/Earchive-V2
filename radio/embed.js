(function () {
    "use strict";

    const script = document.currentScript;
    const frame = script?.previousElementSibling;
    if (!(frame instanceof HTMLIFrameElement)) return;
    const radioOrigin = new URL(script.src).origin;
    if (new URL(frame.src).origin !== radioOrigin) return;

    function requestHeight() {
        frame.contentWindow?.postMessage({ type: "earchive-radio:measure" }, radioOrigin);
    }

    window.addEventListener("message", event => {
        if (event.origin !== radioOrigin || event.source !== frame.contentWindow) return;
        const height = event.data?.height;
        if (event.data?.type !== "earchive-radio:resize" || !Number.isFinite(height) || height <= 0 || height > 1200) return;
        frame.height = String(Math.ceil(height));
    });

    frame.addEventListener("load", requestHeight);
    requestHeight();
})();
