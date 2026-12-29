import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DestinationTabs from '@/components/trip/DestinationTabs';
import HotelForm from '@/components/trip/HotelForm';
import { searchPlaces } from '@/lib/photon';
import type { Hotel } from '@/lib/hotel';
import { json, mockFetch, requestBody, signIn } from '../helpers';

vi.mock('@/lib/photon', () => ({ searchPlaces: vi.fn(), prefetchCity: vi.fn() }));

const lisbon = { id: 'd1', city: 'Lisbon', country: 'Portugal', startDate: '2026-07-10', endDate: '2026-07-14' };
const porto = { id: 'd2', city: 'Porto', country: 'Portugal', startDate: '2026-07-14', endDate: '2026-07-16' };
const hotel: Hotel = {
  id: 'h1', name: 'Hotel Lisboa', address: 'Rua Augusta 1, Lisbon, Portugal', latitude: 38.7103, longitude: -9.1372,
  tripDestinationId: 'd1', checkInDate: '2026-07-10', checkInTime: '15:00:00', checkOutDate: '2026-07-13', checkOutTime: '11:00:00',
  reference: 'ABC123', amount: '450.00', currency: 'EUR',
};
const place = {
  geometry: { type: 'Point' as const, coordinates: [-9.14, 38.72] as [number, number] },
  properties: { osm_type: 'N', osm_id: 1, name: 'Lis Baixa', street: 'Rua dos Correeiros', housenumber: '182', city: 'Lisbon', country: 'Portugal' },
};

beforeEach(() => {
  signIn();
  vi.mocked(searchPlaces).mockReset().mockResolvedValue([place]);
});

describe('HotelForm', () => {
  function open(saved?: Hotel) {
    const handlers = { onClose: vi.fn(), onSuccess: vi.fn() };
    render(<HotelForm tripId={7} destination={lisbon} hotel={saved} {...handlers} />);
    return handlers;
  }

  it('creates a stay from a searched place', async () => {
    const fetchMock = mockFetch(() => json({}, 201));
    const { onSuccess } = open();
    await userEvent.type(screen.getByLabelText('Hotel or address'), 'Lis Baixa');
    await userEvent.click(await screen.findByRole('button', { name: /Lis Baixa/ }, { timeout: 3000 }));
    expect(screen.getByLabelText('Name')).toHaveValue('Lis Baixa');
    await userEvent.click(screen.getByRole('button', { name: 'Add stay' }));

    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:4000/trips/7/hotels');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(requestBody(fetchMock)).toEqual({
      name: 'Lis Baixa', address: 'Rua dos Correeiros 182, Lisbon, Portugal', latitude: 38.72, longitude: -9.14,
      tripDestinationId: 'd1', checkInDate: '2026-07-10', checkInTime: '15:00', checkOutDate: '2026-07-14', checkOutTime: '11:00',
      reference: null, amount: null, currency: null,
    });
  }, 15000);

  it('sends only the changed fields when editing', async () => {
    const fetchMock = mockFetch(() => json({}));
    const { onSuccess } = open(hotel);
    await userEvent.clear(screen.getByLabelText('Booking code (optional)'));
    await userEvent.click(screen.getByRole('button', { name: 'Update stay' }));

    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:4000/trips/7/hotels/h1');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(requestBody(fetchMock)).toEqual({ reference: null });
  });

  it('sends both coordinates when the address changes', async () => {
    const samePlaceLatitude = { ...place, geometry: { ...place.geometry, coordinates: [-9.14, hotel.latitude] as [number, number] } };
    vi.mocked(searchPlaces).mockResolvedValue([samePlaceLatitude]);
    const fetchMock = mockFetch(() => json({}));
    open(hotel);
    await userEvent.type(screen.getByLabelText('Hotel or address'), ' x');
    await userEvent.click(screen.getByRole('button', { name: 'Update stay' }));
    expect(screen.getByRole('alert')).toHaveTextContent('select a place');
    await userEvent.click(await screen.findByRole('button', { name: /Lis Baixa/ }, { timeout: 3000 }));
    await userEvent.click(screen.getByRole('button', { name: 'Update stay' }));

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(requestBody(fetchMock)).toEqual({
      name: 'Lis Baixa', address: 'Rua dos Correeiros 182, Lisbon, Portugal', latitude: hotel.latitude, longitude: -9.14,
    });
  }, 15000);

  it('refuses a check-out before the check-in', async () => {
    const fetchMock = mockFetch(() => json({}));
    open({ ...hotel, checkOutDate: '2026-07-10' });
    await userEvent.click(screen.getByRole('button', { name: 'Update stay' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Check-out must be after check-in.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('stays of a destination', () => {
  function api(deleteStatus = 200) {
    let hotels = [hotel];
    return mockFetch((url, init) => {
      if (init.method === 'DELETE') {
        if (deleteStatus === 200) hotels = [];
        return json({}, deleteStatus);
      }
      return json(url.endsWith('/hotels?tripDestinationId=d1') ? hotels : []);
    });
  }
  const tabs = (activeTab = '', canEdit = true) => <DestinationTabs tripId={7} destinations={[lisbon, porto]} activeTab={activeTab} canEdit={canEdit} />;

  it('shows the stay and the map, and follows the selected destination', async () => {
    api();
    const { rerender } = render(tabs());
    const card = within(await screen.findByRole('article', { name: 'Hotel Lisboa' }));
    expect(card.getByText('EUR 450.00')).toBeInTheDocument();
    expect(card.getByText('EUR 150.00 / night')).toBeInTheDocument();
    expect(card.getByText('10 Jul 2026 · 15:00')).toBeInTheDocument();
    expect(card.getByText('ABC123')).toBeInTheDocument();
    expect(screen.getByTestId('map')).toBeInTheDocument();

    rerender(tabs('Porto'));
    expect(screen.queryByText('Hotel Lisboa')).not.toBeInTheDocument();
    expect(await screen.findByText('No stays in Porto yet')).toBeInTheDocument();
  });

  it('deletes a stay after confirmation', async () => {
    const fetchMock = api();
    render(tabs());
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Hotel Lisboa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('No stays in Lisbon yet')).toBeInTheDocument();
    expect(fetchMock.mock.calls.find(([, init]) => init?.method === 'DELETE')?.[0]).toBe('http://localhost:4000/trips/7/hotels/h1');
  });

  it('keeps the stay and warns when deletion fails', async () => {
    api(403);
    render(tabs());
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Hotel Lisboa' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to delete stay');
    expect(screen.getByText('Hotel Lisboa')).toBeInTheDocument();
  });

  it('lets viewers see stays without changing them', async () => {
    api();
    render(tabs('', false));
    await screen.findByText('Hotel Lisboa');
    expect(screen.queryByRole('button', { name: /Add stay|Edit Hotel|Delete Hotel/ })).not.toBeInTheDocument();
  });
});
