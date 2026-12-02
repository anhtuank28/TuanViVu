const assert = require("assert");
const {
  parseTourDurationDays,
  calculateNextDepartureDate
} = require("../helpers/tour-schedule.helper");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`✅ PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`❌ FAIL: ${name}\n  -> ${err.message}`);
    failed += 1;
  }
}

console.log("\n--- TOUR SCHEDULE AUTO-SYNC UNIT TESTS ---");

const fixedNow = new Date(2026, 11, 2, 10, 30, 0); // 2026-12-02 10:30 local time

test("parseTourDurationDays parses multi-day and single-day tour durations", () => {
  assert.strictEqual(parseTourDurationDays("3 Ngày 2 Đêm"), 3);
  assert.strictEqual(parseTourDurationDays("1 Ngày"), 1);
  assert.strictEqual(parseTourDurationDays("9 Ngày 8 Đêm"), 9);
  assert.strictEqual(parseTourDurationDays(""), 1);
});

test("calculateNextDepartureDate advances expired weekly tour by multiples of 7 days into near future", () => {
  const pastDate = new Date("2026-06-08T00:00:00.000Z"); // Monday
  const next = calculateNextDepartureDate(pastDate, "3 Ngày 2 Đêm", fixedNow, 2);
  assert.strictEqual(next.toISOString().slice(0, 10), "2026-12-07"); // Next Monday (>= 2026-12-04)
});

test("calculateNextDepartureDate uses 14-day cycle for >7 day tours", () => {
  const pastEurope = new Date("2026-08-05T00:00:00.000Z"); // Wednesday
  const next = calculateNextDepartureDate(pastEurope, "9 Ngày 8 Đêm", fixedNow, 2);
  assert.strictEqual(next.toISOString().slice(0, 10), "2026-12-09"); // 9 * 14 = 126 days later, Wednesday
});

test("calculateNextDepartureDate advances a tour departing today to next cycle", () => {
  const todayTour = new Date("2026-12-02T00:00:00.000Z");
  const next = calculateNextDepartureDate(todayTour, "2 Ngày 1 Đêm", fixedNow, 2);
  assert.strictEqual(next.toISOString().slice(0, 10), "2026-12-09");
});

test("calculateNextDepartureDate leaves future valid departureDate untouched", () => {
  const tomorrowTour = new Date("2026-12-03T00:00:00.000Z");
  const next = calculateNextDepartureDate(tomorrowTour, "3 Ngày 2 Đêm", fixedNow, 2);
  assert.strictEqual(next.toISOString().slice(0, 10), "2026-12-03");
});

test("calculateNextDepartureDate handles null or invalid departureDate safely", () => {
  const nextNull = calculateNextDepartureDate(null, "3 Ngày 2 Đêm", fixedNow, 2);
  assert.strictEqual(nextNull.toISOString().slice(0, 10), "2026-12-07");
  const nextInvalid = calculateNextDepartureDate("not-a-date", "1 Ngày", fixedNow, 2);
  assert.strictEqual(nextInvalid.toISOString().slice(0, 10), "2026-12-07");
});

console.log(`\n📊 TEST SUMMARY: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
