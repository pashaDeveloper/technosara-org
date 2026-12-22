

/* external imports */
const jwt = require("jsonwebtoken");
const { promisify } = require("util");
const { createHmac } = require("node:crypto");

function phoneSecret() {
  return createHmac("sha256", process.env.TOKEN_SECRET).update("storefront-phone").digest();
}

async function verifyUser(req, res, next) {
  try {
    // catch the token from user header
    const token = /^Bearer\s+(\S+)$/i.exec(req.get("authorization") || "")?.[1];

    // no token explicitly give error
    if (!token) {
      return res.status(401).json({
        acknowledgement: false,
        message: "Unauthorized",
        description: "توکنی برای نگه‌داری کاربر موجود برای مدت طولانی یافت نشد",
      });
    }

    // fetching token set the user on request
    const phoneSession = token.startsWith("phone.");
    const decoded = await promisify(jwt.verify)(
      phoneSession ? token.slice(6) : token,
      phoneSession ? phoneSecret() : process.env.TOKEN_SECRET
    );
    req.user = decoded;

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
module.exports = verifyUser;
module.exports.phoneSecret = phoneSecret;
