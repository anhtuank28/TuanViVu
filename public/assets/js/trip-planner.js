(() => {
  const form = document.getElementById("trip-planner-form");
  if (!form) return;

  const resultPanel = document.getElementById("tp-result-panel");
  const submitBtn = document.getElementById("tp-submit-btn");
  const budgetInput = document.getElementById("tp-budget");
  const budgetDisplay = document.getElementById("tp-budget-display");
  const destinationInput = document.getElementById("tp-destination");
  const departureSelect = document.getElementById("tp-departure");
  const daysInput = document.getElementById("tp-days");
  const adultsInput = document.getElementById("tp-adults");
  const childrenInput = document.getElementById("tp-children");
  const noteInput = document.getElementById("tp-note");

  const RECENT_STORAGE_KEY = "tuanvivu_ai_recent_plans";

  const escapeHtml = (str = "") => {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  const formatVND = (num = 0) => `${Number(num || 0).toLocaleString("vi-VN")} đ`;

  const clearActivePreset = () => {
    document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
  };

  // Sync stepper display with hidden inputs
  const setStepperValue = (name, val) => {
    const input = document.getElementById(`tp-${name}`);
    const display = document.getElementById(`tp-${name}-display`);
    if (!input || !display) return;
    const min = parseInt(input.min, 10) || 0;
    const max = parseInt(input.max, 10) || 30;
    const parsed = parseInt(val, 10);
    const clamped = Math.min(max, Math.max(min, Number.isNaN(parsed) ? min : parsed));
    input.value = clamped;
    display.textContent = clamped;

    const minusBtn = form.querySelector(`[data-step-target='${name}'][data-step-delta='-1']`);
    const plusBtn = form.querySelector(`[data-step-target='${name}'][data-step-delta='1']`);
    if (minusBtn) minusBtn.disabled = clamped <= min;
    if (plusBtn) plusBtn.disabled = clamped >= max;
  };

  ["days", "adults", "children"].forEach((name) => {
    const input = document.getElementById(`tp-${name}`);
    if (input) setStepperValue(name, input.value);
  });

  document.querySelectorAll("[data-step-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.stepTarget;
      const delta = parseInt(btn.dataset.stepDelta, 10) || 0;
      const input = document.getElementById(`tp-${target}`);
      if (!input) return;
      setStepperValue(target, (parseInt(input.value, 10) || 0) + delta);
      clearActivePreset();
    });
  });

  // Sync budget slider & chips
  const syncBudgetUI = () => {
    const val = parseInt(budgetInput.value, 10) || 10000000;
    const min = parseInt(budgetInput.min, 10) || 2000000;
    const max = parseInt(budgetInput.max, 10) || 60000000;
    const pct = Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100));
    budgetInput.style.background = `linear-gradient(to right, #0F766E 0%, #0F766E ${pct}%, #E7E5E4 ${pct}%, #E7E5E4 100%)`;

    if (budgetDisplay) budgetDisplay.textContent = formatVND(val);
    document.querySelectorAll("[data-budget-chip]").forEach((btn) => {
      btn.classList.toggle("active", parseInt(btn.dataset.budgetChip, 10) === val);
    });
  };

  document.querySelectorAll("[data-budget-chip]").forEach((btn) => {
    btn.addEventListener("click", () => {
      budgetInput.value = btn.dataset.budgetChip;
      syncBudgetUI();
      clearActivePreset();
    });
  });

  budgetInput?.addEventListener("input", () => {
    syncBudgetUI();
    clearActivePreset();
  });
  syncBudgetUI();

  // Destination chips
  const syncDestChips = () => {
    const current = (destinationInput?.value || "").trim().toLowerCase();
    document.querySelectorAll("[data-dest-chip]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.destChip.toLowerCase() === current);
    });
  };

  document.querySelectorAll("[data-dest-chip]").forEach((btn) => {
    btn.addEventListener("click", () => {
      destinationInput.value = btn.dataset.destChip;
      syncDestChips();
      clearActivePreset();
    });
  });

  destinationInput?.addEventListener("input", () => {
    syncDestChips();
    clearActivePreset();
  });

  // 1-Click Inspiration Presets
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      try {
        clearActivePreset();
        btn.classList.add("active");

        const preset = JSON.parse(btn.dataset.preset);
        if (preset.destination !== undefined) {
          destinationInput.value = preset.destination;
          syncDestChips();
        }
        if (preset.days !== undefined) setStepperValue("days", preset.days);
        if (preset.adults !== undefined) setStepperValue("adults", preset.adults);
        if (preset.children !== undefined) setStepperValue("children", preset.children);
        if (preset.budget !== undefined) {
          budgetInput.value = preset.budget;
          syncBudgetUI();
        }
        if (preset.pace) {
          const paceRadio = form.querySelector(`input[name='pace'][value='${preset.pace}']`);
          if (paceRadio) paceRadio.checked = true;
        }
        if (Array.isArray(preset.styles)) {
          form.querySelectorAll("input[name='styles']").forEach((cb) => {
            cb.checked = preset.styles.includes(cb.value);
          });
        }
        if (preset.note !== undefined) noteInput.value = preset.note;
        form.dispatchEvent(new Event("submit", { cancelable: true }));
      } catch (e) {
        console.error(e);
      }
    });
  });

  // Recent history in localStorage
  const saveRecentToLocal = (planPayload) => {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]");
      const filtered = list.filter((item) => item.shareCode !== planPayload.shareCode);
      filtered.unshift({
        shareCode: planPayload.shareCode,
        title: planPayload.planData?.title || "Lịch trình du lịch",
        shareUrl: planPayload.shareUrl
      });
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(filtered.slice(0, 3)));
      renderLocalRecent();
    } catch (e) {
      // Ignore storage errors
    }
  };

  const renderLocalRecent = () => {
    const container = document.getElementById("tp-local-recent-list");
    if (!container) return;
    try {
      const serverCodes = new Set(
        Array.from(document.querySelectorAll("[data-server-share-code]")).map((el) => el.dataset.serverShareCode)
      );
      const list = JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || "[]").filter(
        (item) => !serverCodes.has(item.shareCode)
      );
      if (list.length === 0 && serverCodes.size === 0) {
        container.innerHTML = `<p style="font-size: 12px; color: #78716C; margin: 0;">Chưa có lịch trình gần đây.</p>`;
        return;
      }
      if (list.length === 0) {
        container.innerHTML = "";
        return;
      }
      container.innerHTML = list
        .slice(0, 3)
        .map(
          (item) => `
          <a class="tp-history-link" href="${escapeHtml(item.shareUrl)}">
            <span style="font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 210px;">${escapeHtml(item.title)}</span>
            <span style="font-size: 11px; color: #78716C;">${escapeHtml(item.shareCode)}</span>
          </a>
        `
        )
        .join("");
    } catch (e) {
      // Ignore
    }
  };

  renderLocalRecent();

  // Loading progress animation
  let loadingTimer = null;
  const showLoadingState = () => {
    resultPanel.innerHTML = `
      <div class="tp-surface tp-loading-card">
        <div class="tp-pulse-ring">
          <i class="fa-solid fa-compass fa-spin"></i>
        </div>
        <h3 style="margin: 0 0 6px; font-size: 19px; font-weight: 700; color: #1C1917;">Đang sắp xếp lịch trình cho bạn</h3>
        <p style="margin: 0; font-size: 13.5px; color: #57534E;">Đang đối chiếu dữ liệu tour thực tế và phân bổ ngân sách</p>
        <div class="tp-progress-list">
          <div class="tp-progress-item active" data-step="1">
            <i class="fa-solid fa-magnifying-glass"></i>
            <span>1. Tìm tour & điểm khởi hành phù hợp</span>
          </div>
          <div class="tp-progress-item" data-step="2">
            <i class="fa-solid fa-coins"></i>
            <span>2. Tính toán chi phí dự kiến</span>
          </div>
          <div class="tp-progress-item" data-step="3">
            <i class="fa-regular fa-map"></i>
            <span>3. Hoàn thiện lịch trình từng ngày</span>
          </div>
        </div>
      </div>
    `;

    let currentStep = 1;
    clearInterval(loadingTimer);
    loadingTimer = setInterval(() => {
      currentStep = Math.min(3, currentStep + 1);
      const steps = resultPanel.querySelectorAll(".tp-progress-item");
      steps.forEach((el) => {
        const s = parseInt(el.dataset.step, 10);
        el.classList.toggle("done", s < currentStep);
        el.classList.toggle("active", s === currentStep);
      });
    }, 1100);
  };

  // Add tour directly to existing localStorage cart
  const addTourToCart = (tour, adults, children) => {
    try {
      const cart = JSON.parse(localStorage.getItem("cart") || "[]");
      const cartItem = {
        tourId: tour.tourId,
        quantityAdult: Math.max(1, Number(adults) || 1),
        quantityChildren: Math.max(0, Number(children) || 0),
        quantityBaby: 0,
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
          html: `Tour <strong>${escapeHtml(tour.name)}</strong> (${cartItem.quantityAdult} người lớn${cartItem.quantityChildren > 0 ? `, ${cartItem.quantityChildren} trẻ em` : ""}) đã sẵn sàng.`,
          showCancelButton: true,
          confirmButtonText: "Đến giỏ hàng ngay",
          cancelButtonText: "Xem tiếp lịch trình",
          confirmButtonColor: "#0F766E"
        }).then((res) => {
          if (res.isConfirmed) {
            window.location.href = "/cart";
          }
        });
      } else {
        window.location.href = "/cart";
      }
    } catch (e) {
      console.error("Add to cart error:", e);
    }
  };

  // Render Clean & Easy-to-Follow Plan Result
  const renderPlanResult = (payload) => {
    clearInterval(loadingTimer);
    const { shareCode, shareUrl, preferences, planData, matchedTours = [], aiMeta = {} } = payload;
    const budget = planData.budgetBreakdown || {};
    const totalEst = Math.max(1, Number(budget.totalEstimated) || 1);
    const pctTour = Math.round(((budget.tourCost || 0) / totalEst) * 100);
    const pctFood = Math.round(((budget.foodAndDrink || 0) / totalEst) * 100);
    const pctTransport = Math.round(((budget.transportAndTickets || 0) / totalEst) * 100);
    const pctContingency = Math.max(0, 100 - pctTour - pctFood - pctTransport);

    const engineBadge = aiMeta.isFallback
      ? `<span class="tp-badge tp-badge--amber"><i class="fa-solid fa-bolt"></i> Gợi ý thông minh</span>`
      : `<span class="tp-badge tp-badge--teal"><i class="fa-solid fa-wand-magic-sparkles"></i> Thiết kế bởi AI</span>`;

    const departureNotice = planData.departureNotice || { hasMismatch: false };
    const departureNoticeHtml = departureNotice.hasMismatch
      ? `
        <div class="tp-departure-notice">
          <i class="fa-solid fa-circle-exclamation"></i>
          <div>
            <strong>Chưa có tour khởi hành từ ${escapeHtml(departureNotice.selectedCityName || preferences.departureCityName)}</strong>
            <span>${escapeHtml(departureNotice.message)}</span>
          </div>
        </div>
      `
      : "";

    const matchedToursHtml =
      matchedTours.length > 0
        ? matchedTours
            .map((t, idx) => {
              const isDifferentDeparture =
                preferences.departureCityId && t.locationFrom && String(t.locationFrom) !== String(preferences.departureCityId);
              const isOutOfStock = Number(t.stockAdult || 0) < (Number(preferences.adults) || 1);
              const departureMetaHtml = isDifferentDeparture
                ? `<span class="tp-alt-depart"><i class="fa-solid fa-plane-departure"></i> Từ ${escapeHtml(t.locationFromName)}</span>`
                : `<span><i class="fa-solid fa-location-dot"></i> Từ ${escapeHtml(t.locationFromName)}</span>`;
              const stockHtml = isOutOfStock
                ? `<span class="tp-alt-depart"><i class="fa-solid fa-circle-xmark"></i> ${Number(t.stockAdult || 0) <= 0 ? "Tạm hết chỗ" : `Chỉ còn ${escapeHtml(String(t.stockAdult))} chỗ`}</span>`
                : `<span><i class="fa-solid fa-users"></i> Còn ${escapeHtml(String(t.stockAdult))} chỗ</span>`;

              return `
          <div class="tp-tour-showcase">
            <div class="tp-tour-thumb">
              <a href="/tour/detail/${escapeHtml(t.slug)}">
                <img src="${escapeHtml(t.avatar || "/assets/images/product-1.jpg")}" alt="${escapeHtml(t.name)}">
              </a>
              <span class="tp-score-pill">Phù hợp ${escapeHtml(String(t.matchScore || 90))}%</span>
            </div>
            <div class="tp-tour-info">
              <div>
                <h4 class="tp-tour-name">
                  <a href="/tour/detail/${escapeHtml(t.slug)}">${escapeHtml(t.name)}</a>
                </h4>
                <div class="tp-tour-specs">
                  <span><i class="fa-solid fa-star" style="color: #D97706;"></i> <strong>${escapeHtml(String(t.ratingAverage))}</strong> (${escapeHtml(String(t.ratingQuantity))})</span>
                  <span><i class="fa-regular fa-clock"></i> ${escapeHtml(t.time)}</span>
                  ${departureMetaHtml}
                  ${stockHtml}
                </div>
                <div class="tp-tour-quote">${escapeHtml(t.reason)}</div>
              </div>
              <div class="tp-tour-bottom">
                <div>
                  <span class="tp-price-main">${formatVND(t.groupPrice)}</span>
                  <span class="tp-price-sub">${preferences.adults} NL${preferences.children > 0 ? `, ${preferences.children} TE` : ""}</span>
                </div>
                <div class="tp-actions-bar">
                  <button
                    class="tc-tp-btn"
                    type="button"
                    data-compare-tour="${escapeHtml(JSON.stringify({ tourId: t.tourId, slug: t.slug, name: t.name, avatar: t.avatar, priceNewAdult: t.priceNewAdult, time: t.time }))}"
                  >
                    <i class="fa-solid fa-scale-balanced"></i>
                    <span>So sánh</span>
                  </button>
                  <a class="tp-btn-outline" href="/tour/detail/${escapeHtml(t.slug)}" target="_blank">
                    <i class="fa-regular fa-eye"></i> Chi tiết
                  </a>
                  <button class="tp-btn-solid" type="button" data-add-tour-idx="${idx}" ${isOutOfStock ? "disabled" : ""}>
                    <i class="fa-solid fa-cart-plus"></i> ${isOutOfStock ? "Hết chỗ" : "Đặt tour"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
            })
            .join("")
        : `<p style="color: #57534E; font-size: 13.5px; margin: 0;">Hiện TuanViVu chưa có tour trọn gói phù hợp điểm đến này — bạn có thể tham khảo lịch trình tự túc gợi ý bên trên hoặc thử chọn điểm đến khác.</p>`;

    const days = planData.days || [];
    const dayTabsHtml =
      days.length > 1
        ? `
        <div class="tp-day-tabs">
          <button class="tp-day-tab active" type="button" data-day-filter="all">Tất cả (${days.length} ngày)</button>
          ${days
            .map(
              (d, idx) =>
                `<button class="tp-day-tab" type="button" data-day-filter="${idx}">Ngày ${escapeHtml(String(d.dayNumber || idx + 1))}</button>`
            )
            .join("")}
        </div>
      `
        : "";

    // Expand Day 1 by default and collapse Day 2+ for cleaner initial reading
    const daysHtml = days
      .map(
        (d, idx) => `
      <div class="tp-day-card${idx > 0 ? " collapsed" : ""}" data-day-index="${idx}">
        <button class="tp-day-card__head" type="button" data-toggle-day>
          <div class="tp-day-card__head-left">
            <span class="tp-day-pill">Ngày ${escapeHtml(String(d.dayNumber || idx + 1))}</span>
            <span class="tp-day-card__title">${escapeHtml(d.title)}</span>
          </div>
          <i class="fa-solid fa-chevron-down tp-day-card__chev"></i>
        </button>
        <div class="tp-day-card__body">
          <div class="tp-timeline">
            <div class="tp-tl-item">
              <span class="tp-tl-dot"></span>
              <div class="tp-tl-time"><i class="fa-regular fa-sun"></i> Buổi sáng</div>
              <div class="tp-tl-text">${escapeHtml(d.morning)}</div>
            </div>
            <div class="tp-tl-item">
              <span class="tp-tl-dot tp-tl-dot--afternoon"></span>
              <div class="tp-tl-time"><i class="fa-solid fa-cloud-sun"></i> Buổi chiều</div>
              <div class="tp-tl-text">${escapeHtml(d.afternoon)}</div>
            </div>
            <div class="tp-tl-item">
              <span class="tp-tl-dot tp-tl-dot--evening"></span>
              <div class="tp-tl-time tp-tl-time--evening"><i class="fa-regular fa-moon"></i> Buổi tối</div>
              <div class="tp-tl-text">${escapeHtml(d.evening)}</div>
            </div>
          </div>
          <div class="tp-day-insights">
            <div class="tp-insight-box">
              <strong><i class="fa-solid fa-utensils" style="color: #D97706;"></i> Ẩm thực</strong>
              ${escapeHtml(d.foodSuggestion)}
            </div>
            <div class="tp-insight-box">
              <strong><i class="fa-solid fa-route" style="color: #0F766E;"></i> Di chuyển</strong>
              ${escapeHtml(d.travelTip)}
            </div>
          </div>
        </div>
      </div>
    `
      )
      .join("");

    const checklist = planData.packingChecklist || [];
    const checklistHtml = checklist
      .map(
        (item, i) => `
      <label class="tp-pack-item" for="tp-pack-${i}">
        <input type="checkbox" id="tp-pack-${i}" data-pack-cb>
        <span>${escapeHtml(item)}</span>
      </label>
    `
      )
      .join("");

    resultPanel.innerHTML = `
      <div class="tp-result-flow">
        <!-- 1. Plan Summary -->
        <div class="tp-surface">
          <div class="tp-plan-hero">
            <div style="flex: 1; min-width: 240px;">
              <div class="tp-plan-eyebrow">
                ${engineBadge}
                <span class="tp-badge"><i class="fa-solid fa-hashtag"></i> ${escapeHtml(shareCode)}</span>
              </div>
              <h2 class="tp-plan-title">${escapeHtml(planData.title)}</h2>
              <p class="tp-plan-summary">${escapeHtml(planData.summary)}</p>
              <div class="tp-meta-strip">
                <span><i class="fa-regular fa-calendar"></i> ${preferences.days} ngày</span>
                <span><i class="fa-solid fa-user-group"></i> ${preferences.adults} NL${preferences.children > 0 ? `, ${preferences.children} TE` : ""}</span>
                <span><i class="fa-solid fa-location-dot"></i> Từ ${escapeHtml(preferences.departureCityName || "Toàn quốc")}</span>
              </div>
            </div>
            <div class="tp-actions-bar">
              <button class="tp-btn-outline" type="button" id="tp-copy-share-btn">
                <i class="fa-solid fa-share-nodes"></i> Chia sẻ
              </button>
              <button class="tp-btn-solid" type="button" id="tp-print-btn">
                <i class="fa-solid fa-file-pdf"></i> Xuất PDF
              </button>
            </div>
          </div>
          ${
            planData.bestSeasonTip
              ? `<div class="tp-season-note"><i class="fa-solid fa-circle-info"></i><div>${escapeHtml(planData.bestSeasonTip)}</div></div>`
              : ""
          }
        </div>

        <!-- 2. Day-by-Day Timeline (Primary Focus for Reading) -->
        <div class="tp-surface">
          <div class="tp-section-heading">
            <h3><i class="fa-regular fa-map"></i> Lịch trình từng ngày</h3>
            <button class="tp-mini-chip" type="button" id="tp-toggle-all-days">Mở / Thu gọn tất cả</button>
          </div>
          ${dayTabsHtml}
          <div class="tp-days-flow">
            ${daysHtml}
          </div>
        </div>

        <!-- 3. Matched Tours -->
        <div class="tp-surface">
          <div class="tp-section-heading">
            <h3><i class="fa-solid fa-suitcase-rolling"></i> Tour phù hợp đề xuất</h3>
          </div>
          ${departureNoticeHtml}
          <div class="tp-tours-stack">
            ${matchedToursHtml}
          </div>
        </div>

        <!-- 4. Budget Breakdown -->
        <div class="tp-surface">
          <div class="tp-section-heading" style="margin-bottom: 10px;">
            <h3><i class="fa-solid fa-wallet"></i> Dự trù chi phí</h3>
            <span class="tp-badge ${budget.withinBudget ? "tp-badge--emerald" : "tp-badge--amber"}">
              ${
                budget.withinBudget
                  ? `<i class="fa-solid fa-check"></i> Trong ngân sách ${formatVND(preferences.budget)}`
                  : `<i class="fa-solid fa-triangle-exclamation"></i> Vượt mức ${formatVND(preferences.budget)}`
              }
            </span>
          </div>
          <div class="tp-budget-header">
            <div>
              <div style="font-size: 12px; color: #78716C; margin-bottom: 2px;">Tổng ước tính</div>
              <div class="tp-budget-amount">${formatVND(budget.totalEstimated)}</div>
            </div>
          </div>
          <div class="tp-budget-track">
            <div class="tp-budget-seg seg-tour" style="width: ${pctTour}%" title="Tour (${pctTour}%)"></div>
            <div class="tp-budget-seg seg-food" style="width: ${pctFood}%" title="Ăn uống (${pctFood}%)"></div>
            <div class="tp-budget-seg seg-transport" style="width: ${pctTransport}%" title="Di chuyển & vé (${pctTransport}%)"></div>
            <div class="tp-budget-seg seg-reserve" style="width: ${pctContingency}%" title="Dự phòng (${pctContingency}%)"></div>
          </div>
          <div class="tp-budget-legend">
            <div class="tp-legend-item">
              <div class="tp-legend-label"><span class="tp-dot seg-tour"></span> Chi phí Tour</div>
              <div class="tp-legend-val">${formatVND(budget.tourCost)}</div>
            </div>
            <div class="tp-legend-item">
              <div class="tp-legend-label"><span class="tp-dot seg-food"></span> Ăn uống thêm</div>
              <div class="tp-legend-val">${formatVND(budget.foodAndDrink)}</div>
            </div>
            <div class="tp-legend-item">
              <div class="tp-legend-label"><span class="tp-dot seg-transport"></span> Di chuyển & vé</div>
              <div class="tp-legend-val">${formatVND(budget.transportAndTickets)}</div>
            </div>
            <div class="tp-legend-item">
              <div class="tp-legend-label"><span class="tp-dot seg-reserve"></span> Dự phòng</div>
              <div class="tp-legend-val">${formatVND(budget.contingency)}</div>
            </div>
          </div>
        </div>

        <!-- 5. Packing Checklist -->
        <div class="tp-surface">
          <div class="tp-section-heading">
            <h3><i class="fa-solid fa-list-check"></i> Hành lý cần mang</h3>
            <span id="tp-pack-progress" class="tp-badge">0/${checklist.length} đã chuẩn bị</span>
          </div>
          <div class="tp-pack-list">
            ${checklistHtml}
          </div>
        </div>
      </div>
    `;

    // Bind Day Filter Tabs
    resultPanel.querySelectorAll("[data-day-filter]").forEach((tab) => {
      tab.addEventListener("click", () => {
        resultPanel.querySelectorAll("[data-day-filter]").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        const target = tab.dataset.dayFilter;
        resultPanel.querySelectorAll(".tp-day-card").forEach((card, idx) => {
          const match = target === "all" || card.dataset.dayIndex === target;
          card.classList.toggle("hidden-by-filter", !match);
          if (target === "all") {
            card.classList.toggle("collapsed", idx > 0);
          } else if (match) {
            card.classList.remove("collapsed");
          }
        });
      });
    });

    // Bind Collapse/Expand per day
    resultPanel.querySelectorAll("[data-toggle-day]").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.closest(".tp-day-card").classList.toggle("collapsed");
      });
    });

    document.getElementById("tp-toggle-all-days")?.addEventListener("click", () => {
      const items = resultPanel.querySelectorAll(".tp-day-card:not(.hidden-by-filter)");
      const hasCollapsed = Array.from(items).some((el) => el.classList.contains("collapsed"));
      items.forEach((el) => el.classList.toggle("collapsed", !hasCollapsed));
    });

    // Bind interactive checklist counter
    const packProgressEl = document.getElementById("tp-pack-progress");
    const packBoxes = resultPanel.querySelectorAll("[data-pack-cb]");
    packBoxes.forEach((cb) => {
      cb.addEventListener("change", () => {
        cb.closest(".tp-pack-item").classList.toggle("checked", cb.checked);
        const doneCount = Array.from(packBoxes).filter((b) => b.checked).length;
        if (packProgressEl) {
          packProgressEl.textContent = `${doneCount}/${packBoxes.length} đã chuẩn bị`;
          packProgressEl.classList.toggle("tp-badge--emerald", doneCount === packBoxes.length && packBoxes.length > 0);
        }
      });
    });

    // Bind Add to Cart
    resultPanel.querySelectorAll("[data-add-tour-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.addTourIdx, 10);
        const tour = matchedTours[idx];
        if (tour) {
          addTourToCart(tour, preferences.adults, preferences.children);
        }
      });
    });

    // Bind Print / PDF
    document.getElementById("tp-print-btn")?.addEventListener("click", () => {
      resultPanel.querySelectorAll(".tp-day-card").forEach((el) => {
        el.classList.remove("collapsed");
        el.classList.remove("hidden-by-filter");
      });
      window.print();
    });

    // Bind Copy Share Link
    document.getElementById("tp-copy-share-btn")?.addEventListener("click", async () => {
      const fullUrl = `${window.location.origin}${shareUrl}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        if (window.Swal) {
          Swal.fire({
            icon: "success",
            title: "Đã sao chép liên kết!",
            text: fullUrl,
            timer: 2500,
            showConfirmButton: false
          });
        }
      } catch (e) {
        prompt("Sao chép liên kết chia sẻ lịch trình:", fullUrl);
      }
    });

    if (window.TuanViVuCompare?.syncButtons) {
      window.TuanViVuCompare.syncButtons();
    }
  };

  // Prefill & render if loaded from /trip-planner/plan/:shareCode
  const initialPlanEl = document.getElementById("initial-plan-data");
  if (initialPlanEl && initialPlanEl.textContent.trim()) {
    try {
      const initialPlan = JSON.parse(initialPlanEl.textContent);
      if (initialPlan && initialPlan.planData) {
        const p = initialPlan.preferences || {};
        if (p.departureCityId) departureSelect.value = p.departureCityId;
        if (p.destination) {
          destinationInput.value = p.destination;
          syncDestChips();
        }
        if (p.days) setStepperValue("days", p.days);
        if (p.adults) setStepperValue("adults", p.adults);
        if (p.children !== undefined) setStepperValue("children", p.children);
        if (p.budget) {
          budgetInput.value = p.budget;
          syncBudgetUI();
        }
        if (p.pace) {
          const r = form.querySelector(`input[name='pace'][value='${p.pace}']`);
          if (r) r.checked = true;
        }
        if (Array.isArray(p.styles)) {
          form.querySelectorAll("input[name='styles']").forEach((cb) => {
            cb.checked = p.styles.includes(cb.value);
          });
        }
        if (p.note) noteInput.value = p.note;

        renderPlanResult(initialPlan);
      }
    } catch (e) {
      console.error("Failed to parse initial plan:", e);
    }
  } else if (window.location.search) {
    // Prefill from Travel Quiz query params (?destination=...&days=...&budget=...&styles=...)
    const qp = new URLSearchParams(window.location.search);
    if (qp.get("destination")) {
      destinationInput.value = qp.get("destination").slice(0, 120);
      syncDestChips();
    }
    if (qp.get("days")) setStepperValue("days", qp.get("days"));
    if (qp.get("budget")) {
      const bVal = parseInt(qp.get("budget"), 10);
      if (!Number.isNaN(bVal) && bVal >= 2000000) {
        budgetInput.value = Math.min(60000000, bVal);
        syncBudgetUI();
      }
    }
    if (qp.get("styles")) {
      const targetStyles = qp.get("styles").split(",").map((s) => s.trim());
      form.querySelectorAll("input[name='styles']").forEach((cb) => {
        cb.checked = targetStyles.includes(cb.value);
      });
    }
  }

  // Form submit
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const selectedStyles = Array.from(form.querySelectorAll("input[name='styles']:checked")).map((cb) => cb.value);
    const selectedPace = form.querySelector("input[name='pace']:checked")?.value || "balanced";

    const payload = {
      departureCityId: departureSelect.value,
      destination: destinationInput.value.trim(),
      days: parseInt(daysInput.value, 10) || 3,
      budget: parseInt(budgetInput.value, 10) || 10000000,
      adults: parseInt(adultsInput.value, 10) || 2,
      children: parseInt(childrenInput.value, 10) || 0,
      styles: selectedStyles,
      pace: selectedPace,
      note: noteInput.value.trim()
    };

    submitBtn.disabled = true;
    const oldBtnHtml = submitBtn.innerHTML;
    submitBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> <span>Đang thiết kế...</span>`;

    showLoadingState();
    if (window.innerWidth < 992) {
      resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    try {
      const response = await fetch("/trip-planner/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Không thể tạo lịch trình lúc này.");
      }

      renderPlanResult(data);
      saveRecentToLocal(data);

      if (data.shareUrl && window.history && window.history.replaceState) {
        window.history.replaceState({}, "", data.shareUrl);
      }
    } catch (error) {
      clearInterval(loadingTimer);
      resultPanel.innerHTML = `
        <div class="tp-surface" style="text-align: center; padding: 44px 24px;">
          <div style="width: 56px; height: 56px; border-radius: 50%; background: #FEE2E2; color: #DC2626; display: inline-flex; align-items: center; justify-content: center; font-size: 22px; margin-bottom: 12px;">
            <i class="fa-solid fa-circle-exclamation"></i>
          </div>
          <h3 style="margin: 0 0 6px; color: #1C1917;">Không thể tạo lịch trình</h3>
          <p style="margin: 0; color: #57534E; font-size: 13.5px;">${escapeHtml(error.message || "Có lỗi kết nối xảy ra, vui lòng thử lại sau.")}</p>
        </div>
      `;
      if (window.Swal) {
        Swal.fire({
          icon: "error",
          title: "Thông báo",
          text: error.message || "Có lỗi xảy ra, vui lòng thử lại."
        });
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = oldBtnHtml;
    }
  });
})();
