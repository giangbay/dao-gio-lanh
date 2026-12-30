import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { fetchApi } from "../api.js";
import { cartAfterSent, changeQuantity, hasDrinks } from "../utils/cart.js";
import { createClientKey } from "../utils/clientKey.js";
import { TOPPING_PRICE } from "../data/cafe.js";
import { formatPrice } from "../utils/format.js";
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
const FINISHED_STATUSES = ["completed", "cancelled"];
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
  const [cartItems, setCartItems] = useState([]);
  const [toppings, setToppings] = useState(0);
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
    if (saved.orderResult && !FINISHED_STATUSES.includes(saved.orderResult.status)) {
      setOrderResult(saved.orderResult);
    }
    if (typeof saved.customerPhone === "string") setCustomerPhone(saved.customerPhone);
    if (typeof saved.customerName === "string") setCustomerName(saved.customerName);
    if (typeof saved.note === "string") setNote(saved.note);
    if (saved.table?.until > Date.now()) setTable((current) => current ?? saved.table);
    const savedItems = Array.isArray(saved.cartItems) ? saved.cartItems : [];
    if (Number.isSafeInteger(saved.toppings) && hasDrinks(savedItems)) setToppings(Math.max(0, Math.min(20, saved.toppings)));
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
    save({ cartItems, toppings, clientKey, customerName, customerPhone, note, orderResult, table });
  }, [isRestored, cartItems, toppings, clientKey, customerName, customerPhone, note, orderResult, table]);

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

  const addToOrder = useCallback((item, openPanel = false, quantity = 1, extraToppings = 0) => {
    setClientKey((current) => current ?? createClientKey());
    setOrderResult(null);
    setOrderIncludesProducts(false);
    setOrderError("");
    setIsOrderPanelOpen(openPanel);
    if (extraToppings > 0) setToppings((current) => Math.min(current + extraToppings, 20));
    setCartItems((current) => {
      const existingItem = current.find((cartItem) => cartItem.id === item.id);
      if (existingItem) {
        return current.map((cartItem) =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: Math.min(cartItem.quantity + quantity, 20) }
            : cartItem,
        );
      }
      return [...current, { ...item, quantity }];
    });
  }, []);

  function updateQuantity(itemId, quantity) {
    setOrderError("");
    const changed = changeQuantity({ items: cartItems, toppings }, itemId, quantity);
    if (changed.items.length === 0) setIsOrderPanelOpen(false);
    setCartItems(changed.items);
    setToppings(changed.toppings);
  }

  async function submitOrder(event) {
    event.preventDefault();
    // Màn hình gọi món và điện thoại ở trang Cách đặt món hiện đơn vừa gửi ngay tại chỗ, không cần mở ngăn giỏ hàng.
    const showsOwnCart = BARE_PAGES.test(pathname) || Boolean(event.currentTarget.closest("[data-own-cart]"));
    const showSent = (result) => {
      setOrderResult({ ...result, clientKey });
      setOrderIncludesProducts(hasShopProducts);
      setCartItems([]);
      setToppings(0);
      setNote("");
      setClientKey(null);
      if (!showsOwnCart) setIsOrderPanelOpen(true);
    };
    setIsSubmittingOrder(true);
    setOrderError("");
    try {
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
      showSent({ ...result, fulfillment: effectiveFulfillment, table: isAtTable ? table.name : tableNumber });
    } catch (requestError) {
      // Lần gửi trước đã tới quán, chỉ có câu trả lời bị mất, rồi khách đổi giỏ và gửi lại.
      if (requestError.sentOrder) {
        const { items: sentItems, toppings: sentToppings, ...sent } = requestError.sentOrder;
        const left = cartAfterSent({ items: cartItems, toppings }, { items: sentItems, toppings: sentToppings });
        if (left.items.length === 0) {
          showSent({ ...sent, notice: "Quán đã nhận đơn này từ lần gửi trước. Phần bạn vừa đổi chưa tới quán, bạn báo nhân viên ở quầy nhé." });
          return;
        }
        setCartItems(left.items);
        setToppings(left.toppings);
        setClientKey(createClientKey());
        setOrderError(`${requestError.message} Giỏ giờ chỉ còn món gọi thêm, bạn bấm gửi lần nữa nhé.`);
        return;
      }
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
        // Phần dưới dành cho giỏ hàng (CustomerCart) và màn hình gọi món.
        cart: {
          items: cartItems,
          total: cartTotal,
          updateQuantity,
          clear: () => {
            setCartItems([]);
            setToppings(0);
          },
          toppings,
          setToppings: (value) => setToppings(Math.max(0, Math.min(20, value))),
          note, setNote, customerName, setCustomerName, customerPhone, setCustomerPhone,
          fulfillment: effectiveFulfillment, setFulfillment, tableNumber, setTableNumber,
          isAtTable, isOnlyShopOrder, hasShopProducts,
          submit: submitOrder, isSubmitting: isSubmittingOrder, error: orderError,
          canOrder: orderingOpen, closedMessage: orderingMessage,
          result: orderResult, resultHasProducts: orderIncludesProducts,
          finish: () => {
            setOrderResult(null);
            setIsOrderPanelOpen(false);
          },
        },
      }}
    >
      {children}
      {/* Giỏ hàng là của khách, không che nút làm việc ở trang quản trị hay màn hình gọi món. */}
      {(cartCount > 0 || orderResult) && !WORK_PAGES.test(pathname) && !BARE_PAGES.test(pathname) && (
        <>
          {isOrderPanelOpen && (
            <Drawer className="cart" title={orderResult ? `Đơn #${orderResult.id}` : "Giỏ hàng của bạn"} onClose={() => setIsOrderPanelOpen(false)}>
              <CustomerCart />
            </Drawer>
          )}
          {/* Điện thoại: gọi thêm món và xem giỏ đứng cạnh nhau. Máy tính đã có nút Đặt món ở đầu trang. */}
          <div className="order-dock">
            <Link className="order-again" to="/menu" data-plain="" onPointerEnter={loadStationPopup} onClick={openStation}><Icon name="plus" />Gọi thêm</Link>
            <button
              className={`customer-order-toggle${isOrderReady ? " is-ready" : ""}`}
              key={`${cartCount}${orderResult?.status ?? ""}`}
              type="button"
              aria-expanded={isOrderPanelOpen}
              onClick={() => setIsOrderPanelOpen(true)}
            >
              <Icon name="bag" />
              <span className="cart-line">
                <span>{orderResult ? `Đơn #${orderResult.id}` : `Giỏ: ${cartCount} món`}</span>{" "}
                <b>{orderResult ? SHORT_STATUS[orderResult.status] ?? "đã gửi" : formatPrice(cartTotal)}</b>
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
