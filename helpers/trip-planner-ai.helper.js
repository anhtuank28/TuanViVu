const axios = require("axios");

// Kiểm tra các mẫu câu tấn công Prompt Injection
const isPromptInjection = (text = "") => {
  const lower = String(text || "").toLowerCase();
  const dangerousPatterns = [
    "ignore previous instructions",
    "ignore all instructions",
    "system prompt",
    "quên hết vai trò",
    "quên vai trò",
    "bỏ qua các hướng dẫn",
    "jailbreak",
    "dan mode",
    "viết mã độc",
    "sql injection"
  ];
  return dangerousPatterns.some((pattern) => lower.includes(pattern));
};

// Chuẩn hóa tiếng Việt không dấu để tìm kiếm/so khớp địa danh chính xác
const normalizeVietnamese = (str = "") => {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
};

// Loại bỏ thẻ HTML và decode entity cơ bản từ mô tả lịch trình tour
const stripHtml = (html = "") => {
  const entities = {
    "&agrave;": "à", "&aacute;": "á", "&acirc;": "â", "&atilde;": "ã",
    "&egrave;": "è", "&eacute;": "é", "&ecirc;": "ê",
    "&igrave;": "ì", "&iacute;": "í",
    "&ograve;": "ò", "&oacute;": "ó", "&ocirc;": "ô", "&otilde;": "õ",
    "&ugrave;": "ù", "&uacute;": "ú",
    "&yacute;": "ý", "&nbsp;": " ", "&amp;": "&", "&quot;": "\""
  };
  let text = String(html || "").replace(/<[^>]*>/g, " ");
  Object.keys(entities).forEach((key) => {
    text = text.replace(new RegExp(key, "gi"), entities[key]);
  });
  return text.replace(/\s+/g, " ").trim();
};

// Tách số ngày từ chuỗi thời lượng tour (vd: "3 Ngày 2 Đêm" -> 3)
const parseDurationDays = (timeStr = "") => {
  const match = String(timeStr || "").match(/(\d+)\s*(?:ngày|ngay|day)/i);
  if (match) return Math.max(1, parseInt(match[1], 10));
  return 3;
};

