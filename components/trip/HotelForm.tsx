'use client';

import { useEffect, useRef, useState } from 'react';
import { TRIP_API_URL } from '@/lib/trip';
import { prefetchCity, searchPlaces, type PhotonPlace } from '@/lib/photon';
import { currencies, itineraryCost } from '@/lib/itinerary-cost';
import type { Hotel } from '@/lib/hotel';
import { TransportTime } from './TransportForm';
import {
  Combobox, ComboboxTrigger, ComboboxValue, ComboboxInput,
  ComboboxContent, ComboboxList, ComboboxItem, ComboboxEmpty,
} from '@/components/ui/combobox';

interface HotelFormProps {
  tripId: number;
  destination: { id: string; city: string; country: string; startDate: string; endDate: string };
  hotel?: Hotel; // Only when editing
  onClose: () => void;
  onSuccess: () => void;
}

const fieldClass = 'w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-400';
const labelClass = 'text-xs font-semibold text-gray-500 uppercase tracking-wide';

function placeAddress({ properties }: PhotonPlace) {
  const street = [properties.street, properties.housenumber].filter(Boolean).join(' ');
  return [street || properties.name, properties.city, properties.country].filter(Boolean).join(', ');
}

// PATCH takes only what changed, but the coordinates always go together with the address.
function changedFields(hotel: Hotel, body: Omit<Hotel, 'id'>) {
  const saved: Omit<Hotel, 'id'> = {
    ...hotel,
    checkInDate: hotel.checkInDate.slice(0, 10),
    checkInTime: hotel.checkInTime.slice(0, 5),
    checkOutDate: hotel.checkOutDate.slice(0, 10),
    checkOutTime: hotel.checkOutTime.slice(0, 5),
  };
  const keys = (Object.keys(body) as (keyof typeof body)[]).filter(key => body[key] !== saved[key]);
  const changes: Partial<typeof body> = Object.fromEntries(keys.map(key => [key, body[key]]));
  if (keys.some(key => key === 'address' || key === 'latitude' || key === 'longitude')) {
    changes.latitude = body.latitude;
    changes.longitude = body.longitude;
  }
  return changes;
}

