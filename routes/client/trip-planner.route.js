const router = require("express").Router();
const controller = require("../../controllers/client/trip-planner.controller");
const authMiddleware = require("../../middlewares/client/auth.middleware");

// Trang chính AI Smart Trip Planner
router.get("/", controller.index);

// API tạo lịch trình thông minh
router.post("/generate", controller.generate);

// Danh sách lịch trình đã lưu của tài khoản
router.get("/my-plans", authMiddleware.requireAuth, controller.myPlans);

// Xem / Chia sẻ lịch trình theo mã shareCode
router.get("/plan/:shareCode", controller.detailByShareCode);

// Xóa lịch trình cá nhân
router.delete("/:id", authMiddleware.requireAuth, controller.deletePlan);

module.exports = router;
