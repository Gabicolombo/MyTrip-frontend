import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useMap } from 'react-leaflet';
import { useEffect } from 'react';
import L from 'leaflet';
import { Itinerary } from './ItineraryPanel';
import type { Hotel } from '@/lib/hotel';

const categoryIcons: Record<string, string> = {
  Museum: '🏛️',
  Restaurant: '🍽️',
  Beach: '🏖️',
  Hiking: '🌿',
  Culture: '⛩️',
  Park: '🏞️',
  House: '🏠',
  Shopping: '🛍️',
  Bar: '🍻',
  Tour: '🎟️',
  Other: '📌',
};

const colors = [
  '#C4B5FD', 
  '#93C5FD', 
  '#86EFAC', 
  '#FCD34D', 
  '#FCA5A5', 
  '#FBCFE8', 
  '#1eff00',
  '#A78BFA',
  '#F87171',
];

const customIcon = (activity: string, color: string) =>
  L.divIcon({
    className: '',
    html: `<div style="
      width: 36px;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 2px solid white;
      background: ${color};
      border-radius: 50%;
      font-size: 20px;
      box-shadow: 0 2px 6px #0005;
    ">${categoryIcons[activity] ?? '📌'}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -36],
  });

const hotelIcon = L.divIcon({
  className: '',
  html: `<div style="
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 3px solid white;
    background: #7E22CE;
    border-radius: 10px;
    font-size: 20px;
    box-shadow: 0 2px 6px #0005;
  ">🛏️</div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40],
});


function MapUpdater({ places, hotels, selectedPlaceId }: { places: Itinerary[]; hotels: Hotel[]; selectedPlaceId?: string | null }) {
  const map = useMap();

  useEffect(() => {
    if (places.length === 0 && hotels.length === 0) return;
    if (selectedPlaceId) {
      const selected = places.find(p => p.id === selectedPlaceId);
      if (selected) {
        map.setView([selected.latitude, selected.longitude], 15, { animate: true });
        return;
      }
    }
    const bounds = [...places, ...hotels].map(p => [p.latitude, p.longitude] as [number, number]);
    map.fitBounds(bounds, { padding: [40, 40], animate: true });
  }, [map, places, hotels, selectedPlaceId]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
    });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
}

export default function MapDisplay({ places, hotels, selectedPlaceId }: { places: Itinerary[]; hotels: Hotel[]; selectedPlaceId?: string | null }) {
  const points = places.map( p => ({
    lat: p.latitude,
    lng: p.longitude,
    name: p.name,
    icon: p.activity,
    day: p.day,
  }))

  const days = [...new Set(places.map(place => place.day))].sort();

  const getDayColor = (day: string) => colors[days.indexOf(day) % colors.length];

  const defaultCenter: [number, number] = [51.505, -0.09];
  return (
    <MapContainer
      center={defaultCenter}
      zoom={13}
      style={{ height: '100%', width: '100%' }}
    >
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />
      <MapUpdater places={places} hotels={hotels} selectedPlaceId={selectedPlaceId} />
      {points.map((p, idx) => (
        <Marker key={idx} position={[p.lat, p.lng]} icon={customIcon(p.icon, getDayColor(p.day))}>
          <Popup>{p.name}</Popup>
        </Marker>
      ))}
      {hotels.map(hotel => (
        <Marker key={hotel.id} position={[hotel.latitude, hotel.longitude]} icon={hotelIcon}>
          <Popup>{hotel.name}</Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}