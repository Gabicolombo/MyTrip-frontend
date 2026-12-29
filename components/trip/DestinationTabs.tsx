'use client';

import { TRIP_API_URL } from '@/lib/trip';

import { useState, useEffect, useRef } from 'react';
import ItineraryPanel from './ItineraryPanel';
import AddItinerary from './AddItinerary';
import HotelPanel from './HotelPanel';
import HotelForm from './HotelForm';
import type { Hotel } from '@/lib/hotel';
import ConfirmModal from '../common/confirmModal';
import dynamic from 'next/dynamic';

const MapDisplay = dynamic(() => import('./MapDisplay'), { 
  ssr: false,
  loading: () => <div className="h-96 bg-gray-100 animate-pulse flex items-center justify-center">Loading map...</div>
});
interface Destination {
  city: string;
  country: string;
  startDate: string;
  endDate: string;
  id: string;
}

interface DestinationTabsProps {
  tripId: number;
  destinations: Destination[];
  activeTab: string;
  canEdit: boolean;
}

interface Itinerary {
  id: string;
  name: string;
  activity: string;
  day: string;
  time: string;
  latitude: number;
  longitude: number;
  notes: string | null;
  link: string | null;
  amount?: string | null;
  currency?: string | null;
}

// Stable reference, so the map does not refit on every render.
const NO_HOTELS: Hotel[] = [];

