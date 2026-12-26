"use client";

import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map,
  Pin,
  useMap,
  type MapEvent,
} from "@vis.gl/react-google-maps";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { OneWorld } from "@/components/one-world";
import {
  GOOGLE_MAPS_API_KEY,
  GOOGLE_MAPS_MAP_ID,
  WORLD_CENTER,
  WORLD_RESTRICTION,
  geohashPrecisionForZoom,
} from "@/lib/maps";
import { todayISO } from "@/lib/seasons";
import { countryLabel } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { one, type MapCluster } from "@/lib/types";
import {
  APPLICATION_ROW_SELECT,
  flattenApplication,
  type ApplicationRow,
  type ApplicationRowRaw,
} from "@/lib/application-rows";

const MAP_ID = "applications-map";

type LatLng = { lat: number; lng: number };

// One application in a "same place" list
type ListItem = { id: string; company: string; city: string | null };

// Several applications at (almost) the same spot: show them as a list
type ListSelected = { kind: "list"; position: LatLng; items: ListItem[] };

// One application: show its preview. `back` = the list it was picked from.
type OneSelected = { kind: "one"; id: string; position: LatLng; back?: ListSelected };

type Selected = OneSelected | ListSelected;

// Points closer together than this (degrees, about 50 m) count as the same place
const SAME_PLACE = 0.0005;

// What the preview shows, loaded when a marker is tapped
type Preview = ApplicationRow;

// Shows every application in the season (any status). Remount with key={seasonId} to switch seasons.
export function ApplicationsMap({ seasonId }: { seasonId: string }) {
  const { locale, t } = useI18n();
  if (!GOOGLE_MAPS_API_KEY) {
    return <p className="text-sm">{t.address.missingKey}</p>;
  }
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language={locale}>
      <ApplicationsMapInner seasonId={seasonId} />
    </APIProvider>
  );
}

function ApplicationsMapInner({ seasonId }: { seasonId: string }) {
  const [clusters, setClusters] = useState<MapCluster[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const requestId = useRef(0);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Runs after every pan/zoom settles: fetch clusters for just the visible area.
  const onIdle = useCallback((e: MapEvent) => {
    const map = e.map;
    if (debounce.current) clearTimeout(debounce.current);

    debounce.current = setTimeout(async () => {
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      if (!bounds || zoom === undefined) return;

      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      const id = ++requestId.current;

      const { data, error } = await createClient().rpc("application_clusters", {
        p_season_id: seasonId,
        p_min_lat: sw.lat(),
        p_min_lng: sw.lng(),
        p_max_lat: ne.lat(),
        p_max_lng: ne.lng(),
        p_precision: geohashPrecisionForZoom(zoom),
      });

      if (id !== requestId.current) return; // a newer request already started
      if (error) {
        setError(error.message);
        return;
      }
      setError(null);
      setClusters((data ?? []) as MapCluster[]);
    }, 200);
  }, [seasonId]);

  return (
    <div className="border overflow-hidden">
      {error && <p className="text-sm text-red-600 p-2">{error}</p>}
      {/* The map needs a height to be visible at all - restyle as you like */}
      <Map
        id={MAP_ID}
        mapId={GOOGLE_MAPS_MAP_ID}
        defaultCenter={WORLD_CENTER}
        defaultZoom={2}
        restriction={WORLD_RESTRICTION}
        gestureHandling="greedy"
        onIdle={onIdle}
        onClick={() => setSelected(null)}
        style={{ height: 500 }}
      >
        <OneWorld mapId={MAP_ID} />
        <ClusterMarkers seasonId={seasonId} clusters={clusters} onSelect={setSelected} />
        {selected?.kind === "one" && (
          <MarkerPreview
            key={selected.id}
            selected={selected}
            onBack={selected.back ? () => setSelected(selected.back!) : undefined}
            onClose={() => setSelected(null)}
          />
        )}
        {selected?.kind === "list" && (
          <ClusterList selected={selected} onSelect={setSelected} onClose={() => setSelected(null)} />
        )}
      </Map>
    </div>
  );
}

type ClusterRowRaw = {
  id: string;
  companies: { name: string } | { name: string }[] | null;
  company_locations:
    | { city: string | null; lat: number; lng: number }
    | { city: string | null; lat: number; lng: number }[]
    | null;
};

function ClusterMarkers({
  seasonId,
  clusters,
  onSelect,
}: {
  seasonId: string;
  clusters: MapCluster[];
  onSelect: (selected: Selected) => void;
}) {
  const map = useMap(MAP_ID);
  const { t } = useI18n();

  // Tapping a cluster: if everything in it is at (almost) the same spot, zooming won't
  // separate the markers, so show a list instead. Otherwise zoom to fit the cluster.
  async function openCluster(c: MapCluster, position: LatLng) {
    if (!map) return;
    const zoomIn = () => {
      map.panTo(position);
      map.setZoom((map.getZoom() ?? 2) + 2);
    };

    const { data, error } = await createClient()
      .from("applications")
      .select(
        "id, companies!applications_company_fkey(name), company_locations!applications_location_fkey!inner(city, lat, lng)",
      )
      .eq("season_id", seasonId)
      .like("company_locations.geohash", `${c.cell}%`) // same geohash cell as the cluster
      .not("company_locations.lat", "is", null)
      .limit(500)
      .overrideTypes<ClusterRowRaw[], { merge: false }>();
    if (error || !data?.length) return zoomIn();

    const rows = data.flatMap((r) => {
      const loc = one(r.company_locations);
      return loc ? [{ id: r.id, company: one(r.companies)?.name ?? "", city: loc.city, lat: loc.lat, lng: loc.lng }] : [];
    });
    if (!rows.length) return zoomIn();

    const lats = rows.map((r) => r.lat);
    const lngs = rows.map((r) => r.lng);
    const south = Math.min(...lats), north = Math.max(...lats);
    const west = Math.min(...lngs), east = Math.max(...lngs);

    if (north - south < SAME_PLACE && east - west < SAME_PLACE) {
      onSelect({
        kind: "list",
        position,
        items: rows
          .map(({ id, company, city }) => ({ id, company, city }))
          .sort((a, b) => a.company.localeCompare(b.company)),
      });
      return;
    }
    map.fitBounds({ north, south, east, west }, 60);
  }

  return clusters.map((c) => {
    const position = { lat: c.lat, lng: c.lng };

    // Single application -> regular marker, click shows a preview
    if (c.total === 1 && c.id) {
      const id = c.id;
      return (
        <AdvancedMarker
          key={c.cell}
          position={position}
          title={c.company ?? undefined}
          onClick={() => onSelect({ kind: "one", id, position })}
        />
      );
    }

    // Cluster -> marker with the count, click zooms in on it (or lists it, see openCluster)
    return (
      <AdvancedMarker
        key={c.cell}
        position={position}
        title={t.map.applicationsCount(c.total)}
        onClick={() => openCluster(c, position)}
      >
        <Pin glyphText={String(c.total)} />
      </AdvancedMarker>
    );
  });
}

// Popup listing applications that share (almost) the same spot; tap one to see its preview
function ClusterList({
  selected,
  onSelect,
  onClose,
}: {
  selected: ListSelected;
  onSelect: (selected: Selected) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <InfoWindow
      position={selected.position}
      pixelOffset={[0, -40]}
      onCloseClick={onClose}
      headerContent={<span className="font-semibold">{t.map.applicationsCount(selected.items.length)}</span>}
    >
      <ul className="flex flex-col gap-1 text-sm">
        {selected.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className="underline text-left"
              onClick={() => onSelect({ kind: "one", id: item.id, position: selected.position, back: selected })}
            >
              {item.company}
            </button>
          </li>
        ))}
      </ul>
    </InfoWindow>
  );
}

