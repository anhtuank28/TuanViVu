const moment = require("moment");

const QUIZ_QUESTIONS = [
  {
    key: "scenery",
    step: 1,
    title: "Khung cảnh nào khiến bạn hào hứng nhất lúc này?",
    subtitle: "Chọn 1 không gian mơ ước cho chuyến đi sắp tới",
    options: [
      {
        value: "beach",
        label: "Biển xanh & Nghỉ dưỡng",
        desc: "Cát trắng, nắng vàng, lặn ngắm san hô & resort thư giãn",
        icon: "fa-solid fa-umbrella-beach"
      },
      {
        value: "mountain",
        label: "Núi non & Săn mây",
        desc: "Chinh phục đỉnh cao, đèo hùng vĩ và thiên nhiên nguyên sơ",
        icon: "fa-solid fa-mountain-sun"
      },
      {
        value: "culture",
        label: "Văn hóa & Ẩm thực",
        desc: "Phố cổ, di sản lâu đời, chợ đêm và đặc sản địa phương",
        icon: "fa-solid fa-landmark"
      },
      {
        value: "city",
        label: "Đô thị & Giải trí",
        desc: "Thành phố sầm uất, công viên chủ đề & mua sắm hiện đại",
        icon: "fa-solid fa-city"
      }
    ]
  },
  {
    key: "companion",
    step: 2,
    title: "Bạn dự định đồng hành cùng ai?",
    subtitle: "Nhịp độ và dịch vụ sẽ được tinh chỉnh theo nhóm khách",
    options: [
      {
        value: "couple",
        label: "Cặp đôi lãng mạn",
        desc: "Không gian riêng tư, nhiều góc check-in đẹp & thư thái",
        icon: "fa-solid fa-heart"
      },
      {
        value: "family",
        label: "Gia đình nhiều thế hệ",
        desc: "Lịch trình nhẹ nhàng, an toàn, có hoạt động cho trẻ nhỏ",
        icon: "fa-solid fa-people-roof"
      },
      {
        value: "friends",
        label: "Nhóm bạn thân",
        desc: "Nhiều trải nghiệm vui nhộn, khám phá tối đa & ăn uống thả ga",
        icon: "fa-solid fa-user-group"
      },
      {
        value: "solo",
        label: "Đi một mình / Tự do",
        desc: "Gọn nhẹ, linh hoạt, dễ kết nối và tìm cảm hứng mới",
        icon: "fa-solid fa-person-hiking"
      }
    ]
  },
  {
    key: "duration",
    step: 3,
    title: "Bạn có thể dành bao nhiêu ngày cho chuyến đi?",
    subtitle: "Chọn quỹ thời gian lý tưởng để không bị cập rập",
    options: [
      {
        value: "short",
        label: "Ngắn ngày (1 – 2 ngày)",
        desc: "Tranh thủ cuối tuần để đổi gió nhanh và tiết kiệm phép",
        icon: "fa-regular fa-clock"
      },
      {
        value: "medium",
        label: "Vừa đẹp (3 – 4 ngày)",
        desc: "Đủ thời gian khám phá trọn vẹn điểm nhấn nổi bật nhất",
        icon: "fa-regular fa-calendar-days"
      },
      {
        value: "long",
        label: "Chuyến đi dài (5 – 9 ngày)",
        desc: "Hành trình trải nghiệm sâu hoặc khám phá liên tuyến quốc tế",
        icon: "fa-solid fa-plane-departure"
      }
    ]
  },
  {
    key: "budgetTier",
    step: 4,
    title: "Mức ngân sách dự kiến cho mỗi người?",
    subtitle: "Hệ thống sẽ ưu tiên tour có giá thực tế nằm sát khoảng này",
    options: [
      {
        value: "saving",
        label: "Tiết kiệm (Dưới 4 triệu)",
        desc: "Tối ưu chi phí nhưng vẫn đầy đủ dịch vụ cốt lõi",
        icon: "fa-solid fa-piggy-bank"
      },
      {
        value: "balanced",
        label: "Cân bằng (4 – 10 triệu)",
        desc: "Chất lượng ổn định, khách sạn đẹp và nhiều điểm tham quan",
        icon: "fa-solid fa-wallet"
      },
      {
        value: "comfort",
        label: "Thoải mái (10 – 25 triệu)",
        desc: "Trải nghiệm cao cấp, bay thẳng hoặc du lịch Châu Á",
        icon: "fa-solid fa-gem"
      },
      {
        value: "luxury",
        label: "Cao cấp (Trên 25 triệu)",
        desc: "Hành trình đẳng cấp sang trọng hoặc khám phá Âu – Úc – Mỹ",
        icon: "fa-solid fa-crown"
      }
    ]
  },
  {
    key: "scope",
    step: 5,
    title: "Bạn muốn vi vu trong nước hay xuất ngoại?",
    subtitle: "Bước cuối cùng để chốt chân dung du lịch của bạn",
    options: [
      {
        value: "domestic",
        label: "Du lịch Việt Nam",
        desc: "Thủ tục nhanh gọn, cảnh đẹp đa dạng từ Bắc vào Nam",
        icon: "fa-solid fa-flag"
      },
      {
        value: "international",
        label: "Du lịch Nước ngoài",
        desc: "Trải nghiệm văn hóa mới tại Châu Á, Châu Âu, Úc hoặc Mỹ",
        icon: "fa-solid fa-earth-americas"
      },
      {
        value: "any",
        label: "Linh hoạt cả hai",
        desc: "Đi đâu cũng được, miễn là tour phù hợp nhất với gu đã chọn",
        icon: "fa-solid fa-compass"
      }
    ]
  }
];

