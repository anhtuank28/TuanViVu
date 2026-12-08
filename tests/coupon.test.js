require("dotenv").config();
const assert = require("assert");
const http = require("http");
const path = require("path");
const querystring = require("querystring");
const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const flash = require("express-flash");
const couponHelper = require("../helpers/coupon.helper");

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

const runUnitTests = async () => {
  console.log("\n--- 1. UNIT TESTS (Coupon Helper) ---");

  await test("normalizeCouponCode trims and uppercases code", () => {
    assert.strictEqual(couponHelper.normalizeCouponCode("  summer_20 "), "SUMMER_20");
    assert.strictEqual(couponHelper.normalizeCouponCode(null), "");
  });

  await test("parseCouponPayload validates valid percent coupon and parses YYYY-MM-DD end-of-day", () => {
    const res = couponHelper.parseCouponPayload({
      code: " tet2027 ",
      type: "percent",
      value: "15",
      minOrderValue: "1000000",
      quantity: "10",
      status: "active",
      expireAt: "2027-02-15"
    });
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.data.code, "TET2027");
    assert.strictEqual(res.data.type, "percent");
    assert.strictEqual(res.data.value, 15);
    assert.strictEqual(res.data.minOrderValue, 1000000);
    assert.strictEqual(res.data.quantity, 10);
    assert.strictEqual(res.data.status, "active");
    assert.ok(res.data.expireAt instanceof Date);
    assert.strictEqual(res.data.expireAt.getHours(), 23);
    assert.strictEqual(res.data.expireAt.getMinutes(), 59);
  });

  await test("parseCouponPayload rejects invalid code characters, <=0 value, and >100 percent", () => {
    assert.strictEqual(couponHelper.parseCouponPayload({ code: "A", type: "percent", value: 10 }).valid, false);
    assert.strictEqual(couponHelper.parseCouponPayload({ code: "TET 2027!", type: "percent", value: 10 }).valid, false);
    assert.strictEqual(couponHelper.parseCouponPayload({ code: "TET2027", type: "percent", value: 0 }).valid, false);
    assert.strictEqual(couponHelper.parseCouponPayload({ code: "TET2027", type: "percent", value: 105 }).valid, false);
    assert.strictEqual(couponHelper.parseCouponPayload({ code: "TET2027", type: "amount", value: 200000, expireAt: "invalid-date" }).valid, false);
  });

  await test("parseCouponPayload accepts quantity = 0 on edit without defaulting to 1", () => {
    const res = couponHelper.parseCouponPayload({
      code: "EDITZERO",
      type: "amount",
      value: "50000",
      quantity: "0"
    });
    assert.strictEqual(res.valid, true);
    assert.strictEqual(res.data.quantity, 0);
  });

  await test("evaluateCouponDiscount enforces expiration, stock, minOrderValue, and caps amount", () => {
    const now = new Date("2026-12-08T12:00:00.000Z");

    assert.strictEqual(couponHelper.evaluateCouponDiscount(null, 1000000, now).valid, false);
    assert.strictEqual(
      couponHelper.evaluateCouponDiscount({ type: "percent", value: 10, quantity: 0 }, 1000000, now).valid,
      false
    );
    assert.strictEqual(
      couponHelper.evaluateCouponDiscount(
        { type: "percent", value: 10, quantity: 5, expireAt: new Date("2026-12-01T00:00:00.000Z") },
        1000000,
        now
      ).valid,
      false
    );
    assert.strictEqual(
      couponHelper.evaluateCouponDiscount(
        { type: "percent", value: 10, quantity: 5, minOrderValue: 2000000 },
        1500000,
        now
      ).valid,
      false
    );

    const pctOk = couponHelper.evaluateCouponDiscount(
      { type: "percent", value: 15, quantity: 5, minOrderValue: 1000000 },
      2000000,
      now
    );
    assert.strictEqual(pctOk.valid, true);
    assert.strictEqual(pctOk.discount, 300000);

    const cappedAmt = couponHelper.evaluateCouponDiscount(
      { type: "amount", value: 500000, quantity: 5, minOrderValue: 0 },
      350000,
      now
    );
    assert.strictEqual(cappedAmt.valid, true);
    assert.strictEqual(cappedAmt.discount, 350000);
  });
};

