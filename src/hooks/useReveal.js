import { useEffect } from "react";

/**
 * Các phần tử [data-reveal] nằm dưới màn hình đầu sẽ hiện dần khi cuộn tới.
 * Phần đang nhìn thấy lúc mở trang không bị ẩn, nên trang không nhấp nháy và không chậm đi.
 */
export function useReveal() {
  useEffect(() => {
    const main = document.querySelector(".app-main");
    if (!main || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const seen = new WeakSet();
    const observer = new IntersectionObserver(
      (entries) => entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        target.classList.add("is-revealed");
        target.classList.remove("is-waiting");
        observer.unobserve(target);
      }),
      { root: main, rootMargin: "0px 0px -8% 0px" },
    );
    const watch = () => {
      const fold = main.getBoundingClientRect().bottom;
      main.querySelectorAll("[data-reveal]").forEach((element) => {
        if (seen.has(element)) return;
        seen.add(element);
        if (element.getBoundingClientRect().top < fold) return;
        element.classList.add("is-waiting");
        observer.observe(element);
      });
    };
    watch();
    const mutations = new MutationObserver(watch);
    mutations.observe(main, { childList: true, subtree: true });
    return () => {
      mutations.disconnect();
      observer.disconnect();
    };
  }, []);
}
