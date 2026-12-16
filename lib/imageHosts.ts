/**
 * Хости фото, які пускаємо через оптимізатор /_next/image. Список, а не «будь-який https»:
 * інакше /_next/image став би відкритим проксі й палив ліміт Vercel на оптимізацію.
 * Фото з іншого хоста показуються оригіналом. Новий сайт агенції в імпорті — додати сюди.
 */
export const IMAGE_HOSTS = [
  'zgfcysoyksticnbgbhxb.supabase.co', // Supabase Storage — основне сховище фото
  'www.hogarli.com',
  'www.roatanlife.com',
  'www.roatanpropertymanagement.com',
  'roatanexecutiverealty.com',
  'darienvillage.com',
  'images.remax-ccamls.com', // RE/MAX Honduras (імпорт з remax-honduras.com)
  'media-production.lp-cdn.com', // The Agency Roatan (імпорт з tomasfigueroa.com, Luxury Presence)
  // імпорт агенцій 16.12.2026
  'roatanbigrealestate.com', // Roatan Big Real Estate
  'www.novacasahn.com', // Nova Casa Bienes Raíces
  'www.inverprophn.com', // Inverprop Bienes Raíces
  'goldcityhnd.com', // Gold City Real Estate
  'static.tokkobroker.com', // Innova і CS Bienes Raíces (сайти на Tokko Broker)
  // фото ЖК з офіційних сайтів забудовників
  'grupoinno.hn',
  'casasroble.com',
  'images.squarespace-cdn.com',
  'avatowers.com',
  'ciudadjaragua.com',
  'avanceingenierosgrupom.com',
  'blueoasisdevelopment.com',
  'lunaazul.hn',
  'www.inmobiliariaplatino.com',
  'homehonduras.com',
  'retirodelvalle.innovaforza.com',
  'urbanbuildhn.com',
  'framerusercontent.com',
  'concasahn.com',
  'torresdelvalle.hn',
];
