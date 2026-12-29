'use client';

import { SquarePen, Trash2 } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { formatBudgetAmount } from '@/lib/budget';
import { hotelNights, type Hotel } from '@/lib/hotel';

interface HotelPanelProps {
  city: string;
  hotels: Hotel[];
  loading: boolean;
  error: string | null;
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (hotel: Hotel) => void;
  onDelete: (hotel: Hotel) => void;
}

export default function HotelPanel({ city, hotels, loading, error, canEdit, onAdd, onEdit, onDelete }: HotelPanelProps) {
  return (
    <section aria-label="Where you're staying" className='min-w-0 bg-white rounded-2xl shadow-sm overflow-hidden'>
      <div className='flex flex-wrap justify-between items-center gap-3 px-4 sm:px-5 py-4 border-b border-gray-100'>
        <h3 className='min-w-0 font-semibold text-gray-800'>🛏 Where you&apos;re staying</h3>
        {canEdit && (
          <button type='button' aria-label='Add stay' onClick={onAdd}
            className='flex cursor-pointer items-center gap-1 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold rounded-full transition-colors'>
            + Add
          </button>
        )}
      </div>

      {error && <p role='alert' className='px-4 sm:px-5 py-4 text-sm text-red-500'>{error}</p>}
      {loading && <p className='px-4 sm:px-5 py-4 text-sm text-gray-400'>Loading stays...</p>}
      {!loading && !error && hotels.length === 0 && (
        <p className='px-4 sm:px-5 py-4 text-sm text-gray-400'>No stays in {city} yet</p>
      )}

      <div className='divide-y divide-gray-200'>
        {hotels.map(hotel => {
          const nights = hotelNights(hotel);
          const rows = [
            ['📅 Check-in', `${formatDate(hotel.checkInDate)} · ${hotel.checkInTime.slice(0, 5)}`],
            ['📅 Check-out', `${formatDate(hotel.checkOutDate)} · ${hotel.checkOutTime.slice(0, 5)}`],
            ['🌙 Nights', String(nights)],
            ...(hotel.reference ? [['🔖 Booking code', hotel.reference]] : []),
          ];
          return (
            <article key={hotel.id} aria-label={hotel.name} className='flex flex-col gap-3 px-4 sm:px-5 py-4'>
              <div className='flex justify-between gap-3'>
                <div className='min-w-0 break-words'>
                  <p className='text-sm font-semibold text-gray-800'>{hotel.name}</p>
                  <p className='text-xs text-gray-400'>{hotel.address}</p>
                </div>
                {hotel.amount != null && hotel.currency && (
                  <div className='shrink-0 text-right tabular-nums'>
                    <p className='text-sm font-semibold text-gray-800'>{hotel.currency} {formatBudgetAmount(hotel.amount)}</p>
                    {nights > 0 && (
                      <p className='text-xs text-gray-400'>{hotel.currency} {formatBudgetAmount((Number(hotel.amount) / nights).toFixed(2))} / night</p>
                    )}
                  </div>
                )}
              </div>

              <dl className='divide-y divide-gray-100'>
                {rows.map(([label, value]) => (
                  <div key={label} className='flex flex-wrap justify-between items-center gap-2 py-2 text-sm'>
                    <dt className='text-gray-400'>{label}</dt>
                    <dd className='min-w-0 break-words font-medium text-gray-700'>{value}</dd>
                  </div>
                ))}
              </dl>

              {canEdit && (
                <div className='flex justify-end'>
                  <button type='button' aria-label={`Edit ${hotel.name}`} onClick={() => onEdit(hotel)}
                    className='min-h-11 min-w-11 flex cursor-pointer items-center justify-center text-gray-400 hover:text-gray-600 transition-colors'>
                    <SquarePen size={16} />
                  </button>
                  <button type='button' aria-label={`Delete ${hotel.name}`} onClick={() => onDelete(hotel)}
                    className='min-h-11 min-w-11 flex cursor-pointer items-center justify-center text-red-400 hover:text-red-600 transition-colors'>
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
