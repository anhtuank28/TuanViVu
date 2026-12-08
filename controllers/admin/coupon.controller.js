const moment = require("moment");
const Coupon = require("../../models/coupon.model");
const couponHelper = require("../../helpers/coupon.helper");
const { pathAdmin } = require("../../config/variable");

const getRedirectBackUrl = (req, fallbackPath = "/coupon/list") => {
  return req.get("Referrer") || `/${pathAdmin}${fallbackPath}`;
};

// [GET] /admin/coupon/list
module.exports.list = async (req, res) => {
  try {
    const find = { deleted: false };
    const keyword = String(req.query.keyword || "").trim();
    if (keyword) {
      const safeKw = keyword.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
      find.code = new RegExp(safeKw, "i");
    }

    const coupons = await Coupon.find(find).sort({ createdAt: "desc" });

    res.render("admin/pages/coupon-list", {
      pageTitle: "Quản lý mã giảm giá",
      coupons,
      keyword
    });
  } catch (error) {
    console.error("[Admin Coupon List Error]:", error);
    res.redirect(`/${pathAdmin}/dashboard`);
  }
};

// [GET] /admin/coupon/create
module.exports.create = (req, res) => {
  res.render("admin/pages/coupon-create", {
    pageTitle: "Thêm mã giảm giá"
  });
};

// [POST] /admin/coupon/create
module.exports.createPost = async (req, res) => {
  try {
    const parsed = couponHelper.parseCouponPayload(req.body);
    if (!parsed.valid) {
      req.flash("error", parsed.error);
      return res.redirect(getRedirectBackUrl(req, "/coupon/create"));
    }

    const { code } = parsed.data;
    const existActive = await Coupon.findOne({ code, deleted: false });
    if (existActive) {
      req.flash("error", `Mã giảm giá "${code}" đã tồn tại!`);
      return res.redirect(getRedirectBackUrl(req, "/coupon/create"));
    }

    // Nếu trước đây mã này đã bị xóa mềm (unique index vẫn giữ), khôi phục & ghi đè dữ liệu mới
    const existDeleted = await Coupon.findOne({ code, deleted: true });
    if (existDeleted) {
      await Coupon.updateOne(
        { _id: existDeleted._id },
        {
          ...parsed.data,
          deleted: false,
          deletedAt: null,
          deletedBy: null,
          updatedBy: req.account ? req.account.id : ""
        }
      );
    } else {
      const newCoupon = new Coupon({
        ...parsed.data,
        createdBy: req.account ? req.account.id : ""
      });
      await newCoupon.save();
    }

    req.flash("success", "Tạo mã giảm giá thành công!");
    return res.redirect(`/${pathAdmin}/coupon/list`);
  } catch (error) {
    console.error("[Admin Coupon Create Error]:", error);
    req.flash("error", "Lỗi tạo mã giảm giá!");
    return res.redirect(getRedirectBackUrl(req, "/coupon/create"));
  }
};

// [GET] /admin/coupon/edit/:id
module.exports.edit = async (req, res) => {
  try {
    const id = req.params.id;
    const coupon = await Coupon.findOne({
      _id: id,
      deleted: false
    });

    if (!coupon) {
      req.flash("error", "Không tìm thấy mã giảm giá!");
      return res.redirect(`/${pathAdmin}/coupon/list`);
    }

    coupon.expireAtFormat = coupon.expireAt
      ? moment(coupon.expireAt).format("YYYY-MM-DD")
      : "";

    res.render("admin/pages/coupon-edit", {
      pageTitle: "Chỉnh sửa mã giảm giá",
      coupon
    });
  } catch (error) {
    return res.redirect(`/${pathAdmin}/coupon/list`);
  }
};

// [POST/PATCH] /admin/coupon/edit/:id
module.exports.editPatch = async (req, res) => {
  try {
    const id = req.params.id;
    const parsed = couponHelper.parseCouponPayload(req.body);
    if (!parsed.valid) {
      req.flash("error", parsed.error);
      return res.redirect(getRedirectBackUrl(req, `/coupon/edit/${id}`));
    }

    const { code } = parsed.data;
    const existOther = await Coupon.findOne({
      code,
      _id: { $ne: id }
    });

    if (existOther && !existOther.deleted) {
      req.flash("error", `Mã giảm giá "${code}" đã tồn tại!`);
      return res.redirect(getRedirectBackUrl(req, `/coupon/edit/${id}`));
    }

    // Nếu trùng với một bản ghi cũ đã xóa mềm -> dọn bản ghi cũ đó để tránh đụng unique index
    if (existOther && existOther.deleted) {
      await Coupon.deleteOne({ _id: existOther._id });
    }

    await Coupon.updateOne(
      { _id: id, deleted: false },
      {
        ...parsed.data,
        updatedBy: req.account ? req.account.id : ""
      }
    );

    req.flash("success", "Cập nhật mã giảm giá thành công!");
    return res.redirect(`/${pathAdmin}/coupon/list`);
  } catch (error) {
    console.error("[Admin Coupon Edit Error]:", error);
    req.flash("error", "Cập nhật thất bại!");
    return res.redirect(getRedirectBackUrl(req, "/coupon/list"));
  }
};

// [PATCH/DELETE] /admin/coupon/delete/:id
module.exports.deleteItem = async (req, res) => {
  try {
    const id = req.params.id;
    await Coupon.updateOne(
      { _id: id },
      {
        deleted: true,
        deletedAt: new Date(),
        deletedBy: req.account ? req.account.id : ""
      }
    );
    return res.json({ code: "success" });
  } catch (error) {
    return res.json({ code: "error", message: "Không thể xóa mã giảm giá!" });
  }
};
