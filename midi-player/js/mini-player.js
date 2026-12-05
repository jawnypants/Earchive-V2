(function () {
    "use strict";

    const launchers = [...document.querySelectorAll("[data-mini-player]")];
    const playerUrl = new URL("../radio/?embed=1", location.href);
    const playerWidth = 380;
    const compactHeight = 70;
    let playerWindow = null;
    let opening = false;
    let closeWatcher;

    function updateLaunchers() {
        const open = Boolean(playerWindow && !playerWindow.closed);
        for (const button of launchers) {
            button.disabled = opening;
            button.textContent = open ? "CLOSE MINI-PLAYER" : "OPEN MINI-PLAYER";
        }
    }

    function onPlayerClosed(closedWindow) {
        if (playerWindow !== closedWindow) return;
        clearInterval(closeWatcher);
        playerWindow = null;
        updateLaunchers();
    }

    async function openFloatingPlayer() {
        const pip = window.documentPictureInPicture;
        if (pip?.requestWindow && window.self === window.top) {
            try {
                const floating = await pip.requestWindow({
                    width: playerWidth,
                    height: compactHeight,
                    preferInitialWindowPlacement: true
                });
                const doc = floating.document;
                doc.title = "Earchive Mini-Radio";
                doc.body.style.cssText = "margin:0;background:#a3b9ad";
                const frame = doc.createElement("iframe");
                frame.title = "Earchive Mini-Radio";
                frame.dataset.floatingMiniPlayer = "";
                frame.src = playerUrl.href;
                frame.allow = "clipboard-write";
                frame.style.cssText = "display:block;width:100%;height:100vh;border:0";
                doc.body.append(frame);
                floating.addEventListener("pagehide", () => onPlayerClosed(floating), { once: true });
                return floating;
            } catch {
                // Fall back to a regular window if Document Picture-in-Picture is unavailable.
            }
        }
        const popupUrl = new URL(playerUrl);
        popupUrl.searchParams.set("floating", "1");
        const width = Math.min(playerWidth, screen.availWidth);
        const left = Math.round((screen.availLeft ?? 0) + (screen.availWidth - width) / 2);
        const top = (screen.availTop ?? 0) + 12;
        const popup = window.open(popupUrl.href, "_blank",
            `popup,width=${width},height=${compactHeight},left=${left},top=${top}`);
        if (popup) {
            closeWatcher = setInterval(() => {
                if (popup.closed) onPlayerClosed(popup);
            }, 400);
        }
        return popup;
    }

    for (const button of launchers) {
        button.addEventListener("click", async () => {
            if (opening) return;
            for (const launcher of launchers) launcher.nextElementSibling.textContent = "";
            if (playerWindow && !playerWindow.closed) {
                const closing = playerWindow;
                closing.close();
                onPlayerClosed(closing);
                return;
            }

            opening = true;
            updateLaunchers();
            try {
                playerWindow = await openFloatingPlayer();
                if (!playerWindow) button.nextElementSibling.textContent = "Allow pop-ups to open the Mini-Player.";
            } finally {
                opening = false;
                updateLaunchers();
            }
        });
    }
    updateLaunchers();
})();
