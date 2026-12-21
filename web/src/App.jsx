import { Layout } from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import { BlogIndex, BlogPost, NotFound } from './pages/Blog.jsx';
import Feedback from './pages/Feedback.jsx';

// Mỗi trang được xuất sẵn thành HTML riêng (prerender.mjs); trình duyệt chỉ "gắn" React vào HTML có sẵn.
export default function App({ page, props }) {
  let body;
  if (page === 'home') body = <Home {...props} />;
  else if (page === 'blog') body = <BlogIndex {...props} />;
  else if (page === 'post') body = <BlogPost {...props} />;
  else if (page === 'feedback') body = <Feedback />;
  else body = <NotFound />;
  return <Layout home={page === 'home'}>{body}</Layout>;
}
