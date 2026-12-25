import { Category, Brand } from '../types/marketplace';

// Generated asset paths
import sneakerImg from '../assets/images/fashion_sneakers_product_1790256916173.jpg';
import headphoneImg from '../assets/images/gadgets_headphones_product_1790256932369.jpg';
import wholesaleImg from '../assets/images/wholesale_bulk_supplies_1790256947667.jpg';
import importWatchImg from '../assets/images/import_smartwatch_global_1790256962650.jpg';


export const CATEGORIES: Category[] = [
  {
    id: 'fashion',
    name: 'Fashion & Apparel',
    icon: 'Shirt',
    image: sneakerImg,
    itemCount: 4280,
  },
  {
    id: 'electronics',
    name: 'Electronics & Tech',
    icon: 'Cpu',
    image: headphoneImg,
    itemCount: 6120,
  },
  {
    id: 'home',
    name: 'Home & Living',
    icon: 'Home',
    image: wholesaleImg,
    itemCount: 3410,
  },
  {
    id: 'industrial',
    name: 'Wholesale & B2B',
    icon: 'Boxes',
    image: wholesaleImg,
    itemCount: 8950,
  },
  {
    id: 'beauty',
    name: 'Beauty & Health',
    icon: 'Sparkles',
    image: sneakerImg,
    itemCount: 2840,
  },
  {
    id: 'watches',
    name: 'Watches & Imports',
    icon: 'Watch',
    image: importWatchImg,
    itemCount: 1670,
  },
  {
    id: 'sports',
    name: 'Sports & Outdoors',
    icon: 'Activity',
    image: sneakerImg,
    itemCount: 3120,
  },
  {
    id: 'automotive',
    name: 'Automotive & Tools',
    icon: 'Wrench',
    image: wholesaleImg,
    itemCount: 2290,
  },
];

export const BRANDS: Brand[] = [
  { id: 'b-1', name: 'Nike', origin: 'USA', productsCount: 640, logo: 'NIKE' },
  { id: 'b-2', name: 'Samsung', origin: 'Korea', productsCount: 1120, logo: 'SAMSUNG' },
  { id: 'b-3', name: 'Sony', origin: 'Japan', productsCount: 890, logo: 'SONY' },
  { id: 'b-4', name: 'Apple', origin: 'USA', productsCount: 750, logo: 'APPLE' },
  { id: 'b-5', name: 'LG Electronics', origin: 'Korea', productsCount: 430, logo: 'LG' },
  { id: 'b-6', name: 'Adidas', origin: 'Germany', productsCount: 520, logo: 'ADIDAS' },
  { id: 'b-7', name: 'Bosch B2B', origin: 'Germany', productsCount: 940, logo: 'BOSCH' },
  { id: 'b-8', name: 'Philips Global', origin: 'Netherlands', productsCount: 610, logo: 'PHILIPS' },
];