export default function HotelForm({ tripId, destination, hotel, onClose, onSuccess }: HotelFormProps) {
  const isEditing = hotel !== undefined;
  const { city, country } = destination;
  const firstDay = destination.startDate.slice(0, 10);
  const lastDay = destination.endDate.slice(0, 10);

  const [address, setAddress] = useState(hotel?.address ?? '');
  const [coordinates, setCoordinates] = useState(hotel ? { latitude: hotel.latitude, longitude: hotel.longitude } : null);
  const [name, setName] = useState(hotel?.name ?? '');
  const [checkInDate, setCheckInDate] = useState(hotel?.checkInDate.slice(0, 10) ?? firstDay);
  const [checkInTime, setCheckInTime] = useState(hotel?.checkInTime.slice(0, 5) ?? '15:00');
  const [checkOutDate, setCheckOutDate] = useState(hotel?.checkOutDate.slice(0, 10) ?? lastDay);
  const [checkOutTime, setCheckOutTime] = useState(hotel?.checkOutTime.slice(0, 5) ?? '11:00');
  const [reference, setReference] = useState(hotel?.reference ?? '');
  const [amount, setAmount] = useState(hotel?.amount == null ? '' : String(hotel.amount));
  const [currency, setCurrency] = useState(hotel?.currency ?? '');
  const currencySearchRef = useRef<HTMLInputElement>(null);
  const selectedCurrency = currencies.find(option => option.value === currency)
    ?? (currency ? { value: currency, label: currency } : null);
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // null while there is no finished search for the current text.
  const [suggestions, setSuggestions] = useState<PhotonPlace[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searching = !coordinates && address.trim().length >= 3 && !suggestions && !searchError;

  useEffect(() => {
    prefetchCity(city, country);
  }, [city, country]);

  useEffect(() => {
    if (coordinates || address.trim().length < 3) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const places = await searchPlaces(address.trim(), city, country, controller.signal);
        if (!controller.signal.aborted) setSuggestions(places);
      } catch (err) {
        if (!controller.signal.aborted) {
          setSearchError(err instanceof Error ? err.message : 'Unable to search places. Please try again.');
        }
      }
    }, 600);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [address, city, country, coordinates]);

  function selectPlace(place: PhotonPlace) {
    const [longitude, latitude] = place.geometry.coordinates;
    setAddress(placeAddress(place));
    setCoordinates({ latitude, longitude });
    if (place.properties.name) setName(place.properties.name);
    setSuggestions(null);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;

    if (!coordinates) {
      setError('Please select a place from the suggestions list.');
      return;
    }
    if (`${checkOutDate}T${checkOutTime}` <= `${checkInDate}T${checkInTime}`) {
      setError('Check-out must be after check-in.');
      return;
    }
    let cost: ReturnType<typeof itineraryCost>;
    try {
      cost = itineraryCost(amount, currency);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please check the expense fields.');
      return;
    }

    const body = {
      name: name.trim(),
      address,
      ...coordinates,
      tripDestinationId: destination.id,
      checkInDate,
      checkInTime,
      checkOutDate,
      checkOutTime,
      reference: reference.trim() || null,
      ...cost,
    };
    const payload = isEditing ? changedFields(hotel, body) : body;
    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }

    submitting.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${TRIP_API_URL}/trips/${tripId}/hotels${isEditing ? `/${hotel.id}` : ''}`, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to save stay');
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <div className='fixed inset-0 h-[100dvh] bg-black/30 z-50 flex justify-end'>
      <div className='w-full max-w-[420px] bg-white shadow-2xl flex flex-col animate-in slide-in-from-right duration-300' style={{ height: '100dvh' }}>
        <div className='flex shrink-0 justify-between items-center px-4 sm:px-6 py-4 border-b border-gray-100'>
          <h2 className='text-lg font-semibold text-gray-800'>{isEditing ? 'Update' : 'Add'} stay</h2>
          <button aria-label='Close stay form' disabled={loading} onClick={onClose} className='min-h-11 min-w-11 cursor-pointer text-gray-400 hover:text-gray-600 transition-colors disabled:cursor-not-allowed disabled:opacity-50'>X</button>
        </div>

        <form onSubmit={handleSubmit} id='hotel-form' className='flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 flex flex-col gap-5'>
          {error && <p role='alert' className='rounded-lg border-red-200 bg-red-50 px-3 py-2 text-sm text-red-500'>{error}</p>}

          <div className='flex flex-col gap-1.5'>
            <span className={labelClass}>Destination</span>
            <p className='rounded-xl border border-purple-100 bg-purple-50 px-3 py-2.5 text-sm font-semibold text-purple-800 break-words'>{city}, {country}</p>
          </div>

          <div className='flex flex-col gap-1.5'>
            <label htmlFor='hotel-address' className={labelClass}>Hotel or address</label>
            <div className='relative'>
              <input id='hotel-address' required autoComplete='off' value={address} placeholder='Search by hotel name or street'
                onChange={e => { setAddress(e.target.value); setCoordinates(null); setSuggestions(null); setSearchError(null); }}
                className={fieldClass} />
              {suggestions && suggestions.length > 0 && (
                <ul className='absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-10 max-h-52 overflow-y-auto'>
                  {suggestions.map(place => (
                    <li key={`${place.properties.osm_type}-${place.properties.osm_id}-${place.geometry.coordinates.join(',')}`}>
                      <button type='button' onClick={() => selectPlace(place)} className='flex w-full cursor-pointer items-start gap-2 px-3 py-2.5 text-left hover:bg-purple-50 focus:bg-purple-50'>
                        <span className='mt-0.5'>📍</span>
                        <span className='min-w-0 break-words'>
                          <span className='block text-sm font-medium text-gray-800'>{place.properties.name || place.properties.street}</span>
                          <span className='block text-xs text-gray-400'>{placeAddress(place)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {searching && <p className='text-xs text-gray-400'>Searching…</p>}
            {searchError && <p role='alert' className='text-xs text-red-500'>{searchError}</p>}
            {suggestions?.length === 0 && <p className='text-xs text-gray-500'>No places found. Try another spelling or the street address.</p>}
            {coordinates && <p className='text-xs text-green-600'>📍 Location selected</p>}
            <p className='text-xs text-gray-400'>
              Search by <a href='https://photon.komoot.io' target='_blank' rel='noreferrer' className='underline'>Photon</a>
              {' · © '}<a href='https://www.openstreetmap.org/copyright' target='_blank' rel='noreferrer' className='underline'>OpenStreetMap contributors</a>
            </p>
          </div>

          <div className='flex flex-col gap-1.5'>
            <label htmlFor='hotel-name' className={labelClass}>Name</label>
            <input id='hotel-name' required pattern='.*\S.*' value={name} onChange={e => setName(e.target.value)} placeholder='Hotel, Airbnb, hostel…' className={fieldClass} />
          </div>

          <div className='grid grid-cols-2 gap-3'>
            <div className='flex min-w-0 flex-col gap-1.5'>
              <label htmlFor='hotel-check-in' className={labelClass}>Check-in</label>
              <input id='hotel-check-in' type='date' required min={firstDay} max={lastDay} value={checkInDate} onChange={e => setCheckInDate(e.target.value)} className={fieldClass} />
            </div>
            <TransportTime label='Check-in time' value={checkInTime} onChange={setCheckInTime} />
            <div className='flex min-w-0 flex-col gap-1.5'>
              <label htmlFor='hotel-check-out' className={labelClass}>Check-out</label>
              <input id='hotel-check-out' type='date' required min={firstDay} max={lastDay} value={checkOutDate} onChange={e => setCheckOutDate(e.target.value)} className={fieldClass} />
            </div>
            <TransportTime label='Check-out time' value={checkOutTime} onChange={setCheckOutTime} />
          </div>

          <div className='flex flex-col gap-1.5'>
            <label htmlFor='hotel-reference' className={labelClass}>Booking code (optional)</label>
            <input id='hotel-reference' maxLength={100} value={reference} onChange={e => setReference(e.target.value)} placeholder='ABC123' className={fieldClass} />
          </div>

          <fieldset className='min-w-0 space-y-3'>
            <legend className='text-xs font-bold uppercase tracking-wide text-gray-500'>Expense (optional)</legend>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
              <div className='flex min-w-0 flex-col gap-1.5'>
                <label htmlFor='hotel-amount' className={labelClass}>Total amount</label>
                <input id='hotel-amount' type='text' inputMode='decimal' value={amount} onChange={e => setAmount(e.target.value)} placeholder='e.g. 450.00' className={fieldClass} />
              </div>
              <div className='flex min-w-0 flex-col gap-1.5'>
                <label htmlFor='hotel-currency' className={labelClass}>Currency</label>
                <Combobox items={currencies} value={selectedCurrency} disabled={loading}
                  isItemEqualToValue={(option, selected) => option.value === selected.value}
                  onValueChange={option => setCurrency(option?.value ?? '')}>
                  <ComboboxTrigger id='hotel-currency' type='button'
                    className='flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left text-sm text-gray-700 hover:border-purple-400 focus-visible:ring-2 focus-visible:ring-purple-400 disabled:cursor-not-allowed'>
                    <span className='min-w-0 truncate'><ComboboxValue placeholder='Select currency' /></span>
                  </ComboboxTrigger>
                  <ComboboxContent initialFocus={currencySearchRef}>
                    <ComboboxInput ref={currencySearchRef} aria-label='Search currencies' placeholder='Search currencies...' showTrigger={false} />
                    <ComboboxEmpty>No currencies found.</ComboboxEmpty>
                    <ComboboxList>
                      {(option: { value: string; label: string }) => (
                        <ComboboxItem key={option.value} value={option} className='cursor-pointer data-highlighted:bg-purple-50 data-highlighted:text-purple-700'>{option.label}</ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                {(amount !== '' || currency !== '') && <button type='button'
                  onClick={() => { setAmount(''); setCurrency(''); setError(null); }}
                  className='cursor-pointer text-sm text-purple-600 hover:underline'>Clear expense</button>}
              </div>
            </div>
          </fieldset>
        </form>

        <footer className='flex shrink-0 flex-wrap justify-between gap-2 border-t border-gray-100 px-4 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]'>
          <button className='flex items-center gap-1 px-5 py-3 text-gray-500 font-semibold rounded-full border cursor-pointer disabled:cursor-not-allowed disabled:opacity-50'
            disabled={loading} onClick={onClose}>Cancel</button>
          <button type='submit' form='hotel-form' disabled={loading} aria-busy={loading}
            className='flex items-center gap-1 px-5 py-3 bg-purple-600 enabled:hover:bg-purple-700 text-white font-semibold rounded-full transition-colors cursor-pointer disabled:bg-gray-400 disabled:cursor-wait'>
            {loading ? 'Saving...' : `${isEditing ? 'Update' : 'Add'} stay`}
          </button>
        </footer>
      </div>
    </div>
  );
}
