const express = require("express");
const verify = require("../middleware/verifyAdmin.middleware");
const authorize = require("../middleware/authorize.middleware");
const userController = require("../controllers/user.controller");

const router = express.Router();
router.use(verify, authorize("superAdmin"));

router.get(
  "/all",
  userController.getUserOptions,
);
router.get(
  "/",
  userController.getUsers,
);
router.get(
  "/:id",
  userController.getUser,
);
router.post(
  "/",
  userController.addUser,
);
router.patch(
  "/:id",
  userController.updateUser,
);
router.delete(
  "/:id",
  userController.deleteUser,
);

module.exports = router;
