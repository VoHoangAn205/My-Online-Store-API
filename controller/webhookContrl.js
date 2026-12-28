const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { Client, Receiver } = require("@upstash/qstash");
const { Order, SubOrder } = require("./../models/Order");
const { sendBackgroundOrderEmail } = require("../helper/sendEmail");

const qstashClient = new Client({ token: process.env.QSTASH_TOKEN });
const PLATFORM_FEE_PERCENT = 0.1;

const receiver = new Receiver({
  currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY,
  nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY,
});

const stripeEndpoint = async (req, res) => {
  let event;

  try {
    event = await stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    return res.status(400).send(`Webhook Error ${err.message}`);
  }

  try {
    const session = event.data.object;
    const orderId = session.metadata?.orderId;

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      if (session.payment_status === "paid") {
        const claimedOrder = await Order.findOneAndUpdate(
          {
            _id: orderId,
            paymentStatus: { $in: ["pending", "paid"] },
            qstashPublished: { $ne: true },
          },
          {
            $set: {
              paymentStatus: "paid",
              stripePaymentIntentId: session.payment_intent,
              qstashPublished: true,
            },
            $min: { paidAt: new Date() },
          },
          { returnDocument: "after" },
        );

        if (claimedOrder) {
          try {
            await qstashClient.publishJSON({
              url: `${process.env.BACKEND_URL}/webhook/qstash-process-order`,
              body: { orderId: claimedOrder._id.toString() },
              deduplicationId: `order-paid-${claimedOrder._id.toString()}`,
              retries: 3,
            });
          } catch (publishErr) {
            //rollback
            await Order.updateOne(
              {
                _id: claimedOrder._id,
                stripePaymentIntentId: session.payment_intent,
              },
              { $unset: { qstashPublished: "" } },
            );
            throw publishErr;
          }
        }
      }
    }

    if (event.type === "checkout.session.expired") {
      await Order.findOneAndUpdate(
        { _id: orderId, paymentStatus: "pending" },
        { $set: { paymentStatus: "cancelled" } },
      );
      // release reserved stock
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error("Stripe webhook handler failed:", err);
    return res.status(500).json({ message: "Webhook handler failed" });
  }
};

const qstashEndpoint = async (req, res) => {
  const signature = req.headers["upstash-signature"];
  const rawBody = req.body.toString();

  const isvalid = await receiver
    .verify({
      signature,
      body: rawBody,
    })
    .catch(() => false);

  if (!isvalid) {
    return res.status(401).json({ message: "Invalid Qstash Signature" });
  }

  try {
    const orderId = JSON.parse(rawBody).orderId;
    const order = await Order.findById(orderId).populate(
      "user",
      "username email",
    );

    if (!order) {
      console.error(`Order ${orderId} not found`);
      return res.status(200).json({ skipped: true });
    }
    if (order.postProcessedAt) {
      return res.status(200).json({ skipped: true });
    }

    await SubOrder.updateMany(
      { _id: { $in: order.subOrders }, subStatus: "pending" },
      { $set: { subStatus: "processing" } },
    );

    const subOrder = await SubOrder.find({
      _id: { $in: order.subOrders },
    }).populate(
      "shopId",
      "username email stripeAccountId stripeOnboardingComplete",
    );

    const { username, email } = order.user;

    await sendBackgroundOrderEmail({
      orderId,
      username,
      clientEmail: email,
      vendorData: subOrder,
    });

    await Order.findByIdAndUpdate(orderId, {
      $set: { postProcessedAt: new Date() },
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const releaseEscrowEndpoint = async (req, res) => {
  const signature = req.headers["upstash-signature"];
  const rawBody = req.body.toString();

  const isValid = await receiver
    .verify({ signature, body: rawBody })
    .catch(() => false);

  if (!isValid)
    return res.status(401).json({ message: "Invalid Qstash signature" });

  try {
    const subOrderId = JSON.parse(rawBody).subOrderId;
    const subOrder = await SubOrder.findById(subOrderId).populate(
      "shopId",
      "username email stripeAccountId",
    );

    if (
      !subOrder ||
      subOrder.stripeTransferId ||
      subOrder.payoutStatus === "released"
    ) {
      return res.status(200).json({ skipped: true });
    }

    if (!subOrder.shopId?.stripeAccountId) {
      console.error(
        `Vendor ${subOrder._id.toString()} hasn't been connected to Stripe yet`,
      );
      return res.status(422).json({ message: "Missing vendor Stripe account" });
    }

    const subTotalCents = Math.round(subOrder.subTotalPrice * 100);
    const vendorAmountCents = Math.round(
      subTotalCents * (1 - PLATFORM_FEE_PERCENT),
    );

    const transfer = await stripe.transfers.create(
      {
        amount: vendorAmountCents,
        currency: "usd",
        destination: subOrder.shopId.stripeAccountId,
        transfer_group: subOrder.parentOrder.toString(),
        metadata: {
          orderId: subOrder.parentOrder.toString(),
          subOrderId: subOrder._id.toString(),
        },
      },
      {
        idempotencyKey: `escrow-released-${subOrder._id.toString()}`,
      },
    );

    subOrder.stripeTransferId = transfer.id;
    subOrder.payoutStatus = "released";
    subOrder.releasedAt = new Date();
    await subOrder.save();

    return res.status(200).json({ transferId: transfer.id });
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  stripeEndpoint,
  qstashEndpoint,
  releaseEscrowEndpoint,
  qstashClient,
};
