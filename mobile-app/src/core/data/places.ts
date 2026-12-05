import type { NicheTag, Place, PlaceCategory } from '../domain/types';

/*
 * Nearby places are FICTIONAL names on real categories, placed within 1 km of a board. Population is
 * a rounded estimate per locality. None of it is measured data and the UI labels it that way.
 */

export const PLACE_LABEL: Record<PlaceCategory, { one: string; many: string }> = {
  MALL: { one: 'mall', many: 'malls' },
  MARKET: { one: 'market', many: 'markets' },
  SCHOOL: { one: 'school', many: 'schools' },
  COLLEGE: { one: 'college', many: 'colleges' },
  HOSPITAL: { one: 'hospital', many: 'hospitals' },
  OFFICE: { one: 'office park', many: 'office parks' },
  TRANSIT: { one: 'transit stop', many: 'transit stops' },
  WORSHIP: { one: 'place of worship', many: 'places of worship' },
  PARK: { one: 'park', many: 'parks' },
};

const POOL: Record<PlaceCategory, string[]> = {
  MALL: ['{L} Central Mall', '{L} Plaza', '{L} Arcade'],
  MARKET: ['{L} Market', '{L} Bazaar', '{L} Main Market'],
  SCHOOL: ['{L} Public School', 'St. Thomas Matriculation School', 'Vidya Mandir School'],
  COLLEGE: ['{L} Arts and Science College', 'Coastal Institute of Technology', 'Women’s Christian Institute'],
  HOSPITAL: ['{L} General Hospital', 'Sri Sai Multispeciality Hospital', 'Lakeview Clinic'],
  OFFICE: ['{L} Tech Park', 'Palm Grove Business Park', 'Techno Square'],
  TRANSIT: ['{L} Metro Station', '{L} Bus Terminus', '{L} Railway Station'],
  WORSHIP: ['Sri Vinayagar Temple', '{L} Jumma Masjid', 'St. Mary’s Church'],
  PARK: ['{L} Park', 'Lakeside Park', 'Children’s Garden'],
};

const WANTS: Record<NicheTag, PlaceCategory[]> = {
  RETAIL: ['MALL', 'MARKET'],
  COLLEGES: ['COLLEGE', 'SCHOOL'],
  HOSPITALS: ['HOSPITAL', 'HOSPITAL'],
  IT_CORRIDOR: ['OFFICE', 'OFFICE'],
  HIGHWAY: ['TRANSIT'],
  RESIDENTIAL: ['SCHOOL', 'PARK', 'WORSHIP'],
};

export function placesFor(num: number, locality: string, tags: NicheTag[]): Place[] {
  const cats = tags.flatMap((t) => WANTS[t]);
  if (!cats.includes('TRANSIT')) cats.push('TRANSIT');
  const used: Partial<Record<PlaceCategory, number>> = {};
  return cats
    .map((category, i): Place => {
      const n = used[category] ?? 0;
      used[category] = n + 1;
      const pool = POOL[category];
      return {
        category,
        name: pool[(num + n) % pool.length].replace('{L}', locality),
        distanceM: Math.round((120 + ((num * 53 + i * 137) % 860)) / 10) * 10,
      };
    })
    .sort((a, b) => a.distanceM - b.distanceM);
}

export const POPULATION: Record<string, number> = {
  Adyar: 118000,
  'T. Nagar': 95000,
  'Anna Nagar': 230000,
  Thoraipakkam: 60000,
  Guindy: 70000,
  Velachery: 190000,
  Tambaram: 175000,
  Porur: 160000,
  Egmore: 60000,
  Mylapore: 105000,
  Perungudi: 85000,
  Sholinganallur: 150000,
  Kilpauk: 80000,
  'Ashok Nagar': 65000,
  Chromepet: 90000,
  Nungambakkam: 55000,
  'Besant Nagar': 45000,
  Taramani: 40000,
  Koyambedu: 70000,
  Kodambakkam: 110000,
  Saidapet: 80000,
  Pallavaram: 130000,
  Ambattur: 310000,
  Alwarpet: 45000,
  Kotturpuram: 30000,
  Royapettah: 75000,
  Triplicane: 85000,
  Teynampet: 60000,
  Purasawalkam: 90000,
  Perambur: 120000,
  Villivakkam: 95000,
  Thiruvanmiyur: 70000,
  Pallikaranai: 110000,
  Medavakkam: 130000,
  Madipakkam: 100000,
  Adambakkam: 65000,
  Alandur: 90000,
  Vadapalani: 75000,
  Virugambakkam: 85000,
  Valasaravakkam: 95000,
  Maduravoyal: 110000,
  Mogappair: 140000,
  Washermanpet: 100000,
  Tondiarpet: 130000,
  Thiruvottiyur: 150000,
  Madhavaram: 160000,
  Manapakkam: 55000,
  Ramapuram: 70000,
  Perumbakkam: 80000,
  Navalur: 60000,
  Siruseri: 30000,
  Karapakkam: 55000,
  Pammal: 90000,
  Vandalur: 85000,
  Avadi: 340000,
  Poonamallee: 120000,
  Redhills: 100000,
  Thirumangalam: 75000,
  Kelambakkam: 45000,
};

export const ESTIMATE_SOURCE = 'Illustrative estimate';
export const ESTIMATE_AS_OF = '2026-09-30';
