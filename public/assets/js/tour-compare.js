(() => {
  const STORAGE_KEY = "tuanvivu_compare_tours";
  const MAX_ITEMS = 3;

  const escapeHtml = (str = "") =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const formatVND = (val = 0) => `${Number(val || 0).toLocaleString("vi-VN")} đ`;

  const getList = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((i) => i && i.tourId).slice(0, MAX_ITEMS) : [];
    } catch (e) {
      return [];
    }
  };

  const saveList = (list) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify((list || []).slice(0, MAX_ITEMS)));
    } catch (e) {
      // Ignore storage errors
    }
  };

  const notify = (icon, title, text) => {
    if (window.Swal) {
      Swal.fire({
        icon,
        title,
        text,
        timer: 2200,
        showConfirmButton: false
      });
    } else if (text) {
      alert(`${title}: ${text}`);
    }
  };

  const isComparePage = () => window.location.pathname === "/tour/compare";

  // Sync all [data-compare-tour] buttons on page
  const syncButtons = () => {
    const selectedIds = new Set(getList().map((i) => String(i.tourId)));
    document.querySelectorAll("[data-compare-tour]").forEach((btn) => {
      try {
        const data = JSON.parse(btn.dataset.compareTour);
        const isActive = selectedIds.has(String(data.tourId));
        btn.classList.toggle("active", isActive);
        if (btn.classList.contains("tc-detail-compare-btn")) {
          btn.innerHTML = isActive
            ? `<i class="fa-solid fa-check"></i> Đang trong danh sách so sánh`
            : `<i class="fa-solid fa-scale-balanced"></i> So sánh với tour khác`;
        } else if (btn.classList.contains("tc-tp-btn")) {
          btn.innerHTML = isActive
            ? `<i class="fa-solid fa-check"></i><span>Đã chọn</span>`
            : `<i class="fa-solid fa-scale-balanced"></i><span>So sánh</span>`;
        } else {
          btn.innerHTML = isActive
            ? `<i class="fa-solid fa-check"></i><span>Đang so sánh</span>`
            : `<i class="fa-solid fa-plus"></i><span>So sánh</span>`;
        }
      } catch (e) {
        // Ignore invalid JSON
      }
    });
  };

  // Global Sticky Floating Compare Tray
  const ensureTrayEl = () => {
    let tray = document.getElementById("tc-floating-tray");
    if (!tray) {
      tray = document.createElement("div");
      tray.id = "tc-floating-tray";
      tray.className = "tc-tray";
      document.body.appendChild(tray);
    }
    return tray;
  };

  const renderTray = () => {
    if (isComparePage()) {
      const existing = document.getElementById("tc-floating-tray");
      if (existing) existing.classList.remove("visible");
      return;
    }

    const list = getList();
    const tray = ensureTrayEl();
    if (list.length === 0) {
      tray.classList.remove("visible");
      tray.innerHTML = "";
      return;
    }

    const slotsHtml = [0, 1, 2]
      .map((idx) => {
        const item = list[idx];
        if (!item) {
          return `<div class="tc-tray-slot empty"><i class="fa-solid fa-plus" style="margin-right: 5px;"></i>Chọn thêm tour</div>`;
        }
        return `
          <div class="tc-tray-slot">
            <img src="${escapeHtml(item.avatar || "/assets/images/product-1.jpg")}" alt="${escapeHtml(item.name)}">
            <div class="tc-tray-slot__meta">
              <div class="tc-tray-slot__name">${escapeHtml(item.name)}</div>
              <div class="tc-tray-slot__price">${formatVND(item.priceNewAdult)}</div>
            </div>
            <button class="tc-tray-slot__remove" type="button" data-tc-tray-remove="${escapeHtml(item.tourId)}" aria-label="Bỏ tour">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        `;
      })
      .join("");

    const idsQuery = list.map((i) => encodeURIComponent(i.tourId)).join(",");

    tray.innerHTML = `
      <div class="tc-tray-inner">
        <div class="tc-tray-slots">${slotsHtml}</div>
        <div class="tc-tray-actions">
          <button class="tc-btn-ghost" type="button" id="tc-tray-clear">Xóa hết</button>
          <a class="tc-btn-primary" href="/tour/compare?ids=${idsQuery}">
            <i class="fa-solid fa-scale-balanced"></i>
            <span>So sánh (${list.length}/${MAX_ITEMS})</span>
          </a>
        </div>
      </div>
    `;
    tray.classList.add("visible");

    tray.querySelectorAll("[data-tc-tray-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeTour(btn.dataset.tcTrayRemove);
      });
    });

    document.getElementById("tc-tray-clear")?.addEventListener("click", () => {
      clearAll();
    });
  };

  const toggleTour = (tourObj) => {
    if (!tourObj || !tourObj.tourId) return;
    const list = getList();
    const existIdx = list.findIndex((i) => String(i.tourId) === String(tourObj.tourId));

    if (existIdx !== -1) {
      list.splice(existIdx, 1);
      saveList(list);
      syncButtons();
      renderTray();
      return false;
    }

    if (list.length >= MAX_ITEMS) {
      notify(
        "warning",
        "Đã đạt giới hạn 3 tour",
        "Vui lòng bỏ bớt 1 tour trong thanh so sánh trước khi thêm tour mới."
      );
      return null;
    }

    list.push({
      tourId: String(tourObj.tourId),
      slug: String(tourObj.slug || ""),
      name: String(tourObj.name || ""),
      avatar: String(tourObj.avatar || "/assets/images/product-1.jpg"),
      priceNewAdult: Number(tourObj.priceNewAdult || 0),
      time: String(tourObj.time || "")
    });
    saveList(list);
    syncButtons();
    renderTray();
    return true;
  };

  const removeTour = (tourId) => {
    const filtered = getList().filter((i) => String(i.tourId) !== String(tourId));
    saveList(filtered);
    syncButtons();
    renderTray();
    if (isComparePage() && typeof window.__tcReloadPageTable === "function") {
      window.__tcReloadPageTable();
    }
  };

  const clearAll = () => {
    saveList([]);
    syncButtons();
    renderTray();
    if (isComparePage() && typeof window.__tcReloadPageTable === "function") {
      window.__tcReloadPageTable();
    }
  };

  // Global delegated click listener for any [data-compare-tour]
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-compare-tour]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      const tourObj = JSON.parse(btn.dataset.compareTour);
      const added = toggleTour(tourObj);
      if (isComparePage() && added !== null && typeof window.__tcReloadPageTable === "function") {
        window.__tcReloadPageTable();
      }
    } catch (err) {
      console.error("Invalid compare payload:", err);
    }
  });

  window.TuanViVuCompare = {
    getList,
    toggleTour,
    removeTour,
    clearAll,
    syncButtons,
    renderTray
  };

  syncButtons();
  renderTray();

  // ======================================================
  // DEDICATED /tour/compare PAGE CONTROLLER
  // ======================================================
  const tableWrap = document.getElementById("tc-table-wrap");
  if (!tableWrap) return;

  let currentCompare = null;
  try {
    const initialEl = document.getElementById("tc-initial-data");
    if (initialEl && initialEl.textContent.trim()) {
      currentCompare = JSON.parse(initialEl.textContent);
    }
  } catch (e) {
    currentCompare = null;
  }

  const partyState = {
    adults: currentCompare?.party?.adults || 1,
    children: currentCompare?.party?.children || 0,
    baby: currentCompare?.party?.baby || 0
  };

  const syncPartyDisplay = () => {
    const a = document.getElementById("tc-party-adults");
    const c = document.getElementById("tc-party-children");
    const b = document.getElementById("tc-party-baby");
    if (a) a.textContent = partyState.adults;
    if (c) c.textContent = partyState.children;
    if (b) b.textContent = partyState.baby;
  };

  const applyDiffFilter = () => {
    const diffOnly = Boolean(document.getElementById("tc-diff-only")?.checked);
    const flags = currentCompare?.diffFlags || {};
    tableWrap.querySelectorAll("tr[data-diff-key]").forEach((row) => {
      const key = row.dataset.diffKey;
      const shouldHide = diffOnly && currentCompare?.items?.length >= 2 && flags[key] === false;
      row.classList.toggle("tc-row--same-hidden", shouldHide);
    });
  };

  const addCompareTourToCart = (tourId) => {
    const tour = (currentCompare?.items || []).find((i) => String(i.tourId) === String(tourId));
    if (!tour || tour.isOutOfStock) return;

    try {
      const cart = JSON.parse(localStorage.getItem("cart") || "[]");
      const cartItem = {
        tourId: tour.tourId,
        quantityAdult: partyState.adults,
        quantityChildren: partyState.children,
        quantityBaby: partyState.baby,
        locationFrom: tour.locationFrom || "",
        checked: true
      };

      const existIdx = cart.findIndex((item) => item.tourId === tour.tourId);
      if (existIdx !== -1) {
        cart[existIdx] = cartItem;
      } else {
        cart.push(cartItem);
      }

      localStorage.setItem("cart", JSON.stringify(cart));
      const miniCart = document.querySelector("[mini-cart]");
      if (miniCart) miniCart.textContent = cart.length;

      if (window.Swal) {
        Swal.fire({
          icon: "success",
          title: "Đã thêm vào giỏ hàng!",
          html: `<strong>${escapeHtml(tour.name)}</strong> (${cartItem.quantityAdult} người lớn${cartItem.quantityChildren > 0 ? `, ${cartItem.quantityChildren} trẻ em` : ""})`,
          showCancelButton: true,
          confirmButtonText: "Đến giỏ hàng",
          cancelButtonText: "Xem tiếp bảng so sánh",
          confirmButtonColor: "#0F766E"
        }).then((res) => {
          if (res.isConfirmed) {
            window.location.href = "/cart";
          }
        });
      } else {
        window.location.href = "/cart";
      }
    } catch (err) {
      console.error("Add to cart error:", err);
    }
  };

  const bindSearchInputs = () => {
    tableWrap.querySelectorAll("[data-tc-search]").forEach((input) => {
      const resultsBox = input.parentElement.querySelector("[data-tc-search-results]");
      if (!resultsBox) return;

      let debounceTimer = null;
      const runSearch = async (queryText) => {
        try {
          const exclude = getList().map((i) => i.tourId).join(",");
          const res = await fetch(
            `/tour/compare/search?q=${encodeURIComponent(queryText)}&exclude=${encodeURIComponent(exclude)}`
          );
          const data = await res.json();
          const tours = data.tours || [];
          if (tours.length === 0) {
            resultsBox.innerHTML = `<div style="padding: 12px; font-size: 12.5px; color: #78716C; text-align: center;">Không tìm thấy tour phù hợp</div>`;
          } else {
            resultsBox.innerHTML = tours
              .map(
                (t) => `
                <button class="tc-search-item" type="button" data-tc-pick="${escapeHtml(
                  JSON.stringify({
                    tourId: t.tourId,
                    slug: t.slug,
                    name: t.name,
                    avatar: t.avatar,
                    priceNewAdult: t.priceNewAdult,
                    time: t.time
                  })
                )}">
                  <img src="${escapeHtml(t.avatar)}" alt="${escapeHtml(t.name)}">
                  <div style="flex: 1; min-width: 0;">
                    <div style="font-size: 12.5px; font-weight: 700; color: #1F2933; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(t.name)}</div>
                    <div style="font-size: 11.5px; color: #0F766E; font-weight: 600;">${formatVND(t.priceNewAdult)} · ${escapeHtml(t.time)}</div>
                  </div>
                </button>
              `
              )
              .join("");
          }
          resultsBox.classList.add("open");

          resultsBox.querySelectorAll("[data-tc-pick]").forEach((pickBtn) => {
            pickBtn.addEventListener("click", () => {
              const obj = JSON.parse(pickBtn.dataset.tcPick);
              resultsBox.classList.remove("open");
              toggleTour(obj);
              reloadFromState();
            });
          });
        } catch (err) {
          console.error(err);
        }
      };

      input.addEventListener("focus", () => {
        runSearch(input.value.trim());
      });

      input.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          runSearch(input.value.trim());
        }, 220);
      });

      document.addEventListener("click", (e) => {
        if (!input.parentElement.contains(e.target)) {
          resultsBox.classList.remove("open");
        }
      });
    });
  };

  const bindTableActions = () => {
    tableWrap.querySelectorAll("[data-tc-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        removeTour(btn.dataset.tcRemove);
      });
    });
    tableWrap.querySelectorAll("[data-tc-book]").forEach((btn) => {
      btn.addEventListener("click", () => {
        addCompareTourToCart(btn.dataset.tcBook);
      });
    });
    bindSearchInputs();
    applyDiffFilter();
  };

  const renderCompareTable = (data) => {
    currentCompare = data;
    const items = data?.items || [];
    const highlights = data?.highlights || {};

    if (items.length === 0) {
      tableWrap.innerHTML = `
        <div class="tc-empty-card">
          <div class="tc-empty-icon"><i class="fa-solid fa-scale-balanced"></i></div>
          <h2 style="margin: 0 0 8px; font-size: 20px; color: #1F2933;">Chưa có tour nào trong bảng so sánh</h2>
          <p style="margin: 0 auto 18px; max-width: 480px; color: #52606D; font-size: 14px;">
            Hãy bấm "+ So sánh" trên thẻ tour bất kỳ hoặc tìm nhanh tối đa 3 tour ngay bên dưới để đặt lên bàn cân.
          </p>
          <div class="tc-search-input-wrap" style="max-width: 420px; margin: 0 auto;">
            <i class="fa-solid fa-magnifying-glass tc-search-icon"></i>
            <input class="tc-search-input" type="text" placeholder="Tìm tour để thêm vào so sánh..." data-tc-search>
            <div class="tc-search-results" data-tc-search-results></div>
          </div>
        </div>
      `;
      bindTableActions();
      return;
    }

    const showAddCol = items.length < MAX_ITEMS;
    const totalCols = items.length + 1 + (showAddCol ? 1 : 0);

    const headCols = items
      .map(
        (tour) => `
        <th class="tc-col-tour">
          <div class="tc-head-tour">
            <div class="tc-head-tour__img-wrap">
              <a href="/tour/detail/${escapeHtml(tour.slug)}">
                <img src="${escapeHtml(tour.avatar)}" alt="${escapeHtml(tour.name)}">
              </a>
              <button class="tc-head-remove" type="button" data-tc-remove="${escapeHtml(tour.tourId)}" title="Bỏ khỏi so sánh">
                <i class="fa-solid fa-xmark"></i>
              </button>
            </div>
            <a class="tc-head-tour__name" href="/tour/detail/${escapeHtml(tour.slug)}">${escapeHtml(tour.name)}</a>
            <div class="tc-head-tour__actions">
              <a class="tc-btn-ghost" href="/tour/detail/${escapeHtml(tour.slug)}">Chi tiết</a>
              <button class="tc-btn-primary" type="button" data-tc-book="${escapeHtml(tour.tourId)}" ${tour.isOutOfStock ? "disabled" : ""}>
                <i class="fa-solid fa-cart-plus"></i>${tour.isOutOfStock ? "Hết chỗ" : "Đặt tour"}
              </button>
            </div>
          </div>
        </th>
      `
      )
      .join("");

    const addSlotHead = showAddCol
      ? `
        <th class="tc-col-tour">
          <div class="tc-add-slot">
            <div style="font-weight: 700; font-size: 13.5px; color: #1F2933;">
              <i class="fa-solid fa-plus-circle" style="color: #0F766E; margin-right: 6px;"></i>
              Thêm tour đối chiếu (${items.length}/${MAX_ITEMS})
            </div>
            <div class="tc-search-input-wrap">
              <i class="fa-solid fa-magnifying-glass tc-search-icon"></i>
              <input class="tc-search-input" type="text" placeholder="Tìm theo tên hoặc điểm đến..." data-tc-search>
              <div class="tc-search-results" data-tc-search-results></div>
            </div>
            <span style="font-size: 12px; color: #78716C;">Gõ ví dụ: Phú Quốc, Sapa, Đà Nẵng...</span>
          </div>
        </th>
      `
      : "";

    const emptyDashCell = showAddCol ? "<td>—</td>" : "";

    tableWrap.innerHTML = `
      <div class="tc-table-card">
        <div class="tc-table-scroll">
          <table class="tc-table">
            <thead>
              <tr>
                <th class="tc-col-label">Thông tin chung</th>
                ${headCols}
                ${addSlotHead}
              </tr>
            </thead>
            <tbody>
              <tr class="tc-section-row"><td colspan="${totalCols}">Chi phí &amp; Ưu đãi</td></tr>
              <tr data-diff-key="priceAdult">
                <td class="tc-col-label">Giá người lớn / khách</td>
                ${items
                  .map(
                    (tour) => `
                  <td>
                    <div class="tc-price-strong">${formatVND(tour.priceNewAdult)}</div>
                    ${
                      tour.discountPercent > 0
                        ? `<div style="margin-top: 4px;"><span class="tc-price-old">${formatVND(tour.priceAdult)}</span><span class="tc-discount-tag">-${tour.discountPercent}%</span></div>`
                        : ""
                    }
                  </td>
                `
                  )
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="estimatedTotal">
                <td class="tc-col-label">Tổng ước tính cả đoàn</td>
                ${items
                  .map((tour) => {
                    const isBest = items.length > 1 && highlights.bestPriceTourId === tour.tourId;
                    return `
                    <td class="${isBest ? "tc-cell--best" : ""}">
                      <div class="tc-price-strong">${formatVND(tour.estimatedGroupTotal)}</div>
                      ${isBest ? `<span class="tc-best-pill"><i class="fa-solid fa-trophy"></i> Giá tốt nhất</span>` : ""}
                    </td>
                  `;
                  })
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr class="tc-section-row"><td colspan="${totalCols}">Hành trình &amp; Phương tiện</td></tr>
              <tr data-diff-key="time">
                <td class="tc-col-label">Thời lượng</td>
                ${items.map((tour) => `<td>${escapeHtml(tour.time)}</td>`).join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="departureDate">
                <td class="tc-col-label">Ngày khởi hành</td>
                ${items
                  .map((tour) => {
                    const isEarliest = items.length > 1 && highlights.earliestDepartureTourId === tour.tourId;
                    return `
                    <td class="${isEarliest ? "tc-cell--best" : ""}">
                      <strong>${escapeHtml(tour.departureDateFormat)}</strong>
                      ${isEarliest ? `<div><span class="tc-best-pill"><i class="fa-regular fa-calendar-check"></i> Khởi hành sớm nhất</span></div>` : ""}
                    </td>
                  `;
                  })
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="locationFrom">
                <td class="tc-col-label">Khởi hành từ</td>
                ${items.map((tour) => `<td>${escapeHtml(tour.locationFromName)}</td>`).join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="locations">
                <td class="tc-col-label">Điểm tham quan</td>
                ${items
                  .map(
                    (tour) =>
                      `<td>${tour.locations?.length ? escapeHtml(tour.locations.join(", ")) : "Đang cập nhật"}</td>`
                  )
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="vehicle">
                <td class="tc-col-label">Phương tiện</td>
                ${items.map((tour) => `<td>${escapeHtml(tour.vehicle)}</td>`).join("")}
                ${emptyDashCell}
              </tr>
              <tr class="tc-section-row"><td colspan="${totalCols}">Đánh giá &amp; Chỗ trống</td></tr>
              <tr data-diff-key="rating">
                <td class="tc-col-label">Đánh giá khách hàng</td>
                ${items
                  .map((tour) => {
                    const isTop = items.length > 1 && highlights.topRatedTourId === tour.tourId;
                    return `
                    <td class="${isTop ? "tc-cell--best" : ""}">
                      <span style="font-weight: 700;"><i class="fa-solid fa-star" style="color: #F59E0B; margin-right: 4px;"></i>${escapeHtml(String(tour.ratingAverage))} / 5.0</span>
                      <span style="color: #64748B; font-size: 12px;"> (${escapeHtml(String(tour.ratingQuantity))} đánh giá)</span>
                      ${isTop ? `<div><span class="tc-best-pill tc-best-pill--amber"><i class="fa-solid fa-award"></i> Đánh giá cao nhất</span></div>` : ""}
                    </td>
                  `;
                  })
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="stock">
                <td class="tc-col-label">Số chỗ còn nhận</td>
                ${items
                  .map((tour) => {
                    const isMost = items.length > 1 && highlights.mostStockTourId === tour.tourId;
                    return `
                    <td class="${isMost ? "tc-cell--best" : ""}">
                      ${
                        tour.stockAdult <= 0
                          ? `<span class="tc-stock-out">Tạm hết chỗ người lớn</span>`
                          : `<span>${escapeHtml(String(tour.stockAdult))} người lớn · ${escapeHtml(String(tour.stockChildren))} trẻ em</span>`
                      }
                      ${isMost ? `<div><span class="tc-best-pill"><i class="fa-solid fa-users"></i> Nhiều chỗ nhất</span></div>` : ""}
                    </td>
                  `;
                  })
                  .join("")}
                ${emptyDashCell}
              </tr>
              <tr data-diff-key="schedules">
                <td class="tc-col-label">Điểm nhấn lịch trình</td>
                ${items
                  .map((tour) =>
                    tour.schedulesSummary?.length
                      ? `<td><ul class="tc-sched-list">${tour.schedulesSummary
                          .map((s) => `<li>${escapeHtml(s)}</li>`)
                          .join("")}</ul></td>`
                      : `<td><span style="color: #78716C;">Xem chi tiết trong trang tour</span></td>`
                  )
                  .join("")}
                ${emptyDashCell}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
    bindTableActions();
  };

  const reloadFromState = async () => {
    const ids = getList().map((i) => i.tourId);
    const nextUrl =
      ids.length > 0
        ? `/tour/compare?ids=${ids.map(encodeURIComponent).join(",")}`
        : "/tour/compare";
    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, "", nextUrl);
    }

    if (ids.length === 0) {
      renderCompareTable({ party: partyState, items: [], highlights: {}, diffFlags: {} });
      return;
    }

    try {
      const url = `/tour/compare/data?ids=${ids.map(encodeURIComponent).join(",")}&adults=${partyState.adults}&children=${partyState.children}&baby=${partyState.baby}`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.code === "success" && json.compare) {
        // Keep localStorage synced with active DB items
        saveList(
          json.compare.items.map((t) => ({
            tourId: t.tourId,
            slug: t.slug,
            name: t.name,
            avatar: t.avatar,
            priceNewAdult: t.priceNewAdult,
            time: t.time
          }))
        );
        syncButtons();
        renderCompareTable(json.compare);
      }
    } catch (err) {
      console.error("Failed to reload compare table:", err);
    }
  };

  window.__tcReloadPageTable = reloadFromState;

  // On initial page load: sync URL <-> localStorage cleanly
  if (currentCompare?.items?.length > 0) {
    saveList(
      currentCompare.items.map((t) => ({
        tourId: t.tourId,
        slug: t.slug,
        name: t.name,
        avatar: t.avatar,
        priceNewAdult: t.priceNewAdult,
        time: t.time
      }))
    );
    syncButtons();
    bindTableActions();
  } else {
    const saved = getList();
    if (saved.length > 0) {
      reloadFromState();
    } else {
      bindTableActions();
    }
  }

  // Party steppers
  document.querySelectorAll("[data-tc-party]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const field = btn.dataset.tcParty;
      const delta = parseInt(btn.dataset.delta, 10) || 0;
      const min = field === "adults" ? 1 : 0;
      partyState[field] = Math.min(30, Math.max(min, (partyState[field] || 0) + delta));
      syncPartyDisplay();
      reloadFromState();
    });
  });

  document.getElementById("tc-diff-only")?.addEventListener("change", applyDiffFilter);
  document.getElementById("tc-clear-all-btn")?.addEventListener("click", clearAll);

  document.getElementById("tc-share-btn")?.addEventListener("click", async () => {
    const ids = getList().map((i) => i.tourId);
    if (ids.length === 0) {
      notify("info", "Chưa có tour để chia sẻ", "Hãy chọn ít nhất 1 tour vào bảng so sánh.");
      return;
    }
    const shareUrl = `${window.location.origin}/tour/compare?ids=${ids.map(encodeURIComponent).join(",")}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      notify("success", "Đã sao chép link so sánh!", shareUrl);
    } catch (e) {
      prompt("Sao chép liên kết so sánh tour:", shareUrl);
    }
  });
})();
