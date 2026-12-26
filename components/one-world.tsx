"use client";

import { useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";
import { minZoomForWidth } from "@/lib/maps";

// Render inside a <Map>: keeps the minimum zoom high enough that a single world fills
// the map's width, so you can never zoom out to see the world repeated side by side.
// Updates when the map is resized (window resize, layout changes).
export function OneWorld({ mapId }: { mapId: string }) {
  const map = useMap(mapId);

  useEffect(() => {
    if (!map) return;
    const div = map.getDiv();
    const update = () => {
      const minZoom = minZoomForWidth(div.clientWidth);
      map.setOptions({ minZoom });
      if ((map.getZoom() ?? minZoom) < minZoom) map.setZoom(minZoom);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(div);
    return () => observer.disconnect();
  }, [map]);

  return null;
}
