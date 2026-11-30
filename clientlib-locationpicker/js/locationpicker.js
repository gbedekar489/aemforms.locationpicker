
(function () {
    "use strict";

    console.log("[LocationPicker] Clientlib loaded");

    const config = {
    countryCode: "US",
    minCharacters: 3,
    maxSuggestions: 5,
    debounceDelay: 400,
    mapZoom: 17,
    mapHeight: 300,
    showMap: true,
    selector: 'input[name="address"]',
    somExpression: "$form.address"
};

    const initialized = new WeakSet();

    let leafletPromise;

    // ==========================================
    // Load Leaflet
    // ==========================================

    function loadLeaflet() {

        if (leafletPromise) {
            return leafletPromise;
        }

        leafletPromise = new Promise((resolve, reject) => {

            const css = document.createElement("link");

            css.rel = "stylesheet";
            css.href =
                "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";

            document.head.appendChild(css);

            if (window.L) {
                resolve(window.L);
                return;
            }

            const script = document.createElement("script");

            script.src =
                "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";

            script.onload = () => resolve(window.L);
            script.onerror = () => {
                script.remove();
                reject(new Error("Unable to load Leaflet"));
            };

            document.head.appendChild(script);

        }).catch(error => {
            leafletPromise = null;
            throw error;
        });

        return leafletPromise;
    }

    // ==========================================
    // Format address
    // ==========================================

    function formatAddress(p) {

        const street = [
            p.housenumber,
            p.street
        ].filter(Boolean).join(" ");

        return [
            street || p.name,
            p.city || p.town || p.village,
            p.state,
            p.postcode,
            p.country
        ].filter(Boolean).join(", ");
    }

    // ==========================================
    // Photon address search
    // ==========================================

    async function searchAddresses(query, signal) {

        const url = new URL(
            "https://photon.komoot.io/api/"
        );

        url.searchParams.set("q", query);
        url.searchParams.set(
            "limit", config.maxSuggestions
        );

        url.searchParams.set(
            "countrycode", config.countryCode
        );

        const response = await fetch(url, {
            signal: signal
        });

        if (!response.ok) {
            throw new Error(
                "Photon HTTP " + response.status
            );
        }

        const data = await response.json();

        return (data.features || []).filter(feature => {

            const countryCode =
                feature.properties?.countrycode;

            return countryCode?.toUpperCase() ===
                config.countryCode;
        });
    }

    // ==========================================
    // Initialize Location Picker
    // ==========================================

    function initialize(input) {

        if (initialized.has(input)) {
            return;
        }

        initialized.add(input);

        console.log(
            "[LocationPicker] Initializing:",
            input.name
        );

        let timer;
        let controller;
        let selecting = false;
        let map;
        let marker;
        let selectionVersion = 0;

        // Main extension container

        const extension = document.createElement("div");

        extension.className = "lp-extension";

        input.insertAdjacentElement(
            "afterend",
            extension
        );

        // Address suggestions

        const dropdown = document.createElement("div");

        dropdown.className = "lp-suggestions";

        dropdown.style.cssText = `
            display: none;
            background: white;
            border: 1px solid #ccc;
            border-radius: 6px;
            box-shadow: 0 4px 12px #0002;
            max-height: 250px;
            overflow-y: auto;
            position: relative;
            z-index: 9999;
        `;

        extension.appendChild(dropdown);

        // Map container

        const mapDiv = document.createElement("div");

        mapDiv.className = "lp-map";

        mapDiv.style.cssText = `
            display: none;
            width: 100%;
            height: ${config.mapHeight}px;
            margin-top: 16px;
            border: 1px solid #ccc;
            border-radius: 8px;
            overflow: hidden;
            position: relative;
            z-index: 0;
        `;

        extension.appendChild(mapDiv);

        // ======================================
        // Update map
        // ======================================

        async function updateMap(lat, lng, version) {

            if (!config.showMap) {
                return;
            }

            const L = await loadLeaflet();

            if (version !== selectionVersion ||
                !input.isConnected) {
                return;
            }

            mapDiv.style.display = "block";

            if (!map) {

                map = L.map(mapDiv).setView(
                    [lat, lng],
                    config.mapZoom
                );

                L.tileLayer(
                    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
                    {
                        maxZoom: 19,
                        attribution:
                            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
                    }
                ).addTo(map);

                marker = L.marker(
                    [lat, lng]
                ).addTo(map);

            } else {

                marker.setLatLng([lat, lng]);

                map.setView(
                    [lat, lng],
                    config.mapZoom
                );
            }

            setTimeout(() => {
                map.invalidateSize();
            }, 200);

            console.log(
                "[LocationPicker] Map updated:",
                lat,
                lng
            );
        }

        // ======================================
        // Clear suggestions
        // ======================================

        function clearSuggestions() {

            dropdown.replaceChildren();
            dropdown.style.display = "none";
        }

        // ======================================
        // Select address
        // ======================================

        function selectAddress(feature) {

            clearTimeout(timer);
            controller?.abort();

            const address = formatAddress(
                feature.properties
            );

            const [lng, lat] =
                feature.geometry.coordinates;

            const version = ++selectionVersion;

            selecting = true;

try {

    const field = window.guideBridge.resolveNode(
        config.somExpression
    );

    if (field) {
        field.value = address;
    } else {
        console.error(
            "[LocationPicker] Form field not found:",
            config.somExpression
        );
    }

    input.value = address;

} finally {

    selecting = false;
}

            clearSuggestions();

            console.log(
                "[LocationPicker] Address selected:",
                address
            );

            console.log(
                "[LocationPicker] Coordinates:",
                lat,
                lng
            );

            input.dispatchEvent(
                new CustomEvent(
                    "locationpicker:addressselected",
                    {
                        bubbles: true,
                        detail: {
                            address: address,
                            latitude: lat,
                            longitude: lng,
                            properties: feature.properties
                        }
                    }
                )
            );

            updateMap(lat, lng, version)
                .catch(error => {
                    console.error(
                        "[LocationPicker] Map error:",
                        error
                    );
                });
        }

        // ======================================
        // Render address suggestions
        // ======================================

        function renderSuggestions(features) {

            clearSuggestions();

            features.forEach(feature => {

                const address = formatAddress(
                    feature.properties
                );

                if (!address) {
                    return;
                }

                const option =
                    document.createElement("button");

                option.type = "button";
                option.className = "lp-option";
                option.textContent = address;

                option.style.cssText = `
                    display: block;
                    width: 100%;
                    padding: 12px;
                    border: none;
                    border-bottom: 1px solid #eee;
                    background: white;
                    color: #333;
                    text-align: left;
                    cursor: pointer;
                `;

                option.onmouseenter = () => {
                    option.style.background = "#edf5ff";
                };

                option.onmouseleave = () => {
                    option.style.background = "white";
                };

                option.onclick = () => {
                    selectAddress(feature);
                };

                dropdown.appendChild(option);
            });

            dropdown.style.display =
                dropdown.childElementCount
                    ? "block"
                    : "none";
        }

        // ======================================
        // Listen for user typing
        // ======================================

        input.addEventListener("input", () => {

            if (selecting) {
                return;
            }

            clearTimeout(timer);
            controller?.abort();
            clearSuggestions();

            selectionVersion++;
            mapDiv.style.display = "none";

            const query = input.value.trim();

            if (query.length < config.minCharacters) {
                return;
            }

            timer = setTimeout(async () => {

                controller = new AbortController();

                const request = controller;

                try {

                    const features =
                        await searchAddresses(
                            query,
                            request.signal
                        );

                    if (request.signal.aborted ||
                        input.value.trim() !== query) {
                        return;
                    }

                    console.log(
                        "[LocationPicker] Results:",
                        features.length
                    );

                    renderSuggestions(features);

                } catch (error) {

                    if (error.name !== "AbortError") {

                        console.error(
                            "[LocationPicker] Search error:",
                            error
                        );
                    }
                }

            }, config.debounceDelay);
        });

        input.addEventListener("keydown", event => {

            if (event.key === "Escape") {

                clearTimeout(timer);
                controller?.abort();
                clearSuggestions();
            }
        });

        console.log(
            "[LocationPicker] Initialization complete"
        );
    }

    // ==========================================
    // Detect AEM Forms fields
    // ==========================================

    function initializeAll() {

        document.querySelectorAll(
            config.selector
        ).forEach(initialize);
    }

    function start() {

        initializeAll();

        const observer = new MutationObserver(() => {
            initializeAll();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["class", "name"]
        });

        console.log(
            "[LocationPicker] DOM observer started"
        );
    }

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );

    } else {

        start();
    }

})();
