"use client";

import {
  APIProvider,
  AdvancedMarker,
  Map,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from "@vis.gl/react-google-maps";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { countryLabel, matchCountry } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import { GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_MAP_ID, WORLD_CENTER, WORLD_RESTRICTION } from "@/lib/maps";
import { OneWorld } from "@/components/one-world";

const MAP_ID = "address-picker";

type LatLng = { lat: number; lng: number };

// What the picker tells the form after an address is resolved, so it can fill in city/country
export type ResolvedPlace = { city: string | null; country: string | null };

type Props = {
  country: string;
  initialAddress?: string | null;
  initialPlaceId?: string | null;
  initialPosition?: LatLng | null;
  onResolved?: (place: ResolvedPlace) => void;
  /** Draw the map into this element (e.g. another column). Left out: the map sits above the address field. */
  mapContainer?: HTMLElement | null;
};

export function AddressPicker(props: Props) {
  const { locale, t } = useI18n();
  if (!GOOGLE_MAPS_API_KEY) {
    return <p className="text-sm">{t.address.missingKey}</p>;
  }
  return (
    // `language` makes Google return addresses and suggestions in the UI language
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language={locale}>
      <AddressPickerInner {...props} />
    </APIProvider>
  );
}

function AddressPickerInner({
  country,
  initialAddress,
  initialPlaceId,
  initialPosition,
  onResolved,
  mapContainer,
}: Props) {
  const { locale, t } = useI18n();
  const map = useMap(MAP_ID);
  const placesLib = useMapsLibrary("places");
  const geocodingLib = useMapsLibrary("geocoding");

  const [address, setAddress] = useState(initialAddress ?? "");
  const [placeId, setPlaceId] = useState(initialPlaceId ?? "");
  const [position, setPosition] = useState<LatLng | null>(initialPosition ?? null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);

  const sessionToken = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const geocoder = useRef<google.maps.Geocoder | null>(null);

  useEffect(() => {
    if (geocodingLib) geocoder.current = new geocodingLib.Geocoder();
  }, [geocodingLib]);

  // --- 1. Typing an address -> Google Places suggestions --------------------------------
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!placesLib || query.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      sessionToken.current ??= new placesLib.AutocompleteSessionToken();
      try {
        const { suggestions } =
          await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
            input: query,
            sessionToken: sessionToken.current,
          });
        if (!cancelled) setSuggestions(suggestions);
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, placesLib]);

  const onAddressInput = (value: string) => {
    setAddress(value);
    setPlaceId(""); // free text no longer matches a Google place
    setQuery(value);
  };

  const pickSuggestion = async (s: google.maps.places.AutocompleteSuggestion) => {
    const prediction = s.placePrediction;
    if (!prediction) return;
    const place = prediction.toPlace();
    await place.fetchFields({ fields: ["formattedAddress", "location", "addressComponents"] });

    sessionToken.current = null; // a session ends when a place is picked
    setSuggestions([]);
    setQuery("");
    setAddress(place.formattedAddress ?? prediction.text.toString());
    setPlaceId(place.id);

    if (place.location) {
      const p = { lat: place.location.lat(), lng: place.location.lng() };
      setPosition(p);
      map?.panTo(p);
      map?.setZoom(16);
    }

    onResolved?.({
      city: componentOf(place.addressComponents, "locality", "postal_town"),
      country: countryLabel(matchCountry(componentOf(place.addressComponents, "country"))?.country.en, locale) || null,
    });
  };

  // --- 2. Clicking the map / dragging the marker -> reverse geocode to an address -------
  const placeMarker = async (p: LatLng) => {
    setPosition(p);
    setSuggestions([]);
    setQuery("");
    if (!geocoder.current) return;
    try {
      const { results } = await geocoder.current.geocode({ location: p });
      const best = results[0];
      if (!best) return;
      setAddress(best.formatted_address);
      setPlaceId(best.place_id);
      onResolved?.({
        city: legacyComponentOf(best.address_components, "locality", "postal_town"),
        country: countryLabel(matchCountry(legacyComponentOf(best.address_components, "country"))?.country.en, locale) || null,
      });
    } catch {
      // No address for this spot (e.g. open sea): keep the coordinates, leave address as is
    }
  };

  const onMapClick = (e: MapMouseEvent) => {
    const p = e.detail.latLng;
    if (p) placeMarker(p);
  };

  const onMarkerDragEnd = (e: google.maps.MapMouseEvent) => {
    if (e.latLng) placeMarker({ lat: e.latLng.lat(), lng: e.latLng.lng() });
  };

  // --- 3. Country picked + address empty -> move marker to that country ------------------
  const previousCountry = useRef(country);
  useEffect(() => {
    const changed = previousCountry.current !== country;
    previousCountry.current = country;
    if (!changed || address.trim() || !geocoder.current) return;
    // Wait until a full country name (English, Norwegian or alias like "England") is typed/picked
    const match = matchCountry(country);
    if (!match) return;

    let cancelled = false;
    geocoder.current
      .geocode({ address: country, componentRestrictions: { country: match.country.code } })
      .then(({ results }) => {
        const best = results[0];
        if (cancelled || !best) return;
        const loc = best.geometry.location;
        setPosition({ lat: loc.lat(), lng: loc.lng() });
        if (best.geometry.viewport) map?.fitBounds(best.geometry.viewport);
        else map?.panTo(loc);
      })
      .catch(() => {
        // Geocoding failed: fall back to the centre point from the countries file
        if (cancelled || !match.position) return;
        setPosition(match.position);
        map?.panTo(match.position);
        map?.setZoom(5);
      });
    return () => {
      cancelled = true;
    };
    // `address` deliberately not a dependency: only a country change should trigger this
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, map]);

  const clear = () => {
    setAddress("");
    setPlaceId("");
    setPosition(null);
    setQuery("");
    setSuggestions([]);
  };

  // Map + "clear" button: shown above the address field, or in `mapContainer`
  const mapPart = (
    <>
      {/* The map needs a height to be visible at all - restyle as you like */}
      <div className="border overflow-hidden">
        <Map
          id={MAP_ID}
          mapId={GOOGLE_MAPS_MAP_ID}
          defaultCenter={initialPosition ?? WORLD_CENTER}
          defaultZoom={initialPosition ? 15 : 2}
          restriction={WORLD_RESTRICTION}
          gestureHandling="greedy"
          onClick={onMapClick}
          style={{ height: 300 }}
        >
          <OneWorld mapId={MAP_ID} />
          {position && (
            <AdvancedMarker position={position} draggable onDragEnd={onMarkerDragEnd} />
          )}
        </Map>
      </div>

      {position && (
        <button type="button" onClick={clear} className="text-sm underline self-start">
          {t.address.clear}
        </button>
      )}
    </>
  );

  return (
    <div className="flex flex-col gap-2">
      {/* Not passed: map inline. Passed: drawn into that element once it exists. */}
      {mapContainer === undefined ? mapPart : mapContainer && createPortal(mapPart, mapContainer)}

      <input
        id="address"
        name="address"
        value={address}
        onChange={(e) => onAddressInput(e.target.value)}
        placeholder={t.address.placeholder}
        autoComplete="off"
        className="border p-2"
      />

      {suggestions.length > 0 && (
        <ul className="border">
          {suggestions.map((s, i) => (
            <li key={s.placePrediction?.placeId ?? i} className="border-b last:border-b-0">
              <button type="button" onClick={() => pickSuggestion(s)} className="w-full text-left p-2 text-sm">
                {s.placePrediction?.text.toString()}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Values the server action reads */}
      <input type="hidden" name="place_id" value={placeId} />
      <input type="hidden" name="lat" value={position?.lat ?? ""} />
      <input type="hidden" name="lng" value={position?.lng ?? ""} />

    </div>
  );
}

// Places API (new) address components
function componentOf(
  components: google.maps.places.AddressComponent[] | undefined,
  ...types: string[]
): string | null {
  const c = components?.find((c) => types.some((t) => c.types.includes(t)));
  // Countries: the ISO code ("NO") is language independent, so prefer it
  return (types.includes("country") ? c?.shortText : c?.longText) ?? null;
}

// Geocoder (legacy) address components
function legacyComponentOf(
  components: google.maps.GeocoderAddressComponent[],
  ...types: string[]
): string | null {
  const c = components.find((c) => types.some((t) => c.types.includes(t)));
  return (types.includes("country") ? c?.short_name : c?.long_name) ?? null;
}
