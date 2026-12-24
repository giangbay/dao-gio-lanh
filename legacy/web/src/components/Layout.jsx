import { useEffect } from 'react';
import { CAFE, PHONE, PHONE_TEL, MAPS_URL, ADDRESS } from '../data.js';

// Hiện dần các khối có class reveal khi cuộn tới. HTML từ máy chủ hiện đủ (cho Google và khi tắt JS);
// chỉ khi JS chạy mới thêm class js để ẩn rồi hiện. Giảm chuyển động: CSS bỏ hiệu ứng.
function useReveal() {
  useEffect(() => {
    const els = [...document.querySelectorAll('.reveal')];
    if (!('IntersectionObserver' in window)) return;
    const vh = window.innerHeight;
    for (const el of els) if (el.getBoundingClientRect().top < vh * 0.92) el.classList.add('in'); // đã trong màn hình: hiện luôn, không nháy
    document.documentElement.classList.add('js');
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -8% 0px' });
    els.filter(el => !el.classList.contains('in')).forEach(el => io.observe(el));
    return () => io.disconnect();
  }, []);
}

const CallIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
    <path fill="currentColor" d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z" />
  </svg>
);

const FeedbackIcon = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 5h16v11H9l-5 4z" /><path d="M9 10h6" />
  </svg>
);

export function Header({ home }) {
  // Trên trang chủ dùng neo #menu; ở trang khác đi về /#menu
  const h = id => (home ? `#${id}` : `/#${id}`);
  return (
    <header className="top">
      <div className="wrap top-in">
        <a className="brand" href={home ? '#dau-trang' : '/'}>
          <span className="brand-plate" aria-hidden="true">448</span><span>{CAFE.name}</span>
        </a>
        <nav className="nav" aria-label="Các mục">
          <a href={h('menu')}>Menu</a>
          <a href={h('khong-gian')}>Quán</a>
          <a href="/blog">Blog</a>
          <a href={h('ghe-quan')}>Ghé quán</a>
        </nav>
        <a className="btn btn-call" href="/gop-y"><FeedbackIcon /><span>Góp ý</span></a>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <>
      <footer className="foot">
        <div className="wrap foot-in">
          <span>{`${CAFE.name} · ${ADDRESS}`}</span>
          <span><a href="/blog">Blog</a> · <a href="/gop-y">Góp ý</a> · <a href={`tel:${PHONE_TEL}`}>{PHONE}</a></span>
        </div>
      </footer>
      <nav className="quickbar" aria-label="Liên hệ nhanh">
        <a className="btn btn-call" href={`tel:${PHONE_TEL}`}><CallIcon /><span>Gọi quán</span></a>
        <a className="btn btn-main" href={MAPS_URL} target="_blank" rel="noopener">Chỉ đường</a>
      </nav>
    </>
  );
}

export function Layout({ home, children }) {
  useReveal();
  return (
    <>
      <a className="skip" href="#noi-dung">Bỏ qua, tới nội dung</a>
      <Header home={home} />
      <main id="noi-dung">{children}</main>
      <Footer />
    </>
  );
}
