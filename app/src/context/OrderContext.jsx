import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchApi } from "../api.js";
import { createClientKey } from "../clientKey.js";
import { STREET } from "../cafe.js";
import { formatPrice } from "../format.js";
import { isShopCategory } from "../menuCategories.js";
import Drawer from "../components/Drawer.jsx";
import Icon from "../components/Icon.jsx";
import { tableLabel } from "../tableLabel.js";
import { useAuth } from "./AuthContext.jsx";
import { useSite } from "./SiteContext.jsx";
import { WORK_PAGES } from "../workPages.js";

const OrderContext = createContext(null);
const STORAGE_KEY = "cafe448:don-hang";
// Khách ngồi lại chừng này sau khi quét mã trên bàn; lâu hơn thì có thể đã về.
const TABLE_LASTS = 3 * 60 * 60 * 1000;
const READY_TITLE = "Món xong rồi! · Cafe 448";
const FINISHED_STATUSES = ["completed", "cancelled"];
const STATUS_MESSAGES = {
  pending: "Đơn đã tới quán, đang chờ nhân viên bắt đầu làm.",
  preparing: "Quán đang làm món cho bạn.",
  ready: "Món xong rồi, mời bạn ra quầy nhận!",
  completed: "Bạn đã nhận món. Cảm ơn bạn đã ghé quán!",
  cancelled: "Quán đã huỷ đơn này. Bạn hỏi nhân viên tại quầy hoặc đặt lại nhé.",
};

const SHORT_STATUS = {
  pending: "đã gửi",
  preparing: "đang làm",
  ready: "món đã xong",
  completed: "đã nhận món",
  cancelled: "đã huỷ",
};

function readSaved() {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function save(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Trình duyệt chặn lưu trữ thì giỏ hàng chỉ sống trong lần mở trang này.
  }
}

