require("dotenv").config();
const assert = require("assert");
const http = require("http");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const flash = require("express-flash");
const quizHelper = require("../helpers/travel-quiz.helper");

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
const mockDomesticCats = new Set(["cat_dom"]);
const mockIntlCats = new Set(["cat_intl"]);

const mockTours = [
  {
    _id: "65f2a0000000000000000001",
    name: "Tour Phú Quốc 3 Ngày 2 Đêm: Thiên đường nhiệt đới",
    slug: "tour-phu-quoc",
    category: "cat_dom",
    time: "3 Ngày 2 Đêm",
    priceAdult: 6500000,
    priceNewAdult: 5800000,
    stockAdult: 12,
    locationFrom: "city_hcm",
    locations: ["city_kg"],
    ratingAverage: 4.9,
    ratingQuantity: 22,
    departureDate: new Date("2026-12-10T00:00:00.000Z"),
    schedules: [{ title: "Biển xanh Bãi Sao - Cáp treo Hòn Thơm" }]
  },
  {
    _id: "65f2a0000000000000000002",
    name: "Tour Sapa 3 Ngày 2 Đêm: Khám phá đỉnh Fansipan",
    slug: "tour-sapa",
    category: "cat_dom",
    time: "3 Ngày 2 Đêm",
    priceAdult: 3500000,
    priceNewAdult: 3200000,
    stockAdult: 15,
    locationFrom: "city_hn",
    locations: ["Lào Cai", "Sapa"],
    ratingAverage: 4.8,
    ratingQuantity: 18,
    departureDate: new Date("2026-12-09T00:00:00.000Z"),
    schedules: [{ title: "Săn mây Fansipan - Bản Cát Cát" }]
  },
  {
    _id: "65f2a0000000000000000003",
    name: "Tour Tràng An - Bái Đính 1 Ngày",
    slug: "tour-trang-an",
    category: "cat_dom",
    time: "1 Ngày",
    priceAdult: 1200000,
    priceNewAdult: 1000000,
    stockAdult: 0,
    locationFrom: "city_hn",
    locations: ["Ninh Bình"],
    ratingAverage: 4.9,
    ratingQuantity: 30,
    departureDate: new Date("2026-12-08T00:00:00.000Z"),
    schedules: [{ title: "Di sản Tràng An" }]
  },
  {
    _id: "65f2a0000000000000000004",
    name: "Tour Châu Âu 9 Ngày 8 Đêm: Pháp - Thụy Sĩ - Ý",
    slug: "tour-chau-au",
    category: "cat_intl",
    time: "9 Ngày 8 Đêm",
    priceAdult: 62000000,
    priceNewAdult: 58000000,
    stockAdult: 8,
    locationFrom: "city_hcm",
    locations: ["Paris", "Zurich"],
    ratingAverage: 4.9,
    ratingQuantity: 14,
    departureDate: new Date("2026-12-12T00:00:00.000Z"),
    schedules: [{ title: "Tháp Eiffel - Dãy Alps" }]
  }
];