export default function DestinationTabs({ tripId, destinations, activeTab, canEdit }: DestinationTabsProps) {
  const [editingItinerary, setEditingItinerary] = useState<Itinerary | null>(null);  
  const [selectedPlace, setSelectedPlace] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [deletingPlace, setDeletingPlace] = useState<Itinerary | null>(null);
  const [itinerary, setItinerary] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [loadedStays, setLoadedStays] = useState<{ destinationId: string; hotels: Hotel[]; error: string | null } | null>(null);
  const [staysVersion, setStaysVersion] = useState(0);
  const [hotelForm, setHotelForm] = useState<{ hotel?: Hotel } | null>(null);
  const [deletingHotel, setDeletingHotel] = useState<Hotel | null>(null);

  let activeDestination = destinations.find(dest => dest.city === activeTab);
  activeDestination ??= destinations[0];

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('token') : ''}`,
  });

  async function fetchItinerary() {
    try {
      const res = await fetch(`${TRIP_API_URL}/trips/itinerary/${activeDestination?.id}`, {
        headers: getHeaders()
      });
      const data = await res.json();
      setItinerary(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  async function onDeletePlace(place: Itinerary) {
    try {
      const res = await fetch(`${TRIP_API_URL}/trips/delete-itinerary/${place.id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to delete the itinerary');
      }

      fetchItinerary();
      
    } catch (err: unknown) {
      throw err instanceof Error ? err.message : 'Something went wrong';
    }
  }

  useEffect(() => {
    fetchItinerary();
  }, [activeDestination?.id]);

  const destinationId = activeDestination?.id;
  // Ignore stays that belong to the previously selected destination.
  const stays = loadedStays?.destinationId === destinationId ? loadedStays : null;
  const hotels = stays?.hotels ?? NO_HOTELS;

  useEffect(() => {
    if (!destinationId) return;
    let cancelled = false;
    async function fetchHotels(destinationId: string) {
      try {
        const res = await fetch(`${TRIP_API_URL}/trips/${tripId}/hotels?tripDestinationId=${destinationId}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        });
        if (!res.ok) throw new Error('Unable to load stays.');
        const data: Hotel[] = await res.json();
        if (!cancelled) setLoadedStays({ destinationId, hotels: data, error: null });
      } catch {
        if (!cancelled) setLoadedStays({ destinationId, hotels: NO_HOTELS, error: 'Unable to load stays.' });
      }
    }
    void fetchHotels(destinationId);
    return () => { cancelled = true; };
  }, [tripId, destinationId, staysVersion]);

  async function deleteHotel(hotel: Hotel) {
    try {
      const res = await fetch(`${TRIP_API_URL}/trips/${tripId}/hotels/${hotel.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      });
      if (!res.ok) throw new Error('Unable to delete stay.');
      setStaysVersion(version => version + 1);
    } catch {
      setLoadedStays(current => current && { ...current, error: 'Unable to delete stay. Please try again.' });
    }
  }

  if (!activeDestination && destinations.length === 0) {
    return null;
  }

  return (
    <div className={`grid min-w-0 grid-cols-1 gap-4 items-start ${itinerary.length > 0 || hotels.length > 0 ? 'md:grid-cols-2' : ''}`}>
      <div className="grid min-w-0 gap-4">
      <HotelPanel
        city={activeDestination.city}
        hotels={hotels}
        loading={!stays}
        error={stays?.error ?? null}
        canEdit={canEdit}
        onAdd={() => setHotelForm({})}
        onEdit={hotel => setHotelForm({ hotel })}
        onDelete={setDeletingHotel}
      />

      {/**itinerary */}
      <ItineraryPanel
        canEdit={canEdit}
        city={activeDestination.city}
        startDate={activeDestination.startDate}
        endDate={activeDestination.endDate}
        id={activeDestination.id}
        places={itinerary}
        selectedPlace={selectedPlace}
        onSelectPlace={(placeId) => setSelectedPlace(placeId)}
        onAddPlace={() => setDrawerOpen(true)}
        onEditPlace={(place) => {
          setEditingItinerary(place);
          setDrawerOpen(true);
        }}
        onDeletePlace={(place) => {
          setConfirmModalOpen(true,);
          setDeletingPlace(place);
        }}
      />

      </div>

      {hotelForm && (
        <HotelForm
          tripId={tripId}
          destination={activeDestination}
          hotel={hotelForm.hotel}
          onClose={() => setHotelForm(null)}
          onSuccess={() => setStaysVersion(version => version + 1)}
        />
      )}
      {deletingHotel && (
        <ConfirmModal
          title="Confirm Deletion"
          message="Are you sure you want to delete this stay? This action cannot be undone."
          onConfirm={() => { void deleteHotel(deletingHotel); setDeletingHotel(null); }}
          onCancel={() => setDeletingHotel(null)}
        />
      )}

      {confirmModalOpen && (
        <ConfirmModal
          title="Confirm Deletion"
          message="Are you sure you want to delete this itinerary item? This action cannot be undone."

          onConfirm={() => {
            if (deletingPlace) onDeletePlace(deletingPlace);
            setConfirmModalOpen(false);
            setDeletingPlace(null);
          }}
          onCancel={() => {
            setConfirmModalOpen(false); 
          }}
        />
      )}

      {drawerOpen && (
        <AddItinerary
          key={`${activeDestination.id}-${editingItinerary?.id ?? 'new'}`}
          destinationId={activeDestination.id}
          city={activeDestination.city}
          country={activeDestination.country}
          startDate={activeDestination.startDate}
          endDate={activeDestination.endDate}
          onClose={() => { 
            setDrawerOpen(false);   
            setEditingItinerary(null); 
          }}
          onSuccess={() => { fetchItinerary(); setDrawerOpen(false); setEditingItinerary(null); }}
          itinerary={editingItinerary ?? undefined}
        />
      )}

      {/**map */}
      {(itinerary.length > 0 || hotels.length > 0) && (
      <div className='relative z-0 min-w-0 bg-white rounded-2xl shadow-sm overflow-hidden md:sticky md:top-6'>
        <div className="flex items-center gap-2 px-5 py-4 border-b border-gray-100">
          <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_#D1FAE5]" />
          <span className="min-w-0 break-words text-sm font-semibold text-gray-700">
            {activeDestination.city}, {activeDestination.country}
          </span>
        </div>
        {/*placeholder for map*/}
        <div className='h-72 sm:h-96 bg-gradient-to-br from-violet-100 via-purple-100 to-purple-200 flex flex-col items-center justify-center gap-2 text-gray-400'>
          {/* <span className='text-4xl opacity-40'>📍</span>
          <span className='text-sm'>Map coming soon</span> */}
          <MapDisplay 
            places={itinerary} 
            hotels={hotels}
            selectedPlaceId={selectedPlace} 
          />
        </div>
      </div>
      )}
    </div>
  )

}
