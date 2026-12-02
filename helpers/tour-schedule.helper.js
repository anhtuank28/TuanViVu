const Tour = require("../models/tour.model");

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_MIN_LEAD_DAYS = 2;
const DEFAULT_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 giờ kiểm tra 1 lần

/**
 * Tách số ngày từ chuỗi thời lượng tour (VD: "3 Ngày 2 Đêm" -> 3)
 */
const parseTourDurationDays = (timeStr = "") => {
  const match = String(timeStr || "").match(/(\d+)\s*(?:ngày|ngay|day)/i);
  if (match) return Math.max(1, parseInt(match[1], 10));
  return 1;
};

/**
 * Chuẩn hóa một đối tượng Date về mốc 00:00:00.000 UTC của ngày hiện tại (theo giờ hệ thống)
 */
const getTodayUtcMidnight = (now = new Date()) => {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0));
};

/**
 * Tính ngày khởi hành mới gần nhất trong tương lai cho tour đã quá hạn.
 * Cộng tiến theo chu kỳ tuần (7 ngày cho tour <= 7 ngày, bội số 7 ngày cho tour dài hơn)
 * để giữ nguyên thứ trong tuần và giữ sự giãn cách tự nhiên giữa các tour.
 */
const calculateNextDepartureDate = (
  currentDepartureDate,
  timeStr = "",
  now = new Date(),
  minLeadDays = DEFAULT_MIN_LEAD_DAYS
) => {
  const todayUtc = getTodayUtcMidnight(now);
  const tomorrowMs = todayUtc.getTime() + MS_PER_DAY;
  const minFutureMs = todayUtc.getTime() + Math.max(1, minLeadDays) * MS_PER_DAY;

  if (!currentDepartureDate) {
    return new Date(todayUtc.getTime() + 5 * MS_PER_DAY);
  }

  const parsed = new Date(currentDepartureDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(todayUtc.getTime() + 5 * MS_PER_DAY);
  }

  const baseMs = Date.UTC(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
    0,
    0,
    0,
    0
  );

  // Vẫn còn hạn khởi hành (từ ngày mai trở đi) -> giữ nguyên
  if (baseMs >= tomorrowMs) {
    return parsed;
  }

  const durationDays = parseTourDurationDays(timeStr);
  const stepDays = Math.max(7, Math.ceil(durationDays / 7) * 7);
  const stepMs = stepDays * MS_PER_DAY;

  const cycles = Math.max(1, Math.ceil((minFutureMs - baseMs) / stepMs));
  return new Date(baseMs + cycles * stepMs);
};

/**
 * Quét các tour chưa xóa đang có ngày khởi hành quá hạn (< ngày mai) và cập nhật hàng loạt sang đợt gần nhất trong tương lai.
 */
const syncExpiredTourSchedules = async ({
  now = new Date(),
  minLeadDays = DEFAULT_MIN_LEAD_DAYS
} = {}) => {
  const todayUtc = getTodayUtcMidnight(now);
  const tomorrowUtc = new Date(todayUtc.getTime() + MS_PER_DAY);

  const expiredTours = await Tour.find({
    deleted: false,
    $or: [
      { departureDate: { $lt: tomorrowUtc } },
      { departureDate: null },
      { departureDate: { $exists: false } }
    ]
  })
    .select("_id name time departureDate")
    .lean();

  if (expiredTours.length === 0) {
    return { updatedCount: 0, updates: [] };
  }

  const updates = [];
  const bulkOps = expiredTours.map((tour) => {
    const nextDate = calculateNextDepartureDate(tour.departureDate, tour.time, now, minLeadDays);
    updates.push({
      tourId: String(tour._id),
      name: tour.name,
      oldDate: tour.departureDate ? new Date(tour.departureDate).toISOString().slice(0, 10) : null,
      newDate: nextDate.toISOString().slice(0, 10)
    });
    return {
      updateOne: {
        filter: { _id: tour._id },
        update: { $set: { departureDate: nextDate } }
      }
    };
  });

  await Tour.bulkWrite(bulkOps, { ordered: false });
  return { updatedCount: updates.length, updates };
};

/**
 * Khởi chạy đồng bộ ngay lập tức và duy trì kiểm tra định kỳ khi server hoạt động.
 */
const startTourScheduleAutoSync = ({
  intervalMs = DEFAULT_SYNC_INTERVAL_MS,
  minLeadDays = DEFAULT_MIN_LEAD_DAYS
} = {}) => {
  const runSync = async () => {
    try {
      const result = await syncExpiredTourSchedules({ minLeadDays });
      if (result.updatedCount > 0) {
        console.log(
          `[TourSchedule] Đã tự động cập nhật ngày khởi hành cho ${result.updatedCount} tour sang lịch trình tương lai.`
        );
      }
    } catch (err) {
      console.error("[TourSchedule] Lỗi khi tự động cập nhật ngày khởi hành:", err.message);
    }
  };

  runSync();
  const timer = setInterval(runSync, intervalMs);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
  return timer;
};

module.exports = {
  parseTourDurationDays,
  getTodayUtcMidnight,
  calculateNextDepartureDate,
  syncExpiredTourSchedules,
  startTourScheduleAutoSync
};
