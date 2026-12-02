import { CartItem } from '../types/marketplace';
import {
  calculateImportLineMetrics,
  isImporterProductRecord,
  roundMoney,
  roundWeight,
  roundCbm,
  ImportShippingQuote,
  OrderItemImportSnapshot,
  PackagingType,
  ShippingMethod,
  CalculationMethod,
} from '../utils/importShipping';
import { getCartItemMatchKey } from '../utils/productAttributes';

export interface DistrictDeliveryRate {
  id: string;
  name: string;
  bn_name: string;
  division: string;
  base_charge: number; // In BDT (e.g., Dhaka = 60, Rajshahi = 120, Chattogram = 130)
  is_inside_dhaka?: boolean;
}

export interface DeliverySettingsConfig {
  global_extra_per_kg: number; // e.g. 30 BDT / KG for weight exceeding 1.0 KG
  district_base_rates: DistrictDeliveryRate[];
  updated_at: string;
}

// Bangladesh 64 Districts List with Divisions & Initial Base Charges
export const INITIAL_DISTRICTS: DistrictDeliveryRate[] = [
  // Dhaka Division (13)
  { id: 'dhaka', name: 'Dhaka', bn_name: 'ঢাকা', division: 'Dhaka', base_charge: 60, is_inside_dhaka: true },
  { id: 'faridpur', name: 'Faridpur', bn_name: 'ফরিদপুর', division: 'Dhaka', base_charge: 110 },
  { id: 'gazipur', name: 'Gazipur', bn_name: 'গাজীপুর', division: 'Dhaka', base_charge: 90 },
  { id: 'gopalganj', name: 'Gopalganj', bn_name: 'গোপালগঞ্জ', division: 'Dhaka', base_charge: 115 },
  { id: 'kishoreganj', name: 'Kishoreganj', bn_name: 'কিশোরগঞ্জ', division: 'Dhaka', base_charge: 110 },
  { id: 'madaripur', name: 'Madaripur', bn_name: 'মাদারীপুর', division: 'Dhaka', base_charge: 115 },
  { id: 'manikganj', name: 'Manikganj', bn_name: 'মানিকগঞ্জ', division: 'Dhaka', base_charge: 100 },
  { id: 'munshiganj', name: 'Munshiganj', bn_name: 'মুন্সীগঞ্জ', division: 'Dhaka', base_charge: 95 },
  { id: 'narayanganj', name: 'Narayanganj', bn_name: 'নারায়ণগঞ্জ', division: 'Dhaka', base_charge: 80 },
  { id: 'narsingdi', name: 'Narsingdi', bn_name: 'নরসিংদী', division: 'Dhaka', base_charge: 95 },
  { id: 'rajbari', name: 'Rajbari', bn_name: 'রাজবাড়ী', division: 'Dhaka', base_charge: 115 },
  { id: 'shariatpur', name: 'Shariatpur', bn_name: 'শরীয়তপুর', division: 'Dhaka', base_charge: 115 },
  { id: 'tangail', name: 'Tangail', bn_name: 'টাঙ্গাইল', division: 'Dhaka', base_charge: 110 },

  // Chattogram Division (11)
  { id: 'bandarban', name: 'Bandarban', bn_name: 'বান্দরবান', division: 'Chattogram', base_charge: 150 },
  { id: 'brahmanbaria', name: 'Brahmanbaria', bn_name: 'ব্রাহ্মণবাড়িয়া', division: 'Chattogram', base_charge: 120 },
  { id: 'chandpur', name: 'Chandpur', bn_name: 'চাঁদপুর', division: 'Chattogram', base_charge: 120 },
  { id: 'chattogram', name: 'Chattogram', bn_name: 'চট্টগ্রাম', division: 'Chattogram', base_charge: 130 },
  { id: 'comilla', name: 'Comilla', bn_name: 'কুমিল্লা', division: 'Chattogram', base_charge: 120 },
  { id: 'coxs_bazar', name: "Cox's Bazar", bn_name: 'কক্সবাজার', division: 'Chattogram', base_charge: 140 },
  { id: 'feni', name: 'Feni', bn_name: 'ফেনী', division: 'Chattogram', base_charge: 120 },
  { id: 'khagrachhari', name: 'Khagrachhari', bn_name: 'খাগড়াছড়ি', division: 'Chattogram', base_charge: 145 },
  { id: 'lakshmipur', name: 'Lakshmipur', bn_name: 'লক্ষ্মীপুর', division: 'Chattogram', base_charge: 125 },
  { id: 'noakhali', name: 'Noakhali', bn_name: 'নোয়াখালী', division: 'Chattogram', base_charge: 125 },
  { id: 'rangamati', name: 'Rangamati', bn_name: 'রাঙ্গামাটি', division: 'Chattogram', base_charge: 145 },

  // Rajshahi Division (8)
  { id: 'bogura', name: 'Bogura', bn_name: 'বগুড়া', division: 'Rajshahi', base_charge: 120 },
  { id: 'joypurhat', name: 'Joypurhat', bn_name: 'জয়পুরহাট', division: 'Rajshahi', base_charge: 125 },
  { id: 'naogaon', name: 'Naogaon', bn_name: 'নওগাঁ', division: 'Rajshahi', base_charge: 125 },
  { id: 'natore', name: 'Natore', bn_name: 'নাটোর', division: 'Rajshahi', base_charge: 120 },
  { id: 'chapainawabganj', name: 'Chapainawabganj', bn_name: 'চাঁপাইনবাবগঞ্জ', division: 'Rajshahi', base_charge: 130 },
  { id: 'pabna', name: 'Pabna', bn_name: 'পাবনা', division: 'Rajshahi', base_charge: 120 },
  { id: 'rajshahi', name: 'Rajshahi', bn_name: 'রাজশাহী', division: 'Rajshahi', base_charge: 120 },
  { id: 'sirajganj', name: 'Sirajganj', bn_name: 'সিরাজগঞ্জ', division: 'Rajshahi', base_charge: 115 },

  // Khulna Division (10)
  { id: 'bagerhat', name: 'Bagerhat', bn_name: 'বাগেরহাট', division: 'Khulna', base_charge: 130 },
  { id: 'chuadanga', name: 'Chuadanga', bn_name: 'চুয়াডাঙ্গা', division: 'Khulna', base_charge: 130 },
  { id: 'jessore', name: 'Jessore', bn_name: 'যশোর', division: 'Khulna', base_charge: 125 },
  { id: 'jhenaidah', name: 'Jhenaidah', bn_name: 'ঝিনাইদহ', division: 'Khulna', base_charge: 125 },
  { id: 'khulna', name: 'Khulna', bn_name: 'খুলনা', division: 'Khulna', base_charge: 125 },
  { id: 'kushtia', name: 'Kushtia', bn_name: 'কুষ্টিয়া', division: 'Khulna', base_charge: 125 },
  { id: 'magura', name: 'Magura', bn_name: 'মাগুরা', division: 'Khulna', base_charge: 125 },
  { id: 'meherpur', name: 'Meherpur', bn_name: 'মেহেরপুর', division: 'Khulna', base_charge: 130 },
  { id: 'narail', name: 'Narail', bn_name: 'নড়াইল', division: 'Khulna', base_charge: 125 },
  { id: 'satkhira', name: 'Satkhira', bn_name: 'সাতক্ষীরা', division: 'Khulna', base_charge: 130 },

  // Barishal Division (6)
  { id: 'barguna', name: 'Barguna', bn_name: 'বরগুনা', division: 'Barishal', base_charge: 135 },
  { id: 'barishal', name: 'Barishal', bn_name: 'বরিশাল', division: 'Barishal', base_charge: 130 },
  { id: 'bhola', name: 'Bhola', bn_name: 'ভোলা', division: 'Barishal', base_charge: 140 },
  { id: 'jhalokati', name: 'Jhalokati', bn_name: 'ঝালকাঠি', division: 'Barishal', base_charge: 135 },
  { id: 'patuakhali', name: 'Patuakhali', bn_name: 'পটুয়াখালী', division: 'Barishal', base_charge: 135 },
  { id: 'pirojpur', name: 'Pirojpur', bn_name: 'পিরোজপুর', division: 'Barishal', base_charge: 135 },

  // Sylhet Division (4)
  { id: 'habiganj', name: 'Habiganj', bn_name: 'হবিগঞ্জ', division: 'Sylhet', base_charge: 125 },
  { id: 'moulvibazar', name: 'Moulvibazar', bn_name: 'মৌলভীবাজার', division: 'Sylhet', base_charge: 125 },
  { id: 'sunamganj', name: 'Sunamganj', bn_name: 'সুনামগঞ্জ', division: 'Sylhet', base_charge: 130 },
  { id: 'sylhet', name: 'Sylhet', bn_name: 'সিলেট', division: 'Sylhet', base_charge: 125 },

  // Rangpur Division (8)
  { id: 'dinajpur', name: 'Dinajpur', bn_name: 'দিনাজপুর', division: 'Rangpur', base_charge: 135 },
  { id: 'gaibandha', name: 'Gaibandha', bn_name: 'গাইবান্ধা', division: 'Rangpur', base_charge: 130 },
  { id: 'kurigram', name: 'Kurigram', bn_name: 'কুড়িগ্রাম', division: 'Rangpur', base_charge: 135 },
  { id: 'lalmonirhat', name: 'Lalmonirhat', bn_name: 'লালমনিরহাট', division: 'Rangpur', base_charge: 135 },
  { id: 'nilphamari', name: 'Nilphamari', bn_name: 'নীলফামারী', division: 'Rangpur', base_charge: 135 },
  { id: 'panchagarh', name: 'Panchagarh', bn_name: 'পঞ্চগড়', division: 'Rangpur', base_charge: 140 },
  { id: 'rangpur', name: 'Rangpur', bn_name: 'রংপুর', division: 'Rangpur', base_charge: 130 },
  { id: 'thakurgaon', name: 'Thakurgaon', bn_name: 'ঠাকুরগাঁও', division: 'Rangpur', base_charge: 140 },

  // Mymensingh Division (4)
  { id: 'jamalpur', name: 'Jamalpur', bn_name: 'জামালপুর', division: 'Mymensingh', base_charge: 120 },
  { id: 'mymensingh', name: 'Mymensingh', bn_name: 'ময়মনসিংহ', division: 'Mymensingh', base_charge: 110 },
  { id: 'netrokona', name: 'Netrokona', bn_name: 'নেত্রকোণা', division: 'Mymensingh', base_charge: 120 },
  { id: 'sherpur', name: 'Sherpur', bn_name: 'শেরপুর', division: 'Mymensingh', base_charge: 120 },
];