const TRAVEL_PERSONAS = {
  "beach-retreat": {
    key: "beach-retreat",
    title: "Tín đồ Biển Xanh & Nghỉ dưỡng",
    badge: "Biển đảo thư giãn",
    tagline: "Nạp lại năng lượng bên sóng biển, nắng ấm và những resort xanh mát.",
    description:
      "Bạn ưu tiên sự thư thái, nhịp đi dễ chịu và không khí thoáng đãng của biển đảo. Một lịch trình có thời gian ngắm hoàng hôn, thưởng thức hải sản và tận hưởng dịch vụ nghỉ dưỡng sẽ hợp với bạn nhất.",
    strengths: ["Nhịp độ dễ chịu, ít vội vã", "Ưu tiên cảnh quan biển đảo", "Trải nghiệm ẩm thực hải sản"],
    recommendedStyles: ["bien-dao", "nghi-duong"],
    defaultDestination: "Phú Quốc"
  },
  "mountain-explorer": {
    key: "mountain-explorer",
    title: "Nhà Thám hiểm Núi Rừng",
    badge: "Khám phá thiên nhiên",
    tagline: "Say mê những cung đèo ngoạn mục, biển mây buổi sớm và văn hóa bản địa.",
    description:
      "Bạn thích cảm giác chinh phục, hòa mình vào thiên nhiên kỳ vĩ và ghi lại những khung hình ấn tượng ở vùng cao hoặc hang động độc đáo.",
    strengths: ["Ưa trải nghiệm thiên nhiên hùng vĩ", "Hứng thú với văn hóa vùng cao", "Năng lượng khám phá cao"],
    recommendedStyles: ["kham-pha", "van-hoa"],
    defaultDestination: "Sapa"
  },
  "heritage-foodie": {
    key: "heritage-foodie",
    title: "Người Yêu Văn hóa & Ẩm thực",
    badge: "Di sản & Bản địa",
    tagline: "Đi để hiểu lịch sử, dạo phố cổ và nếm trọn tinh hoa ẩm thực từng vùng.",
    description:
      "Mỗi điểm đến với bạn là một câu chuyện sống động. Bạn tìm kiếm những hành trình giàu chiều sâu văn hóa, thắng cảnh di sản và đặc sản địa phương chuẩn vị.",
    strengths: ["Yêu thích di sản & chiều sâu văn hóa", "Đam mê khám phá ẩm thực", "Cân bằng tham quan & trải nghiệm"],
    recommendedStyles: ["van-hoa", "am-thuc"],
    defaultDestination: "Đà Nẵng - Hội An"
  },
  "family-joy": {
    key: "family-joy",
    title: "Kiến trúc sư Kỳ nghỉ Gia đình",
    badge: "Trọn gói tiện nghi",
    tagline: "Chu đáo từng chặng, cân bằng niềm vui cho trẻ nhỏ và sự thoải mái cho cả nhà.",
    description:
      "Bạn đặt sự an toàn, tiện nghi và gắn kết lên hàng đầu. Những tour trọn gói có điểm vui chơi nổi bật, di chuyển hợp lý và dịch vụ chuẩn mực là lựa chọn sáng giá.",
    strengths: ["Lịch trình trọn gói an tâm", "Phù hợp nhiều độ tuổi", "Điểm vui chơi & nghỉ dưỡng hài hòa"],
    recommendedStyles: ["gia-dinh", "nghi-duong"],
    defaultDestination: "Đà Nẵng"
  },
  "global-jetsetter": {
    key: "global-jetsetter",
    title: "Công dân Toàn cầu Sành điệu",
    badge: "Khám phá Thế giới",
    tagline: "Sẵn sàng mở rộng tầm mắt qua những đô thị biểu tượng và nền văn hóa mới.",
    description:
      "Bạn yêu thích trải nghiệm chuẩn quốc tế, từ các thành phố sôi động tại Châu Á đến những cung đường kinh điển ở Châu Âu, Úc hay Mỹ.",
    strengths: ["Khám phá đa văn hóa quốc tế", "Dịch vụ bài bản chuẩn mực", "Hành trình nhiều điểm check-in biểu tượng"],
    recommendedStyles: ["kham-pha", "van-hoa", "am-thuc"],
    defaultDestination: "AI gợi ý điểm đến phù hợp"
  }
};

