import { useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { ForgotPasswordForm } from "../../components/auth/ForgotPasswordForm.jsx";

const HOME_OF = { admin: "/admin", staff: "/shifts", customer: "/ho-so" };

export default function LoginPage() {
  const { user, loading, signIn, register } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState("login");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Đăng nhập xong (hoặc đã đăng nhập sẵn) thì về trang vừa rời đi, không có thì về khu của mình.
  if (!loading && user) return <Navigate to={location.state?.from ?? HOME_OF[user.role] ?? "/ho-so"} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await (mode === "register" ? register({ name, email, password }) : signIn({ email, password }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-page" id="dang-nhap" data-section-label="Đăng nhập">
      <div className="auth-card">
        <span className="eyebrow">Cafe 448 chào bạn</span>
        {showForgotPassword ? (
          <ForgotPasswordForm
            onBackToLogin={() => {
              setShowForgotPassword(false);
              setError("");
            }}
          />
        ) : (
          <>
        <h1>{mode === "login" ? "Đăng nhập" : "Tạo tài khoản khách hàng"}</h1>
        <p className="auth-description">
          {mode === "login"
            ? "Đăng nhập để mở hồ sơ, gọi lại món quen và trò chuyện cùng cộng đồng."
            : "Tạo tài khoản để có hồ sơ riêng, lưu đơn đã đặt và bình luận trong cộng đồng."}
        </p>
        <div className="auth-tabs" role="tablist" aria-label="Chọn hình thức">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "login"}
            className={mode === "login" ? "is-selected" : ""}
            onClick={() => { setMode("login"); setError(""); }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "register"}
            className={mode === "register" ? "is-selected" : ""}
            onClick={() => { setMode("register"); setError(""); }}
          >
            Đăng ký khách hàng
          </button>
        </div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "register" && (
            <>
              <label htmlFor="auth-name">Tên hiển thị</label>
              <input
                id="auth-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={2}
                maxLength={60}
                autoComplete="name"
                required
              />
            </>
          )}
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={254}
            autoComplete="email"
            required
          />
          <label htmlFor="auth-password">Mật khẩu</label>
          <input
            id="auth-password"
            name="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={mode === "register" ? 10 : undefined}
            maxLength={128}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            required
          />
          {mode === "register" && (
            <span className="field-hint">Tối thiểu 10 ký tự.</span>
          )}
          {mode === "login" && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setShowForgotPassword(true);
                    setError("");
                  }}
                >
                  Quên mật khẩu?
                </button>
              )}
          {error && <p className="form-message form-message-error" role="alert">{error}</p>}
          <button className="button" type="submit" disabled={isSubmitting || loading}>
            {isSubmitting
              ? "Đang xử lý…"
              : mode === "login"
                ? "Đăng nhập"
                : "Tạo tài khoản"}
          </button>
        </form>
        <Link className="text-link auth-back-link" to="/">
          ← Trở về trang chủ
        </Link>
        </>
        )}
      </div>
    </section>
  );
}
