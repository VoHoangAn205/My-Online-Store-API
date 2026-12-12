const express = require("express");
const router = express.Router();
const userContrl = require("../../controller/userContrl");

router.route("/").get(userContrl.getUserInfo);

router.route("/upgradeToVendor").put(userContrl.upgradeToVendor);

router.route("/paymentAccount").post(userContrl.connectStripeAccount);

module.exports = router;