// Bangladesh 64 Districts Thana / Upazila Mapping
export const DISTRICT_THANAS_MAP: Record<string, string[]> = {
  dhaka: [
    'Uttara', 'Gulshan', 'Dhanmondi', 'Mirpur', 'Mohammadpur', 'Badda', 'Banani', 'Savar',
    'Keraniganj', 'Dhamrai', 'Dohar', 'Nawabganj', 'Khilgaon', 'Rampura', 'Tejgaon', 'Paltan',
    'Ramna', 'Shahbagh', 'New Market', 'Lalbagh', 'Chowkbazar', 'Jatrabari', 'Sutrapur', 'Wari',
    'Vatara', 'Khilkhet', 'Kafrul', 'Pallabi', 'Turag', 'Kadamtali', 'Shyampur', 'Hazaribagh'
  ],
  gazipur: ['Gazipur Sadar', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur', 'Tongi East', 'Tongi West'],
  narayanganj: ['Narayanganj Sadar', 'Bandar', 'Araihazar', 'Rupganj', 'Sonargaon', 'Siddhirganj'],
  narshingdi: ['Narsingdi Sadar', 'Belabo', 'Monohardi', 'Palash', 'Raipura', 'Shibpur'],
  narsingdi: ['Narsingdi Sadar', 'Belabo', 'Monohardi', 'Palash', 'Raipura', 'Shibpur'],
  tangail: ['Tangail Sadar', 'Basail', 'Bhuapur', 'Delduar', 'Dhanbari', 'Ghapargonj', 'Gopalpur', 'Kalihati', 'Madhupur', 'Mirzapur', 'Nagarpur', 'Sakhipur'],
  faridpur: ['Faridpur Sadar', 'Alfadanga', 'Bhanga', 'Boalmari', 'Charbhadrasan', 'Madhukhali', 'Nagarkanda', 'Sadarpur', 'Saltha'],
  gopalganj: ['Gopalganj Sadar', 'Kashiani', 'Kotalipara', 'Muksudpur', 'Tungipara'],
  kishoreganj: ['Kishoreganj Sadar', 'Itna', 'Katiadi', 'Bhairab', 'Khitapara', 'Kuliarchar', 'Mithamain', 'Nikli', 'Pakundia', 'Tarail'],
  madaripur: ['Madaripur Sadar', 'Kalkini', 'Rajoir', 'Shibchar'],
  manikganj: ['Manikganj Sadar', 'Singair', 'Saturia', 'Harirampur', 'Ghior', 'Daulatpur', 'Shibalaya'],
  munshiganj: ['Munshiganj Sadar', 'Gazaria', 'Tongibari', 'Sreenagar', 'Lohajang', 'Sirajdikhan'],
  rajbari: ['Rajbari Sadar', 'Baliakandi', 'Goalandaghat', 'Pangsha', 'Kalukhali'],
  shariatpur: ['Shariatpur Sadar', 'Bhedarganj', 'Damudya', 'Gosairhat', 'Naria', 'Zajira'],
  
  // Chattogram Division
  chattogram: [
    'Chittagong Sadar', 'Agrabad', 'Bayezid', 'Chandgaon', 'Double Mooring', 'Halishahar', 'Khulshi',
    'Kotwali', 'Pahartali', 'Panchlaish', 'Patenga', 'Anwara', 'Banshkhali', 'Boalkhali', 'Chandanaish',
    'Fatikchhari', 'Hathazari', 'Karnaphuli', 'Lohagara', 'Mirsarai', 'Patiya', 'Rangunia', 'Raozan', 'Sandwip', 'Satkania', 'Sitakunda'
  ],
  comilla: ['Comilla Sadar', 'Comilla Sadar South', 'Barura', 'Brahmanpara', 'Burichang', 'Chandina', 'Chauddagram', 'Daudkandi', 'Debidwar', 'Homna', 'Laksam', 'Monohargonj', 'Mehna', 'Muradnagar', 'Nangalkot', 'Titas'],
  coxs_bazar: ["Cox's Bazar Sadar", 'Chakaria', 'Kutubdia', 'Maheshkhali', 'Ramu', 'Teknaf', 'Ukhia', 'Pekua'],
  brahmanbaria: ['Brahmanbaria Sadar', 'Ashuganj', 'Banchharampur', 'Kasba', 'Nabinagar', 'Nasirnagar', 'Sarail', 'Akhaura'],
  chandpur: ['Chandpur Sadar', 'Faridganj', 'Haimchar', 'Hajiganj', 'Kachua', 'Matlab North', 'Matlab South', 'Shahrasti'],
  feni: ['Feni Sadar', 'Chhagalnaiya', 'Daganbhuiyan', 'Parshuram', 'Fulgazi', 'Sonavazi'],
  lakshmipur: ['Lakshmipur Sadar', 'Raipur', 'Ramganj', 'Ramgati', 'Kamalnagar'],
  noakhali: ['Noakhali Sadar', 'Begumganj', 'Chatkhil', 'Companiganj', 'Hatiya', 'Senbagh', 'Subarnachar', 'Kabirhat', 'Sonaimuri'],
  bandarban: ['Bandarban Sadar', 'Thanchi', 'Ruma', 'Rowangchhari', 'Lama', 'Alikadam', 'Naikhongchhari'],
  khagrachhari: ['Khagrachhari Sadar', 'Dighinala', 'Panchhari', 'Laxmichhari', 'Mahalchhari', 'Manikchhari', 'Matiranga', 'Ramgarh'],
  rangamati: ['Rangamati Sadar', 'Belaichhari', 'Barki', 'Juraichhari', 'Kaptai', 'Kawkhali', 'Langadu', 'Naniarchar', 'Rajasthali'],

  // Rajshahi Division
  rajshahi: ['Rajshahi Sadar', 'Boalia', 'Rajputra', 'Matihar', 'Shah Mokdum', 'Paba', 'Bagha', 'Bagmara', 'Charghat', 'Durgapur', 'Godagari', 'Mohanpur', 'Puthia', 'Tanore'],
  bogura: ['Bogura Sadar', 'Adamdighi', 'Bhabaniganj', 'Dhunat', 'Dhupchanchia', 'Gabtali', 'Kahaloo', 'Nandigram', 'Sariakandi', 'Sherpur', 'Shibganj', 'Sonatola'],
  pabna: ['Pabna Sadar', 'Atgharia', 'Bera', 'Bhangura', 'Chatmohar', 'Faridpur', 'Ishwardi', 'Santhia', 'Sujanagar'],
  sirajganj: ['Sirajganj Sadar', 'Belkuchi', 'Chauhali', 'Kamarkhanda', 'Kazipur', 'Raiganj', 'Shahjadpur', 'Tarash', 'Ullahpara'],
  naogaon: ['Naogaon Sadar', 'Atrai', 'Badalgachhi', 'Dhamoirhat', 'Manda', 'Niamatpur', 'Patnitala', 'Porsha', 'Raninagar', 'Sapahar', 'Mahadevpur'],
  natore: ['Natore Sadar', 'Baraigram', 'Gurudaspur', 'Lalpur', 'Singra', 'Naldanga'],
  joypurhat: ['Joypurhat Sadar', 'Akkelpur', 'Kalai', 'Khetlal', 'Panchbibi'],
  chapainawabganj: ['Chapainawabganj Sadar', 'Bholahat', 'Gomastapur', 'Nachole', 'Shibganj'],

  // Khulna Division
  khulna: ['Khulna Sadar', 'Sonadanga', 'Khalishpur', 'Daulatpur', 'Khan Jahan Ali', 'Batiaghata', 'Dacope', 'Dumuria', 'Dighalia', 'Koyra', 'Paikgachha', 'Phultala', 'Rupsha', 'Terokhada'],
  jessore: ['Jessore Sadar', 'Abhaynagar', 'Bagherpara', 'Chaugachha', 'Jhikargachha', 'Keshabpur', 'Manirampur', 'Sharsha'],
  kushtia: ['Kushtia Sadar', 'Kumarkhali', 'Daulatpur', 'Mirpur', 'Bheramara', 'Khoksa'],
  satkhira: ['Satkhira Sadar', 'Assasuni', 'Debhata', 'Kalaroa', 'Kaliganj', 'Shyamnagar', 'Tala'],
  bagerhat: ['Bagerhat Sadar', 'Chitalmari', 'Fakirhat', 'Kachua', 'Mollahat', 'Mongla', 'Morrelganj', 'Rampal', 'Sarankhola'],
  jhenaidah: ['Jhenaidah Sadar', 'Harakunda', 'Kaliganj', 'Kotchandpur', 'Maheshpur', 'Shailkupa'],
  chuadanga: ['Chuadanga Sadar', 'Alamdanga', 'Damurhuda', 'Jibannagar'],
  magura: ['Magura Sadar', 'Mohammadpur', 'Shalipura', 'Sreepur'],
  meherpur: ['Meherpur Sadar', 'Gangni', 'Mujibnagar'],
  narail: ['Narail Sadar', 'Kalia', 'Lohagara'],

  // Barishal Division
  barishal: ['Barishal Sadar', 'Agailjhara', 'Babuganj', 'Bakerganj', 'Banaripara', 'Gaurnadi', 'Hizla', 'Mehendiganj', 'Muladi', 'Wazirpur'],
  patuakhali: ['Patuakhali Sadar', 'Bawfal', 'Dashmina', 'Galachipa', 'Kalapara', 'Mirzaganj', 'Rangabali', 'Dumki'],
  bhola: ['Bhola Sadar', 'Burhanuddin', 'Char Fasson', 'Daulatkhan', 'Lalmohan', 'Manpura', 'Tazumuddin'],
  barguna: ['Barguna Sadar', 'Amtali', 'Bamna', 'Betagi', 'Patharghata', 'Taltali'],
  jhalokati: ['Jhalokati Sadar', 'Kathalia', 'Nalchhiti', 'Rajapur'],
  pirojpur: ['Pirojpur Sadar', 'Bhandaria', 'Kawkhali', 'Mathbaria', 'Nazirpur', 'Nesarabad', 'Zianagar'],

  // Sylhet Division
  sylhet: ['Sylhet Sadar', 'South Surma', 'Beanibazar', 'Bishwanath', 'Companiganj', 'Fenchuganj', 'Golapganj', 'Gowainghat', 'Jaintiapur', 'Kanaighat', 'Osmani Nagar', 'Balaganj', 'Zakiganj'],
  moulvibazar: ['Moulvibazar Sadar', 'Barlekha', 'Juri', 'Kamalganj', 'Kulaura', 'Rajnagar', 'Sreemangal'],
  habiganj: ['Habiganj Sadar', 'Ajmiriganj', 'Bahubal', 'Baniyachong', 'Chhatak', 'Chunarughat', 'Lakhai', 'Madhabpur', 'Nabiganj'],
  sunamganj: ['Sunamganj Sadar', 'Bishwamharpur', 'Chhatak', 'Derai', 'Dharampasha', 'Dowarabazar', 'Jagannathpur', 'Jamalganj', 'Sullah', 'Tahirpur'],

  // Rangpur Division
  rangpur: ['Rangpur Sadar', 'Badarganj', 'Gangachara', 'Kaunia', 'Mithapukur', 'Pirgachha', 'Pirganj', 'Taraganj'],
  dinajpur: ['Dinajpur Sadar', 'Birampur', 'Birganj', 'Biral', 'Bochaganj', 'Chirirbandar', 'Phulbari', 'Ghoraghat', 'Hakimpur', 'Kaharole', 'Khansama', 'Nawabganj', 'Parbatipur'],
  gaibandha: ['Gaibandha Sadar', 'Fulchhari', 'Gobindaganj', 'Palashbari', 'Sadullapur', 'Saghata', 'Sundarganj'],
  kurigram: ['Kurigram Sadar', 'Bhurungamari', 'Char Rajibpur', 'Chilmari', 'Phulbari', 'Nageswari', 'Rajarhat', 'Raomari', 'Ulipur'],
  lalmonirhat: ['Lalmonirhat Sadar', 'Aditmari', 'Hatibandha', 'Kaliganj', 'Patgram'],
  nilphamari: ['Nilphamari Sadar', 'Dimla', 'Domar', 'Jaldhaka', 'Kishoreganj', 'Saidpur'],
  panchagarh: ['Panchagarh Sadar', 'Atwari', 'Boda', 'Debiganj', 'Tetulia'],
  thakurgaon: ['Thakurgaon Sadar', 'Baliadangi', 'Haripur', 'Pirganj', 'Ranisankail'],

  // Mymensingh Division
  mymensingh: ['Mymensingh Sadar', 'Bhaluka', 'Dhobaura', 'Fulbaria', 'Gaffargaon', 'Gauripur', 'Haluaghat', 'Ishwarganj', 'Muktagachha', 'Nandail', 'Phulpur', 'Trishal'],
  jamalpur: ['Jamalpur Sadar', 'Baksiganj', 'Dewanganj', 'Isampur', 'Madarganj', 'Melandaha', 'Sarishabari'],
  netrokona: ['Netrokona Sadar', 'Atpara', 'Barhatta', 'Durgapur', 'Khaliajuri', 'Kalmakanda', 'Kendra', 'Madan', 'Mohanganj', 'Purbadhala'],
  sherpur: ['Sherpur Sadar', 'Jhenaigati', 'Nakla', 'Nalitabari', 'Sreebardi']
};

export function getThanasForDistrict(districtNameOrId: string): string[] {
  if (!districtNameOrId) return DISTRICT_THANAS_MAP['dhaka'];
  const cleanKey = districtNameOrId.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_');
  
  if (DISTRICT_THANAS_MAP[cleanKey]) {
    return DISTRICT_THANAS_MAP[cleanKey];
  }

  // Fallback match by key inclusion or district name
  const foundKey = Object.keys(DISTRICT_THANAS_MAP).find(
    (key) => key === cleanKey || key.includes(cleanKey) || cleanKey.includes(key)
  );

  return foundKey ? DISTRICT_THANAS_MAP[foundKey] : DISTRICT_THANAS_MAP['dhaka'];
}

const STORAGE_KEY = 'armarket_delivery_settings';

export const deliverySettingsService = {
  getSettings(): DeliverySettingsConfig {
    try {
      if (typeof localStorage !== 'undefined') {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Array.isArray(parsed.district_base_rates) && parsed.district_base_rates.length === 64) {
            return parsed;
          }
        }
      }
    } catch (e) {
      console.warn('Could not read delivery settings from storage, using defaults:', e);
    }

    const defaultConfig: DeliverySettingsConfig = {
      global_extra_per_kg: 30,
      district_base_rates: INITIAL_DISTRICTS,
      updated_at: new Date().toISOString(),
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultConfig));
      }
    } catch (_) {}
    return defaultConfig;
  },

  saveSettings(config: DeliverySettingsConfig): void {
    config.updated_at = new Date().toISOString();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      }
    } catch (e) {
      console.error('Failed to save delivery settings:', e);
    }
  },

  getDistrictRate(districtNameOrId: string, overrideSettings?: DeliverySettingsConfig): DistrictDeliveryRate {
    const settings = overrideSettings || this.getSettings();
    const query = (districtNameOrId || 'Dhaka').trim().toLowerCase();
    const rates = Array.isArray(settings.district_base_rates) && settings.district_base_rates.length > 0
      ? settings.district_base_rates
      : INITIAL_DISTRICTS;
    const found = rates.find(
      (d) => d.id.toLowerCase() === query || d.name.toLowerCase() === query || d.bn_name.toLowerCase() === query
    );
    return found || rates[0] || INITIAL_DISTRICTS[0]; // Fallback to Dhaka
  },

  // Smart Order Grouping & Delivery Calculation Engine (Authoritative shared logic)
  calculateCheckoutDelivery(
    items: CartItem[],
    selectedDistrict: string,
    overrideSettings?: DeliverySettingsConfig
  ) {
    const settings = overrideSettings || this.getSettings();
    const districtRate = this.getDistrictRate(selectedDistrict, settings);
    const baseRate = Number(districtRate?.base_charge ?? 60);
    const extraPerKgRate = Number(settings?.global_extra_per_kg ?? 30);

    // Group Cart Items by Seller (Case C: Different Sellers = Separate Shipments)
    const sellerGroupsMap = new Map<string, {
      sellerId: string;
      sellerName: string;
      items: {
        cartItemKey: string;
        productId: string;
        productTitle: string;
        segment: string;
        vendorType?: string;
        quantity: number;
        unitWeightKg: number;
        totalWeightKg: number;
        unitOrCartonCbm: number;
        totalCbm: number;
        packagingType: PackagingType;
        piecesPerCarton: number;
        totalPieces: number;
        isImporter: boolean;
        isSmartImport: boolean;
        selectedShippingMethod?: ShippingMethod | 'legacy';
        selectedCalculationMethod?: CalculationMethod | 'legacy';
        shippingRateSnapshot: number;
        shippingFixedCostSnapshot: number;
        availableQuotes: ImportShippingQuote[];
        importCostUnit: number;
        importCostTotal: number;
        importShippingCost: number;
        originCountry?: string;
        price: number;
        lineSubtotal: number;
        snapshot: OrderItemImportSnapshot;
      }[];
    }>();

    items.forEach((item) => {
      const p: any = item.product;
      const sellerId = p?.seller?.id || p?.seller_id || 'admin_store';
      const sellerName = p?.seller?.name || p?.seller_name || 'AR Market Official Store';
      const isImporter = isImporterProductRecord(p) || p?.segment === 'import';

      if (isImporter) {
        const metrics = calculateImportLineMetrics(p, item.quantity, item.selectedShippingMethod);
        const unitWeight = metrics.effectiveUnitOrCartonWeightKg;
        const totalWeight = metrics.totalWeightKg;
        const importCostTotal = metrics.importShippingCost;
        const importCostUnit =
          metrics.orderedQuantity > 0
            ? roundMoney(importCostTotal / metrics.orderedQuantity)
            : importCostTotal;

        if (!sellerGroupsMap.has(sellerId)) {
          sellerGroupsMap.set(sellerId, {
            sellerId,
            sellerName,
            items: [],
          });
        }

        sellerGroupsMap.get(sellerId)!.items.push({
          cartItemKey: getCartItemMatchKey(item),
          productId: p.id,
          productTitle: p.title,
          segment: p.segment || 'import',
          vendorType: p.vendor_type,
          quantity: metrics.orderedQuantity,
          unitWeightKg: unitWeight,
          totalWeightKg: totalWeight,
          unitOrCartonCbm: metrics.effectiveUnitOrCartonCbm,
          totalCbm: metrics.totalCbm,
          packagingType: metrics.packagingType,
          piecesPerCarton: metrics.piecesPerCarton,
          totalPieces: metrics.totalPieces,
          isImporter: true,
          isSmartImport: metrics.isSmartConfigured,
          selectedShippingMethod: metrics.selectedShippingMethod,
          selectedCalculationMethod: metrics.selectedCalculationMethod,
          shippingRateSnapshot: metrics.shippingRateSnapshot,
          shippingFixedCostSnapshot: metrics.shippingFixedCostSnapshot,
          availableQuotes: metrics.quotes,
          importCostUnit,
          importCostTotal,
          importShippingCost: importCostTotal,
          originCountry: metrics.originCountry,
          price: Number(p.price || 0),
          lineSubtotal: roundMoney(Number(p.price || 0) * metrics.orderedQuantity),
          snapshot: metrics.snapshot,
        });
        return;
      }

      // Existing Retailer & Wholesaler weight logic (100% preserved)
      const unitWeight = p.weight_kg ?? (p.segment === 'wholesale' ? 1.0 : 0.5);
      const totalWeight = roundWeight(unitWeight * item.quantity);
      const country = p.originCountry || p.origin_country || 'Bangladesh';

      if (!sellerGroupsMap.has(sellerId)) {
        sellerGroupsMap.set(sellerId, {
          sellerId,
          sellerName,
          items: [],
        });
      }

      sellerGroupsMap.get(sellerId)!.items.push({
        cartItemKey: getCartItemMatchKey(item),
        productId: p.id,
        productTitle: p.title,
        segment: p.segment,
        vendorType: p.vendor_type,
        quantity: item.quantity,
        unitWeightKg: unitWeight,
        totalWeightKg: totalWeight,
        unitOrCartonCbm: 0,
        totalCbm: 0,
        packagingType: 'per_piece',
        piecesPerCarton: 1,
        totalPieces: item.quantity,
        isImporter: false,
        isSmartImport: false,
        shippingRateSnapshot: 0,
        shippingFixedCostSnapshot: 0,
        availableQuotes: [],
        importCostUnit: 0,
        importCostTotal: 0,
        importShippingCost: 0,
        originCountry: country,
        price: Number(p.price || 0),
        lineSubtotal: roundMoney(Number(p.price || 0) * item.quantity),
        snapshot: {
          ordered_quantity: item.quantity,
          total_pieces: item.quantity,
          import_shipping_cost: 0,
        },
      });
    });

    // Process each Seller Shipment Group
    const shipmentGroups = Array.from(sellerGroupsMap.values()).map((group) => {
      const groupCombinedWeightKg = roundWeight(group.items.reduce((sum, i) => sum + i.totalWeightKg, 0));
      const groupTotalCbm = roundCbm(group.items.reduce((sum, i) => sum + i.totalCbm, 0));

      // Base Charge applied ONCE per seller group
      const groupBaseCharge = baseRate;

      // Weight Charge: First 1.0 KG included in Base Charge. Extra weight charge = ceil(max(0, Combined Weight - 1) * Extra Per KG)
      const extraWeightKg = Math.max(0, roundWeight(groupCombinedWeightKg - 1.0));
      const groupWeightCharge = Math.ceil(extraWeightKg * extraPerKgRate);

      // Total BD Delivery Charge = Base Charge + Weight Charge (Never double counted)
      const groupBdDeliveryCharge = groupBaseCharge + groupWeightCharge;

      // Import Shipping Cost total for items in this seller group
      const groupImportCost = roundMoney(group.items.reduce((sum, i) => sum + i.importCostTotal, 0));

      // Total Delivery + Import Shipping for this seller
      const groupTotalDeliveryCharge = roundMoney(groupBdDeliveryCharge + groupImportCost);

      // Origin countries list for display
      const originCountries = Array.from(new Set(group.items.map((i) => i.originCountry).filter(Boolean)));

      return {
        sellerId: group.sellerId,
        sellerName: group.sellerName,
        items: group.items,
        combinedWeightKg: Number(groupCombinedWeightKg.toFixed(2)),
        totalCbm: groupTotalCbm,
        extraWeightKg: Number(extraWeightKg.toFixed(2)),
        baseCharge: groupBaseCharge,
        weightCharge: groupWeightCharge,
        bdDeliveryCharge: groupBdDeliveryCharge,
        importCost: groupImportCost,
        totalDeliveryCharge: groupTotalDeliveryCharge,
        originCountries,
      };
    });

    // Aggregate totals across all seller shipment groups
    const totalBaseCharge = shipmentGroups.reduce((sum, g) => sum + g.baseCharge, 0);
    const totalWeightCharge = shipmentGroups.reduce((sum, g) => sum + g.weightCharge, 0);
    const totalBdDeliveryCharge = shipmentGroups.reduce((sum, g) => sum + g.bdDeliveryCharge, 0);
    const totalImportCost = roundMoney(shipmentGroups.reduce((sum, g) => sum + g.importCost, 0));
    const finalTotalDeliveryCharge = roundMoney(shipmentGroups.reduce((sum, g) => sum + g.totalDeliveryCharge, 0));
    const totalWeightKg = Number(shipmentGroups.reduce((sum, g) => sum + g.combinedWeightKg, 0).toFixed(2));
    const totalCbm = roundCbm(shipmentGroups.reduce((sum, g) => sum + g.totalCbm, 0));

    return {
      selectedDistrict: districtRate.name,
      districtBnName: districtRate.bn_name,
      districtDivision: districtRate.division,
      isInsideDhaka: Boolean(districtRate.is_inside_dhaka),
      extraPerKgRate,
      shipmentGroups,
      totalWeightKg,
      totalCbm,
      totalBaseCharge,
      totalWeightCharge,
      totalBdDeliveryCharge,
      totalImportCost,
      totalImportShippingCost: totalImportCost,
      finalTotalDeliveryCharge,
    };
  },
};