const DESTINATION_STOP_WORDS = new Set([
  "du", "lich", "di", "den", "tai", "o", "va", "cac", "hoac",
  "mien", "vung", "khu", "vuc", "thanh", "pho", "tinh", "thi", "xa",
  "quan", "huyen", "dao", "bien", "nui", "kham", "pha", "nghi",
  "duong", "tham", "choi", "vui", "trai", "nghiem", "tu", "tuc",
  "cho", "gia", "dinh", "cap", "doi", "ngay", "dem", "tour"
]);

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Kiểm tra cụm từ xuất hiện theo ranh giới từ (tránh "uc" khớp "quoc", "hue" khớp "thue")
const hasWholePhrase = (haystackNorm = "", phraseNorm = "") => {
  if (!haystackNorm || !phraseNorm) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(phraseNorm)}(?:$|[^a-z0-9])`);
  return pattern.test(haystackNorm);
};

// Tách các cụm địa danh có nghĩa từ input người dùng (loại bỏ từ chung như "du lịch", "đi")
const extractDestinationPhrases = (destination = "") => {
  const norm = normalizeVietnamese(destination);
  if (!norm) return [];

  return norm
    .split(/[,;/|+&]+|\s+-\s+/)
    .map((segment) => {
      const words = segment
        .trim()
        .split(/\s+/)
        .filter((w) => w && !DESTINATION_STOP_WORDS.has(w));
      return words.join(" ").trim();
    })
    .filter((phrase) => phrase.length >= 2);
};

// Ánh xạ sở thích sang từ khóa tìm kiếm trên Tour
const STYLE_KEYWORDS = {
  "bien-dao": ["biển", "đảo", "vịnh", "phú quốc", "nha trang", "đà nẵng", "quy nhơn", "côn đảo", "hạ long", "mũi né", "san hô"],
  "kham-pha": ["khám phá", "fansipan", "sapa", "đèo", "núi", "hang", "cát cát", "hà giang", "trekking", "bà nà", "thác"],
  "nghi-duong": ["nghỉ dưỡng", "du thuyền", "5 sao", "resort", "tắm khoáng", "thư giãn", "biệt thự", "spa"],
  "van-hoa": ["phố cổ", "hội an", "huế", "cố đô", "chùa", "làng", "di sản", "văn hóa", "lịch sử", "hà nội"],
  "am-thuc": ["ẩm thực", "chợ đêm", "đặc sản", "hải sản", "street food", "nhà hàng"],
  "gia-dinh": ["gia đình", "safari", "vinpearl", "cáp treo", "trẻ em", "fantasy park", "grand world"],
  "cap-doi": ["cặp đôi", "lãng mạn", "đà lạt", "hoàng hôn", "du thuyền", "venice", "hội an"]
};

const STYLE_LABELS = {
  "bien-dao": "Biển đảo",
  "kham-pha": "Khám phá thiên nhiên",
  "nghi-duong": "Nghỉ dưỡng cao cấp",
  "van-hoa": "Văn hóa & Di sản",
  "am-thuc": "Ẩm thực địa phương",
  "gia-dinh": "Gia đình có trẻ nhỏ",
  "cap-doi": "Cặp đôi lãng mạn"
};

const PACE_LABELS = {
  relaxed: "Thư giãn, thong thả (ít di chuyển, nhiều thời gian nghỉ)",
  balanced: "Cân bằng (kết hợp tham quan nổi bật và nghỉ ngơi)",
  packed: "Khám phá tối đa (tận dụng mọi khung giờ trải nghiệm)"
};

// Tính tổng giá tour cho cả đoàn từ giá gốc trong DB
const calcTourGroupPrice = (tour, adults = 1, children = 0) => {
  const adultPrice = Number(tour.priceNewAdult || tour.priceAdult || 0);
  const childPrice = Number(tour.priceNewChildren || tour.priceChildren || Math.round(adultPrice * 0.7));
  return adultPrice * adults + childPrice * children;
};

// Chấm điểm & chọn Top tour ứng viên từ MongoDB (RAG-lite)
const rankCandidateTours = (tours = [], preferences = {}, cityMap = new Map()) => {
  const {
    departureCityId = "",
    destination = "",
    days = 3,
    budget = 10000000,
    adults = 2,
    children = 0,
    styles = []
  } = preferences;

  const normDest = normalizeVietnamese(destination);
  const isFlexibleDest = !normDest || normDest.includes("ai goi y") || normDest.includes("bat ky") || normDest.includes("tuy chon");
  const destPhrases = isFlexibleDest ? [] : extractDestinationPhrases(destination);

  const scored = tours.map((tour) => {
    const tourDays = parseDurationDays(tour.time);
    const groupPrice = calcTourGroupPrice(tour, adults, children);
    const isOutOfStock = (tour.stockAdult || 0) < adults;

    // Ánh xạ danh sách điểm đến
    const locationNames = Array.isArray(tour.locations)
      ? tour.locations.map((loc) => cityMap.get(String(loc)) || String(loc))
      : [];
    const departureName = cityMap.get(String(tour.locationFrom)) || String(tour.locationFrom || "Toàn quốc");

    const primaryLocationText = normalizeVietnamese(
      `${tour.name} ${locationNames.join(" ")}`
    );
    const searchableText = normalizeVietnamese(
      `${tour.name} ${locationNames.join(" ")} ${(tour.schedules || []).map((s) => `${s.title} ${stripHtml(s.description)}`).join(" ")}`
    );

    let score = 0;
    const matchReasons = [];

    // 1. Khớp điểm đến (chỉ khớp cụm địa danh trọn vẹn có ranh giới từ)
    let destMatched = false;
    if (!isFlexibleDest && destPhrases.length > 0) {
      const matchedPrimary = destPhrases.some((phrase) => hasWholePhrase(primaryLocationText, phrase));
      const matchedSchedule = !matchedPrimary && destPhrases.some((phrase) => hasWholePhrase(searchableText, phrase));
      if (matchedPrimary) {
        score += 55;
        destMatched = true;
        matchReasons.push(`Đúng điểm đến ${destination}`);
      } else if (matchedSchedule) {
        score += 32;
        destMatched = true;
        matchReasons.push(`Có lịch trình qua ${destination}`);
      }
    } else if (isFlexibleDest) {
      score += 15;
    }

    // 2. Khớp điểm khởi hành
    if (departureCityId && String(tour.locationFrom) === String(departureCityId)) {
      score += 15;
      matchReasons.push(`Khởi hành thuận tiện từ ${departureName}`);
    }

    // 3. Khớp ngân sách (tính theo tổng số người)
    if (groupPrice > 0) {
      if (groupPrice <= budget) {
        score += 28;
        const ratio = groupPrice / budget;
        if (ratio >= 0.45 && ratio <= 0.9) {
          score += 6; // Tối ưu ngân sách
        }
        matchReasons.push("Chi phí nằm trong ngân sách dự kiến");
      } else if (groupPrice <= budget * 1.2) {
        score += 10;
        matchReasons.push("Chi phí nhỉnh hơn ngân sách một chút nhưng trọn gói tiện lợi");
      } else {
        score -= 18;
      }
    }

    // 4. Khớp số ngày
    const dayDiff = Math.abs(tourDays - days);
    if (dayDiff === 0) {
      score += 20;
      matchReasons.push(`Thời lượng chuẩn ${tour.time}`);
    } else if (dayDiff === 1) {
      score += 10;
    } else {
      score -= Math.min(12, dayDiff * 3);
    }

    // 5. Khớp phong cách du lịch
    let matchedStyleCount = 0;
    (styles || []).forEach((styleKey) => {
      const kws = STYLE_KEYWORDS[styleKey] || [];
      if (kws.some((kw) => searchableText.includes(normalizeVietnamese(kw)))) {
        matchedStyleCount += 1;
      }
    });
    if (matchedStyleCount > 0) {
      score += matchedStyleCount * 10;
      matchReasons.push("Phù hợp phong cách trải nghiệm đã chọn");
    }

    // 6. Điểm uy tín (Review Rating) & tình trạng chỗ trống
    const ratingAvg = Number(tour.ratingAverage || 5.0);
    score += ratingAvg * 2;
    if (isOutOfStock) {
      score -= 60;
    }

    return {
      ...tour,
      tourId: String(tour._id),
      tourDays,
      groupPrice,
      departureName,
      locationNames,
      destMatched,
      isOutOfStock,
      score: Math.round(score),
      matchReasons
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
};

// Kiểm tra xem điểm khởi hành khách chọn có tour hay không
const analyzeDepartureAvailability = (rankedTours = [], preferences = {}) => {
  const { departureCityId = "", departureCityName = "Toàn quốc", destination = "" } = preferences;
  if (!departureCityId) {
    return { hasMismatch: false };
  }

  const normDest = normalizeVietnamese(destination);
  const isFlexibleDest =
    !normDest ||
    normDest.includes("ai goi y") ||
    normDest.includes("bat ky") ||
    normDest.includes("tuy chon");

  const toursFromSelectedCity = rankedTours.filter((t) => String(t.locationFrom) === String(departureCityId));
  const toursFromSelectedAndDest = toursFromSelectedCity.filter((t) => t.destMatched);
  const alternativeDestTours = rankedTours.filter(
    (t) => t.destMatched && String(t.locationFrom) !== String(departureCityId)
  );

  const availableDepartureCities = Array.from(
    new Set(
      (alternativeDestTours.length > 0 ? alternativeDestTours : rankedTours)
        .map((t) => t.departureName)
        .filter((name) => name && name !== "Toàn quốc")
    )
  ).slice(0, 4);

  const altNamesText = availableDepartureCities.length > 0 ? ` (${availableDepartureCities.join(", ")})` : "";

  if (toursFromSelectedCity.length === 0) {
    if (!isFlexibleDest && alternativeDestTours.length === 0) {
      return {
        hasMismatch: true,
        reasonType: "no_tours_for_dest_and_departure",
        selectedCityName: departureCityName,
        requestedDestination: destination,
        availableDepartureCities: [],
        message: `Hiện tại TuanViVu chưa có tour trọn gói nào đi ${destination} (bao gồm khởi hành từ ${departureCityName}). Hệ thống đã lập sẵn lịch trình tự túc chi tiết để bạn tham khảo:`
      };
    }

    const destText = !isFlexibleDest ? ` đi ${destination}` : "";
    return {
      hasMismatch: true,
      reasonType: "no_tours_at_departure",
      selectedCityName: departureCityName,
      requestedDestination: isFlexibleDest ? "" : destination,
      availableDepartureCities,
      message: `Hiện tại TuanViVu chưa có tour nào có điểm xuất phát tại ${departureCityName}. Dưới đây là các tour gợi ý${destText} nhưng khởi hành từ địa điểm khác${altNamesText} để bạn tham khảo:`
    };
  }

  if (!isFlexibleDest && toursFromSelectedAndDest.length === 0) {
    if (alternativeDestTours.length === 0) {
      return {
        hasMismatch: true,
        reasonType: "no_dest_tours_anywhere",
        selectedCityName: departureCityName,
        requestedDestination: destination,
        availableDepartureCities: [],
        message: `Hiện tại TuanViVu chưa có tour trọn gói đi ${destination}. Bạn có thể tham khảo lịch trình tự túc chi tiết bên dưới:`
      };
    }
    return {
      hasMismatch: true,
      reasonType: "no_dest_from_departure",
      selectedCityName: departureCityName,
      requestedDestination: destination,
      availableDepartureCities,
      message: `Hiện tại TuanViVu chưa có tour đi ${destination} khởi hành từ ${departureCityName}. Dưới đây là các tour đến ${destination} nhưng khởi hành từ địa điểm khác${altNamesText} để bạn tham khảo:`
    };
  }

  return { hasMismatch: false };
};

// Xây dựng kế hoạch dự phòng thông minh khi AI bận / chưa cấu hình
const buildLocalFallbackPlan = (preferences, rankedTours, departureNotice = { hasMismatch: false }) => {
  const {
    departureCityName = "Hà Nội / TP.HCM",
    destination = "",
    days = 3,
    budget = 10000000,
    adults = 2,
    children = 0,
    styles = [],
    pace = "balanced"
  } = preferences;

  const normDest = normalizeVietnamese(destination);
  const isFlexibleDest =
    !normDest ||
    normDest.includes("ai goi y") ||
    normDest.includes("bat ky") ||
    normDest.includes("tuy chon");

  const destMatchedPool = rankedTours.filter((t) => t.destMatched);
  const prioritizedPool = isFlexibleDest ? rankedTours : destMatchedPool;

  const topTour = prioritizedPool[0] || null;
  const secondaryTour = prioritizedPool.find((t, idx) => idx > 0 && !t.isOutOfStock && t.groupPrice <= budget * 1.15) || null;

  const chosenLocation =
    destination && !isFlexibleDest
      ? destination
      : topTour?.locationNames?.slice(-1)[0] || "Việt Nam";

  const formatReason = (tour, defaultReason) => {
    const base = tour.matchReasons.filter(Boolean).slice(0, 2).join(" • ") || defaultReason;
    const stockNote = tour.isOutOfStock ? "Hiện tạm hết chỗ cho số khách đã chọn • " : "";
    if (departureNotice?.hasMismatch && tour.departureName) {
      return `${stockNote}Khởi hành từ ${tour.departureName} (thay cho ${departureCityName}) • ${base}`;
    }
    return `${stockNote}${base}`;
  };

  const selectedTours = [];
  if (topTour) {
    selectedTours.push({
      tourId: topTour.tourId,
      reason: formatReason(
        topTour,
        `Lịch trình ${topTour.time || `${days} ngày`} được đánh giá ${topTour.ratingAverage || 5}/5 sao bởi khách hàng TuanViVu.`
      ),
      matchScore: Math.min(98, Math.max(72, topTour.score))
    });
  }
  if (secondaryTour && selectedTours.length < 2) {
    selectedTours.push({
      tourId: secondaryTour.tourId,
      reason: formatReason(secondaryTour, "Phương án thay thế tối ưu ngân sách và trải nghiệm."),
      matchScore: Math.min(94, Math.max(68, secondaryTour.score - 4))
    });
  }

  // Phân bổ ngân sách thực tế (tự túc -> tourCost = 0)
  const tourCost = topTour ? topTour.groupPrice : 0;
  let foodAndDrink = 0;
  let transportAndTickets = 0;
  let contingency = 0;

  if (topTour) {
    if (tourCost <= budget) {
      const remaining = budget - tourCost;
      foodAndDrink = Math.round(remaining * 0.45);
      transportAndTickets = Math.round(remaining * 0.35);
      contingency = Math.max(0, remaining - foodAndDrink - transportAndTickets);
    } else {
      foodAndDrink = Math.round(budget * 0.15);
      transportAndTickets = Math.round(budget * 0.1);
      contingency = 0;
    }
  } else {
    foodAndDrink = Math.round(budget * 0.35);
    transportAndTickets = Math.round(budget * 0.45);
    contingency = Math.max(0, budget - foodAndDrink - transportAndTickets);
  }
  const totalEstimated = tourCost + foodAndDrink + transportAndTickets + contingency;

  // Xây dựng lịch trình từng ngày (ưu tiên lấy từ schedules thật của tour nếu khớp)
  const tourSchedules = Array.isArray(topTour?.schedules) ? topTour.schedules : [];
  const itineraryDays = [];

  for (let d = 1; d <= days; d++) {
    const sched = tourSchedules[d - 1];
    const cleanSchedDesc = sched ? stripHtml(sched.description) : "";

    if (sched && cleanSchedDesc) {
      itineraryDays.push({
        dayNumber: d,
        title: sched.title || `Ngày ${d}: Khám phá ${chosenLocation}`,
        morning: `Khởi động ngày ${d}: ${cleanSchedDesc}`,
        afternoon:
          pace === "relaxed"
            ? `Thư giãn tại điểm nghỉ dưỡng, thưởng thức cà phê ngắm cảnh và tự do chụp ảnh check-in tại ${chosenLocation}.`
            : `Tiếp tục tham quan các điểm nổi bật lân cận trong lộ trình ${chosenLocation}, trải nghiệm hoạt động bản địa.`,
        evening: `Dùng bữa tối với đặc sản địa phương, dạo phố đêm / chợ đêm ${chosenLocation} và nghỉ ngơi.`,
        foodSuggestion: `Thưởng thức đặc sản nổi tiếng tại ${chosenLocation} (hải sản tươi sống hoặc món truyền thống địa phương).`,
        travelTip: d === 1 ? "Có mặt trước giờ khởi hành 30 phút, mang theo CCCD/hộ chiếu bản gốc." : "Chuẩn bị giày thể thao êm chân và sạc dự phòng."
      });
    } else if (d === 1) {
      itineraryDays.push({
        dayNumber: 1,
        title: `Ngày 1: Khởi hành từ ${departureCityName} đến ${chosenLocation}`,
        morning: `Di chuyển từ ${departureCityName} đến ${chosenLocation}, làm thủ tục nhận phòng và nghỉ ngơi lấy sức.`,
        afternoon: `Khám phá những địa danh biểu tượng đầu tiên của ${chosenLocation}, cảm nhận nhịp sống và văn hóa địa phương.`,
        evening: `Thưởng thức bữa tối chào mừng với ẩm thực đặc trưng vùng miền và dạo chơi khu vực trung tâm về đêm.`,
        foodSuggestion: `Bữa tối món đặc sản địa phương tại quán nổi tiếng được người dân gợi ý.`,
        travelTip: "Kiểm tra kỹ giấy tờ tùy thân, vé/xác nhận đặt tour trước khi xuất phát."
      });
    } else if (d === days) {
      itineraryDays.push({
        dayNumber: d,
        title: `Ngày ${d}: Mua sắm đặc sản & Trở về ${departureCityName}`,
        morning: `Thức dậy sớm đón bình minh, ăn sáng nhẹ và dạo chợ địa phương mua quà lưu niệm, đặc sản.`,
        afternoon: `Trả phòng trước 12:00, di chuyển ra bến xe/sân bay quay về ${departureCityName}, kết thúc hành trình đáng nhớ.`,
        evening: `Về đến ${departureCityName}, nghỉ ngơi và lưu giữ bộ ảnh kỷ niệm chuyến đi.`,
        foodSuggestion: `Cà phê sáng ngắm cảnh và mua đặc sản khô làm quà cho gia đình, bạn bè.`,
        travelTip: "Đóng gói hành lý gọn gàng trước giờ check-out, chừa khoảng trống cho quà lưu niệm."
      });
    } else {
      itineraryDays.push({
        dayNumber: d,
        title: `Ngày ${d}: Trải nghiệm trọn vẹn ${chosenLocation}`,
        morning: `Tham quan điểm đến nổi bật nhất của ${chosenLocation} vào khung giờ sáng mát mẻ và ít đông đúc.`,
        afternoon:
          pace === "relaxed"
            ? `Nghỉ trưa thư giãn, chiều trải nghiệm dịch vụ nghỉ dưỡng hoặc ngắm hoàng hôn tuyệt đẹp.`
            : `Tiếp tục hành trình khám phá điểm check-in thiên nhiên, văn hóa đặc sắc tại ${chosenLocation}.`,
        evening: `Tự do khám phá ẩm thực đường phố về đêm và tham gia hoạt động giải trí địa phương.`,
        foodSuggestion: `Combo hải sản / món nướng đặc sản vùng ${chosenLocation}.`,
        travelTip: "Mang theo kem chống nắng, mũ nón và nước uống cá nhân khi di chuyển ngoài trời."
      });
    }
  }

  const styleText = styles.map((s) => STYLE_LABELS[s] || s).join(", ") || "Trải nghiệm đa dạng";
  const summaryText = departureNotice?.hasMismatch && topTour
    ? `${departureNotice.message} Gợi ý phù hợp nhất hiện khởi hành từ ${topTour.departureName} với tổng ngân sách dự kiến ${budget.toLocaleString("vi-VN")} đ.`
    : `Lịch trình được thiết kế tối ưu theo phong cách ${styleText.toLowerCase()}, xuất phát từ ${departureCityName} với ngân sách dự kiến ${budget.toLocaleString("vi-VN")} đ.`;

  return {
    title: `Hành trình ${chosenLocation} ${days} Ngày ${Math.max(0, days - 1)} Đêm dành cho ${adults} người lớn${children > 0 ? `, ${children} trẻ em` : ""}`,
    summary: summaryText,
    bestSeasonTip: `Nên đặt tour sớm trước 7–14 ngày để giữ chỗ đẹp và mức giá ưu đãi nhất cho đoàn ${adults + children} khách.`,
    departureNotice,
    budgetBreakdown: {
      tourCost,
      foodAndDrink,
      transportAndTickets,
      contingency,
      totalEstimated,
      withinBudget: totalEstimated <= budget
    },
    days: itineraryDays,
    matchedTours: selectedTours,
    packingChecklist: [
      "CCCD/Hộ chiếu bản gốc và thông tin xác nhận đặt tour",
      "Trang phục thoải mái theo thời tiết + 1 bộ đồ đẹp chụp ảnh",
      "Giày thể thao/dép đi biển chống trượt",
      "Kem chống nắng, kính râm, thuốc say xe & đồ y tế cơ bản",
      "Sạc dự phòng và túi chống nước cho điện thoại"
    ]
  };
};

// Hậu kiểm dữ liệu AI trả về để chống bịa đặt tour/giá (Anti-hallucination)
const validateAndNormalizePlan = (rawAiPlan, preferences, candidateTours, departureNotice = { hasMismatch: false }) => {
  const fallback = buildLocalFallbackPlan(preferences, candidateTours, departureNotice);
  if (!rawAiPlan || typeof rawAiPlan !== "object") {
    return fallback;
  }

  const tourById = new Map();
  const tourBySlug = new Map();
  candidateTours.forEach((t) => {
    tourById.set(String(t.tourId), t);
    if (t.slug) tourBySlug.set(String(t.slug), t);
  });

  const normDest = normalizeVietnamese(preferences.destination);
  const isFlexibleDest =
    !normDest ||
    normDest.includes("ai goi y") ||
    normDest.includes("bat ky") ||
    normDest.includes("tuy chon");
  const hasAnyDestTour = isFlexibleDest || candidateTours.some((t) => t.destMatched);

  // 1. Validate matchedTours đối chiếu 100% với DB
  const validMatchedTours = [];
  const seenIds = new Set();

  if (hasAnyDestTour && Array.isArray(rawAiPlan.matchedTours)) {
    rawAiPlan.matchedTours.forEach((item) => {
      if (!item) return;
      const found = tourById.get(String(item.tourId || "")) || tourBySlug.get(String(item.slug || ""));
      if (found && !seenIds.has(found.tourId) && (isFlexibleDest || found.destMatched)) {
        seenIds.add(found.tourId);
        const prefix = found.isOutOfStock ? "Hiện tạm hết chỗ cho số khách đã chọn • " : "";
        validMatchedTours.push({
          tourId: found.tourId,
          reason: `${prefix}${String(item.reason || found.matchReasons[0] || "Phù hợp với tiêu chí chuyến đi của bạn.")}`.slice(0, 260),
          matchScore: Math.min(99, Math.max(60, Number(item.matchScore) || found.score || 85))
        });
      }
    });
  }

  // Nếu AI bỏ sót hoặc gợi ý ID không tồn tại -> bổ sung từ top candidate thật (chỉ khi có tour phù hợp)
  if (hasAnyDestTour && validMatchedTours.length === 0 && fallback.matchedTours.length > 0) {
    validMatchedTours.push(...fallback.matchedTours);
  }

  // Nếu không có tour từ điểm khởi hành đã chọn nhưng có tour khớp điểm đến ở nơi khác -> đảm bảo tour khớp điểm đến được ưu tiên lên đầu
  if (departureNotice?.hasMismatch && candidateTours.some((t) => t.destMatched)) {
    const destToursInValid = validMatchedTours.filter((m) => tourById.get(m.tourId)?.destMatched);
    if (destToursInValid.length === 0) {
      const topDestTour = candidateTours.find((t) => t.destMatched);
      if (topDestTour) {
        validMatchedTours.unshift({
          tourId: topDestTour.tourId,
          reason: `Khởi hành từ ${topDestTour.departureName} (thay cho ${preferences.departureCityName}) • Phù hợp điểm đến ${preferences.destination}`,
          matchScore: Math.min(96, Math.max(75, topDestTour.score))
        });
      }
    }
  }

  // 2. Validate Days
  const targetDays = Math.min(10, Math.max(1, Number(preferences.days) || 3));
  let normalizedDays = [];

  if (Array.isArray(rawAiPlan.days) && rawAiPlan.days.length > 0) {
    normalizedDays = rawAiPlan.days.slice(0, targetDays).map((d, idx) => ({
      dayNumber: idx + 1,
      title: String(d?.title || `Ngày ${idx + 1}: Khám phá hành trình`),
      morning: String(d?.morning || "Tham quan các điểm nổi bật vào buổi sáng."),
      afternoon: String(d?.afternoon || "Trải nghiệm hoạt động địa phương vào buổi chiều."),
      evening: String(d?.evening || "Thưởng thức ẩm thực và nghỉ ngơi buổi tối."),
      foodSuggestion: String(d?.foodSuggestion || "Đặc sản địa phương nổi bật."),
      travelTip: String(d?.travelTip || "Mang theo nước uống và giày thoải mái.")
    }));
  }

  // Bù ngày nếu AI trả về thiếu so với số ngày yêu cầu
  while (normalizedDays.length < targetDays) {
    const nextIdx = normalizedDays.length;
    normalizedDays.push(
      fallback.days[nextIdx] || {
        dayNumber: nextIdx + 1,
        title: `Ngày ${nextIdx + 1}: Trải nghiệm tự do & nghỉ ngơi`,
        morning: "Thư giãn, thưởng thức cà phê sáng và dạo bộ ngắm cảnh.",
        afternoon: "Mua sắm đặc sản, chụp ảnh kỷ niệm.",
        evening: "Dùng bữa tối ấm cúng cùng người thân/bạn bè.",
        foodSuggestion: "Các món đặc sản địa phương.",
        travelTip: "Kiểm tra lại hành lý trước khi di chuyển."
      }
    );
  }

  // 3. Validate Budget Breakdown dựa trên giá thật của tour đầu tiên
  const primaryTourId = validMatchedTours[0]?.tourId;
  const primaryTour = primaryTourId ? tourById.get(primaryTourId) : null;
  const budgetLimit = Number(preferences.budget) || 10000000;

  const aiBudget = rawAiPlan.budgetBreakdown || {};
  const tourCost = primaryTour ? primaryTour.groupPrice : 0;
  let foodAndDrink = Math.max(0, Number(aiBudget.foodAndDrink) || fallback.budgetBreakdown.foodAndDrink);
  let transportAndTickets = Math.max(0, Number(aiBudget.transportAndTickets) || fallback.budgetBreakdown.transportAndTickets);
  let contingency = Math.max(0, Number(aiBudget.contingency) || fallback.budgetBreakdown.contingency);

  // Nếu giá tour nằm trong ngân sách nhưng chi phí phụ AI ước tính làm lố nhẹ ngân sách -> tự cân đối lại chi phí phát sinh cho sát ngân sách người dùng
  const extraSum = foodAndDrink + transportAndTickets + contingency;
  const remainingBudget = budgetLimit - tourCost;
  if (remainingBudget >= 0 && extraSum > remainingBudget) {
    const scale = extraSum > 0 ? remainingBudget / extraSum : 0;
    foodAndDrink = Math.round(foodAndDrink * scale);
    transportAndTickets = Math.round(transportAndTickets * scale);
    contingency = Math.max(0, remainingBudget - foodAndDrink - transportAndTickets);
  }

  const totalEstimated = tourCost + foodAndDrink + transportAndTickets + contingency;

  // 4. Validate checklist
  const checklist =
    Array.isArray(rawAiPlan.packingChecklist) && rawAiPlan.packingChecklist.length > 0
      ? rawAiPlan.packingChecklist.slice(0, 8).map((x) => String(x))
      : fallback.packingChecklist;

  return {
    title: String(rawAiPlan.title || fallback.title).slice(0, 180),
    summary: String(rawAiPlan.summary || fallback.summary).slice(0, 500),
    bestSeasonTip: String(rawAiPlan.bestSeasonTip || fallback.bestSeasonTip).slice(0, 300),
    departureNotice,
    budgetBreakdown: {
      tourCost,
      foodAndDrink,
      transportAndTickets,
      contingency,
      totalEstimated,
      withinBudget: totalEstimated <= budgetLimit
    },
    days: normalizedDays,
    matchedTours: validMatchedTours.slice(0, 3),
    packingChecklist: checklist
  };
};

// Parse JSON an toàn từ response text của Gemini (xử lý markdown fence, text thừa, trailing comma)
const parseGeminiJson = (rawText = "") => {
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch (firstErr) {
    const startIdx = cleaned.indexOf("{");
    const endIdx = cleaned.lastIndexOf("}");
    if (startIdx !== -1 && endIdx > startIdx) {
      const sliced = cleaned
        .slice(startIdx, endIdx + 1)
        .replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(sliced);
    }
    throw firstErr;
  }
};

// Gọi Gemini API với Structured Output JSON + Fallback thông minh
const generateTripPlan = async ({ preferences, allTours = [], cityMap = new Map() }) => {
  const startTime = Date.now();
  const rankedTours = rankCandidateTours(allTours, preferences, cityMap);
  const departureNotice = analyzeDepartureAvailability(rankedTours, preferences);

  const normDest = normalizeVietnamese(preferences.destination);
  const isFlexibleDest =
    !normDest ||
    normDest.includes("ai goi y") ||
    normDest.includes("bat ky") ||
    normDest.includes("tuy chon");
  const hasDestTours = isFlexibleDest || rankedTours.some((t) => t.destMatched);

  // Nếu không có tour khởi hành từ điểm chọn nhưng có tour đến điểm đến mong muốn từ nơi khác -> ưu tiên đưa tour khớp điểm đến lên đầu
  const orderedTours =
    !isFlexibleDest && rankedTours.some((t) => t.destMatched)
      ? rankedTours.filter((t) => t.destMatched)
      : isFlexibleDest
        ? rankedTours
        : [];
  const candidateTours = orderedTours.slice(0, 5);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "" || apiKey === "your_gemini_api_key_here" || isPromptInjection(preferences.note) || isPromptInjection(preferences.destination)) {
    const fallbackPlan = buildLocalFallbackPlan(preferences, candidateTours, departureNotice);
    return {
      planData: fallbackPlan,
      aiMeta: {
        modelUsed: "local-smart-planner",
        isFallback: true,
        generationTimeMs: Date.now() - startTime
      }
    };
  }

  const toursContext = candidateTours.map((t, i) => {
    const schedulesSummary = Array.isArray(t.schedules)
      ? t.schedules.slice(0, 3).map((s) => `${s.title}: ${stripHtml(s.description).slice(0, 95)}`).join(" | ")
      : "";
    return {
      index: i + 1,
      tourId: t.tourId,
      name: t.name,
      time: t.time,
      departureCity: t.departureName,
      locations: t.locationNames,
      groupPriceVND: t.groupPrice,
      adultPriceVND: t.priceNewAdult || t.priceAdult || 0,
      ratingAverage: t.ratingAverage || 5.0,
      stockAdult: t.stockAdult || 0,
      schedulesSummary
    };
  });

  const styleLabels = (preferences.styles || []).map((s) => STYLE_LABELS[s] || s).join(", ") || "Tổng hợp";
  const paceDesc = PACE_LABELS[preferences.pace] || PACE_LABELS.balanced;

  const noTourRule = !hasDestTours
    ? `\n5. HIỆN KHÔNG CÓ TOUR TRỌN GÓI KHỚP ĐIỂM ĐẾN "${preferences.destination}": Trả mảng "matchedTours" rỗng [], đặt "tourCost": 0 và lập lịch trình tự túc chi tiết với chi phí dự kiến hợp lý trong ngân sách.`
    : "";
  const departureRule = departureNotice.hasMismatch && hasDestTours
    ? `\n${noTourRule ? "6" : "5"}. LƯU Ý ĐIỂM KHỞI HÀNH: ${departureNotice.message} Hãy nói rõ điều này trong "summary", ưu tiên chọn tour khớp điểm đến mong muốn dù khởi hành từ thành phố khác, và ở Ngày 1 nhắc khách tự di chuyển tới điểm khởi hành thực tế (departureCity) của tour.`
    : "";

  const nextRuleNum = 5 + (noTourRule ? 1 : 0) + (departureRule ? 1 : 0);

  const systemInstruction = `Bạn là Chuyên gia Thiết kế Lịch trình Du lịch AI của hệ thống TuanViVu.
