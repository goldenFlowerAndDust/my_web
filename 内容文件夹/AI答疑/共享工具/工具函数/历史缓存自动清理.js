(function () {
    "use strict";

    var VERSION_KEY = "aiTutor.historyVersion";
    var PREFIXES = [
        "aiTutor.conversations.",
        "aiTutor.sessions.",
        "programmingTutor.sessions",
        "programmingTutor.localHistory.",
        "aiTutor.history.clean."
    ];
    var EXACT = ["programmingTutor.activeSession"];

    function keysOf(storage) {
        var result = [];
        try {
            for (var i = 0; i < storage.length; i += 1) result.push(storage.key(i));
        } catch (error) { /* ignore */ }
        return result;
    }

    function shouldRemove(key) {
        return EXACT.indexOf(key) >= 0 || PREFIXES.some(function (prefix) {
            return key.indexOf(prefix) === 0;
        });
    }

    function clearHistoryCache() {
        [localStorage, sessionStorage].forEach(function (storage) {
            keysOf(storage).forEach(function (key) {
                if (key && shouldRemove(key)) {
                    try { storage.removeItem(key); } catch (error) { /* ignore */ }
                }
            });
        });
    }

    var script = document.currentScript;
    var versionUrl = script && script.getAttribute("data-version-url");
    if (!versionUrl) return;

    fetch(versionUrl + "?t=" + Date.now(), { cache: "no-store" })
        .then(function (response) {
            if (!response.ok) throw new Error("version fetch failed");
            return response.json();
        })
        .then(function (payload) {
            var version = String((payload && payload.version) || "").trim();
            if (!version) return;
            var clearBefore = String((payload && payload.clearBefore) || "").trim();
            var stored = "";
            try { stored = localStorage.getItem(VERSION_KEY) || ""; } catch (error) { /* ignore */ }
            if (clearBefore) {
                try { localStorage.setItem("aiTutor.historyClearBefore", clearBefore); } catch (error) { /* ignore */ }
            }
            if (stored === version) return;
            clearHistoryCache();
            try { localStorage.setItem(VERSION_KEY, version); } catch (error) { /* ignore */ }
            if (clearBefore) {
                try { localStorage.setItem("aiTutor.historyClearBefore", clearBefore); } catch (error) { /* ignore */ }
            }
            try {
                if (!sessionStorage.getItem("aiTutor.historyReloaded")) {
                    sessionStorage.setItem("aiTutor.historyReloaded", "1");
                    location.reload();
                }
            } catch (error) { /* ignore */ }
        })
        .catch(function () { /* 不能读取版本时不清，避免误删 */ });
})();
