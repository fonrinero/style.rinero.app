'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { T, useLocale } from '../ui/language-provider';
import { audienceHref } from '../ui/audience';
let mapsLibraryPromise;
function loadMapsLibrary(apiKey) {
  if (!mapsLibraryPromise) {
    mapsLibraryPromise = import('@googlemaps/js-api-loader').then(async ({
      setOptions,
      importLibrary
    }) => {
      setOptions({
        key: apiKey
      });
      const [maps, core, marker] = await Promise.all([importLibrary('maps'), importLibrary('core'), importLibrary('marker')]);
      return {
        ...maps,
        ...core,
        ...marker
      };
    });
  }
  return mapsLibraryPromise;
}
function coordinatesFor(shop) {
  if (shop.latitude == null || shop.longitude == null || shop.latitude === '' || shop.longitude === '') return null;
  const lat = Number(shop.latitude);
  const lng = Number(shop.longitude);
  return Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180 ? {
    lat,
    lng
  } : null;
}
function priceLabel(shop) {
  return shop.from_price_cents != null && shop.from_price_cents !== '' ? `€${Math.round(Number(shop.from_price_cents) / 100)}` : '';
}
// Branded pin: shop name (and starting price) in a small gold label.
function pinElement(shop) {
  const pin = document.createElement('div');
  pin.className = 'shop-pin';
  const name = document.createElement('span');
  name.className = 'shop-pin-name';
  name.textContent = shop.name || 'Shop';
  pin.append(name);
  const price = priceLabel(shop);
  if (price) {
    const from = document.createElement('span');
    from.className = 'shop-pin-price';
    from.textContent = price;
    pin.append(from);
  }
  return pin;
}
export default function ShopMap({
  shops,
  audience = 'men',
  kids = false,
  compact = false
}) {
  const {
    t
  } = useLocale();
  const mapElement = useRef(null);
  const mapRef = useRef(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState('roadmap');
  const [theme, setTheme] = useState('dark');
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const locations = useMemo(() => shops.map(shop => ({
    shop,
    position: coordinatesFor(shop)
  })).filter(item => item.position), [shops]);
  useEffect(() => {
    if (!apiKey || !mapElement.current) return undefined;
    let cancelled = false;
    const markers = [];
    async function renderMap() {
      const {
        Map,
        AdvancedMarkerElement,
        LatLngBounds,
        ColorScheme
      } = await loadMapsLibrary(apiKey);
      if (cancelled || !mapElement.current) return;
      const fallbackCenter = {
        lat: 53.3498,
        lng: -6.2603
      };
      const map = new Map(mapElement.current, {
        center: locations[0]?.position || fallbackCenter,
        mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID',
        zoom: locations.length === 1 ? 14 : 11,
        // A dark street map keeps the shops readable; satellite stays one tap away.
        mapTypeId: 'roadmap',
        colorScheme: theme === 'light' ? (ColorScheme?.LIGHT || 'LIGHT') : (ColorScheme?.DARK || 'DARK'),
        disableDefaultUI: true,
        zoomControl: true,
        gestureHandling: 'cooperative',
        clickableIcons: false
      });
      mapRef.current = map;
      map.addListener('click', () => setSelected(null));
      locations.forEach(({
        shop,
        position
      }, index) => {
        const marker = new AdvancedMarkerElement({
          map,
          position,
          title: shop.name,
          content: pinElement(shop)
        });
        marker.addListener('click', () => setSelected(index));
        markers.push(marker);
      });
      if (locations.length > 1) {
        const bounds = new LatLngBounds();
        locations.forEach(({
          position
        }) => bounds.extend(position));
        map.fitBounds(bounds, 64);
      }
      setError('');
    }
    renderMap().catch(() => {
      if (!cancelled) setError('Map preview is unavailable. You can still explore shops below.');
    });
    return () => {
      cancelled = true;
      mapRef.current = null;
      markers.forEach(marker => {marker.map=null;});
    };
  }, [apiKey, locations, theme]);
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || 'dark');
    const change = event => setTheme(event.detail?.theme || 'dark');
    window.addEventListener('style-theme-change', change);
    return () => window.removeEventListener('style-theme-change', change);
  }, []);
  useEffect(() => {
    mapRef.current?.setMapTypeId?.(view);
  }, [view]);
  const active = selected != null && selected !== '' ? locations[selected]?.shop : null;
  const photo = active && (active.photo_url || active.cover_photo_url);
  const shopHref = active && audienceHref(`/shops/${active.business_id}`, audience, kids, {location_id: active.location_id || ''});
  const bookHref = active && audienceHref(`/shops/${active.business_id}#book`, audience, kids, {location_id: active.location_id || ''});
  return <section className={`shop-map-section${compact ? ' shop-map-compact' : ''}`} aria-label={t("Shop locations map")}>
    <div className="shop-map-heading">{!compact && <div><span className="eyebrow"><T>EXPLORE THE AREA</T></span><h2><T>Shops on the map</T></h2></div>}
      {apiKey && <div className="shop-map-switch" role="group" aria-label={t("Map view")}>
        <button type="button" aria-pressed={view === 'roadmap'} onClick={() => setView('roadmap')}><T>Map</T></button>
        <button type="button" aria-pressed={view === 'hybrid'} onClick={() => setView('hybrid')}><T>Satellite</T></button>
      </div>}
    </div>
    {!apiKey ? <div className="shop-map-state"><p><T>Map preview is unavailable. You can still explore shops below.</T></p></div> : <div className="shop-map-frame"><div className="shop-map" ref={mapElement} role="application" aria-label={t("Map showing local shops")} />
        {active && <div className="shop-map-card" role="dialog" aria-label={active.name}>
          <div className="shop-map-card-photo">{photo ? <img src={photo} alt="" /> : <span aria-hidden="true">{String(active.name || 'S').slice(0, 1)}</span>}</div>
          <div className="shop-map-card-body">
            <strong>{active.name}</strong>
            <p>{[active.location_name, active.city].filter(Boolean).join(' · ')}</p>
            <p className="shop-map-card-meta">{Number(active.review_count) > 0 && <span>★ {active.rating} ({active.review_count})</span>}{priceLabel(active) && <span><T>From</T> {priceLabel(active)}</span>}</p>
            <div className="shop-map-card-actions"><a className="button button-outline small" href={shopHref}><T>View shop</T></a><a className="button button-orange small" href={bookHref}><T>Book</T></a></div>
          </div>
          <button type="button" className="shop-map-card-close" aria-label={t("Close")} onClick={() => setSelected(null)}>×</button>
        </div>}
        {error ? <div className="shop-map-state" role="status"><T text={error} /></div> : locations.length === 0 ? <div className="shop-map-state"><T>No shop locations to show on the map yet.</T></div> : null}</div>}
  </section>;
}