const VALID_OPTIONS = new Map(
  QUIZ_QUESTIONS.map((q) => [q.key, new Set(q.options.map((o) => o.value))])
);

const DEFAULT_ANSWERS = {
  scenery: "beach",
  companion: "couple",
  duration: "medium",
  budgetTier: "balanced",
  scope: "any"
};

const normalizeVietnamese = (str = "") => {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
};

const parseTourDurationDays = (timeStr = "") => {
  const match = String(timeStr || "").match(/(\d+)\s*(?:ngày|ngay|day)/i);
  if (match) return Math.max(1, parseInt(match[1], 10));
  return 3;
};

const normalizeQuizAnswers = (raw = {}) => {
  const src = raw && typeof raw === "object" ? raw : {};
  const result = {};
  Object.keys(DEFAULT_ANSWERS).forEach((key) => {
    const val = String(src[key] || "").trim().toLowerCase();
    result[key] = VALID_OPTIONS.get(key)?.has(val) ? val : DEFAULT_ANSWERS[key];
  });
  return result;
};

const hasCompleteQuizQuery = (query = {}) => {
  if (!query || typeof query !== "object") return false;
  return Object.keys(DEFAULT_ANSWERS).every((key) => {
    const val = String(query[key] || "").trim().toLowerCase();
    return VALID_OPTIONS.get(key)?.has(val);
  });
};

const determinePersona = (answers) => {
  const { scenery, companion, budgetTier, scope } = normalizeQuizAnswers(answers);

  if (scope === "international") {
    return TRAVEL_PERSONAS["global-jetsetter"];
  }
  if (budgetTier === "luxury" && scope !== "domestic" && scenery !== "beach") {
    return TRAVEL_PERSONAS["global-jetsetter"];
  }
  if (companion === "family" && scenery !== "mountain") {
    return TRAVEL_PERSONAS["family-joy"];
  }
  if (scenery === "beach") {
    return TRAVEL_PERSONAS["beach-retreat"];
  }
  if (scenery === "mountain") {
    return TRAVEL_PERSONAS["mountain-explorer"];
  }
  if (scenery === "culture") {
    return TRAVEL_PERSONAS["heritage-foodie"];
  }
  if (scenery === "city") {
    return scope === "domestic" ? TRAVEL_PERSONAS["family-joy"] : TRAVEL_PERSONAS["global-jetsetter"];
  }
  return TRAVEL_PERSONAS["heritage-foodie"];
};

const INTERNATIONAL_KEYWORDS = [
  "thai lan", "bangkok", "pattaya", "han quoc", "seoul", "nami", "nhat ban", "tokyo", "kyoto",
  "dai loan", "dai bac", "singapore", "malaysia", "bali", "indonesia", "uc", "sydney", "melbourne",
  "chau au", "phap", "thuy si", "y", "anh quoc", "london", "my", "nuoc ngoai"
];

const classifyTourScope = (tour = {}, domesticCatIds = new Set(), internationalCatIds = new Set()) => {
  const catId = tour.category ? String(tour.category) : "";
  if (internationalCatIds.has(catId)) return "international";
  if (domesticCatIds.has(catId)) return "domestic";

  const text = normalizeVietnamese(`${tour.name || ""} ${(tour.locations || []).join(" ")}`);
  if (INTERNATIONAL_KEYWORDS.some((kw) => text.includes(kw))) {
    return "international";
  }
  return "domestic";
};