export function OrderProvider({ children }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { orderingOpen, orderingMessage, refreshSite } = useSite();
  const [isRestored, setIsRestored] = useState(false);
  const [note, setNote] = useState("");
  // Khoá của giỏ hiện tại: gửi lại cùng khoá thì quán chỉ nhận một đơn.
  const [clientKey, setClientKey] = useState(null);
  const [cartItems, setCartItems] = useState([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillment, setFulfillment] = useState("takeaway");
  const [tableNumber, setTableNumber] = useState("");
  // Bàn khách đang ngồi, có từ mã QR trên bàn: { name, code, until }.
  const [table, setTable] = useState(null);
  const [tableProblem, setTableProblem] = useState("");
  const [orderResult, setOrderResult] = useState(null);
  const [orderIncludesProducts, setOrderIncludesProducts] = useState(false);
  const [isOrderPanelOpen, setIsOrderPanelOpen] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cartItems.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    0,
  );
  const hasShopProducts = cartItems.some((item) => isShopCategory(item.category));
  const isOnlyShopOrder =
    cartItems.length > 0 && cartItems.every((item) => isShopCategory(item.category));
  const isAtTable = Boolean(table) && !isOnlyShopOrder;
  const effectiveFulfillment = isOnlyShopOrder ? "takeaway" : isAtTable ? "dine_in" : fulfillment;

  useEffect(() => {
    if (user?.name) setCustomerName((current) => current || user.name);
  }, [user]);

  // Khôi phục giỏ sau khi tải lại trang, lấy lại giá và tình trạng món mới nhất.
  useEffect(() => {
    let isActive = true;
    const saved = readSaved();
    if (saved.orderResult && !FINISHED_STATUSES.includes(saved.orderResult.status)) {
      setOrderResult(saved.orderResult);
    }
    if (typeof saved.customerPhone === "string") setCustomerPhone(saved.customerPhone);
    if (typeof saved.customerName === "string") setCustomerName(saved.customerName);
    if (typeof saved.note === "string") setNote(saved.note);
    if (saved.table?.until > Date.now()) setTable((current) => current ?? saved.table);
    const savedItems = Array.isArray(saved.cartItems) ? saved.cartItems : [];
    if (savedItems.length === 0) {
      setIsRestored(true);
      return undefined;
    }
    setClientKey(saved.clientKey ?? null);
    fetchApi("/menu")
      .then((menu) => {
        if (!isActive) return;
        const byId = new Map(menu.map((item) => [item.id, item]));
        setCartItems((current) => {
          const added = new Set(current.map((item) => item.id));
          const restored = savedItems
            .filter((item) => byId.has(item.id) && !added.has(item.id))
            .map((item) => ({ ...byId.get(item.id), quantity: item.quantity }));
          return [...restored, ...current];
        });
      })
      .catch(() => {
        if (isActive) setCartItems((current) => (current.length ? current : savedItems));
      })
      .finally(() => {
        if (isActive) setIsRestored(true);
      });
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!isRestored) return;
    save({ cartItems, clientKey, customerName, customerPhone, note, orderResult, table });
  }, [isRestored, cartItems, clientKey, customerName, customerPhone, note, orderResult, table]);

  // Vừa quét mã trên bàn: hỏi máy chủ mã này là bàn nào, rồi bỏ mã khỏi địa chỉ.
  const scannedCode = new URLSearchParams(search).get("ban");
  useEffect(() => {
    if (!scannedCode) return;
    fetchApi(`/tables/${encodeURIComponent(scannedCode)}`)
      .then(({ name }) => {
        setTable({ name, code: scannedCode, until: Date.now() + TABLE_LASTS });
        setTableProblem("");
      })
      .catch((error) => {
        setTable(null);
        setTableProblem(error.status === 404 ? "Mã trên bàn này không còn dùng. Bạn vẫn đặt món được và tự nhập số bàn." : error.message);
      })
      .finally(() => navigate(pathname, { replace: true }));
  }, [scannedCode]);

  // Theo dõi đơn vừa gửi để khách biết khi quán làm xong hoặc huỷ.
  const trackedKey =
    orderResult && !FINISHED_STATUSES.includes(orderResult.status)
      ? orderResult.clientKey
      : null;
  useEffect(() => {
    if (!trackedKey) return undefined;
    const refresh = () => {
      if (document.hidden) return;
      fetchApi(`/orders/track/${trackedKey}`)
        .then((order) =>
          setOrderResult((current) =>
            current?.clientKey === trackedKey ? { ...current, ...order } : current,
          ),
        )
        .catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [trackedKey]);

  // Khách thường cất điện thoại trong lúc chờ: đổi tên thẻ trình duyệt và rung nhẹ khi món xong.
  const isOrderReady = orderResult?.status === "ready";
  useEffect(() => {
    if (!isOrderReady) return undefined;
    navigator.vibrate?.([180, 90, 180]);
    const title = document.title;
    document.title = READY_TITLE;
    return () => {
      if (document.title === READY_TITLE) document.title = title;
    };
  }, [isOrderReady]);

  const addToOrder = useCallback((item, openPanel = false) => {
    setClientKey((current) => current ?? createClientKey());
    setOrderResult(null);
    setOrderIncludesProducts(false);
    setOrderError("");
    setIsOrderPanelOpen(openPanel);
    setCartItems((current) => {
      const existingItem = current.find((cartItem) => cartItem.id === item.id);
      if (existingItem) {
        return current.map((cartItem) =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: Math.min(cartItem.quantity + 1, 20) }
            : cartItem,
        );
      }
      return [...current, { ...item, quantity: 1 }];
    });
  }, []);

  function updateQuantity(itemId, quantity) {
    setOrderError("");
    if (quantity < 1 && cartItems.length === 1) setIsOrderPanelOpen(false);
    setCartItems((current) =>
      quantity < 1
        ? current.filter((item) => item.id !== itemId)
        : current.map((item) =>
            item.id === itemId
              ? { ...item, quantity: Math.min(quantity, 20) }
              : item,
          ),
    );
  }

  async function submitOrder(event) {
    event.preventDefault();
    setIsSubmittingOrder(true);
    setOrderError("");
    try {
      const includesProducts = cartItems.some((item) => isShopCategory(item.category));
      const result = await fetchApi("/orders", {
        method: "POST",
        body: JSON.stringify({
          customerName,
          customerPhone,
          fulfillment: effectiveFulfillment,
          tableNumber: effectiveFulfillment === "dine_in" ? tableNumber : "",
          ...(isAtTable ? { tableCode: table.code, customerName: undefined, customerPhone: undefined } : {}),
          note,
          clientKey,
          items: cartItems.map((item) => ({
            menuItemId: item.id,
            quantity: item.quantity,
          })),
        }),
      });
      setOrderResult({ ...result, clientKey, fulfillment: effectiveFulfillment, table: isAtTable ? table.name : tableNumber });
      setOrderIncludesProducts(includesProducts);
      setCartItems([]);
      setNote("");
      setClientKey(null);
      setIsOrderPanelOpen(true);
    } catch (requestError) {
      setOrderError(requestError.message);
      if (requestError.status === 409) refreshSite();
      if (requestError.tableCode) setTable(null);
    } finally {
      setIsSubmittingOrder(false);
    }
  }

  return (
    <OrderContext.Provider
      value={{
        addToOrder,
        table,
        tableProblem,
        leaveTable: () => setTable(null),
        cartCount,
        activeOrder: orderResult,
        isOrderPanelOpen,
        setIsOrderPanelOpen,
      }}
    >
      {children}
      {/* Giỏ hàng là của khách, không che nút làm việc ở trang quản trị. */}
      {(cartCount > 0 || orderResult) && !WORK_PAGES.test(pathname) && (
        <>
          {isOrderPanelOpen && (
            <Drawer
              className="cart"
              title={orderResult ? `Đơn #${orderResult.id}` : "Giỏ hàng của bạn"}
              onClose={() => setIsOrderPanelOpen(false)}
            >
              {orderResult ? (
                <div className="customer-order-thank-you" role="status">
                  <span className={`order-confirmation-mark${orderResult.status === "ready" ? " is-ready" : ""}`} aria-hidden="true"><Icon name="check" /></span>
                  <h3>
                    {orderIncludesProducts
                      ? "Cảm ơn bạn đã đặt hàng!"
                      : "Cảm ơn bạn đã đặt món!"}
                  </h3>
                  <p className="customer-order-status">
                    {orderResult.status === "ready" && orderResult.fulfillment === "dine_in"
                      ? "Món xong rồi, quán đang mang ra bàn cho bạn."
                      : STATUS_MESSAGES[orderResult.status] ?? STATUS_MESSAGES.pending}
                  </p>
                  <p>Tổng đơn: {formatPrice(orderResult.total)}</p>
                  {!FINISHED_STATUSES.includes(orderResult.status) && (
                    <p>
                      {orderResult.fulfillment === "dine_in"
                        ? `Quán mang món ra ${orderResult.table ? tableLabel(orderResult.table) : "bàn"}. Bạn trả tiền ở quầy, đọc mã đơn #${orderResult.id}.`
                        : `Bạn đọc mã đơn #${orderResult.id} ở quầy, trả tiền và nhận món tại quán, ${STREET}.`}
                    </p>
                  )}
                  <button
                    className="button button-outline"
                    type="button"
                    onClick={() => {
                      setOrderResult(null);
                      setIsOrderPanelOpen(false);
                    }}
                  >
                    {orderIncludesProducts ? "Tiếp tục mua sắm" : "Tiếp tục xem menu"}
                  </button>
                </div>
              ) : (
                <>
                  <div className="customer-order-items">
                    {cartItems.map((item) => (
                      <div className="customer-order-item" key={item.id}>
                        <img src={item.image} alt="" loading="lazy" />
                        <div>
                          <strong>{item.name}</strong>
                          <span>{formatPrice(item.price)}</span>
                          {item.status === "soldout" && (
                            <span className="customer-order-soldout">Vừa hết, bạn bỏ món này nhé</span>
                          )}
                        </div>
                        <div className="customer-order-quantity">
                          <button
                            type="button"
                            aria-label={`Giảm số lượng ${item.name}`}
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          >
                            −
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Tăng số lượng ${item.name}`}
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            disabled={item.quantity >= 20}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="customer-order-total">
                      <span>Tạm tính</span>
                      <strong>{formatPrice(cartTotal)}</strong>
                    </div>
                  </div>
                  <form className="customer-order-form" onSubmit={submitOrder}>
                    {isAtTable && (
                      <p className="order-table">
                        <span className="plate">{table.name}</span>
                        <span><strong>Gọi cho {tableLabel(table.name)}</strong>Quán mang ra tận bàn.</span>
                        <button className="text-link" type="button" onClick={() => setTable(null)}>Đổi</button>
                      </p>
                    )}
                    {!isAtTable && (
                      <>
                        <label htmlFor="order-customer-name">Tên người nhận</label>
                        <input
                          id="order-customer-name"
                          value={customerName}
                          onChange={(event) => setCustomerName(event.target.value)}
                          minLength={2}
                          maxLength={120}
                          autoComplete="name"
                          required
                        />
                        <label htmlFor="order-customer-phone">Số điện thoại</label>
                        <input
                          id="order-customer-phone"
                          type="tel"
                          value={customerPhone}
                          onChange={(event) => setCustomerPhone(event.target.value)}
                          maxLength={40}
                          autoComplete="tel"
                          required
                        />
                        <label htmlFor="order-fulfillment">
                          {hasShopProducts ? "Hình thức nhận" : "Nhận món"}
                        </label>
                        <select
                          id="order-fulfillment"
                          value={effectiveFulfillment}
                          onChange={(event) => setFulfillment(event.target.value)}
                        >
                          <option value="takeaway">
                            {hasShopProducts ? "Nhận tại quán" : "Mang đi"}
                          </option>
                          {!isOnlyShopOrder && (
                            <option value="dine_in">Dùng tại quán</option>
                          )}
                        </select>
                        {effectiveFulfillment === "dine_in" && (
                          <>
                            <label htmlFor="order-table-number">Số bàn</label>
                            <input
                              id="order-table-number"
                              value={tableNumber}
                              onChange={(event) => setTableNumber(event.target.value)}
                              maxLength={20}
                              required
                            />
                          </>
                        )}
                      </>
                    )}
                    <label htmlFor="order-note">Ghi chú (không bắt buộc)</label>
                    <textarea
                      id="order-note"
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      maxLength={300}
                      rows={2}
                      placeholder={isAtTable ? "Ví dụ: ít đường, ít đá" : "Ví dụ: ít đường, 15 phút nữa tôi tới lấy"}
                    />
                    {(orderError || !orderingOpen) && (
                      <p className="form-message form-message-error" role="alert">
                        {orderError || orderingMessage}
                      </p>
                    )}
                    <button
                      className="button customer-order-submit"
                      type="submit"
                      disabled={isSubmittingOrder || !orderingOpen}
                    >
                      {isSubmittingOrder ? "Đang gửi đơn…" : isAtTable ? "Gọi món" : "Gửi đơn cho quán"}
                    </button>
                    <p className="customer-order-note">
                      {isAtTable
                        ? "Không cần đăng nhập. Bạn trả tiền ở quầy."
                        : "Không cần đăng nhập. Trả tiền ở quầy khi nhận món. Quán chưa giao tận nơi."}
                    </p>
                  </form>
                </>
              )}
            </Drawer>
          )}
          <button
            className={`customer-order-toggle${orderResult?.status === "ready" ? " is-ready" : ""}`}
            key={`${cartCount}${orderResult?.status ?? ""}`}
            type="button"
            aria-expanded={isOrderPanelOpen}
            onClick={() => setIsOrderPanelOpen(true)}
          >
            <Icon name="bag" />
            {orderResult
              ? `Đơn #${orderResult.id}: ${SHORT_STATUS[orderResult.status] ?? "đã gửi"}`
              : `Xem giỏ: ${cartCount} món, ${formatPrice(cartTotal)}`}
          </button>
        </>
      )}
    </OrderContext.Provider>
  );
}

export function useOrder() {
  const context = useContext(OrderContext);
  if (!context) {
    throw new Error("useOrder must be used within an OrderProvider");
  }
  return context;
}
