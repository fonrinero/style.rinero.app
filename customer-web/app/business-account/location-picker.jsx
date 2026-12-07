'use client';
import { T } from '../ui/language-provider';

import { useEffect, useRef, useState } from 'react';
let library;
function maps(key) {
  return library ||= import('@googlemaps/js-api-loader').then(async ({
    setOptions,
    importLibrary
  }) => {
    setOptions({
      key
    });
    const [map, marker, geo] = await Promise.all([importLibrary('maps'), importLibrary('marker'), importLibrary('geocoding')]);
    return {
      ...map,
      ...marker,
      ...geo
    };
  });
}
export default function LocationPicker({
  value,
  onChange
}) {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
    element = useRef(null),
    mapRef = useRef(null),
    markerRef = useRef(null),
    geoRef = useRef(null),
    current = useRef({
      value,
      onChange
    });
  current.current = {
    value,
    onChange
  };
  const [error, setError] = useState(''),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const listeners = [];
    if (!key) return;
    maps(key).then(api => {
      if (!active || !element.current) return;
      const present = value.latitude !== '' && value.latitude != null && value.longitude !== '' && value.longitude != null;
      const center = present ? {
        lat: Number(value.latitude),
        lng: Number(value.longitude)
      } : {
        lat: 53.3498,
        lng: -6.2603
      };
      const map = new api.Map(element.current, {
        center,
        zoom: present ? 17 : 11,
        mapId: 'DEMO_MAP_ID',
        streetViewControl: false,
        mapTypeControl: false
      });
      const marker = new api.AdvancedMarkerElement({
        map: present ? map : null,
        position: center,
        gmpDraggable: true,
        title: 'Business entrance — drag to adjust'
      });
      const choose = position => {
        const lat = typeof position.lat === 'function' ? position.lat() : position.lat,
          lng = typeof position.lng === 'function' ? position.lng() : position.lng;
        marker.position = {
          lat,
          lng
        };
        marker.map = map;
        current.current.onChange({
          ...current.current.value,
          latitude: lat,
          longitude: lng
        });
      };
      listeners.push(map.addListener('click', event => {
        if (event.latLng) choose(event.latLng);
      }));
      listeners.push(marker.addListener('dragend', () => choose(marker.position)));
      mapRef.current = map;
      markerRef.current = marker;
      geoRef.current = new api.Geocoder();
      setReady(true);
    }).catch(() => {
      if (active) setError('The map could not load. Check your connection or try again later.');
    });
    return () => {
      active = false;
      for (const listener of listeners) listener.remove();
      if (markerRef.current) markerRef.current.map = null;
    };
  }, [key]);
  useEffect(() => {
    if (!ready || value.latitude == null || value.latitude === '' || value.longitude == null || value.longitude === '') return;
    const position = {
      lat: Number(value.latitude),
      lng: Number(value.longitude)
    };
    markerRef.current.position = position;
    markerRef.current.map = mapRef.current;
    mapRef.current.panTo(position);
  }, [value.latitude, value.longitude, ready]);
  async function find() {
    setBusy(true);
    setError('');
    try {
      const usingEircode=Boolean(value.eircode?.trim());
      const address = (usingEircode ? [value.eircode, 'Ireland'] : [value.address, value.city]).filter(Boolean).join(', ');
      if (!value.address && !value.eircode) throw new Error('Enter an Eircode or street address above first.');
      const result = await geoRef.current.geocode({
        address, region: usingEircode ? 'ie' : undefined
      });
      const place = result.results?.[0];
      if (!place) throw new Error('Address not found. Try a more complete address.');
      const position = place.geometry.location;
      const parts=place.address_components||[];
      const part=type=>parts.find(p=>p.types.includes(type))?.long_name||'';
      const town=part('postal_town')||part('locality')||part('administrative_area_level_2');
      const street=[part('street_number'),part('route')].filter(Boolean).join(' ');
      const resolvedAddress=[part('subpremise'),part('premise'),street||part('neighborhood')||part('sublocality_level_1')].filter(Boolean).join(', ') || place.formatted_address || value.address;
      const country=parts.find(p=>p.types.includes('country'))?.short_name || value.country_code || 'IE';
      const postalCode=country==='IE'?part('postal_code'):'';
      onChange({
        ...value,
        address: resolvedAddress,
        city: town || value.city,
        eircode: country==='IE' ? postalCode || value.eircode : '',
        country_code: country,
        latitude: position.lat(),
        longitude: position.lng()
      });
      mapRef.current.setZoom(17);
    } catch (e) {
      setError(String(e.code || e.message).includes('REQUEST_DENIED') ? 'Address lookup is not enabled for this website yet. Contact the platform administrator. You can still click the map to place your pin.' : 'Address not found. Check the Eircode and address, or click the map to place your pin.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="location-picker"><h4><T text={"Place your business on the map"} /></h4><p><T text={"Enter an Eircode for Ireland, or a full address for any country. Find your shop to fill the address and place its pin. Adjust the pin only if needed to mark the entrance. Customers use this location for directions."} /></p>{key ? <><button type="button" className="button button-outline" disabled={!ready || busy} onClick={find}><T text={busy ? 'Finding address…' : 'Find address or Eircode'} /></button><div className="location-map" ref={element} aria-label="Business location map" /></> : <p><T text={"The map is not available yet. Contact the platform administrator to enable it. You can also enter the pin coordinates below."} /></p>}{error && <p role="alert"><T text={error}/></p>}{value.latitude !== '' && value.latitude != null && value.longitude !== '' && value.longitude != null && <p className="pin-confirmed" role="status"><T text={"✓ Pin selected. Save this location to use it on your listing."} /></p>}<details><summary><T text={"Pin coordinates"} /></summary><div className="manage-fields"><label><T text={"Latitude"} /><input type="number" step="any" min="-90" max="90" value={value.latitude ?? ''} onChange={e => onChange({
            ...value,
            latitude: e.target.value
          })} /></label><label><T text={"Longitude"} /><input type="number" step="any" min="-180" max="180" value={value.longitude ?? ''} onChange={e => onChange({
            ...value,
            longitude: e.target.value
          })} /></label></div></details></section>;
}