const SCENERY_KEYWORDS = {
  beach: ["bien", "dao", "vinh", "phu quoc", "nha trang", "da nang", "bali", "ha long", "du thuyen", "san ho"],
  mountain: ["nui", "sapa", "fansipan", "ha giang", "hang", "son doong", "deo", "tam giac mach", "cat cat", "trekking"],
  culture: ["trang an", "bai dinh", "co do", "hoa lu", "hoi an", "hue", "pho co", "mien tay", "dai loan", "nhat ban", "kyoto", "chua"],
  city: ["singapore", "bangkok", "pattaya", "seoul", "tokyo", "london", "sydney", "my", "chau au", "paris", "ba na", "grand world", "everland"]
};

const COMPANION_KEYWORDS = {
  couple: ["phu quoc", "sapa", "bali", "du thuyen", "phap", "thuy si", "hoi an", "lang man"],
  family: ["gia dinh", "safari", "vinpearl", "ba na", "singapore", "thai lan", "phu quoc", "da nang", "nhe nhang"],
  friends: ["ha giang", "sapa", "thai lan", "han quoc", "nha trang", "kham pha", "son doong"],
  solo: ["1 ngay", "2 ngay", "sapa", "hoi an", "trang an", "nhat ban", "singapore"]
};

const BUDGET_RANGES = {
  saving: { min: 0, max: 4000000, label: "dưới 4 triệu", representativeBudget: 4000000 },
  balanced: { min: 3500000, max: 10500000, label: "4 – 10 triệu", representativeBudget: 8000000 },
  comfort: { min: 9500000, max: 25500000, label: "10 – 25 triệu", representativeBudget: 18000000 },
  luxury: { min: 24000000, max: Infinity, label: "trên 25 triệu", representativeBudget: 35000000 }
};

const DURATION_RANGES = {
  short: { min: 1, max: 2, representativeDays: 2 },
  medium: { min: 3, max: 4, representativeDays: 3 },
  long: { min: 5, max: 12, representativeDays: 6 }
};

