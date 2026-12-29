export interface Hotel {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  tripDestinationId: string;
  checkInDate: string;
  checkInTime: string;
  checkOutDate: string;
  checkOutTime: string;
  reference: string | null;
  amount: string | null;
  currency: string | null;
}

export function hotelNights(hotel: Pick<Hotel, 'checkInDate' | 'checkOutDate'>) {
  return Math.round((Date.parse(hotel.checkOutDate.slice(0, 10)) - Date.parse(hotel.checkInDate.slice(0, 10))) / 86_400_000);
}
