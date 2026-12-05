(function () {
    "use strict";

    const audio = document.getElementById("audio");
    const play = document.getElementById("play");
    const playLabel = document.getElementById("play-label");
    const isEmbedded = document.documentElement.classList.contains("is-embedded");
    const mute = document.getElementById("mute");
    const reconnect = document.getElementById("reconnect");
    const status = document.getElementById("status");
    const composition = document.getElementById("composition");
    const creator = document.getElementById("creator");
    const transformation = document.getElementById("transformation");
    const radio = window.EarchiveRadio;

    let streamUrl;
    let statusUrl;
    let station;
    let stationUnavailable = false;
    let stationRequest = null;
    let lastPoll = 0;
    let wantsPlayback = false;
    let playbackRequest = 0;
    let recoveryTimer;
    const retryPrompt = isEmbedded ? "Try Play again." : "Try Reconnect.";
    const transport = radio.createTransport(audio, () => stop(`The stream was interrupted. ${retryPrompt}`));

    function setStatus(message) {
        if (status.textContent !== message) status.textContent = message;
    }

    function updatePlayButton() {
        const label = wantsPlayback ? "Pause" : "Play";
        playLabel.textContent = label;
        play.setAttribute("aria-label", label);
        play.classList.toggle("pause-icon", wantsPlayback);
    }

    function stop(message) {
        wantsPlayback = false;
        playbackRequest++;
        clearTimeout(recoveryTimer);
        audio.pause();
        transport.reset();
        updatePlayButton();
        setStatus(message);
    }

    function stopForFailure() {
        stop(`Playback could not start. ${retryPrompt}`);
    }

    async function start(message = "Connecting to the live station…") {
        stop(message);
        const request = playbackRequest;
        wantsPlayback = true;
        updatePlayButton();
        try {
            if (!transport.attach(streamUrl)) {
                stop("Live audio is unavailable in this browser.");
                return;
            }
            await audio.play();
        } catch {
            if (request === playbackRequest) stopForFailure();
        }
    }

    function setMetadata(element, value) {
        if (element.textContent !== value) element.textContent = value;
        element.hidden = !value;
    }

    function describeTransformation(details) {
        if (typeof details === "string") return details;
        if (!details) return "";
        const tempo = details.tempo?.bpm;
        const transpose = details.transpose_semitones;
        return [
            details.tuning?.name || (typeof details.tuning === "string" ? details.tuning : ""),
            typeof details.mode === "string" ? details.mode : "",
            Number.isFinite(tempo) ? `${tempo} BPM` : "",
            Number.isFinite(transpose) && transpose !== 0
                ? `${transpose > 0 ? "+" : ""}${transpose} semitones` : ""
        ].filter(Boolean).join(" · ");
    }

    function showBroadcast() {
        const playbackTime = transport.playbackTime();
        const now = radio.audibleTrack(station, playbackTime);
        const track = station?.tracks?.find(item => item?.file === now?.title);
        const credit = now?.creator_name || track?.creator_name;
        const title = now?.track_title || track?.title;
        const details = now?.transformation ?? track?.transformation;
        setMetadata(composition, now?.title
            ? title || radio.formatTrackName(now.title)
            : stationUnavailable ? "Broadcast details unavailable" : "Waiting for broadcast details…");
        setMetadata(creator, credit ? `By ${credit}` : "");
        setMetadata(transformation, describeTransformation(details));

        const newest = station?.playouts?.at(-1) ?? station?.now_playing;
        const endTime = Date.parse(newest?.started_at) + Number(newest?.duration_sec) * 1000;
        if (playbackTime !== null && playbackTime >= endTime - 2000 && Date.now() - lastPoll >= 3000) {
            refreshBroadcast();
        }
    }

    function refreshBroadcast() {
        if (!statusUrl || stationRequest) return;
        lastPoll = Date.now();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        stationRequest = fetch(statusUrl, { cache: "no-store", signal: controller.signal })
            .then(async response => {
                if (!response.ok) throw new Error("Station status unavailable");
                const result = await response.json();
                if (!result?.ok) throw new Error("Station status unavailable");
                station = result;
                stationUnavailable = false;
            })
            .catch(() => {
                stationUnavailable = true;
                station = null;
            })
            .finally(() => {
                clearTimeout(timeout);
                showBroadcast();
                stationRequest = null;
            });
    }

    const player = document.querySelector(".radio");
    let floatingWindow = null;
    if (window.frameElement?.hasAttribute("data-floating-mini-player")) {
        floatingWindow = window.parent;
    } else if (window.self === window.top && window.opener && new URLSearchParams(location.search).get("floating") === "1") {
        floatingWindow = window;
    }

    function fitFloatingWindow() {
        if (!floatingWindow) return;
        const height = Math.ceil(player.getBoundingClientRect().height);
        const change = height - floatingWindow.innerHeight;
        if (!change) return;
        try {
            // Keep this within the click handler so Picture-in-Picture can use the user gesture.
            floatingWindow.resizeBy(0, change);
        } catch {
            // The player remains scrollable when the browser prevents a window resize.
        }
    }

    if (isEmbedded) {
        const summary = document.querySelector(".player-summary");
        const details = document.getElementById("player-details");
        const expand = document.getElementById("expand-player");
        summary.prepend(play);
        details.hidden = true;
        expand.hidden = false;
        expand.addEventListener("click", () => {
            const opening = details.hidden;
            details.hidden = !opening;
            expand.setAttribute("aria-expanded", String(opening));
            expand.setAttribute("aria-label", opening ? "Collapse player" : "Expand player");
            fitFloatingWindow();
        });

        if (window.parent !== window) {
            function reportHeight() {
                const height = Math.ceil(player.getBoundingClientRect().height);
                window.parent.postMessage({ type: "earchive-radio:resize", height }, "*");
            }
            if (typeof ResizeObserver === "function") new ResizeObserver(reportHeight).observe(player);
            expand.addEventListener("click", reportHeight);
            window.addEventListener("message", event => {
                if (event.source === window.parent && event.data?.type === "earchive-radio:measure") reportHeight();
            });
            reportHeight();
        }
    }

    const shareButton = document.getElementById("share-player");
    const shareOptions = document.getElementById("share-options");
    const embedCode = document.getElementById("embed-code");
    const embedStatus = document.getElementById("embed-status");

    shareButton.addEventListener("click", () => {
        shareOptions.hidden = !shareOptions.hidden;
        shareButton.setAttribute("aria-expanded", String(!shareOptions.hidden));
        fitFloatingWindow();
    });
    document.getElementById("copy-embed").addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(embedCode.value);
            embedStatus.textContent = "Embed code copied.";
        } catch {
            embedCode.focus();
            embedCode.select();
            embedStatus.textContent = "Embed code selected for copying.";
        }
    });

    play.addEventListener("click", () => {
        if (wantsPlayback) stop("Paused.");
        else start();
    });
    reconnect.addEventListener("click", () => {
        start("Reconnecting to the live station…");
        refreshBroadcast();
    });
    mute.addEventListener("click", () => { audio.muted = !audio.muted; });
    audio.addEventListener("volumechange", () => {
        mute.textContent = audio.muted ? "Unmute" : "Mute";
    });
    audio.addEventListener("playing", () => {
        if (!wantsPlayback) return;
        clearTimeout(recoveryTimer);
        setStatus("Playing live.");
        showBroadcast();
    });
    audio.addEventListener("pause", () => {
        if (wantsPlayback && audio.paused && !audio.ended) stop("Paused.");
    });
    audio.addEventListener("error", () => {
        if (wantsPlayback && audio.error) stopForFailure();
    });
    audio.addEventListener("ended", () => {
        if (wantsPlayback) start("Rejoining the live station…");
    });
    for (const event of ["waiting", "stalled"]) {
        audio.addEventListener(event, () => {
            if (!wantsPlayback) return;
            setStatus("Buffering live audio…");
            clearTimeout(recoveryTimer);
            recoveryTimer = setTimeout(() => {
                if (wantsPlayback && audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
                    stop(`The stream could not resume. ${retryPrompt}`);
                }
            }, 12000);
        });
    }

    fetch("../midi-player/config.json", { cache: "no-cache" })
        .then(async response => {
            if (!response.ok) throw new Error("Radio configuration unavailable");
            const config = await response.json();
            streamUrl = config.radioStreamUrl;
            statusUrl = config.radioStatusUrl;
            if (!streamUrl) throw new Error("Radio stream is not configured");
            play.disabled = false;
            reconnect.disabled = false;
            stationUnavailable = !statusUrl;
            refreshBroadcast();
            setInterval(refreshBroadcast, 15000);
            setInterval(showBroadcast, 1000);
        })
        .catch(() => {
            setStatus("The station configuration is unavailable. Reload to try again.");
            stationUnavailable = true;
            showBroadcast();
        });
})();
