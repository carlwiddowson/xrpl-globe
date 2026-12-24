export interface Hub {
  city: string;
  code: string;
  lat: number;
  lon: number;
  /** Relative likelihood of being picked for an unknown address. */
  weight: number;
}

/** 30 global financial hubs used for deterministic placement of unknown addresses. */
export const HUBS: Hub[] = [
  { city: 'New York', code: 'NYC', lat: 40.71, lon: -74.01, weight: 10 },
  { city: 'London', code: 'LON', lat: 51.51, lon: -0.13, weight: 9 },
  { city: 'Singapore', code: 'SIN', lat: 1.29, lon: 103.85, weight: 8 },
  { city: 'Hong Kong', code: 'HKG', lat: 22.32, lon: 114.17, weight: 7 },
  { city: 'Tokyo', code: 'TYO', lat: 35.68, lon: 139.69, weight: 7 },
  { city: 'San Francisco', code: 'SFO', lat: 37.77, lon: -122.42, weight: 6 },
  { city: 'Seoul', code: 'SEL', lat: 37.57, lon: 126.98, weight: 6 },
  { city: 'Dubai', code: 'DXB', lat: 25.2, lon: 55.27, weight: 5 },
  { city: 'Frankfurt', code: 'FRA', lat: 50.11, lon: 8.68, weight: 5 },
  { city: 'Zurich', code: 'ZRH', lat: 47.37, lon: 8.54, weight: 4 },
  { city: 'Shanghai', code: 'SHA', lat: 31.23, lon: 121.47, weight: 4 },
  { city: 'Sydney', code: 'SYD', lat: -33.87, lon: 151.21, weight: 4 },
  { city: 'Toronto', code: 'YYZ', lat: 43.65, lon: -79.38, weight: 4 },
  { city: 'Paris', code: 'PAR', lat: 48.86, lon: 2.35, weight: 3 },
  { city: 'Amsterdam', code: 'AMS', lat: 52.37, lon: 4.9, weight: 3 },
  { city: 'Chicago', code: 'CHI', lat: 41.88, lon: -87.63, weight: 3 },
  { city: 'Miami', code: 'MIA', lat: 25.76, lon: -80.19, weight: 3 },
  { city: 'São Paulo', code: 'SAO', lat: -23.55, lon: -46.63, weight: 3 },
  { city: 'Mumbai', code: 'BOM', lat: 19.08, lon: 72.88, weight: 3 },
  { city: 'Los Angeles', code: 'LAX', lat: 34.05, lon: -118.24, weight: 3 },
  { city: 'Zug', code: 'ZUG', lat: 47.17, lon: 8.52, weight: 2 },
  { city: 'Tel Aviv', code: 'TLV', lat: 32.09, lon: 34.78, weight: 2 },
  { city: 'Istanbul', code: 'IST', lat: 41.01, lon: 28.98, weight: 2 },
  { city: 'Johannesburg', code: 'JNB', lat: -26.2, lon: 28.05, weight: 2 },
  { city: 'Lagos', code: 'LOS', lat: 6.52, lon: 3.38, weight: 2 },
  { city: 'Mexico City', code: 'MEX', lat: 19.43, lon: -99.13, weight: 2 },
  { city: 'Buenos Aires', code: 'BUE', lat: -34.6, lon: -58.38, weight: 2 },
  { city: 'Bangkok', code: 'BKK', lat: 13.76, lon: 100.5, weight: 2 },
  { city: 'Jakarta', code: 'JKT', lat: -6.21, lon: 106.85, weight: 2 },
  { city: 'Taipei', code: 'TPE', lat: 25.03, lon: 121.57, weight: 2 },
];