Nhiệm vụ: Dựa vào yêu cầu của khách hàng và DANH SÁCH TOUR THỰC TẾ trong database TuanViVu, hãy lập một kế hoạch du lịch chi tiết từng ngày và chọn ra 1 đến 3 tour phù hợp nhất.

[QUY TẮC BẮT BUỘC]
1. CHỈ ĐƯỢC chọn tourId tồn tại trong danh sách tour thật được cung cấp bên dưới. Tuyệt đối KHÔNG tự bịa tourId hoặc giá tour.
2. Tạo chính xác ${preferences.days} ngày trong mảng "days" (từ dayNumber 1 đến ${preferences.days}).
3. Dự trù ngân sách thực tế bằng VNĐ (số nguyên) cho tổng ${preferences.adults} người lớn và ${preferences.children} trẻ em sao cho tổng chi phí tối ưu trong ngân sách tối đa. Nếu chọn tour trọn gói làm chính, phần foodAndDrink và transportAndTickets là chi phí phát sinh thêm ngoài tour.
4. Ngôn ngữ: Tiếng Việt tự nhiên, chuyên nghiệp, truyền cảm hứng, ngắn gọn súc tích.${noTourRule}${departureRule}
${nextRuleNum}. Trả về ĐÚNG định dạng JSON theo schema sau (không kèm markdown hay giải thích ngoài JSON):
{
  "title": "string",
  "summary": "string",
  "bestSeasonTip": "string",
  "budgetBreakdown": {
    "tourCost": number,
    "foodAndDrink": number,
    "transportAndTickets": number,
    "contingency": number
  },
  "days": [
    {
      "dayNumber": number,
      "title": "string",
      "morning": "string",
      "afternoon": "string",
      "evening": "string",
      "foodSuggestion": "string",
      "travelTip": "string"
    }
  ],
  "matchedTours": [
    {
      "tourId": "string (phải khớp chính xác tourId trong danh sách)",
      "reason": "string (lý do cụ thể phù hợp với yêu cầu khách)",
      "matchScore": number (từ 65 đến 99)
    }
  ],
  "packingChecklist": ["string"]
}`;

  const userPrompt = `YÊU CẦU KHÁCH HÀNG:
