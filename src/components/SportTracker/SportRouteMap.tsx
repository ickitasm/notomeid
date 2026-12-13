/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RoutePoint, ThemeMode } from '../../types';
import { getSportRouteAccentHex } from '../../lib/sportUtils';

interface SportRouteMapProps {
  points: RoutePoint[];
  theme: ThemeMode;
  interactive?: boolean;
  isLiveRecording?: boolean;
  heightClass?: string;
  className?: string;
}

function createEndpointIcon(kind: 'start' | 'finish' | 'live', accentHex: string): L.DivIcon {
  if (kind === 'start') {
    return L.divIcon({
      className: 'notomee-map-marker-start',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;background:#15803D;color:#FFFFFF;border:2px solid #FFFDF9;border-radius:2px;font-size:12px;font-weight:700;font-family:'DM Sans',sans-serif;box-shadow:0 2px 6px rgba(0,0,0,0.35);">S</div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  }

  if (kind === 'live') {
    return L.divIcon({
      className: 'notomee-map-marker-live',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:18px;height:18px;background:${accentHex};border:3px solid #FFFDF9;border-radius:2px;box-shadow:0 0 0 3px ${accentHex}45, 0 2px 6px rgba(0,0,0,0.35);"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
  }

  return L.divIcon({
    className: 'notomee-map-marker-finish',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:24px;height:24px;background:#1F1914;color:#FFFFFF;border:2px solid #FFFDF9;border-radius:2px;font-size:12px;font-weight:700;font-family:'DM Sans',sans-serif;box-shadow:0 2px 6px rgba(0,0,0,0.35);">F</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

export const SportRouteMap: React.FC<SportRouteMapProps> = ({
  points,
  theme,
  interactive = false,
  isLiveRecording = false,
  heightClass = 'h-44',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter: [number, number] =
      points.length > 0 ? [points[0][0], points[0][1]] : [-6.2, 106.816666];

    const map = L.map(el, {
      center: initialCenter,
      zoom: points.length > 0 ? 15 : 12,
      zoomControl: interactive,
      dragging: interactive,
      touchZoom: interactive,
      doubleClickZoom: interactive,
      scrollWheelZoom: interactive,
      boxZoom: interactive,
      keyboard: interactive,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
      className: 'notomee-leaflet-tiles',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
    });
    resizeObserver.observe(el);

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize({ pan: false });
    }, 100);

    return () => {
      window.clearTimeout(invalidateTimer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  // Redraw polyline + Start/Finish markers whenever points or theme change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (points.length === 0) return;

    const accentHex = getSportRouteAccentHex(theme);
    const latLngs: L.LatLngTuple[] = points.map(([lat, lng]) => [lat, lng]);

    if (latLngs.length >= 2) {
      const polyline = L.polyline(latLngs, {
        color: accentHex,
        weight: interactive ? 4.5 : 3.5,
        opacity: 0.94,
        lineJoin: 'round',
        lineCap: 'round',
      }).addTo(group);

      L.marker(latLngs[0], {
        icon: createEndpointIcon('start', accentHex),
        title: 'Start',
        interactive: false,
      }).addTo(group);

      L.marker(latLngs[latLngs.length - 1], {
        icon: createEndpointIcon(isLiveRecording ? 'live' : 'finish', accentHex),
        title: isLiveRecording ? 'Posisi Saat Ini' : 'Finish',
        interactive: false,
      }).addTo(group);

      const bounds = polyline.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, {
          padding: interactive ? [28, 28] : [18, 18],
          maxZoom: 17,
          animate: false,
        });
      }
    } else {
      L.marker(latLngs[0], {
        icon: createEndpointIcon(isLiveRecording ? 'live' : 'start', accentHex),
        title: 'Start',
        interactive: false,
      }).addTo(group);

      map.setView(latLngs[0], 16, { animate: false });
    }
  }, [points, theme, interactive, isLiveRecording]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] ${heightClass} ${className}`}
    >
      <div
        ref={containerRef}
        className="notomee-leaflet-map w-full h-full"
        aria-label="Peta rute olahraga OpenStreetMap"
      />
      {!interactive && points.length >= 2 && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-[5] flex items-center gap-2 px-2.5 py-1 rounded-[2px] border border-[#D8CEC1] dark:border-[#38312B] bg-[#FFFDF9]/92 dark:bg-[#1C1815]/92 text-xs font-sans font-medium text-[#594E44] dark:text-[#C5B8AA]">
          <span className="inline-block w-2.5 h-2.5 rounded-[1px] bg-[#15803D]" />
          <span>Start</span>
          <span>·</span>
          <span className="inline-block w-2.5 h-2.5 rounded-[1px] bg-[#1F1914] dark:bg-[#EFE9E2]" />
          <span>Finish</span>
        </div>
      )}
    </div>
  );
};
