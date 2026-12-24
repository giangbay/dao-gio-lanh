import { useEffect, useState } from 'react';
import { CAFE, PHONE, PHONE_TEL, MAPS_URL, ADDRESS, MIN_PRICE, dateVi } from '../data.js';
import { PostCard } from '../components/PostCard.jsx';
import { MENU_ILLO, FLOOR_ILLO, HouseIllo } from '../components/Illustrations.jsx';

const vnd = n => Number(n).toLocaleString('vi-VN') + '₫';
async function getJson(url) {
  try { const r = await fetch(url, { headers: { Accept: 'application/json' } }); return r.ok ? await r.json() : null; } catch { return null; }
}
const plain = md => String(md || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/[*_`>~]/g, '').trim();

// Mỗi tầng một thẻ: chữ lấy từ mô tả quán đã duyệt. Có ảnh thật trong cafe-data.json (photos) thì hiện ảnh.
const FLOORS = [
  { key: 'tang-1', icon: '☕', label: 'Tầng 1', text: 'Quầy bar chữ U với ghế ngồi quầy, ngồi đó là thấy pha từng ly.' },
  { key: 'quay-bar', illo: 'tang-1', icon: '🍹', label: 'Quầy pha chế', text: 'Máy xay, máy pha và tủ mát trái cây tươi cho nước ép, sinh tố.' },
  { key: 'tang-2', icon: '🛋️', label: 'Tầng 2 · ban công', text: 'Sofa, bàn cho nhóm và cửa kính lùa ra ban công nhìn xuống phố Tây Sơn.' },
];

function Hero() {
  return (
    <section className="hero">
      <div className="wrap hero-in">
        <div className="wall" aria-hidden="true">
          <div className="plate"><span className="plate-no">448</span><span className="plate-st">{CAFE.address.street.replace(/^\d+\s*/, '')}</span></div>
          <div className="shutters"><i /><i /></div>
          <div className="cup"><span className="steam"><i /><i /><i /></span></div>
          <div className="lights">{Array.from({ length: 9 }, (_, i) => <i key={i} style={{ animationDelay: `${-i * 0.45}s` }} />)}</div>
          <div className="plant"><i /><i /><i /><b /></div>
        </div>
        <div className="hero-copy">
          <h1>{CAFE.name}</h1>
          <p className="lead">{`Cà phê, nước ép, sinh tố và trà ở số ${CAFE.address.street.split(' ')[0]} phố ${CAFE.address.street.replace(/^\d+\s*/, '')}, ${CAFE.address.district}, ${CAFE.address.city}.`}</p>
          <div className="hero-actions">
            <a className="btn btn-main" href="#menu">Xem menu</a>
            <a className="btn btn-ghost" href={MAPS_URL} target="_blank" rel="noopener">Chỉ đường</a>
          </div>
          <dl className="facts">
            <div><dt>Hotline</dt><dd><a href={`tel:${PHONE_TEL}`}>{PHONE}</a></dd></div>
            {CAFE.openingHours ? <div><dt>Giờ mở cửa</dt><dd>{CAFE.openingHours}</dd></div> : null}
            <div><dt>Giá</dt><dd>{`Từ ${MIN_PRICE}k một ly`}</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function Menu() {
  return (
    <section id="menu" className="menu" aria-labelledby="menu-h">
      <div className="wrap">
        <div className="menu-head">
          <h2 id="menu-h">Menu</h2>
          <p>{`Giá tính theo nghìn đồng. ${CAFE.topping}.`}</p>
        </div>
        <nav className="chips" aria-label="Nhóm đồ uống">
          {CAFE.menu.map(c => <a key={c.id} className="chip" href={`#menu-${c.id}`}>{`${c.icon} ${c.title}`}</a>)}
        </nav>
        <div className="board">
          {CAFE.menu.map(c => (
            <section key={c.id} className="menu-group reveal" id={`menu-${c.id}`} aria-labelledby={`mh-${c.id}`}>
              {MENU_ILLO[c.id] ? <div className="menu-illo">{(() => { const I = MENU_ILLO[c.id]; return <I />; })()}</div> : null}
              <h3 id={`mh-${c.id}`}><span className="menu-ico" aria-hidden="true">{c.icon}</span>{c.title} <small lang="en">{c.sub}</small></h3>
              <ul>
                {c.items.map(([name, k, en]) => (
                  <li key={name}><span className="mi-name">{name}<small lang="en">{en}</small></span><span className="mi-dots" aria-hidden="true" /><span className="mi-price">{`${k}k`}</span></li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

// Ảnh có sẵn bản WebP nhiều cỡ (p.webp = [480, 800, ...], file <tên>-<cỡ>.webp cạnh ảnh gốc) thì trình duyệt tự chọn cỡ vừa
const PH_SIZES_BIG = '(max-width: 560px) calc(100vw - 40px), (max-width: 860px) 57vw, 340px';
const PH_SIZES = '(max-width: 560px) calc(100vw - 40px), (max-width: 860px) 43vw, 260px';
function PhotoImg({ p, alt, sizes }) {
  const img = <img src={p.src} alt={alt} loading="lazy" decoding="async" width={p.width} height={p.height} />;
  if (!Array.isArray(p.webp) || !p.webp.length) return img;
  const base = p.src.replace(/\.[a-z]+$/i, '');
  return (
    <picture>
      <source type="image/webp" srcSet={p.webp.map(w => `${base}-${w}.webp ${w}w`).join(', ')} sizes={sizes} />
      {img}
    </picture>
  );
}

function Space() {
  const photo = key => (CAFE.photos || []).find(p => p.key === key);
  return (
    <section id="khong-gian" className="space" aria-labelledby="space-h">
      <div className="wrap space-in">
        <div className="space-copy reveal">
          <h2 id="space-h">{`Một căn nhà nhỏ hai tầng trên phố ${CAFE.address.street.replace(/^\d+\s*/, '')}`}</h2>
          <p>Tầng 1 có quầy bar chữ U với ghế ngồi quầy, ngồi đó là thấy pha từng ly. Tầng 2 có sofa, bàn dài cho nhóm và ban công cửa kính lùa có quầy tựa nhìn xuống phố.</p>
          {FLOORS.every(f => photo(f.key)) ? null : <p className="illo-note">Hình vẽ minh hoạ, ảnh thật của quán sẽ cập nhật sau.</p>}
        </div>
        <div className="photos">
          {FLOORS.map((f, i) => {
            const p = photo(f.key);
            return (
              <figure key={f.key} className={`ph ph-${i + 1} reveal${p ? ' has-img' : ' has-illo'}`} style={{ '--d': `${i * 0.12}s` }}>
                {p ? <PhotoImg p={p} alt={p.alt || f.text} sizes={i === 0 ? PH_SIZES_BIG : PH_SIZES} />
                  : (() => { const I = FLOOR_ILLO[f.illo || f.key] || FLOOR_ILLO['tang-1']; return <I label={`Minh hoạ ${f.label.toLowerCase()}: ${f.text}`} preserveAspectRatio="xMidYMid slice" />; })()}
                <figcaption><span>{f.label}</span>{p ? null : <span className="ph-text">{f.text}</span>}</figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// Sản phẩm mang về và tin mới do trang /quan-tri quản lý: tải sau khi trang mở, không có thì ẩn
function FromAdmin() {
  const [products, setProducts] = useState([]);
  const [news, setNews] = useState([]);
  useEffect(() => {
    getJson('/api/public/products').then(l => Array.isArray(l) && setProducts(l.slice(0, 24)));
    getJson('/api/public/posts').then(l => {
      if (!Array.isArray(l)) return;
      const today = new Date().toISOString().slice(0, 10);
      setNews(l.filter(p => !p.publishAt || p.publishAt <= today).sort((a, b) => (b.publishAt || '').localeCompare(a.publishAt || '')).slice(0, 4));
    });
  }, []);
  return (
    <>
      {products.length ? (
        <section id="san-pham" className="products" aria-labelledby="prod-h">
          <div className="wrap">
            <h2 id="prod-h">Mua mang về</h2>
            <div className="prod-list">
              {products.map(p => (
                <article key={p.id || p.name} className="prod">
                  <div className="cat">{p.category}</div><h3>{p.name}</h3>
                  {p.description ? <p>{p.description.slice(0, 180)}</p> : null}
                  <div className="price">{p.price ? vnd(p.price) : 'Hỏi giá tại quán'}{p.status === 'soldout' ? <span className="out"> · Tạm hết</span> : null}</div>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}
      {news.length ? (
        <section id="tin-tuc" className="posts" aria-labelledby="news-h">
          <div className="wrap">
            <h2 id="news-h">Tin mới từ quán</h2>
            <div className="post-list">
              {news.map(p => {
                const t = plain(p.body);
                return (
                  <article key={p.id || p.slug} className="post">
                    <h3>{p.title}</h3>
                    {p.publishAt ? <time dateTime={p.publishAt}>{dateVi(p.publishAt)}</time> : null}
                    <p>{t.length > 260 ? t.slice(0, 260).replace(/\s+\S*$/, '') + '…' : t}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

function LatestPosts({ posts }) {
  if (!posts || !posts.length) return null;
  return (
    <section className="blog-home" aria-labelledby="blog-h">
      <div className="wrap">
        <div className="blog-head">
          <h2 id="blog-h">Từ blog của quán</h2>
          <a href="/blog">Xem tất cả bài viết</a>
        </div>
        <div className="cards">{posts.map((p, i) => <PostCard key={p.slug} post={p} delay={i * 0.1} />)}</div>
      </div>
    </section>
  );
}

function Visit() {
  const s = CAFE.social || {};
  return (
    <section id="ghe-quan" className="visit" aria-labelledby="visit-h">
      <div className="wrap visit-in reveal">
        <div className="visit-art" aria-hidden="true"><HouseIllo /></div>
        <h2 id="visit-h">Ghé quán</h2>
        <dl className="visit-list">
          <div><dt>Địa chỉ</dt><dd>{ADDRESS}<br /><a href={MAPS_URL} target="_blank" rel="noopener">Mở Google Maps</a></dd></div>
          <div><dt>Hotline</dt><dd><a href={`tel:${PHONE_TEL}`}>{PHONE}</a></dd></div>
          {CAFE.openingHours ? <div><dt>Giờ mở cửa</dt><dd>{CAFE.openingHours}</dd></div> : null}
          {s.facebook || s.tiktok ? (
            <div><dt>Mạng xã hội</dt><dd>
              {s.facebook ? <a href={s.facebook} target="_blank" rel="noopener">Facebook</a> : null}
              {s.facebook && s.tiktok ? ' · ' : null}
              {s.tiktok ? <a href={s.tiktok} target="_blank" rel="noopener">TikTok</a> : null}
            </dd></div>
          ) : null}
        </dl>
      </div>
    </section>
  );
}

export default function Home({ latest }) {
  return (
    <>
      <Hero />
      <Menu />
      <Space />
      <FromAdmin />
      <LatestPosts posts={latest} />
      <Visit />
    </>
  );
}
