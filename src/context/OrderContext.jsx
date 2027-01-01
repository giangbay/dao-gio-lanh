import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fetchApi } from "../api.js";
import { createClientKey } from "../utils/clientKey.js";
import { TOPPING_PRICE } from "../data/cafe.js";
import { formatPrice } from "../utils/format.js";
import { addItem, EMPTY_CART, readCart, setQuantity, setToppings, withoutSent } from "../utils/cart.js";
import { isFinished, keepOrder, mainOrder, readOrders, SHORT_STATUS, updateOrder, waitingOrders } from "../utils/sentOrders.js";
import { isShopCategory } from "../menuCategories.js";
import CustomerCart from "../components/order/CustomerCart.jsx";
import Drawer from "../components/layout/Drawer.jsx";
import Icon from "../components/common/Icon.jsx";
import { useAuth } from "./AuthContext.jsx";
import { useSite } from "./SiteContext.jsx";
import { loadStationPopup, useOpenStation } from "../hooks/stationPopup.js";
import { BARE_PAGES, WORK_PAGES } from "../data/workPages.js";

const OrderContext = createContext(null);
const STORAGE_KEY = "cafe448:don-hang";
// Khách ngồi lại chừng này sau khi quét mã trên bàn; lâu hơn thì có thể đã về.
const TABLE_LASTS = 3 * 60 * 60 * 1000;
const READY_TITLE = "Món xong rồi! · Cafe 448";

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
  const location = useLocation();
  const { pathname, search } = location;
  const openStation = useOpenStation(location);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { orderingOpen, orderingMessage, refreshSite } = useSite();
  const [isRestored, setIsRestored] = useState(false);
  const [note, setNote] = useState("");
  // Khoá của giỏ hiện tại: gửi lại cùng khoá thì quán chỉ nhận một đơn.
  const [clientKey, setClientKey] = useState(null);
  const [cart, setCart] = useState(EMPTY_CART);
  const { items: cartItems, toppings } = cart;
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillment, setFulfillment] = useState("takeaway");
  const [tableNumber, setTableNumber] = useState("");
  // Bàn khách đang ngồi, có từ mã QR trên bàn: { name, code, until }.
  const [table, setTable] = useState(null);
  const [tableProblem, setTableProblem] = useState("");
  // Các đơn đã gửi còn theo dõi. Gọi thêm món hay gửi đơn nữa thì đơn đang chờ vẫn ở đây.
  const [orders, setOrders] = useState([]);
  const [isOrderPanelOpen, setIsOrderPanelOpen] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cartItems.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    toppings * TOPPING_PRICE,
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
    const savedCart = readCart(saved);
    setOrders(readOrders(saved));
    if (typeof saved.customerPhone === "string") setCustomerPhone(saved.customerPhone);
    if (typeof saved.customerName === "string") setCustomerName(saved.customerName);
    if (typeof saved.note === "string") setNote(saved.note);
    if (saved.table?.until > Date.now()) setTable((current) => current ?? saved.table);
    if (savedCart.items.length === 0) {
      setIsRestored(true);
      return undefined;
    }
    setClientKey(saved.clientKey ?? null);
    fetchApi("/menu")
      .then((menu) => {
        if (!isActive) return;
        const byId = new Map(menu.map((item) => [item.id, item]));
        setCart((current) => {
          const added = new Set(current.items.map((item) => item.id));
          const restored = savedCart.items
            .filter((item) => byId.has(item.id) && !added.has(item.id))
            .map((item) => ({ ...byId.get(item.id), quantity: item.quantity }));
          return setToppings({ ...current, items: [...restored, ...current.items] }, savedCart.toppings + current.toppings);
        });
      })
      .catch(() => {
        if (isActive) setCart((current) => (current.items.length ? current : savedCart));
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
    save({ cartItems, toppings, clientKey, customerName, customerPhone, note, orders, table });
  }, [isRestored, cartItems, toppings, clientKey, customerName, customerPhone, note, orders, table]);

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

  // Theo dõi các đơn đang chờ để khách biết khi quán làm xong hoặc huỷ.
  const trackedKeys = orders.filter((order) => !isFinished(order)).map((order) => order.clientKey).join(" ");
  useEffect(() => {
    if (!trackedKeys) return undefined;
    const refresh = () => {
      if (document.hidden) return;
      for (const key of trackedKeys.split(" ")) {
        fetchApi(`/orders/track/${key}`)
          .then((order) => setOrders((current) => updateOrder(current, key, order)))
          .catch(() => {});
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 20_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [trackedKeys]);

  // Khách thường cất điện thoại trong lúc chờ: đổi tên thẻ trình duyệt và rung nhẹ khi món xong.
  const activeOrder = mainOrder(orders);
  const isOrderReady = activeOrder?.status === "ready";
  useEffect(() => {
    if (!isOrderReady) return undefined;
    navigator.vibrate?.([180, 90, 180]);
    const title = document.title;
    document.title = READY_TITLE;
    return () => {
      if (document.title === READY_TITLE) document.title = title;
    };
  }, [isOrderReady]);

  const addToOrder = useCallback((item, openPanel = false, quantity = 1, extraToppings = 0) => {
    setClientKey((current) => current ?? createClientKey());
    setOrders((current) => waitingOrders(current));
    setOrderError("");
    setIsOrderPanelOpen(openPanel);
    setCart((current) => addItem(current, item, quantity, extraToppings));
  }, []);

  function updateQuantity(itemId, quantity) {
    setOrderError("");
    if (quantity < 1 && cartItems.length === 1) setIsOrderPanelOpen(false);
    setCart((current) => setQuantity(current, itemId, quantity));
  }

  /** Lần gửi trước quán đã nhận nhưng khách không thấy trả lời, rồi đổi giỏ và gửi lại. */
  function splitFromSent({ items, toppings: sentToppings, ...order }) {
    const rest = withoutSent(cart, { items, toppings: sentToppings });
    const hasRest = rest.items.length > 0;
    setOrders((current) => keepOrder(current, { ...order, clientKey }));
    setCart(rest);
    setClientKey(hasRest ? createClientKey() : null);
    setOrderError(
      hasRest
        ? `Quán đã nhận đơn #${order.id} (${formatPrice(order.total)}) ở lần gửi trước. Giỏ chỉ còn phần bạn thêm sau đó, bạn bấm gửi lần nữa để gọi tiếp nhé.`
        : "Quán đã nhận đơn này ở lần gửi trước, nên phần bạn vừa sửa chưa tới quán. Muốn đổi, bạn báo nhân viên tại quầy nhé.",
    );
  }

  async function submitOrder(event) {
    event.preventDefault();
    // Màn hình gọi món và điện thoại ở trang Cách đặt món hiện đơn vừa gửi ngay tại chỗ, không cần mở ngăn giỏ hàng.
    const showsOwnCart = BARE_PAGES.test(pathname) || Boolean(event.currentTarget.closest("[data-own-cart]"));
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
          toppings,
          clientKey,
          items: cartItems.map((item) => ({
            menuItemId: item.id,
            quantity: item.quantity,
          })),
        }),
      });
      const order = { ...result, clientKey, includesProducts, fulfillment: effectiveFulfillment, table: isAtTable ? table.name : tableNumber };
      setOrders((current) => keepOrder(current, order));
      setCart(EMPTY_CART);
      setNote("");
      setClientKey(null);
      if (!showsOwnCart) setIsOrderPanelOpen(true);
    } catch (requestError) {
      if (requestError.sentOrder) splitFromSent(requestError.sentOrder);
      else setOrderError(requestError.message);
      if (requestError.status === 409) refreshSite();
      if (requestError.tableCode) setTable(null);
    } finally {
      setIsSubmittingOrder(false);
    }
  }

  // Nút giỏ báo đơn khi giỏ trống, hoặc khi có món đã xong cần ra lấy.
  const showsOrder = cartCount === 0 || isOrderReady;

  return (
    <OrderContext.Provider
      value={{
        addToOrder,
        table,
        tableProblem,
        leaveTable: () => setTable(null),
        cartCount,
        activeOrder,
        isOrderPanelOpen,
        setIsOrderPanelOpen,
        // Phần dưới dành cho giỏ hàng (CustomerCart) và màn hình gọi món.
        cart: {
          items: cartItems,
          total: cartTotal,
          updateQuantity,
          clear: () => {
            setCart(EMPTY_CART);
            setOrderError("");
          },
          toppings,
          setToppings: (value) => setCart((current) => setToppings(current, value)),
          note, setNote, customerName, setCustomerName, customerPhone, setCustomerPhone,
          fulfillment: effectiveFulfillment, setFulfillment, tableNumber, setTableNumber,
          isAtTable, isOnlyShopOrder, hasShopProducts,
          submit: submitOrder, isSubmitting: isSubmittingOrder, error: orderError,
          canOrder: orderingOpen, closedMessage: orderingMessage,
          // Giỏ trống thì hiện đơn mới nhất; đang chọn món thì các đơn chờ chỉ còn một dòng nhắc.
          result: cartCount === 0 ? orders.at(-1) ?? null : null,
          waiting: cartCount === 0 ? orders.slice(0, -1) : orders,
          /** Xem xong đơn vừa gửi: chỉ thôi nhớ đơn đã nhận hoặc đã huỷ. */
          finish: () => {
            setOrders((current) => waitingOrders(current));
            setOrderError("");
          },
        },
      }}
    >
      {children}
      {/* Giỏ hàng là của khách, không che nút làm việc ở trang quản trị hay màn hình gọi món. */}
      {(cartCount > 0 || activeOrder) && !WORK_PAGES.test(pathname) && !BARE_PAGES.test(pathname) && (
        <>
          {isOrderPanelOpen && (
            <Drawer className="cart" title={cartCount > 0 ? "Giỏ hàng của bạn" : `Đơn #${orders.at(-1).id}`} onClose={() => setIsOrderPanelOpen(false)}>
              <CustomerCart onMore={() => setIsOrderPanelOpen(false)} />
            </Drawer>
          )}
          {/* Điện thoại: gọi thêm món và xem giỏ đứng cạnh nhau. Máy tính đã có nút Đặt món ở đầu trang. */}
          <div className="order-dock">
            <Link className="order-again" to="/menu" data-plain="" onPointerEnter={loadStationPopup} onClick={openStation}><Icon name="plus" />Gọi thêm</Link>
            <button
              className={`customer-order-toggle${isOrderReady ? " is-ready" : ""}`}
              key={`${cartCount}${activeOrder?.status ?? ""}`}
              type="button"
              aria-expanded={isOrderPanelOpen}
              onClick={() => setIsOrderPanelOpen(true)}
            >
              <Icon name="bag" />
              <span className="cart-line">
                <span>{showsOrder ? `Đơn #${activeOrder.id}` : `Giỏ: ${cartCount} món`}</span>{" "}
                <b>{showsOrder ? SHORT_STATUS[activeOrder.status] ?? "đã gửi" : formatPrice(cartTotal)}</b>
              </span>
            </button>
          </div>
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
