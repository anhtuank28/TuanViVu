const crypto = require("crypto");
const moment = require("moment");
const Tour = require("../../models/tour.model");
const City = require("../../models/city.model");
const TripPlan = require("../../models/trip-plan.model");
const tripPlannerAI = require("../../helpers/trip-planner-ai.helper");

// Giới hạn tần suất tạo lịch trình AI theo IP (chống spam đốt quota)
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_MINUTE = 10;

const generateShareCode = async () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = "TVV-";
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
    const exists = await TripPlan.exists({ shareCode: code });
    if (!exists) return code;
  }
  return `TVV-${Date.now().toString(36).toUpperCase()}`;
};

// Lấy bản đồ City ID -> Name
const getCityMapAndList = async () => {
  const cities = await City.find({ deleted: false, status: "active" })
    .sort({ name: 1 })
    .lean();
  const cityMap = new Map();
  cities.forEach((c) => cityMap.set(String(c._id), c.name));
  return { cities, cityMap };
};

// Gắn thông tin Tour thực tế mới nhất từ DB vào danh sách matchedTours
const hydrateMatchedTours = async (matchedTours = [], adults = 2, children = 0, cityMap = new Map()) => {
  if (!Array.isArray(matchedTours) || matchedTours.length === 0) return [];

  const tourIds = matchedTours.map((m) => m.tourId).filter(Boolean);
  const tours = await Tour.find({
    _id: { $in: tourIds },
    deleted: false,
    status: "active"
  })
    .select("name slug avatar time vehicle priceAdult priceNewAdult priceChildren priceNewChildren stockAdult locationFrom locations ratingAverage ratingQuantity departureDate")
    .lean();

  const tourMap = new Map();
  tours.forEach((t) => tourMap.set(String(t._id), t));

  const result = [];
  matchedTours.forEach((m) => {
    const t = tourMap.get(String(m.tourId));
    if (!t) return;

    const groupPrice = tripPlannerAI.calcTourGroupPrice(t, adults, children);
    const locationNames = Array.isArray(t.locations)
      ? t.locations.map((loc) => cityMap.get(String(loc)) || String(loc))
      : [];

    result.push({
      tourId: String(t._id),
      name: t.name,
      slug: t.slug,
      avatar: t.avatar,
      time: t.time || "Nhiều ngày",
      vehicle: t.vehicle || "Ô tô / Máy bay",
      priceAdult: t.priceAdult || 0,
      priceNewAdult: t.priceNewAdult || t.priceAdult || 0,
      priceChildren: t.priceChildren || 0,
      priceNewChildren: t.priceNewChildren || t.priceChildren || 0,
      groupPrice,
      stockAdult: t.stockAdult || 0,
      locationFrom: t.locationFrom ? String(t.locationFrom) : "",
      locationFromName: cityMap.get(String(t.locationFrom)) || "Toàn quốc",
      locations: locationNames,
      ratingAverage: Number(t.ratingAverage || 5.0).toFixed(1),
      ratingQuantity: t.ratingQuantity || 0,
      departureDateFormat: t.departureDate ? moment(t.departureDate).format("DD/MM/YYYY") : "Hàng tuần",
      reason: m.reason || "",
      matchScore: m.matchScore || 85
    });
  });

  return result;
};

// Lấy danh sách gợi ý điểm đến thực tế từ các Tour đang hoạt động
const getDestinationSuggestions = async (cityMap) => {
  const tours = await Tour.find({ deleted: false, status: "active" })
    .select("locations")
    .lean();

  const freq = new Map();
  tours.forEach((t) => {
    if (Array.isArray(t.locations)) {
      t.locations.forEach((loc) => {
        const name = (cityMap.get(String(loc)) || String(loc)).trim();
        if (name) freq.set(name, (freq.get(name) || 0) + 1);
      });
    }
  });

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name]) => name);
};

