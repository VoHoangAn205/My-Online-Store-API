const express = require("express");
const router = express.Router();
const webhookContrl = require("../../controller/webhookContrl");

router.post(
  "/stripe",
  express.raw({ type: "application/json" }),
  webhookContrl.stripeEndpoint,
);

router.post(
  "/qstash-process-order",
  express.raw({ type: "application/json" }),
  webhookContrl.qstashEndpoint,
);

router.post(
  "qstash-release-escrow",
  express.raw({ type: "application/json" }),
  webhookContrl.releaseEscrowEndpoint,
);

module.exports = router;
