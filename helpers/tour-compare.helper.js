const moment = require("moment");

const MAX_COMPARE_ITEMS = 3;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

/**
 * Chuẩn hóa tiếng Việt không dấu phục vụ tìm kiếm không dấu
 */
const normalizeVietnamese = (str = "") => {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
};

/**
 * Làm sạch danh sách Tour ID từ query/body:
 * - Chỉ giữ chuỗi ObjectId 24 ký tự hex hợp lệ (tránh CastError)
 * - Khử trùng lặp giữ nguyên thứ tự
 * - Giới hạn tối đa maxItems (mặc định 3)
 */
const normalizeCompareIds = (rawInput, maxItems = MAX_COMPARE_ITEMS) => {
  const arr = Array.isArray(rawInput)
    ? rawInput
    : String(rawInput || "")
        .split(",")
        .map((s) => s.trim());

  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const id = String(item || "").trim();
    if (!OBJECT_ID_REGEX.test(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= maxItems) break;
  }
  return result;
};

/**
 * Chuẩn hóa số lượng hành khách an toàn
 */
const normalizeParty = (party = {}) => ({
  adults: Math.min(30, Math.max(1, parseInt(party.adults, 10) || 1)),
  children: Math.min(30, Math.max(0, parseInt(party.children, 10) || 0)),
  baby: Math.min(30, Math.max(0, parseInt(party.baby, 10) || 0))
});

/**
 * Tính tổng giá tour theo số lượng hành khách (khớp công thức đặt hàng)
 */
const calcPartyPrice = (tour = {}, party = { adults: 1, children: 0, baby: 0 }) => {
  const safeParty = normalizeParty(party);
  const priceAdult = Number(tour.priceNewAdult || tour.priceAdult || 0);
  const priceChildren = Number(tour.priceNewChildren || tour.priceChildren || 0);
  const priceBaby = Number(tour.priceNewBaby || tour.priceBaby || 0);
  return (
    priceAdult * safeParty.adults +
    priceChildren * safeParty.children +
    priceBaby * safeParty.baby
  );
};

const computeHighlightIds = (items = []) => {
  if (items.length === 0) {
    return {
      bestPriceTourId: null,
      topRatedTourId: null,
      mostStockTourId: null,
      earliestDepartureTourId: null
    };
  }

  const bestPriceTour = [...items].sort(
    (a, b) => a.estimatedGroupTotal - b.estimatedGroupTotal || b.ratingAverage - a.ratingAverage
  )[0];

  const topRatedTour = [...items].sort(
    (a, b) => b.ratingAverage - a.ratingAverage || b.ratingQuantity - a.ratingQuantity
  )[0];

  const inStockTours = items.filter((t) => Number(t.stockAdult || 0) > 0);
  const mostStockTour =
    inStockTours.length > 0
      ? [...inStockTours].sort((a, b) => b.stockAdult - a.stockAdult)[0]
      : null;

  const datedTours = items.filter((t) => Number.isFinite(t.departureTimestamp));
  const earliestTour =
    datedTours.length > 0
      ? [...datedTours].sort((a, b) => a.departureTimestamp - b.departureTimestamp)[0]
      : null;

  return {
    bestPriceTourId: bestPriceTour ? bestPriceTour.tourId : null,
    topRatedTourId: topRatedTour ? topRatedTour.tourId : null,
    mostStockTourId: mostStockTour ? mostStockTour.tourId : null,
    earliestDepartureTourId: earliestTour ? earliestTour.tourId : null
  };
};

const computeDiffFlags = (items = []) => {
  if (items.length < 2) {
    return {
      priceAdult: true,
      estimatedTotal: true,
      time: true,
      departureDate: true,
      locationFrom: true,
      locations: true,
      vehicle: true,
      rating: true,
      stock: true,
      schedules: true
    };
  }

  const hasDiff = (selector) => new Set(items.map((item) => String(selector(item)))).size > 1;

  return {
    priceAdult: hasDiff((i) => i.priceNewAdult),
    estimatedTotal: hasDiff((i) => i.estimatedGroupTotal),
    time: hasDiff((i) => normalizeVietnamese(i.time)),
    departureDate: hasDiff((i) => i.departureDateFormat),
    locationFrom: hasDiff((i) => normalizeVietnamese(i.locationFromName)),
    locations: hasDiff((i) => normalizeVietnamese((i.locations || []).join("|"))),
    vehicle: hasDiff((i) => normalizeVietnamese(i.vehicle)),
    rating: hasDiff((i) => `${i.ratingAverage}-${i.ratingQuantity}`),
    stock: hasDiff((i) => i.stockAdult),
    schedules: hasDiff((i) => normalizeVietnamese((i.schedulesSummary || []).join("|")))
  };
};

