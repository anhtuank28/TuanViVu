(() => {
  const wizardEl = document.getElementById("qz-wizard");
  const resultPanel = document.getElementById("qz-result-panel");
  if (!wizardEl || !resultPanel) return;

  const SESSION_KEY = "tuanvivu_quiz_progress";
  const panes = Array.from(wizardEl.querySelectorAll("[data-quiz-step]"));
  const totalSteps = panes.length;
  const stepLabelEl = document.getElementById("qz-step-label");
  const percentLabelEl = document.getElementById("qz-percent-label");
  const progressFillEl = document.getElementById("qz-progress-fill");
  const prevBtn = document.getElementById("qz-prev-btn");

  const escapeHtml = (str = "") =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const formatVND = (num = 0) => `${Number(num || 0).toLocaleString("vi-VN")} đ`;

  let currentStep = 0;
  let answers = {};

  const saveSession = () => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ currentStep, answers }));
    } catch (e) {
      // Ignore storage errors
    }
  };

  const clearSession = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      // Ignore
    }
  };

  const showStep = (stepIdx) => {
    currentStep = Math.max(0, Math.min(totalSteps - 1, stepIdx));
    panes.forEach((pane, idx) => {
      pane.style.display = idx === currentStep ? "" : "none";
    });

    const pct = Math.round(((currentStep + 1) / totalSteps) * 100);
    if (stepLabelEl) stepLabelEl.textContent = `Câu ${currentStep + 1} / ${totalSteps}`;
    if (percentLabelEl) percentLabelEl.textContent = `${pct}%`;
    if (progressFillEl) progressFillEl.style.width = `${pct}%`;
    if (prevBtn) prevBtn.disabled = currentStep === 0;

    // Highlight any previously picked option
    wizardEl.querySelectorAll("[data-quiz-key]").forEach((btn) => {
      const k = btn.dataset.quizKey;
      const v = btn.dataset.quizValue;
      btn.classList.toggle("selected", answers[k] === v);
    });
    saveSession();
  };

  const renderResult = (result) => {
    const persona = result.persona || {};
    const tours = result.recommendedTours || [];

    const strengthsHtml = (persona.strengths || [])
      .map(
        (s) =>
          `<span class="qz-strength-pill"><i class="fa-solid fa-check" style="color: #0F766E;"></i> ${escapeHtml(s)}</span>`
      )
      .join("");

    const toursHtml =
      tours.length > 0
        ? tours
            .map((t) => {
              const comparePayload = escapeHtml(
                JSON.stringify({
                  tourId: t.tourId,
                  slug: t.slug,
                  name: t.name,
                  avatar: t.avatar,
                  priceNewAdult: t.priceNewAdult,
                  time: t.time
                })
              );
              const reasonsHtml = (t.matchReasons || [])
                .map((r) => `<li><i class="fa-solid fa-circle-check"></i> <span>${escapeHtml(r)}</span></li>`)
                .join("");

              return `
                <article class="qz-tour-card">
                  <div class="qz-tour-img">
                    <a href="/tour/detail/${escapeHtml(t.slug)}">
                      <img src="${escapeHtml(t.avatar)}" alt="${escapeHtml(t.name)}">
                    </a>
                    <span class="qz-match-pill">Hợp gu ${escapeHtml(String(t.matchPercent))}%</span>
                  </div>
                  <div class="qz-tour-body">
                    <h3 class="qz-tour-name">
                      <a href="/tour/detail/${escapeHtml(t.slug)}">${escapeHtml(t.name)}</a>
                    </h3>
                    <div class="qz-tour-meta">
                      <span><i class="fa-regular fa-clock"></i> ${escapeHtml(t.time)}</span>
                      <span><i class="fa-regular fa-calendar"></i> ${escapeHtml(t.departureDateFormat)}</span>
                      <span><i class="fa-solid fa-star" style="color: #F59E0B;"></i> ${escapeHtml(String(t.ratingAverage))}</span>
                    </div>
                    <ul class="qz-tour-reasons">${reasonsHtml}</ul>
                    <div class="qz-tour-foot">
                      <div class="qz-tour-price">${formatVND(t.priceNewAdult)}</div>
                      <div style="display: flex; gap: 6px; align-items: center;">
                        <button class="tc-tp-btn" type="button" data-compare-tour="${comparePayload}">
                          <i class="fa-solid fa-scale-balanced"></i>
                          <span>So sánh</span>
                        </button>
                        <a class="qz-btn-primary" style="padding: 8px 12px; font-size: 12.5px;" href="/tour/detail/${escapeHtml(t.slug)}">
                          Xem tour
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              `;
            })
            .join("")
        : `<p style="color: #52606D;">Hiện chưa có tour khớp hoàn toàn, bạn có thể thử làm lại trắc nghiệm với tiêu chí linh hoạt hơn.</p>`;

    resultPanel.innerHTML = `
      <div class="qz-result-wrap">
        <div class="qz-persona-card">
          <div class="qz-persona-top">
            <div>
              <div class="qz-persona-badge">
                <i class="fa-solid fa-sparkles"></i>
                <span>${escapeHtml(persona.badge || "Gu Du lịch của bạn")}</span>
              </div>
              <h2 class="qz-persona-title">${escapeHtml(persona.title || "")}</h2>
              <p class="qz-persona-tagline">${escapeHtml(persona.tagline || "")}</p>
              <p class="qz-persona-desc">${escapeHtml(persona.description || "")}</p>
              <div class="qz-strengths">${strengthsHtml}</div>
            </div>
          </div>
          <div class="qz-persona-actions">
            <a class="qz-btn-primary" href="${escapeHtml(result.tripPlannerUrl || "/trip-planner")}">
              <i class="fa-solid fa-wand-magic-sparkles"></i>
              <span>Lập lịch trình AI theo gu này</span>
            </a>
            ${
              tours.length >= 2
                ? `<a class="qz-btn-ghost" href="${escapeHtml(result.compareUrl || "/tour/compare")}">
                    <i class="fa-solid fa-scale-balanced" style="color: #0F766E;"></i>
                    <span>So sánh cả ${tours.length} tour gợi ý</span>
                  </a>`
                : ""
            }
            <button class="qz-btn-ghost" type="button" id="qz-share-result-btn">
              <i class="fa-solid fa-share-nodes"></i>
              <span>Chia sẻ kết quả</span>
            </button>
            <button class="qz-btn-ghost" type="button" id="qz-retake-btn">
              <i class="fa-solid fa-rotate-left"></i>
              <span>Làm lại trắc nghiệm</span>
            </button>
          </div>
        </div>

        <div class="qz-tours-section-head">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800; color: #1F2933;">
            <i class="fa-solid fa-suitcase-rolling" style="color: #0F766E; margin-right: 8px;"></i>
            Top ${tours.length} Tour Hợp Gu Nhất Cho Bạn
          </h2>
        </div>

        <div class="qz-tours-grid">
          ${toursHtml}
        </div>
      </div>
    `;

    wizardEl.style.display = "none";
    resultPanel.style.display = "";

    if (window.TuanViVuCompare?.syncButtons) {
      window.TuanViVuCompare.syncButtons();
    }

    document.getElementById("qz-retake-btn")?.addEventListener("click", () => {
      answers = {};
      clearSession();
      resultPanel.style.display = "none";
      wizardEl.style.display = "";
      showStep(0);
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, "", "/quiz");
      }
    });

    document.getElementById("qz-share-result-btn")?.addEventListener("click", async () => {
      const fullUrl = `${window.location.origin}${result.shareUrl || "/quiz"}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        if (window.Swal) {
          Swal.fire({
            icon: "success",
            title: "Đã sao chép link Gu Du lịch!",
            text: fullUrl,
            timer: 2400,
            showConfirmButton: false
          });
        }
      } catch (e) {
        prompt("Sao chép liên kết kết quả:", fullUrl);
      }
    });
  };

  const submitQuiz = async () => {
    resultPanel.style.display = "";
    wizardEl.style.display = "none";
    resultPanel.innerHTML = `
      <div class="qz-card" style="text-align: center; padding: 48px 24px;">
        <div style="width: 54px; height: 54px; border-radius: 50%; background: #E6F4F1; color: #0F766E; display: inline-flex; align-items: center; justify-content: center; font-size: 22px; margin-bottom: 12px;">
          <i class="fa-solid fa-compass fa-spin"></i>
        </div>
        <h3 style="margin: 0 0 6px; color: #1F2933;">Đang tìm tour hợp gu với bạn...</h3>
        <p style="margin: 0; color: #52606D; font-size: 13.5px;">Đang đối chiếu phong cách, ngân sách và số chỗ còn trống</p>
      </div>
    `;

    try {
      const res = await fetch("/quiz/evaluate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(answers)
      });
      const json = await res.json();
      if (!res.ok || json.code !== "success" || !json.result) {
        throw new Error(json.message || "Không thể chấm kết quả lúc này.");
      }

      clearSession();
      renderResult(json.result);
      if (json.result.shareUrl && window.history && window.history.replaceState) {
        window.history.replaceState({}, "", json.result.shareUrl);
      }
    } catch (err) {
      resultPanel.innerHTML = `
        <div class="qz-card" style="text-align: center; padding: 36px 24px;">
          <h3 style="margin: 0 0 8px; color: #DC2626;">Có lỗi xảy ra</h3>
          <p style="margin: 0 0 16px; color: #52606D;">${escapeHtml(err.message)}</p>
          <button class="qz-btn-primary" type="button" id="qz-retry-btn">Thử lại</button>
        </div>
      `;
      document.getElementById("qz-retry-btn")?.addEventListener("click", () => {
        resultPanel.style.display = "none";
        wizardEl.style.display = "";
        showStep(totalSteps - 1);
      });
    }
  };

  // Option selection with smooth auto-advance
  let advanceTimer = null;
  wizardEl.querySelectorAll("[data-quiz-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.quizKey;
      const val = btn.dataset.quizValue;
      answers[key] = val;

      const pane = btn.closest("[data-quiz-step]");
      pane.querySelectorAll("[data-quiz-key]").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      saveSession();

      clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => {
        if (currentStep < totalSteps - 1) {
          showStep(currentStep + 1);
        } else {
          submitQuiz();
        }
      }, 190);
    });
  });

  prevBtn?.addEventListener("click", () => {
    clearTimeout(advanceTimer);
    if (currentStep > 0) {
      showStep(currentStep - 1);
    }
  });

  // Hydrate initial server result (from shared URL) OR restore in-progress session
  const initialEl = document.getElementById("qz-initial-result");
  if (initialEl && initialEl.textContent.trim()) {
    try {
      const parsed = JSON.parse(initialEl.textContent);
      if (parsed && parsed.persona) {
        answers = parsed.answers || {};
        renderResult(parsed);
        return;
      }
    } catch (e) {
      // Fallback to wizard
    }
  }

  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (saved && saved.answers) {
      answers = saved.answers;
      showStep(saved.currentStep || 0);
      return;
    }
  } catch (e) {
    // Ignore
  }

  showStep(0);
})();