- Điểm khởi hành: ${preferences.departureCityName || "Linh hoạt"}
- Điểm đến mong muốn: ${preferences.destination || "Để AI gợi ý điểm đến phù hợp nhất"}
- Thời gian: ${preferences.days} ngày
- Tổng ngân sách tối đa: ${Number(preferences.budget).toLocaleString("vi-VN")} VNĐ
- Số lượng khách: ${preferences.adults} người lớn, ${preferences.children} trẻ em
- Phong cách du lịch: ${styleLabels}
- Nhịp độ: ${paceDesc}
- Ghi chú thêm: ${preferences.note || "Không có"}

DANH SÁCH TOUR THỰC TẾ TRONG HỆ THỐNG TUANVIVU:
${JSON.stringify(toursContext, null, 2)}`;

  const candidateModels = [
    process.env.GEMINI_MODEL || "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-flash-latest"
  ].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
    const modelName = candidateModels[mIdx];
    const requestTimeout = mIdx === 0 ? 24000 : 10000;
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
      const response = await axios.post(
        endpoint,
        {
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }]
            }
          ],
          generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 8192,
            responseMimeType: "application/json"
          }
        },
        {
          headers: { "Content-Type": "application/json" },
          timeout: requestTimeout
        }
      );

      const rawText = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) {
        const parsed = parseGeminiJson(rawText);
        const validatedPlan = validateAndNormalizePlan(parsed, preferences, candidateTours, departureNotice);
        return {
          planData: validatedPlan,
          aiMeta: {
            modelUsed: modelName,
            isFallback: false,
            generationTimeMs: Date.now() - startTime
          }
        };
      }
    } catch (err) {
      console.warn(`[TripPlanner AI] Model ${modelName} error:`, err.response?.status || err.code, err.response?.data?.error?.message || err.message);
    }
  }

  // Tất cả model đều lỗi/timeout -> kích hoạt Smart Local Fallback
  const fallbackPlan = buildLocalFallbackPlan(preferences, candidateTours, departureNotice);
  return {
    planData: fallbackPlan,
    aiMeta: {
      modelUsed: "local-smart-planner",
      isFallback: true,
      generationTimeMs: Date.now() - startTime
    }
  };
};

module.exports = {
  generateTripPlan,
  rankCandidateTours,
  analyzeDepartureAvailability,
  buildLocalFallbackPlan,
  validateAndNormalizePlan,
  parseGeminiJson,
  calcTourGroupPrice,
  normalizeVietnamese,
  stripHtml,
  parseDurationDays,
  isPromptInjection,
  STYLE_LABELS,
  PACE_LABELS
};
