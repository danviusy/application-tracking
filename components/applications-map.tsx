"use client";

import {
  APIProvider,
  AdvancedMarker,
  Map,
  Pin,
  useMap,
  type MapEvent,
} from "@vis.gl/react-google-maps";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  GOOGLE_MAPS_API_KEY,
  GOOGLE_MAPS_MAP_ID,
  WORLD_CENTER,
  geohashPrecisionForZoom,
} from "@/lib/maps";
import type { MapCluster } from "@/lib/types";

const MAP_ID = "applications-map";

// Shows every application in the season (any status). Remount with key={seasonId} to switch seasons.
export function ApplicationsMap({ seasonId }: { seasonId: string }) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <p>Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY in .env.local to enable the map.</p>;
  }
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY}>
      <ApplicationsMapInner seasonId={seasonId} />
    </APIProvider>
  );
}

function ApplicationsMapInner({ seasonId }: { seasonId: string }) {
  const [clusters, setClusters] = useState<MapCluster[]>([]);
  const [error, setError] = useState<string | null>(null);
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
        style={{ height: 500 }}
      >
        <ClusterMarkers clusters={clusters} />
      </Map>
    </div>
  );
}

function ClusterMarkers({ clusters }: { clusters: MapCluster[] }) {
  const map = useMap(MAP_ID);
  const router = useRouter();

  return clusters.map((c) => {
    const position = { lat: c.lat, lng: c.lng };

    // Single application -> regular marker, click opens it
    if (c.total === 1 && c.id) {
      return (
        <AdvancedMarker
          key={c.cell}
          position={position}
          title={c.company ?? undefined}
          onClick={() => router.push(`/home/${c.id}/edit`)}
        />
      );
    }

    // Cluster -> marker with the count, click zooms in on it
    return (
      <AdvancedMarker
        key={c.cell}
        position={position}
        title={`${c.total} applications`}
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
