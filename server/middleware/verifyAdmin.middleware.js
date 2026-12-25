

/* external imports */
const jwt = require("jsonwebtoken");
const { promisify } = require("util");
const Admin = require("../models/admin.model");

async function verifyAdmin(req, res, next) {
  try {
    // catch the token from admin header
    const token = req.headers?.authorization?.split(" ")[1];

    // no token explicitly give error
    if (!token) {
      return res.status(401).json({
        acknowledgement: false,
        message: "Unauthorized",
        description: "توکنی برای نگه‌داری کاربر موجود برای مدت طولانی یافت نشد",
      });
    }

    // fetching token set the admin on request
    const decoded = await promisify(jwt.verify)(
      token,
      process.env.TOKEN_SECRET
    );
    if (typeof decoded._id !== "string" || !/^[a-f\d]{24}$/i.test(decoded._id)) {
      return res.status(401).json({ description: "نشست معتبر نیست." });
    }
    const account = await Admin.findOne({ _id: decoded._id, status: "active", isDeleted: { $ne: true } })
      .select("role sessionVersion").lean();
    if (!account || account.role !== decoded.role ||
        (account.sessionVersion || 0) !== (decoded.sessionVersion || 0)) {
      return res.status(401).json({ description: "دسترسی این نشست پایان یافته است." });
    }
    req.admin = decoded;

    next();
  } catch (error) {
    res.status(401).json({
      acknowledgement: false,
      message: "Unauthorized",
      description: "لطفا  وارد حساب کاربری خود شوید",
    });
  }
}

/* export token verification */
module.exports = verifyAdmin;
