// Thông tin quán dùng chung với máy chủ (../cafe-data.json). Chỉ hiển thị những gì có trong file đó.
import cafe from '../../../content/cafe-data.json';

export const SITE_URL = 'https://cafe448.com';
export const CAFE = cafe;
export const PHONE = cafe.phone;
export const PHONE_TEL = cafe.phone.replace(/\s/g, '');
export const ADDRESS = `${cafe.address.street}, ${cafe.address.district}, ${cafe.address.city}`;
// Hồ sơ Google Business của quán (cid), nếu chưa có thì tìm theo địa chỉ.
export const MAPS_URL = cafe.mapsCid ? `https://maps.google.com/?cid=${cafe.mapsCid}` : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(ADDRESS);
export const MIN_PRICE = Math.min(...cafe.menu.flatMap(c => c.items.map(i => i[1])));
export const MAX_PRICE = Math.max(...cafe.menu.flatMap(c => c.items.map(i => i[1])));

export const dateVi = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? `${+m[3]}/${+m[2]}/${m[1]}` : '';
};