const requestHttp = (port, method, urlPath, { body = null, contentType = "application/json", headers = {} } = {}) => {
  return new Promise((resolve, reject) => {
    let payload = null;
    if (body !== null && body !== undefined) {
      if (typeof body === "string") {
        payload = body;
      } else if (contentType === "application/x-www-form-urlencoded") {
        payload = querystring.stringify(body);
      } else {
        payload = JSON.stringify(body);
      }
    }

    const reqHeaders = { ...headers };
    if (payload !== null) {
      reqHeaders["Content-Type"] = contentType;
      reqHeaders["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: urlPath,
        method,
        headers: reqHeaders
      },
      (res) => {
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
      }
    );
    req.on("error", reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
};

const mergeCookies = (jar, setCookieHeaders = []) => {
  const next = { ...jar };
  for (const raw of setCookieHeaders) {
    const firstPart = String(raw).split(";")[0];
    const eqIdx = firstPart.indexOf("=");
    if (eqIdx > 0) {
      const k = firstPart.slice(0, eqIdx).trim();
      const v = firstPart.slice(eqIdx + 1).trim();
      next[k] = v;
    }
  }
  return next;
};

const formatCookieHeader = (jar) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

const runE2ETests = async () => {
  console.log("\n--- 2. END-TO-END INTEGRATION TESTS (DB + Express Admin & Client) ---");
  const variableConfig = require("../config/variable");
  const adminRoutes = require("../routes/admin/index.route");
  const clientRoutes = require("../routes/client/index.route");
  const AccountAdmin = require("../models/account-admin.model");
  const Coupon = require("../models/coupon.model");

  await mongoose.connect(process.env.DATABASE);

  global.pathAdmin = variableConfig.pathAdmin;

  const app = express();
  app.set("views", path.join(__dirname, "..", "views"));
  app.set("view engine", "pug");
  app.locals.pathAdmin = variableConfig.pathAdmin;
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser("abcqfsfsdsv"));
  app.use(session({ secret: "test_secret", resave: false, saveUninitialized: true, cookie: { maxAge: 60000 } }));
  app.use(flash());
  app.use(`/${variableConfig.pathAdmin}`, adminRoutes);
  app.use("/", clientRoutes);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = server.address().port;

  const uniqueSuffix = Date.now().toString().slice(-6);
  const testCode = `TESTCP_${uniqueSuffix}`;
  const expiredCode = `TESTEXP_${uniqueSuffix}`;
  const createdIds = [];

  try {
    const activeAdmin = await AccountAdmin.findOne({ status: "active" });
    assert.ok(activeAdmin, "Cần ít nhất 1 AccountAdmin status='active' trong DB để chạy E2E");
    const token = jwt.sign(
      { id: activeAdmin._id.toString(), email: activeAdmin.email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );
    let cookieJar = { token };

    await test("GET /admin456/coupon/create renders form without error", async () => {
      const res = await requestHttp(port, "GET", `/${variableConfig.pathAdmin}/coupon/create`, {
        headers: { Cookie: formatCookieHeader(cookieJar) }
      });
      cookieJar = mergeCookies(cookieJar, res.headers["set-cookie"]);
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes(`action="/${variableConfig.pathAdmin}/coupon/create"`));
    });

    await test("POST /admin456/coupon/create accepts application/x-www-form-urlencoded and stores uppercase code", async () => {
      const res = await requestHttp(port, "POST", `/${variableConfig.pathAdmin}/coupon/create`, {
        contentType: "application/x-www-form-urlencoded",
        headers: {
          Cookie: formatCookieHeader(cookieJar),
          Referer: `http://127.0.0.1:${port}/${variableConfig.pathAdmin}/coupon/create`
        },
        body: {
          code: testCode.toLowerCase(),
          type: "percent",
          value: "15",
          minOrderValue: "1000000",
          quantity: "5",
          expireAt: "2028-12-31",
          status: "active"
        }
      });
      cookieJar = mergeCookies(cookieJar, res.headers["set-cookie"]);
      assert.strictEqual(res.status, 302);
      assert.strictEqual(res.headers.location, `/${variableConfig.pathAdmin}/coupon/list`);

      const saved = await Coupon.findOne({ code: testCode, deleted: false });
      assert.ok(saved, "Coupon mới phải được lưu trong MongoDB");
      assert.strictEqual(saved.value, 15);
      assert.strictEqual(saved.minOrderValue, 1000000);
      assert.strictEqual(saved.quantity, 5);
      createdIds.push(saved._id);
    });

    await test("POST /admin456/coupon/create rejects duplicate active code and never redirects to /back", async () => {
      const res = await requestHttp(port, "POST", `/${variableConfig.pathAdmin}/coupon/create`, {
        contentType: "application/x-www-form-urlencoded",
        headers: { Cookie: formatCookieHeader(cookieJar) },
        body: {
          code: testCode,
          type: "percent",
          value: "20",
          minOrderValue: "0",
          quantity: "3",
          status: "active"
        }
      });
      cookieJar = mergeCookies(cookieJar, res.headers["set-cookie"]);
      assert.strictEqual(res.status, 302);
      assert.ok(!res.headers.location.endsWith("/back"), "Không được redirect sang /back bị 404 trên Express 5");
      assert.strictEqual(res.headers.location, `/${variableConfig.pathAdmin}/coupon/create`);
    });

    await test("GET /admin456/coupon/list?keyword=... filters matching coupon cleanly", async () => {
      const res = await requestHttp(
        port,
        "GET",
        `/${variableConfig.pathAdmin}/coupon/list?keyword=${encodeURIComponent(testCode.toLowerCase())}`,
        { headers: { Cookie: formatCookieHeader(cookieJar) } }
      );
      cookieJar = mergeCookies(cookieJar, res.headers["set-cookie"]);
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.includes(testCode));
    });

    await test("GET + POST /admin456/coupon/edit/:id updates coupon including expireAt", async () => {
      const targetId = createdIds[0].toString();
      const editPage = await requestHttp(port, "GET", `/${variableConfig.pathAdmin}/coupon/edit/${targetId}`, {
        headers: { Cookie: formatCookieHeader(cookieJar) }
      });
      assert.strictEqual(editPage.status, 200);
      assert.ok(editPage.body.includes('name="expireAt"'));
      assert.ok(editPage.body.includes("2028-12-31"));

      const updateRes = await requestHttp(port, "POST", `/${variableConfig.pathAdmin}/coupon/edit/${targetId}`, {
        contentType: "application/x-www-form-urlencoded",
        headers: { Cookie: formatCookieHeader(cookieJar) },
        body: {
          code: testCode,
          type: "amount",
          value: "250000",
          minOrderValue: "1500000",
          quantity: "8",
          expireAt: "2029-01-15",
          status: "active"
        }
      });
      cookieJar = mergeCookies(cookieJar, updateRes.headers["set-cookie"]);
      assert.strictEqual(updateRes.status, 302);
      assert.strictEqual(updateRes.headers.location, `/${variableConfig.pathAdmin}/coupon/list`);

      const updated = await Coupon.findById(targetId);
      assert.strictEqual(updated.type, "amount");
      assert.strictEqual(updated.value, 250000);
      assert.strictEqual(updated.minOrderValue, 1500000);
      assert.strictEqual(updated.quantity, 8);
    });

    await test("POST /order/check-coupon applies updated coupon case-insensitively and enforces minOrderValue", async () => {
      const failMin = await requestHttp(port, "POST", "/order/check-coupon", {
        body: { code: testCode.toLowerCase(), totalOrder: 1000000 }
      });
      assert.strictEqual(failMin.status, 200);
      assert.strictEqual(JSON.parse(failMin.body).code, "error");

      const okRes = await requestHttp(port, "POST", "/order/check-coupon", {
        body: { code: ` ${testCode.toLowerCase()} `, totalOrder: 2000000 }
      });
      assert.strictEqual(okRes.status, 200);
      const okJson = JSON.parse(okRes.body);
      assert.strictEqual(okJson.code, "success");
      assert.strictEqual(okJson.discount, 250000);
    });

    await test("GET /cart excludes expired coupons from available dropdown list", async () => {
      const exp = await Coupon.create({
        code: expiredCode,
        type: "amount",
        value: 100000,
        quantity: 5,
        status: "active",
        expireAt: new Date("2020-01-01T00:00:00.000Z")
      });
      createdIds.push(exp._id);

      const cartRes = await requestHttp(port, "GET", "/cart");
      assert.strictEqual(cartRes.status, 200);
      assert.ok(cartRes.body.includes(testCode));
      assert.ok(!cartRes.body.includes(expiredCode));
    });

    await test("PATCH /admin456/coupon/delete/:id soft-deletes and allows recreating exact same code without E11000", async () => {
      const targetId = createdIds[0].toString();
      const delRes = await requestHttp(port, "PATCH", `/${variableConfig.pathAdmin}/coupon/delete/${targetId}`, {
        headers: { Cookie: formatCookieHeader(cookieJar) }
      });
      assert.strictEqual(delRes.status, 200);
      assert.strictEqual(JSON.parse(delRes.body).code, "success");

      const deletedDoc = await Coupon.findById(targetId);
      assert.strictEqual(deletedDoc.deleted, true);

      const recreateRes = await requestHttp(port, "POST", `/${variableConfig.pathAdmin}/coupon/create`, {
        contentType: "application/x-www-form-urlencoded",
        headers: { Cookie: formatCookieHeader(cookieJar) },
        body: {
          code: testCode,
          type: "percent",
          value: "10",
          minOrderValue: "0",
          quantity: "2",
          status: "active"
        }
      });
      assert.strictEqual(recreateRes.status, 302);
      assert.strictEqual(recreateRes.headers.location, `/${variableConfig.pathAdmin}/coupon/list`);

      const revived = await Coupon.findOne({ code: testCode, deleted: false });
      assert.ok(revived);
      assert.strictEqual(revived.value, 10);
      assert.strictEqual(revived.type, "percent");
    });
  } finally {
    if (createdIds.length > 0) {
      await Coupon.deleteMany({ _id: { $in: createdIds } });
    }
    await Coupon.deleteMany({ code: { $in: [testCode, expiredCode] } });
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
