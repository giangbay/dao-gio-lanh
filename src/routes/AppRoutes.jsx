import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import AdminPage from "../pages/admin/AdminPage.jsx";
import LoginPage from "../pages/auth/LoginPage.jsx";
import { ResetPasswordPage } from "../components/auth/ResetPassword.jsx";
import { BEVERAGE_CATEGORIES } from "../menuCategories.js";
import BlogPage from "../sections/BlogPage.jsx";
import BlogPostPage from "../sections/BlogPostPage.jsx";
import FeedbackPage from "../sections/FeedbackPage.jsx";
import HomePage from "../sections/HomePage.jsx";
import MenuGroupPage from "../sections/MenuGroupPage.jsx";
import MenuItemPage from "../sections/MenuItemPage.jsx";
import MenuPage from "../sections/MenuPage.jsx";
import NotFoundPage from "../sections/NotFoundPage.jsx";
import ShopPage from "../sections/ShopPage.jsx";
import ShopPoliciesPage from "../sections/ShopPoliciesPage.jsx";
import SpacePage from "../sections/SpacePage.jsx";
import StoryPage from "../sections/StoryPage.jsx";
import VisitPage from "../sections/VisitPage.jsx";

// Khu nhân viên và quản trị tải riêng khi mở, để khách xem website không phải tải.
const ChatPage = lazy(() => import("../pages/ChatPage.jsx"));
const CounterPage = lazy(() => import("../pages/counter/CounterPage.jsx"));
const OrderStation = lazy(() => import("../pages/station/OrderStation.jsx"));
const ProfilePage = lazy(() => import("../pages/auth/ProfilePage.jsx"));
const TableMenuPage = lazy(() => import("../pages/table/TableMenuPage.jsx"));
const ReceiptPage = lazy(() => import("../pages/station/ReceiptPage.jsx"));
const OrdersPage = lazy(() => import("../pages/OrdersPage.jsx"));
const StaffPayrollPage = lazy(() => import("../pages/staff/StaffPayrollPage.jsx"));
const StaffSchedulePage = lazy(() => import("../pages/staff/StaffSchedulePage.jsx"));
const AdminAccountsPage = lazy(() => import("../pages/admin/AdminAccountsPage.jsx"));
const AdminAnalyticsPage = lazy(() => import("../pages/admin/AdminAnalyticsPage.jsx"));
const AdminDashboardPage = lazy(() => import("../pages/admin/AdminDashboardPage.jsx"));
const AdminHealthPage = lazy(() => import("../pages/admin/AdminHealthPage.jsx"));
const AdminMenuSection = lazy(() => import("../pages/admin/AdminMenuSection.jsx"));
const AdminRevenuePage = lazy(() => import("../pages/admin/AdminRevenuePage.jsx"));
const AdminSeoPage = lazy(() => import("../pages/admin/AdminSeoPage.jsx"));
const AdminTablesPage = lazy(() => import("../pages/admin/AdminTablesPage.jsx"));
const AdminStaffPage = lazy(() => import("../pages/admin/AdminStaffPage.jsx"));
const OrderManagementSection = lazy(() => import("../pages/admin/OrderManagementSection.jsx"));
const AdminPostsPage = lazy(() => import("../pages/admin/content/AdminPostsPage.jsx"));
const AdminPostEditorPage = lazy(() => import("../pages/admin/content/AdminPostEditorPage.jsx"));
const AdminFeedbackPage = lazy(() => import("../pages/admin/content/AdminFeedbackPage.jsx"));
const AdminMetricsPage = lazy(() => import("../pages/admin/content/AdminMetricsPage.jsx"));
const AdminOpsPage = lazy(() => import("../pages/admin/content/AdminOpsPage.jsx"));
const AdminTrendsPage = lazy(() => import("../pages/admin/content/AdminTrendsPage.jsx"));
const AdminObjectPage = lazy(() => import("../pages/admin/AdminObjectPage.jsx"));

/** Lịch nội dung và trang duyệt bài cũ đã gộp vào Bài viết; đường dẫn trong thông báo cũ vẫn mở đúng bài. */
function ToPosts() {
  const { slug } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/admin/posts${slug ? `?bai=${encodeURIComponent(slug)}` : search}`} replace />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<p className="resource-message container">Đang tải dữ liệu…</p>}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/story" element={<StoryPage />} />
        <Route path="/space" element={<SpacePage />} />
        {BEVERAGE_CATEGORIES.map((category) => (
          <Route key={category.value} path={category.path} element={<MenuGroupPage key={category.value} category={category} />} />
        ))}
        <Route path="/menu/:slug" element={<MenuItemPage />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/shop/:slug" element={<MenuItemPage />} />
        <Route path="/shop" element={<ShopPage />} />
        <Route path="/chinh-sach" element={<ShopPoliciesPage />} />
        <Route path="/blog" element={<BlogPage />} />
        <Route path="/blog/:slug" element={<BlogPostPage />} />
        <Route path="/gop-y" element={<FeedbackPage />} />
        <Route path="/visit" element={<VisitPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/ho-so" element={<ProfilePage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/shifts" element={<StaffSchedulePage />} />
        <Route path="/admin" element={<AdminPage />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="posts" element={<AdminPostsPage />} />
          <Route path="trends" element={<AdminTrendsPage />} />
          <Route path="posts/:id" element={<AdminPostEditorPage />} />
          <Route path="plan" element={<ToPosts />} />
          <Route path="reviews" element={<ToPosts />} />
          <Route path="reviews/:slug" element={<ToPosts />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route path="metrics" element={<AdminMetricsPage />} />
          <Route path="ops" element={<AdminOpsPage />} />
          <Route path="menu" element={<AdminMenuSection />} />
          <Route path="orders" element={<OrderManagementSection />} />
          <Route path="revenue" element={<AdminRevenuePage />} />
          <Route path="health" element={<AdminHealthPage />} />
          <Route path="object" element={<AdminObjectPage />} />
          <Route path="seo" element={<AdminSeoPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="payroll" element={<Navigate to="/shifts#bang-cong" replace />} />
          <Route path="tables" element={<AdminTablesPage />} />
          <Route path="staff" element={<AdminStaffPage />} />
          <Route path="accounts" element={<AdminAccountsPage />} />
        </Route>
        <Route path="/dat-mon" element={<OrderStation />} />
        <Route path="/tai-ban" element={<TableMenuPage />} />
        <Route path="/hoa-don/:clientKey" element={<ReceiptPage />} />
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/new" element={<CounterPage />} />
        <Route path="/orders/:id/edit" element={<CounterPage />} />
        <Route path="/payroll" element={<StaffPayrollPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