// [GET] /trip-planner
module.exports.index = async (req, res) => {
  try {
    const { cities, cityMap } = await getCityMapAndList();
    const destinationSuggestions = await getDestinationSuggestions(cityMap);

    let recentPlans = [];
    if (res.locals.user) {
      recentPlans = await TripPlan.find({
        userId: res.locals.user._id,
        deleted: false
      })
        .sort({ createdAt: -1 })
        .limit(4)
        .select("shareCode preferences planData.title createdAt")
        .lean();

      recentPlans.forEach((p) => {
        p.createdAtFormat = moment(p.createdAt).format("DD/MM/YYYY");
      });
    }

    res.render("client/pages/trip-planner.pug", {
      pageTitle: "Trợ lý Lên Lịch Trình AI | TuanViVu",
      cityList: cities,
      destinationSuggestions,
      recentPlans,
      initialPlan: null
    });
  } catch (error) {
    console.error("[TripPlanner Index Error]:", error);
    res.redirect("/");
  }
};

// [GET] /trip-planner/plan/:shareCode
module.exports.detailByShareCode = async (req, res) => {
  try {
    const shareCode = String(req.params.shareCode || "").trim().toUpperCase();
    const planDoc = await TripPlan.findOne({
      shareCode,
      deleted: false
    }).lean();

    if (!planDoc) {
      req.flash("error", "Không tìm thấy lịch trình hoặc liên kết đã bị xóa.");
      return res.redirect("/trip-planner");
    }

    const { cities, cityMap } = await getCityMapAndList();
    const destinationSuggestions = await getDestinationSuggestions(cityMap);

    const matchedTours = await hydrateMatchedTours(
      planDoc.planData?.matchedTours || [],
      planDoc.preferences?.adults || 2,
      planDoc.preferences?.children || 0,
      cityMap
    );

    const initialPlan = {
      planId: String(planDoc._id),
      shareCode: planDoc.shareCode,
      shareUrl: `/trip-planner/plan/${planDoc.shareCode}`,
      preferences: planDoc.preferences,
      planData: planDoc.planData,
      matchedTours,
      aiMeta: planDoc.aiMeta,
      createdAtFormat: moment(planDoc.createdAt).format("DD/MM/YYYY HH:mm")
    };

    res.render("client/pages/trip-planner.pug", {
      pageTitle: `${planDoc.planData?.title || "Lịch trình AI"} | TuanViVu`,
      cityList: cities,
      destinationSuggestions,
      recentPlans: [],
      initialPlan
    });
  } catch (error) {
    console.error("[TripPlanner Share Error]:", error);
    res.redirect("/trip-planner");
  }
};

