(function () {
    "use strict";

    const news = document.getElementById("news");
    const title = document.getElementById("news-title");
    const body = document.getElementById("news-body");
    const status = document.getElementById("news-status");
    let requestPending = false;

    async function refresh() {
        if (requestPending) return;
        requestPending = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const response = await fetch("../../midi-player/config.json", {
                cache: "no-cache",
                signal: controller.signal
            });
            if (!response.ok) throw new Error("News configuration unavailable");
            const config = await response.json();
            const url = new URL("/rest/v1/earb_mini_radio_news", config.supabaseUrl);
            url.searchParams.set("select", "title,body");
            const published = await fetch(url, {
                cache: "no-store",
                headers: { apikey: config.supabasePublishableKey },
                signal: controller.signal
            });
            if (!published.ok) throw new Error("News unavailable");
            const [announcement] = await published.json();
            const nextTitle = announcement?.title || "";
            const nextBody = announcement?.body || "";
            if (title.textContent !== nextTitle) title.textContent = nextTitle;
            if (body.textContent !== nextBody) body.textContent = nextBody;
            news.hidden = !announcement;
            status.hidden = Boolean(announcement);
            if (!announcement && status.textContent !== "No station news right now.") {
                status.textContent = "No station news right now.";
            }
        } catch {
            status.textContent = "Station news is temporarily unavailable.";
            status.hidden = false;
        } finally {
            clearTimeout(timeout);
            requestPending = false;
        }
    }

    refresh();
    setInterval(() => {
        if (!document.hidden) refresh();
    }, 15000);
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) refresh();
    });
})();
