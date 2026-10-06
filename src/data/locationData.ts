export interface CountryLocation {
  country: string;
  code: string;
  cities: string[];
}

export const SUPPLIER_LOCATIONS: CountryLocation[] = [
  {
    country: 'Bangladesh',
    code: 'BD',
    cities: [
      'Dhaka',
      'Chattogram',
      'Sylhet',
      'Rajshahi',
      'Khulna',
      'Barishal',
      'Rangpur',
      'Mymensingh',
      'Cumilla',
      'Gazipur',
      'Narayanganj',
      'Pabna',
      'Bogura',
      'Cox\'s Bazar',
    ],
  },
  {
    country: 'China',
    code: 'CN',
    cities: [
      'Shenzhen',
      'Guangzhou',
      'Yiwu',
      'Shanghai',
      'Hangzhou',
      'Beijing',
      'Dongguan',
      'Ningbo',
      'Foshan',
    ],
  },
  {
    country: 'India',
    code: 'IN',
    cities: [
      'Mumbai',
      'Delhi',
      'Bengaluru',
      'Kolkata',
      'Chennai',
      'Jaipur',
      'Surat',
      'Hyderabad',
      'Ahmedabad',
    ],
  },
  {
    country: 'Switzerland',
    code: 'CH',
    cities: [
      'Zurich',
      'Geneva',
      'Basel',
      'Bern',
      'Lausanne',
      'Lucerne',
    ],
  },
  {
    country: 'United States',
    code: 'US',
    cities: [
      'New York',
      'Los Angeles',
      'Chicago',
      'Austin',
      'Seattle',
      'San Francisco',
      'Miami',
      'Dallas',
    ],
  },
  {
    country: 'Germany',
    code: 'DE',
    cities: [
      'Berlin',
      'Munich',
      'Frankfurt',
      'Hamburg',
      'Cologne',
      'Stuttgart',
    ],
  },
  {
    country: 'Japan',
    code: 'JP',
    cities: [
      'Tokyo',
      'Osaka',
      'Kyoto',
      'Yokohama',
      'Nagoya',
      'Fukuoka',
    ],
  },
  {
    country: 'South Korea',
    code: 'KR',
    cities: [
      'Seoul',
      'Busan',
      'Incheon',
      'Daegu',
    ],
  },
  {
    country: 'Italy',
    code: 'IT',
    cities: [
      'Milan',
      'Rome',
      'Florence',
      'Venice',
      'Naples',
    ],
  },
  {
    country: 'United Kingdom',
    code: 'UK',
    cities: [
      'London',
      'Manchester',
      'Birmingham',
      'Leeds',
    ],
  },
];

export const getCitiesForCountry = (country: string): string[] => {
  if (!country) return [];
  const match = SUPPLIER_LOCATIONS.find(
    (item) => item.country.toLowerCase() === country.toLowerCase()
  );
  return match ? match.cities : [];
};