const runUnitTests = async () => {
  console.log("\n--- 1. UNIT TESTS (Travel Persona Quiz Helper) ---");

  await test("normalizeQuizAnswers validates enums and falls back safely on XSS/invalid input", () => {
    const clean = quizHelper.normalizeQuizAnswers({
      scenery: "<script>alert(1)</script>",
      companion: "family",
      duration: "invalid",
      budgetTier: "comfort",
      scope: "domestic"
    });
    assert.strictEqual(clean.scenery, "beach");
    assert.strictEqual(clean.companion, "family");
    assert.strictEqual(clean.duration, "medium");
    assert.strictEqual(clean.budgetTier, "comfort");
    assert.strictEqual(clean.scope, "domestic");
  });

  await test("determinePersona classifies all 5 distinct travel personas accurately", () => {
    assert.strictEqual(
      quizHelper.determinePersona({ scenery: "beach", companion: "couple", scope: "domestic" }).key,
      "beach-retreat"
    );
    assert.strictEqual(
      quizHelper.determinePersona({ scenery: "mountain", companion: "friends", scope: "domestic" }).key,
      "mountain-explorer"
    );
    assert.strictEqual(
      quizHelper.determinePersona({ scenery: "culture", companion: "solo", scope: "domestic" }).key,
      "heritage-foodie"
    );
    assert.strictEqual(
      quizHelper.determinePersona({ scenery: "beach", companion: "family", scope: "domestic" }).key,
      "family-joy"
    );
    assert.strictEqual(
      quizHelper.determinePersona({ scenery: "city", companion: "couple", scope: "international" }).key,
      "global-jetsetter"
    );
  });

  await test("rankToursForQuiz enforces domestic scope and budget constraints", () => {
    const ranked = quizHelper.rankToursForQuiz(
      mockTours,
      { scenery: "mountain", companion: "friends", duration: "medium", budgetTier: "saving", scope: "domestic" },
      { cityMap: mockCities, domesticCategoryIds: mockDomesticCats, internationalCategoryIds: mockIntlCats }
    );
    assert.strictEqual(ranked[0].slug, "tour-sapa");
    assert.ok(ranked[0].matchPercent >= 65 && ranked[0].matchPercent <= 99);
    assert.ok(ranked[0].matchReasons.length >= 1);
  });

  await test("rankToursForQuiz penalizes out-of-stock tours below available in-stock alternatives", () => {
    const ranked = quizHelper.rankToursForQuiz(
      mockTours,
      { scenery: "culture", companion: "solo", duration: "short", budgetTier: "saving", scope: "domestic" },
      { cityMap: mockCities, domesticCategoryIds: mockDomesticCats, internationalCategoryIds: mockIntlCats }
    );
    const trangAnIdx = ranked.findIndex((t) => t.slug === "tour-trang-an");
    const sapaIdx = ranked.findIndex((t) => t.slug === "tour-sapa");
    assert.ok(sapaIdx < trangAnIdx, "Tour còn chỗ phải xếp trên tour Tràng An hết chỗ");
    assert.strictEqual(ranked[trangAnIdx].isOutOfStock, true);
  });

  await test("evaluateTravelQuiz produces shareUrl, compareUrl and tripPlannerUrl", () => {
    const res = quizHelper.evaluateTravelQuiz({
      answers: { scenery: "beach", companion: "couple", duration: "medium", budgetTier: "balanced", scope: "domestic" },
      tours: mockTours,
      cityMap: mockCities,
      domesticCategoryIds: mockDomesticCats,
      internationalCategoryIds: mockIntlCats
    });
    assert.strictEqual(res.persona.key, "beach-retreat");
    assert.strictEqual(res.recommendedTours[0].slug, "tour-phu-quoc");
    assert.ok(res.shareUrl.startsWith("/quiz?"));
    assert.ok(res.compareUrl.startsWith("/tour/compare?ids="));
    assert.ok(res.tripPlannerUrl.startsWith("/trip-planner?"));
  });
};

const requestHttp = (port, method, urlPath, body = null, accept = "application/json") => {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: urlPath,
        method,
        headers: payload
          ? {
              "Content-Type": "application/json",
              Accept: accept,
              "Content-Length": Buffer.byteLength(payload)
            }
          : { Accept: accept }
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
};

const runE2ETests = async () => {
  console.log("\n--- 2. END-TO-END INTEGRATION TESTS (DB + Express) ---");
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
    await test("GET /quiz renders interactive 5-step quiz page", async () => {
      const res = await requestHttp(port, "GET", "/quiz", null, "text/html");
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes("/assets/js/quiz.js"));
      assert.ok(res.body.includes("Khung cảnh nào"));
    });

    await test("POST /quiz/evaluate recommends matching active tours for domestic beach family", async () => {
      const res = await requestHttp(port, "POST", "/quiz/evaluate", {
        scenery: "beach",
        companion: "family",
        duration: "medium",
        budgetTier: "balanced",
        scope: "domestic"
      });
      assert.strictEqual(res.status, 200);
      const json = JSON.parse(res.body);
      assert.strictEqual(json.code, "success");
      assert.strictEqual(json.result.persona.key, "family-joy");
      assert.strictEqual(json.result.recommendedTours.length, 3);
      assert.ok(json.result.recommendedTours[0].tourScope === "domestic");
    });

    await test("POST /quiz/evaluate recommends international tours for luxury global scope", async () => {
      const res = await requestHttp(port, "POST", "/quiz/evaluate", {
        scenery: "city",
        companion: "couple",
        duration: "long",
        budgetTier: "luxury",
        scope: "international"
      });
      assert.strictEqual(res.status, 200);
      const json = JSON.parse(res.body);
      assert.strictEqual(json.result.persona.key, "global-jetsetter");
      assert.strictEqual(json.result.recommendedTours[0].tourScope, "international");
    });

    await test("GET /quiz?scenery=... hydrates shared result without crashing on invalid extra params", async () => {
      const res = await requestHttp(
        port,
        "GET",
        "/quiz?scenery=mountain&companion=friends&duration=medium&budgetTier=saving&scope=domestic&evil=<script>alert(1)</script>",
        null,
        "text/html"
      );
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes("Nhà Thám hiểm Núi Rừng"));
      assert.ok(!res.body.includes("<script>alert(1)</script>"));
    });

    await test("POST /quiz/evaluate handles empty payload safely without 500", async () => {
      const res = await requestHttp(port, "POST", "/quiz/evaluate", {});
      assert.strictEqual(res.status, 200);
      const json = JSON.parse(res.body);
      assert.strictEqual(json.code, "success");
      assert.ok(json.result.recommendedTours.length >= 1);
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
