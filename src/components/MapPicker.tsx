import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, LocateFixed, MapPin, Search } from "lucide-react";

declare global { interface Window { L?: any } }
type Props = { latitude: number | null; longitude: number | null; onChange: (latitude: number, longitude: number) => void; onConfirm: () => void; onCancel: () => void };
type Place = { lat: number; lng: number; label: string };

export default function MapPicker({ latitude, longitude, onChange, onConfirm, onCancel }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const map = useRef<any>(null);
  const marker = useRef<any>(null);
  const callback = useRef(onChange);
  callback.current = onChange;

  const [selected, setSelected] = useState<{ lat: number; lng: number } | null>(
    latitude !== null && longitude !== null ? { lat: latitude, lng: longitude } : null
  );
  const [selectedLabel, setSelectedLabel] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");

  const place = (lat: number, lng: number, zoom = 16, label = "Pinned map location") => {
    setSelected({ lat, lng });
    setSelectedLabel(label);
    if (map.current) {
      map.current.setView([lat, lng], zoom);
      if (marker.current) marker.current.setLatLng([lat, lng]);
      else marker.current = window.L.marker([lat, lng]).addTo(map.current);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const cssId = "quickcart-leaflet-css";
    if (!document.getElementById(cssId)) {
      const link = document.createElement("link");
      link.id = cssId;
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }
    const start = () => {
      if (cancelled || !host.current || !window.L) return;
      const L = window.L;
      const initial: [number, number] = latitude !== null && longitude !== null
        ? [latitude, longitude] : [20.5937, 78.9629];
      const instance = L.map(host.current, { scrollWheelZoom: true })
        .setView(initial, latitude !== null ? 16 : 5);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(instance);
      if (latitude !== null && longitude !== null) {
        marker.current = L.marker([latitude, longitude]).addTo(instance);
      }
      instance.on("click", (event: any) => place(event.latlng.lat, event.latlng.lng));
      map.current = instance;
      window.setTimeout(() => instance.invalidateSize(), 120);
    };
    if (window.L) start();
    else {
      let script = document.querySelector<HTMLScriptElement>("script[data-quickcart-leaflet]");
      if (!script) {
        script = document.createElement("script");
        script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
        script.dataset.quickcartLeaflet = "true";
        document.body.appendChild(script);
      }
      script.addEventListener("load", start);
    }
    return () => {
      cancelled = true;
      if (map.current) {
        map.current.remove();
        map.current = null;
        marker.current = null;
      }
    };
  }, []);

  async function search() {
    const term = query.trim();
    if (term.length < 3) {
      setSearchError("Type at least 3 characters to search.");
      return;
    }
    setSearching(true);
    setSearchError("");
    setResults([]);
    try {
      // Try OpenStreetMap's address search first.
      let places: Place[] = [];
      try {
        const response = await fetch(
          "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=" + encodeURIComponent(term),
          { headers: { Accept: "application/json" } }
        );
        if (response.ok) {
          const data = await response.json() as Array<{ lat: string; lon: string; display_name: string }>;
          places = data.map(item => ({
            lat: Number(item.lat), lng: Number(item.lon), label: item.display_name
          }));
        }
      } catch {
        // Use the alternate free search provider below.
      }
      // Photon is a second free search source, useful when the first index has no match.
      if (!places.length) {
        const response = await fetch(
          "https://photon.komoot.io/api/?limit=5&lang=en&q=" + encodeURIComponent(term)
        );
        if (response.ok) {
          const data = await response.json() as {
            features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, string> }>
          };
          places = (data.features || []).flatMap(feature => {
            const coordinates = feature.geometry?.coordinates;
            const properties = feature.properties || {};
            if (!coordinates || coordinates.length < 2) return [];
            const label = [
              properties.name, properties.street, properties.suburb, properties.city,
              properties.state, properties.country
            ].filter(Boolean).filter((value, index, all) => all.indexOf(value) === index).join(", ");
            return [{ lat: coordinates[1], lng: coordinates[0], label: label || term }];
          });
        }
      }
      if (!places.length) {
        setSearchError("We couldn't match that address. Try the live-location button or move the pin on the map.");
      } else {
        setResults(places);
      }
    } catch {
      setSearchError("Address search is temporarily unavailable. You can still use live location or move the pin on the map.");
    } finally {
      setSearching(false);
    }
  }

  function useLiveLocation() {
    setLocationMessage("");
    setSearchError("");
    if (!("geolocation" in navigator)) {
      setLocationMessage("Live location is not supported by this browser. Please move the pin on the map.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        const { latitude: lat, longitude: lng, accuracy } = position.coords;
        place(lat, lng, 17, "Your current GPS location");
        setLocationMessage("Your location was found (GPS accuracy about " + Math.round(accuracy) + " m). Check the pin before confirming.");
        setResults([]);
        setLocating(false);
      },
      error => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access in your browser settings, or move the pin manually."
          : error.code === error.POSITION_UNAVAILABLE
            ? "Your phone couldn't determine its location. Try again or move the pin manually."
            : "Getting your location took too long. Try again or move the pin manually.";
        setLocationMessage(message);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  }

  return (
    <main className="fixed inset-0 z-[100] flex min-h-0 flex-col bg-paper">
      <header className="flex shrink-0 items-center gap-3 border-b border-line bg-white px-4 py-3">
        <button type="button" onClick={onCancel} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-paper" aria-label="Back to checkout">
          <ArrowLeft />
        </button>
        <div className="min-w-0">
          <h1 className="font-bold text-ink">Choose delivery location</h1>
          <p className="text-xs text-slate-500">Search your address or use your phone's GPS.</p>
        </div>
      </header>

      <section className="shrink-0 space-y-2 bg-white p-3">
        <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
          <input
            className="field min-w-0 flex-1"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="House, street, area, PIN code or landmark…"
            aria-label="Search delivery address"
          />
          <button className="primary-btn shrink-0" type="submit" disabled={searching}>
            <Search size={17} />{searching ? "Searching…" : "Search"}
          </button>
        </form>
        <button type="button" className="secondary-btn w-full justify-center" onClick={useLiveLocation} disabled={locating}>
          <LocateFixed size={17} />{locating ? "Finding your location…" : "Use my current location"}
        </button>
        {searchError && <p role="status" className="text-xs text-rose-700">{searchError}</p>}
        {locationMessage && <p role="status" className="text-xs text-slate-600">{locationMessage}</p>}
        {results.length > 0 && (
          <div className="max-h-36 overflow-y-auto rounded-xl border border-line">
            {results.map((result, index) => (
              <button
                type="button"
                key={result.lat + "-" + result.lng + "-" + index}
                className="block w-full border-b border-line px-3 py-2 text-left text-sm last:border-0 hover:bg-paper"
                onClick={() => { place(result.lat, result.lng, 17, result.label); setResults([]); }}
              >
                <span className="block font-medium text-ink">{result.label.split(",").slice(0, 3).join(",")}</span>
                <span className="block truncate text-xs text-slate-500">{result.label}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <div ref={host} className="min-h-[220px] flex-1 bg-slate-100" />

      <section className="shrink-0 border-t border-line bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-2 text-sm">
          {selected ? (
            <>
              <MapPin size={18} className="mt-0.5 shrink-0 text-forest" />
              <div className="min-w-0">
                <p className="font-semibold text-ink">{selectedLabel || "Location selected"}</p>
                <p className="mt-0.5 text-xs text-slate-500">{selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}</p>
                <p className="mt-1 text-xs text-slate-500">Move the pin on the map if needed, then confirm.</p>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Search your address, use live location, or tap anywhere on the map to place the pin.</p>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className="secondary-btn justify-center" onClick={onCancel}>Back</button>
          <button
            type="button"
            className="primary-btn justify-center"
            disabled={!selected}
            onClick={() => { if (selected) { callback.current(selected.lat, selected.lng); onConfirm(); } }}
          >
            <Check size={17} />Confirm location
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-slate-400">Map data © OpenStreetMap contributors · Your location is used only when you tap the GPS button.</p>
      </section>
    </main>
  );
}