/**
 * Xây dựng dữ liệu bảng so sánh hoàn chỉnh từ danh sách tour MongoDB
 */
const buildCompareMatrix = (tours = [], cityMap = new Map(), party = { adults: 1, children: 0, baby: 0 }) => {
  const safeParty = normalizeParty(party);

  const items = tours.map((tour) => {
    const priceAdult = Number(tour.priceAdult || 0);
    const priceNewAdult = Number(tour.priceNewAdult || tour.priceAdult || 0);
    const discountPercent =
      priceAdult > priceNewAdult && priceAdult > 0
        ? Math.round(((priceAdult - priceNewAdult) / priceAdult) * 100)
        : 0;

    const priceChildren = Number(tour.priceNewChildren || tour.priceChildren || 0);
    const priceBaby = Number(tour.priceNewBaby || tour.priceBaby || 0);
    const stockAdult = Math.max(0, Number(tour.stockAdult || 0));
    const stockChildren = Math.max(0, Number(tour.stockChildren || 0));
    const stockBaby = Math.max(0, Number(tour.stockBaby || 0));

    const locationFromName = tour.locationFrom
      ? cityMap.get(String(tour.locationFrom)) || String(tour.locationFrom)
      : "Toàn quốc";

    const locationNames = Array.isArray(tour.locations)
      ? tour.locations
          .map((loc) => cityMap.get(String(loc)) || String(loc))
          .filter(Boolean)
      : [];

    const depDate = tour.departureDate ? new Date(tour.departureDate) : null;
    const isValidDep = depDate && !Number.isNaN(depDate.getTime());

    const schedulesSummary = Array.isArray(tour.schedules)
      ? tour.schedules
          .slice(0, 8)
          .map((s, idx) => String(s?.title || `Ngày ${idx + 1}`).trim())
          .filter(Boolean)
      : [];

    return {
      tourId: String(tour._id),
      name: String(tour.name || ""),
      slug: String(tour.slug || ""),
      avatar: String(tour.avatar || "/assets/images/product-1.jpg"),
      time: String(tour.time || "Chưa cập nhật"),
      vehicle: String(tour.vehicle || "Chưa cập nhật"),
      priceAdult,
      priceNewAdult,
      discountPercent,
      priceNewChildren: priceChildren,
      priceNewBaby: priceBaby,
      estimatedGroupTotal: calcPartyPrice(tour, safeParty),
      stockAdult,
      stockChildren,
      stockBaby,
      isOutOfStock: stockAdult <= 0 || stockAdult < safeParty.adults,
      locationFrom: tour.locationFrom ? String(tour.locationFrom) : "",
      locationFromName,
      locations: locationNames,
      departureDateFormat: isValidDep ? moment(depDate).format("DD/MM/YYYY") : "Chưa cập nhật",
      departureTimestamp: isValidDep ? depDate.getTime() : null,
      ratingAverage: Number(Number(tour.ratingAverage || 5.0).toFixed(1)),
      ratingQuantity: Number(tour.ratingQuantity || 0),
      schedulesSummary
    };
  });

  const maxScheduleDays = items.reduce(
    (max, item) => Math.max(max, item.schedulesSummary.length),
    0
  );

  return {
    party: safeParty,
    items,
    highlights: computeHighlightIds(items),
    diffFlags: computeDiffFlags(items),
    maxScheduleDays
  };
};

module.exports = {
  MAX_COMPARE_ITEMS,
  normalizeVietnamese,
  normalizeCompareIds,
  normalizeParty,
  calcPartyPrice,
  buildCompareMatrix
};