const rankToursForQuiz = (tours = [], rawAnswers = {}, context = {}) => {
  const answers = normalizeQuizAnswers(rawAnswers);
  const cityMap = context.cityMap || new Map();
  const domesticCatIds = context.domesticCategoryIds || new Set();
  const internationalCatIds = context.internationalCategoryIds || new Set();

  const budgetSpec = BUDGET_RANGES[answers.budgetTier];
  const durationSpec = DURATION_RANGES[answers.duration];
  const sceneryKws = SCENERY_KEYWORDS[answers.scenery] || [];
  const companionKws = COMPANION_KEYWORDS[answers.companion] || [];

  const scored = tours.map((tour) => {
    const tourDays = parseTourDurationDays(tour.time);
    const price = Number(tour.priceNewAdult || tour.priceAdult || 0);
    const stockAdult = Math.max(0, Number(tour.stockAdult || 0));
    const isOutOfStock = stockAdult <= 0;
    const tourScope = classifyTourScope(tour, domesticCatIds, internationalCatIds);

    const locationNames = Array.isArray(tour.locations)
      ? tour.locations.map((loc) => cityMap.get(String(loc)) || String(loc)).filter(Boolean)
      : [];
    const locationFromName = tour.locationFrom
      ? cityMap.get(String(tour.locationFrom)) || String(tour.locationFrom)
      : "Toàn quốc";

    const primaryText = normalizeVietnamese(`${tour.name || ""} ${locationNames.join(" ")}`);
    const schedulesText = normalizeVietnamese(
      Array.isArray(tour.schedules)
        ? tour.schedules.map((s) => `${s?.title || ""} ${s?.description || ""}`).join(" ")
        : ""
    );

    let score = 0;
    const matchReasons = [];

    // 1. Phạm vi Trong nước / Nước ngoài
    if (answers.scope === "any") {
      score += 12;
    } else if (tourScope === answers.scope) {
      score += 35;
      matchReasons.push(answers.scope === "domestic" ? "Hành trình trong nước" : "Hành trình quốc tế");
    } else {
      score -= 35;
    }

    // 2. Khung cảnh / chủ đề
    const primaryHits = sceneryKws.filter((kw) => primaryText.includes(kw)).length;
    const scheduleHits = sceneryKws.filter((kw) => schedulesText.includes(kw)).length;
    if (primaryHits > 0) {
      score += Math.min(35, 22 + primaryHits * 6);
      matchReasons.push("Đúng phong cách điểm đến bạn thích");
    } else if (scheduleHits > 0) {
      score += 18;
      matchReasons.push("Có hoạt động hợp gu trong lịch trình");
    }

    // 3. Ngân sách
    if (price >= budgetSpec.min && price <= budgetSpec.max) {
      score += 30;
      matchReasons.push(`Vừa tầm ngân sách ${budgetSpec.label}`);
    } else if (answers.budgetTier === "saving" && price <= 5500000) {
      score += 10;
    } else if (answers.budgetTier !== "luxury" && price > budgetSpec.max && price <= budgetSpec.max * 1.25) {
      score += 10;
    } else if (answers.budgetTier === "luxury" && price >= 18000000) {
      score += 15;
    } else {
      score -= 20;
    }

    // 4. Thời lượng
    if (tourDays >= durationSpec.min && tourDays <= durationSpec.max) {
      score += 20;
      matchReasons.push(`Thời lượng chuẩn ${tour.time || `${tourDays} ngày`}`);
    } else {
      const dist = tourDays < durationSpec.min ? durationSpec.min - tourDays : tourDays - durationSpec.max;
      score += dist === 1 ? 10 : -Math.min(12, dist * 3);
    }

    // 5. Đồng hành & Đánh giá
    if (companionKws.some((kw) => primaryText.includes(kw) || schedulesText.includes(kw))) {
      score += 12;
    }
    const ratingAverage = Number(Number(tour.ratingAverage || 5.0).toFixed(1));
    score += ratingAverage * 2;

    // 6. Tồn kho
    if (isOutOfStock) {
      score -= 55;
    } else if (stockAdult > 0) {
      matchReasons.push(`Còn ${stockAdult} chỗ`);
    }

    const depDate = tour.departureDate ? new Date(tour.departureDate) : null;
    const departureDateFormat =
      depDate && !Number.isNaN(depDate.getTime())
        ? moment(depDate).format("DD/MM/YYYY")
        : "Hàng tuần";

    return {
      tourId: String(tour._id),
      name: String(tour.name || ""),
      slug: String(tour.slug || ""),
      avatar: String(tour.avatar || "/assets/images/product-1.jpg"),
      time: String(tour.time || `${tourDays} ngày`),
      vehicle: String(tour.vehicle || "Ô tô / Máy bay"),
      priceAdult: Number(tour.priceAdult || 0),
      priceNewAdult: price,
      stockAdult,
      isOutOfStock,
      locationFromName,
      locations: locationNames,
      departureDateFormat,
      ratingAverage,
      ratingQuantity: Number(tour.ratingQuantity || 0),
      tourScope,
      rawScore: Math.round(score),
      matchPercent: Math.min(99, Math.max(65, Math.round(score))),
      matchReasons: matchReasons.slice(0, 3)
    };
  });

  scored.sort((a, b) => b.rawScore - a.rawScore || b.ratingAverage - a.ratingAverage);
  return scored;
};

const evaluateTravelQuiz = ({
  answers: rawAnswers = {},
  tours = [],
  cityMap = new Map(),
  domesticCategoryIds = new Set(),
  internationalCategoryIds = new Set()
}) => {
  const answers = normalizeQuizAnswers(rawAnswers);
  const persona = determinePersona(answers);
  const ranked = rankToursForQuiz(tours, answers, {
    cityMap,
    domesticCategoryIds,
    internationalCategoryIds
  });
  const recommendedTours = ranked.slice(0, 3);

  const shareParams = new URLSearchParams(answers);
  const compareIds = recommendedTours.map((t) => t.tourId).join(",");

  const topLocation =
    recommendedTours[0]?.locations?.[0] || persona.defaultDestination || "Phú Quốc";
  const durationSpec = DURATION_RANGES[answers.duration];
  const budgetSpec = BUDGET_RANGES[answers.budgetTier];
  const tpParams = new URLSearchParams({
    destination: topLocation,
    days: String(durationSpec.representativeDays),
    budget: String(budgetSpec.representativeBudget * (answers.companion === "solo" ? 1 : 2)),
    styles: persona.recommendedStyles.join(",")
  });

  return {
    answers,
    persona,
    recommendedTours,
    shareUrl: `/quiz?${shareParams.toString()}`,
    compareUrl: compareIds ? `/tour/compare?ids=${compareIds}` : "/tour/compare",
    tripPlannerUrl: `/trip-planner?${tpParams.toString()}`
  };
};

module.exports = {
  QUIZ_QUESTIONS,
  TRAVEL_PERSONAS,
  normalizeQuizAnswers,
  hasCompleteQuizQuery,
  determinePersona,
  classifyTourScope,
  rankToursForQuiz,
  evaluateTravelQuiz
};