// [POST] /trip-planner/generate
module.exports.generate = async (req, res) => {
  try {
    // 1. Rate limiting
    const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "global_user";
    const now = Date.now();
    const limitState = rateLimitMap.get(clientIp) || { count: 0, resetTime: now + RATE_LIMIT_WINDOW_MS };

    if (now > limitState.resetTime) {
      limitState.count = 1;
      limitState.resetTime = now + RATE_LIMIT_WINDOW_MS;
    } else {
      limitState.count += 1;
      if (limitState.count > MAX_REQUESTS_PER_MINUTE) {
        return res.status(429).json({
          code: 429,
          success: false,
          message: "Bạn đang tạo lịch trình quá nhanh. Vui lòng chờ 1 phút trước khi thử lại nhé!"
        });
      }
    }
    rateLimitMap.set(clientIp, limitState);

    // 2. Validate & chuẩn hóa input
    const body = req.body || {};
    const departureCityId = String(body.departureCityId || "").trim();
    const destination = String(body.destination || "").trim().slice(0, 120);
    const days = Math.min(10, Math.max(1, parseInt(body.days, 10) || 3));
    const budget = Math.min(500000000, Math.max(500000, parseInt(body.budget, 10) || 10000000));
    const adults = Math.min(30, Math.max(1, parseInt(body.adults, 10) || 2));
    const children = Math.min(30, Math.max(0, parseInt(body.children, 10) || 0));
    const allowedPaces = ["relaxed", "balanced", "packed"];
    const pace = allowedPaces.includes(body.pace) ? body.pace : "balanced";
    const styles = Array.isArray(body.styles)
      ? body.styles.filter((s) => typeof s === "string").slice(0, 7)
      : [];
    const note = String(body.note || "").trim().slice(0, 300);

    // 3. Lấy dữ liệu thành phố & tất cả Tour đang hoạt động
    const { cityMap } = await getCityMapAndList();
    const departureCityName = departureCityId ? (cityMap.get(departureCityId) || "Toàn quốc") : "Toàn quốc";

    const preferences = {
      departureCityId,
      departureCityName,
      destination: destination || "AI gợi ý điểm đến phù hợp",
      days,
      budget,
      adults,
      children,
      styles,
      pace,
      note
    };

    const activeTours = await Tour.find({
      deleted: false,
      status: "active"
    })
      .select("name slug avatar time vehicle priceAdult priceNewAdult priceChildren priceNewChildren stockAdult locationFrom locations schedules ratingAverage ratingQuantity isFeatured departureDate")
      .lean();

    // 4. Chạy AI Smart Trip Planner + Anti-hallucination + Fallback
    const { planData, aiMeta } = await tripPlannerAI.generateTripPlan({
      preferences,
      allTours: activeTours,
      cityMap
    });

    // 5. Lưu vào MongoDB
    const shareCode = await generateShareCode();
    const matchedTourIds = (planData.matchedTours || [])
      .map((m) => m.tourId)
      .filter(Boolean);

    const savedPlan = await TripPlan.create({
      shareCode,
      userId: res.locals.user ? res.locals.user._id : null,
      preferences,
      planData,
      matchedTourIds,
      aiMeta
    });

    // 6. Hydrate thông tin tour thực tế trả về UI
    const matchedTours = await hydrateMatchedTours(
      planData.matchedTours || [],
      adults,
      children,
      cityMap
    );

    return res.json({
      code: 200,
      success: true,
      planId: String(savedPlan._id),
      shareCode: savedPlan.shareCode,
      shareUrl: `/trip-planner/plan/${savedPlan.shareCode}`,
      preferences,
      planData,
      matchedTours,
      aiMeta
    });
  } catch (error) {
    console.error("[TripPlanner Generate Error]:", error);
    return res.status(500).json({
      code: 500,
      success: false,
      message: "Hệ thống đang bận khi tạo lịch trình. Vui lòng thử lại sau giây lát!"
    });
  }
};

// [GET] /trip-planner/my-plans
module.exports.myPlans = async (req, res) => {
  try {
    const plans = await TripPlan.find({
      userId: req.user._id,
      deleted: false
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    plans.forEach((p) => {
      p.createdAtFormat = moment(p.createdAt).format("DD/MM/YYYY HH:mm");
    });

    res.render("client/pages/trip-planner-my-plans.pug", {
      pageTitle: "Lịch trình AI của tôi | TuanViVu",
      plans
    });
  } catch (error) {
    console.error("[TripPlanner MyPlans Error]:", error);
    res.redirect("/trip-planner");
  }
};

// [DELETE] /trip-planner/:id
module.exports.deletePlan = async (req, res) => {
  try {
    const id = req.params.id;
    const plan = await TripPlan.findOne({
      _id: id,
      userId: req.user._id,
      deleted: false
    });

    if (!plan) {
      return res.status(404).json({
        code: "error",
        message: "Không tìm thấy lịch trình hoặc bạn không có quyền xóa."
      });
    }

    await TripPlan.updateOne({ _id: id }, { deleted: true });

    return res.json({
      code: "success",
      message: "Đã xóa lịch trình thành công."
    });
  } catch (error) {
    console.error("[TripPlanner Delete Error]:", error);
    return res.status(500).json({
      code: "error",
      message: "Có lỗi xảy ra khi xóa lịch trình."
    });
  }
};
