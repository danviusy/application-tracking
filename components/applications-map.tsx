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
import {
  GOOGLE_MAPS_API_KEY,
  GOOGLE_MAPS_MAP_ID,
  WORLD_CENTER,
  geohashPrecisionForZoom,
} from "@/lib/maps";
import { todayISO } from "@/lib/seasons";
import { countryLabel } from "@/lib/countries";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Application, Audition, MapCluster } from "@/lib/types";

const MAP_ID = "applications-map";

type LatLng = { lat: number; lng: number };

// The marker the user tapped
type Selected = { id: string; position: LatLng };

// What the preview shows, loaded when a marker is tapped
type Preview = Pick<
  Application,
  "id" | "company" | "city" | "country" | "application_deadline" | "applied" | "announced" | "accepted"
> & { auditions: Pick<Audition, "date">[] };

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
    <div className="border rounded overflow-hidden">
      {error && <p className="text-sm text-red-600 p-2">{error}</p>}
      {/* The map needs a height to be visible at all - restyle as you like */}
      <Map
        id={MAP_ID}
        mapId={GOOGLE_MAPS_MAP_ID}
        defaultCenter={WORLD_CENTER}
        defaultZoom={2}
        gestureHandling="greedy"
        onIdle={onIdle}
        onClick={() => setSelected(null)}
        style={{ height: 500 }}
      >
        <ClusterMarkers clusters={clusters} onSelect={setSelected} />
        {selected && (
          <MarkerPreview
            key={selected.id}
            selected={selected}
            onClose={() => setSelected(null)}
          />
        )}
      </Map>
    </div>
  );
}

function ClusterMarkers({
  clusters,
  onSelect,
}: {
  clusters: MapCluster[];
  onSelect: (selected: Selected) => void;
}) {
  const map = useMap(MAP_ID);
  const { t } = useI18n();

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
          onClick={() => onSelect({ id, position })}
        />
      );
    }

    // Cluster -> marker with the count, click zooms in on it
    return (
      <AdvancedMarker
        key={c.cell}
        position={position}
        title={t.map.applicationsCount(c.total)}
        onClick={() => {
          if (!map) return;
          map.panTo(position);
          map.setZoom((map.getZoom() ?? 2) + 2);
        }}
      >
        <Pin glyphText={String(c.total)} />
      </AdvancedMarker>
    );
  });
}

// Small popup above a tapped marker, with a link to the full application
function MarkerPreview({ selected, onClose }: { selected: Selected; onClose: () => void }) {
  const { locale, t } = useI18n();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load just this application's preview fields (RLS still applies)
  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("applications")
      .select("id, company, city, country, application_deadline, applied, announced, accepted, auditions(date)")
      .eq("id", selected.id)
      .maybeSingle()
      .overrideTypes<Preview, { merge: false }>()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) setError(error?.message ?? t.map.notFound);
        else setPreview(data);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when another marker is picked
  }, [selected.id]);

  const today = todayISO();
  const nextAudition = preview?.auditions
    .map((a) => a.date)
    .filter((d) => d >= today)
    .sort()[0];

  return (
    <InfoWindow
      position={selected.position}
      pixelOffset={[0, -40]} // sit above the pin instead of on top of it
      onCloseClick={onClose}
      headerContent={<span className="font-semibold">{preview?.company ?? t.common.loading}</span>}
    >
      {error && <p className="text-sm text-red-600">{error}</p>}
      {preview && (
        <div className="flex flex-col gap-1 text-sm">
          {(preview.city || preview.country) && (
            <div>{[preview.city, countryLabel(preview.country, locale)].filter(Boolean).join(", ")}</div>
          )}
          <div>{t.edit.status}: {statusLabel(preview, today, t)}</div>
          {preview.application_deadline && <div>{t.home.deadline}: {preview.application_deadline}</div>}
          {nextAudition && <div>{t.map.nextAudition}: {nextAudition}</div>}
          <Link href={`/home/${preview.id}/edit`} className="border rounded px-3 py-1 text-sm self-start mt-1">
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
