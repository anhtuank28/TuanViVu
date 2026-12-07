require("dotenv").config();
const assert = require("assert");
const http = require("http");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const flash = require("express-flash");
const compareHelper = require("../helpers/tour-compare.helper");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`✅ PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`❌ FAIL: ${name}\n  -> ${err.message}`);
    failed += 1;
  }
}

const mockCities = new Map([
  ["city_hn", "Hà Nội"],
  ["city_hcm", "TP. Hồ Chí Minh"],
  ["city_kg", "Kiên Giang"]
]);

const mockTours = [
  {
    _id: "65f1a0000000000000000001",
    name: "Tour Phú Quốc 3 Ngày 2 Đêm",
    slug: "tour-phu-quoc",
    avatar: "/assets/images/pq.jpg",
    time: "3 Ngày 2 Đêm",
    vehicle: "Máy bay",
    priceAdult: 6000000,
    priceNewAdult: 5000000,
    priceNewChildren: 3500000,
    priceNewBaby: 500000,
    stockAdult: 12,
    stockChildren: 5,
    stockBaby: 2,
    locationFrom: "city_hcm",
    locations: ["city_kg"],
    departureDate: new Date("2026-12-10T00:00:00.000Z"),
    ratingAverage: 4.8,
    ratingQuantity: 25,
    schedules: [
      { title: "Ngày 1: Đến Phú Quốc - Grand World" },
      { title: "Ngày 2: Cano 4 đảo - Cáp treo Hòn Thơm" },
      { title: "Ngày 3: Dinh Cậu - Mua sắm" }
    ]
  },
  {
    _id: "65f1a0000000000000000002",
    name: "Tour Sapa 3 Ngày 2 Đêm",
    slug: "tour-sapa",
    avatar: "/assets/images/sapa.jpg",
    time: "3 Ngày 2 Đêm",
    vehicle: "Xe giường nằm",
    priceAdult: 3500000,
    priceNewAdult: 3200000,
    priceNewChildren: 2200000,
    priceNewBaby: 0,
    stockAdult: 20,
    stockChildren: 8,
    stockBaby: 4,
    locationFrom: "city_hn",
    locations: ["Lào Cai", "Sapa"],
    departureDate: new Date("2026-12-08T00:00:00.000Z"),
    ratingAverage: 4.9,
    ratingQuantity: 40,
    schedules: [
      { title: "Ngày 1: Hà Nội - Bản Cát Cát" },
      { title: "Ngày 2: Đỉnh Fansipan" }
    ]
  },
  {
    _id: "65f1a0000000000000000003",
    name: "Tour Tràng An 1 Ngày",
    slug: "tour-trang-an",
    avatar: "/assets/images/nb.jpg",
    time: "1 Ngày",
    vehicle: "Ô tô",
    priceAdult: 1200000,
    priceNewAdult: 1000000,
    priceNewChildren: 700000,
    priceNewBaby: 0,
    stockAdult: 0,
    stockChildren: 0,
    stockBaby: 0,
    locationFrom: "city_hn",
    locations: ["Ninh Bình"],
    departureDate: null,
    ratingAverage: 4.9,
    ratingQuantity: 10,
    schedules: []
  }
];

const runUnitTests = async () => {
  console.log("\n--- 1. UNIT TESTS (Tour Compare Helper) ---");

  await test("normalizeCompareIds deduplicates, rejects invalid IDs, and caps at 3", () => {
    const id1 = "65f1a0000000000000000001";
    const id2 = "65f1a0000000000000000002";
    const id3 = "65f1a0000000000000000003";
    const id4 = "65f1a0000000000000000004";
    const res = compareHelper.normalizeCompareIds(
      `invalid_id,<script>,${id1},${id1},${id2},123456789012,${id3},${id4}`
    );
    assert.deepStrictEqual(res, [id1, id2, id3]);
  });

  await test("buildCompareMatrix computes highlights accurately with tie-breakers & out-of-stock guard", () => {
    const matrix = compareHelper.buildCompareMatrix(mockTours, mockCities, {
      adults: 2,
      children: 1,
      baby: 0
    });

    assert.strictEqual(matrix.highlights.bestPriceTourId, "65f1a0000000000000000003");
    assert.strictEqual(matrix.highlights.topRatedTourId, "65f1a0000000000000000002"); // 4.9 with 40 reviews beats 4.9 with 10
    assert.strictEqual(matrix.highlights.mostStockTourId, "65f1a0000000000000000002"); // 20 adults
    assert.strictEqual(matrix.highlights.earliestDepartureTourId, "65f1a0000000000000000002"); // 2026-12-08 < 2026-12-10

    const trangAn = matrix.items.find((i) => i.slug === "tour-trang-an");
    assert.strictEqual(trangAn.isOutOfStock, true);
    assert.strictEqual(trangAn.departureDateFormat, "Chưa cập nhật");
  });

  await test("buildCompareMatrix calculates estimatedGroupTotal accurately for adults + children + baby", () => {
    const matrix = compareHelper.buildCompareMatrix([mockTours[0]], mockCities, {
      adults: 2,
      children: 1,
      baby: 1
    });
    // 2 * 5,000,000 + 1 * 3,500,000 + 1 * 500,000 = 14,000,000
    assert.strictEqual(matrix.items[0].estimatedGroupTotal, 14000000);
    assert.strictEqual(matrix.items[0].discountPercent, 17);
  });

  await test("buildCompareMatrix computes diffFlags correctly when attributes match vs differ", () => {
    const matrixSameTime = compareHelper.buildCompareMatrix(
      [mockTours[0], mockTours[1]],
      mockCities,
      { adults: 1, children: 0, baby: 0 }
    );
    assert.strictEqual(matrixSameTime.diffFlags.time, false); // both "3 Ngày 2 Đêm"
    assert.strictEqual(matrixSameTime.diffFlags.vehicle, true); // Máy bay vs Xe giường nằm
    assert.strictEqual(matrixSameTime.diffFlags.locationFrom, true); // TP.HCM vs Hà Nội
  });

  await test("buildCompareMatrix handles missing cityMap entry and empty schedules cleanly", () => {
    const matrix = compareHelper.buildCompareMatrix([mockTours[2]], new Map(), {
      adults: 1,
      children: 0,
      baby: 0
    });
    assert.strictEqual(matrix.items[0].locationFromName, "city_hn");
    assert.deepStrictEqual(matrix.items[0].schedulesSummary, []);
    assert.strictEqual(matrix.maxScheduleDays, 0);
  });

  await test("normalizeVietnamese removes accents and normalizes Vietnamese đ/Đ", () => {
    assert.strictEqual(compareHelper.normalizeVietnamese("Phú Quốc - Đà Nẵng"), "phu quoc - da nang");
  });
};

const requestHttp = (port, method, urlPath, accept = "application/json") => {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: urlPath,
        method,
        headers: { Accept: accept }
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      }
    );
    req.on("error", reject);
    req.end();
  });
};

const runE2ETests = async () => {
  console.log("\n--- 2. END-TO-END INTEGRATION TESTS (DB + Express) ---");
  const Tour = require("../models/tour.model");
  const clientRoutes = require("../routes/client/index.route");
  const variableConfig = require("../config/variable");

  await mongoose.connect(process.env.DATABASE);

  const app = express();
  app.set("views", path.join(__dirname, "..", "views"));
  app.set("view engine", "pug");
  app.locals.pathAdmin = variableConfig.pathAdmin;
  app.use(express.json());
  app.use(cookieParser("test_secret"));
  app.use(session({ secret: "test_secret", resave: false, saveUninitialized: true, cookie: { maxAge: 60000 } }));
  app.use(flash());
  app.use((req, res, next) => {
    res.locals.messages = req.flash();
    next();
  });
  app.use("/", clientRoutes);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = server.address().port;

  try {
    const activeTours = await Tour.find({ deleted: false, status: "active" })
      .select("_id name slug")
      .limit(4)
      .lean();
    assert.ok(activeTours.length >= 2, "Cần ít nhất 2 tour active trong DB để test E2E");

    const idList = activeTours.map((t) => String(t._id));

    await test("GET /tour/compare renders empty state and suggested tours when no ids provided", async () => {
      const res = await requestHttp(port, "GET", "/tour/compare", "text/html");
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes("So sánh Tour"));
    });

    await test("GET /tour/compare?ids=<id1>,<id2> renders 2 real tours cleanly", async () => {
      const res = await requestHttp(port, "GET", `/tour/compare?ids=${idList[0]},${idList[1]}`, "text/html");
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes(activeTours[0].slug));
      assert.ok(res.body.includes(activeTours[1].slug));
    });

    await test("GET /tour/compare safely ignores invalid IDs without CastError 500", async () => {
      const res = await requestHttp(
        port,
        "GET",
        `/tour/compare?ids=invalid_id,<script>alert(1)</script>,${idList[0]}`,
        "text/html"
      );
      assert.strictEqual(res.status, 200);
      assert.ok(!res.body.includes("<script>alert(1)</script>"));
    });

    await test("GET /tour/compare/data caps at 3 tours and returns highlights + diffFlags", async () => {
      const res = await requestHttp(port, "GET", `/tour/compare/data?ids=${idList.join(",")}&adults=2&children=1`);
      assert.strictEqual(res.status, 200);
      const json = JSON.parse(res.body);
      assert.strictEqual(json.code, "success");
      assert.ok(json.compare.items.length <= 3);
      assert.ok(json.compare.highlights.bestPriceTourId);
      assert.strictEqual(json.compare.party.adults, 2);
      assert.strictEqual(json.compare.party.children, 1);
    });

    await test("GET /tour/compare/search finds tours using accent-insensitive query", async () => {
      const res = await requestHttp(port, "GET", "/tour/compare/search?q=phu%20quoc");
      assert.strictEqual(res.status, 200);
      const json = JSON.parse(res.body);
      assert.strictEqual(json.code, "success");
      assert.ok(Array.isArray(json.tours));
      assert.ok(json.tours.some((t) => /phú quốc|phu quoc/i.test(t.name)));
    });
  } finally {
    server.close();
    await mongoose.disconnect();
  }
};

(async () => {
  await runUnitTests();
  if (process.argv.includes("--e2e")) {
    await runE2ETests();
  }
  console.log(`\n📊 TEST SUMMARY: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
