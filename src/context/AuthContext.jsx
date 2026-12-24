import { createContext, useContext, useEffect, useState } from "react";
import { fetchApi } from "../api.js";
import { disablePush } from "../utils/push.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    fetchApi("/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch((error) => {
        setUser(null);
        setAuthError(error.message);
      })
      .finally(() => setLoading(false));
  }, []);

  async function signIn(credentials) {
    const { user: signedInUser } = await fetchApi("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    setUser(signedInUser);
    setAuthError("");
    return signedInUser;
  }

  async function register(details) {
    const { user: registeredUser } = await fetchApi("/auth/register", {
      method: "POST",
      body: JSON.stringify(details),
    });
    setUser(registeredUser);
    setAuthError("");
    return registeredUser;
  }

  async function rename(name) {
    const { user: renamedUser } = await fetchApi("/profile", { method: "PATCH", body: JSON.stringify({ name }) });
    setUser(renamedUser);
  }

  async function signOut() {
    // Đăng xuất hẳn thì máy này thôi nhận thông báo của quán; hết phiên tự nhiên thì vẫn nhận.
    await disablePush().catch(() => {});
    await fetchApi("/auth/logout", { method: "POST" });
    setUser(null);
    setAuthError("");
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, authError, signIn, register, rename, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}