const normalizeCouponCode = (code = "") => {
  return String(code || "").trim().toUpperCase();
};

const parseCouponPayload = (raw = {}) => {
  const body = raw && typeof raw === "object" ? raw : {};
  const code = normalizeCouponCode(body.code);

  if (!code || !/^[A-Z0-9_-]{2,50}$/.test(code)) {
    return {
      valid: false,
      error: "Mã giảm giá phải dài 2–50 ký tự (chỉ gồm chữ không dấu, số, '-' hoặc '_')."
    };
  }

  const type = body.type === "amount" ? "amount" : "percent";
  const value = Number(body.value);
  if (!Number.isFinite(value) || value <= 0) {
    return { valid: false, error: "Mức giảm giá phải lớn hơn 0." };
  }
  if (type === "percent" && value > 100) {
    return { valid: false, error: "Mức giảm theo phần trăm không được vượt quá 100%." };
  }

  const minOrderValue = Math.max(0, Number(body.minOrderValue) || 0);
  const parsedQty = parseInt(body.quantity, 10);
  const quantity = Number.isNaN(parsedQty) ? 1 : Math.max(0, parsedQty);
  const status = body.status === "inactive" ? "inactive" : "active";

  let expireAt = null;
  if (body.expireAt && String(body.expireAt).trim() !== "") {
    const rawDate = String(body.expireAt).trim();
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? new Date(`${rawDate}T23:59:59.999`)
      : new Date(rawDate);
    if (Number.isNaN(date.getTime())) {
      return { valid: false, error: "Hạn sử dụng không hợp lệ." };
    }
    expireAt = date;
  }

  return {
    valid: true,
    data: {
      code,
      type,
      value,
      minOrderValue,
      quantity,
      status,
      expireAt
    }
  };
};

const evaluateCouponDiscount = (coupon, totalOrder = 0, now = new Date()) => {
  if (!coupon) {
    return { valid: false, message: "Mã giảm giá không tồn tại hoặc đã hết hạn!" };
  }
  if (Number(coupon.quantity || 0) <= 0) {
    return { valid: false, message: "Mã giảm giá đã hết lượt sử dụng!" };
  }
  if (coupon.expireAt && new Date(coupon.expireAt) < now) {
    return { valid: false, message: "Mã giảm giá đã hết hạn!" };
  }

  const minOrder = Number(coupon.minOrderValue || 0);
  const orderTotal = Math.max(0, Number(totalOrder) || 0);
  if (orderTotal < minOrder) {
    return {
      valid: false,
      message: `Đơn hàng tối thiểu phải từ ${minOrder.toLocaleString("vi-VN")}đ`
    };
  }

  let discount =
    coupon.type === "percent"
      ? Math.round((orderTotal * Number(coupon.value || 0)) / 100)
      : Number(coupon.value || 0);

  if (discount > orderTotal) discount = orderTotal;
  discount = Math.max(0, discount);

  return { valid: true, discount };
};

module.exports = {
  normalizeCouponCode,
  parseCouponPayload,
  evaluateCouponDiscount
};