// Small popup above a tapped marker, with a link to the full application
function MarkerPreview({
  selected,
  onBack,
  onClose,
}: {
  selected: OneSelected;
  onBack?: () => void;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load just this application's preview fields (RLS still applies)
  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("applications")
      .select(APPLICATION_ROW_SELECT)
      .eq("id", selected.id)
      .maybeSingle()
      .overrideTypes<ApplicationRowRaw, { merge: false }>()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) setError(error?.message ?? t.map.notFound);
        else setPreview(flattenApplication(data));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when another marker is picked
  }, [selected.id]);

  const today = todayISO();
  const nextAudition = preview?.auditions.find((d) => d >= today);

  return (
    <InfoWindow
      position={selected.position}
      pixelOffset={[0, -40]} // sit above the pin instead of on top of it
      onCloseClick={onClose}
      headerContent={<span className="font-semibold">{preview?.company ?? t.common.loading}</span>}
    >
      {onBack && (
        <button type="button" className="text-sm mb-1" onClick={onBack}>
          {t.map.backToList}
        </button>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {preview && (
        <div className="flex flex-col gap-1 text-sm">
          {(preview.city || preview.country) && (
            <div>{[preview.city, countryLabel(preview.country, locale)].filter(Boolean).join(", ")}</div>
          )}
          <div>{t.edit.status}: {statusLabel(preview, today, t)}</div>
          {preview.application_deadline && <div>{t.home.deadline}: {preview.application_deadline}</div>}
          {nextAudition && <div>{t.map.nextAudition}: {nextAudition}</div>}
          <Link href={`/home/${preview.id}/edit`} className="border px-3 py-1 text-sm self-start mt-1">
            {t.map.openApplication}
          </Link>
        </div>
      )}
    </InfoWindow>
  );
}

// Same buckets as the list view
function statusLabel(a: Preview, today: string, t: Dictionary): string {
  if (a.accepted === true) return t.map.status.accepted;
  if (a.accepted === false) return t.map.status.denied;
  if (a.applied) return t.map.status.applied;
  if (a.application_deadline && a.application_deadline < today) return t.map.status.missed;
  if (a.announced) return t.map.status.announced;
  return t.map.status.notAnnounced;
}
