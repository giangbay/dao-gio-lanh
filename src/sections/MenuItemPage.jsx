import { useParams } from "react-router-dom";
import { useApiResource } from "../api.js";
import ResourceStatus from "../components/common/ResourceStatus.jsx";
import { getMenuItemPath } from "../menuSlug.js";
import NotFoundPage from "./NotFoundPage.jsx";
import ProductPage from "./ProductPage.jsx";

/** Tìm món theo đường dẫn, dùng chung cho /menu/<món> và /shop/<sản phẩm>. */
export default function MenuItemPage() {
  const { slug } = useParams();
  const { data: items, loading, error } = useApiResource("/menu");
  const { data: posts } = useApiResource("/blog");
  const item = items.find((entry) => getMenuItemPath(entry).split("/").at(-1) === slug);

  if (loading || error) {
    return <section className="product"><div className="container"><ResourceStatus loading={loading} error={error} /></div></section>;
  }
  return item ? <ProductPage item={item} items={items} posts={posts} /> : <NotFoundPage />;
}
