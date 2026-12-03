(function () {
    "use strict";

    function createTransport(audio, onFatalError) {
        let hls = null;

        function destroyHls() {
            const previous = hls;
            hls = null;
            previous?.destroy();
        }

        return {
            attach(url) {
                const Hls = window.Hls;
                destroyHls();
                if (Hls?.isSupported?.()) {
                    const instance = new Hls({ liveDurationInfinity: true, lowLatencyMode: false });
                    hls = instance;
                    instance.on(Hls.Events.ERROR, (_event, data) => {
                        if (!data?.fatal || instance !== hls) return;
                        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                            instance.recoverMediaError();
                            return;
                        }
                        onFatalError();
                    });
                    instance.loadSource(url);
                    instance.attachMedia(audio);
                    return true;
                }
                if (audio.canPlayType("application/vnd.apple.mpegurl")) {
                    if (audio.src !== url) audio.src = url;
                    return true;
                }
                return false;
            },
            stopLoading() {
                hls?.stopLoad();
            },
            reset() {
                destroyHls();
                audio.removeAttribute("src");
                audio.load();
            },
            playbackTime() {
                if (audio.paused || audio.readyState < 2) return null;
                const playingDate = hls?.playingDate?.getTime();
                if (Number.isFinite(playingDate)) return playingDate;
                const nativeStart = audio.getStartDate?.()?.getTime();
                if (Number.isFinite(nativeStart)) return nativeStart + audio.currentTime * 1000;

                const latency = hls?.latency;
                return Number.isFinite(latency) && latency > 0 ? Date.now() - latency * 1000 : null;
            }
        };
    }

    function audibleTrack(status, playbackTime) {
        const current = status?.now_playing;
        if (playbackTime === null || !status?.playouts?.length) return current;
        for (let i = status.playouts.length - 1; i >= 0; i--) {
            const playout = status.playouts[i];
            if (Date.parse(playout.started_at) <= playbackTime) {
                return playout.started_at === current?.started_at ? { ...playout, ...current } : playout;
            }
        }
        return current;
    }

    function formatTrackName(name) {
        return String(name || "")
            .replace(/\.[^.]+$/, "")
            .replace(/^radiograph-\d{8}-\d{6}-/, "")
            .replace(/[-_]+/g, " ")
            .replace(/\s+/g, " ")
            .trim() || "Untitled broadcast";
    }

    window.EarchiveRadio = { createTransport, audibleTrack, formatTrackName };
})();
