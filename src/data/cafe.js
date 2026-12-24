// Thông tin thật của quán. Nguồn duy nhất: content/cafe-data.json.
import cafe from "../../content/cafe-data.json" with { type: "json" };

export const CAFE = cafe;
export const SITE_NAME = cafe.name;
export const SITE_URL = "https://cafe448.com";
export const PHONE = cafe.phone;
export const PHONE_TEL = cafe.phone.replace(/\D/g, "");
export const STREET = cafe.address.street;
export const ADDRESS = `${cafe.address.street}, ${cafe.address.district}, ${cafe.address.city}`;
export const OPENS = cafe.hoursSpec.opens;
export const CLOSES = cafe.hoursSpec.closes;
export const HOURS_LABEL = `${OPENS} – ${CLOSES}`;
export const MAPS_URL = `https://maps.google.com/?cid=${cafe.mapsCid}`;
export const FACEBOOK_URL = cafe.social.facebook;
export const TOPPING_NOTE = cafe.topping;
export const TOPPING_NAME = "Topping";
export const TOPPING_PRICE = Number(/\+(\d+)k/i.exec(cafe.topping)[1]) * 1000;
export const REAL_PHOTOS = Object.fromEntries(
  cafe.photos.map(({ key, src, alt, width, height }) => [key, { key, src, alt, width, height }]),
);
