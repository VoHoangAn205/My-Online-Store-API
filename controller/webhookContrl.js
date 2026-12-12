const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { Client, Receiver } = require("@upstash/qstash");
const { Order, SubOrder } = require("./../models/Order");
const { sendBackgroundOrderEmail } = require("../helper/sendEmail");

const qstashClient = new Client({ token: process.env.QSTASH_TOKEN });

const receiver = new Receiver({
  currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY,
  nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY,
});

const stripeEndpoint = async (req, res) => {
  let event;

  try {
    event = stripe.webhooks.constructEvent(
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
        const order = await Order.findOneAndUpdate(
          {
            _id: orderId,
            paymentStatus: { $in: ["pending", "paid"] },
            isPostProcessed: { $ne: true },
          },
          {
            $set: {
              paymentStatus: "paid",
              stripePaymentIntentId: session.payment_intent,
            },
            $min: { paidAt: new Date() },
          },
          { returnDocument: "after" },
        );

        if (order) {
          await qstashClient.publishJSON({
            url: `${process.env.BACKEND_URL}/webhook/qstash-process-order`,
            body: { orderId: order._id.toString() },
            deduplicationId: `order-paid-${order._id.toString()}`,
            retries: 3,
          });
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
    if (order.isPostProcessed) {
      return res.status(200).json({ skipped: true });
    }

    await SubOrder.updateMany(
      { _id: { $in: order.subOrders }, subStatus: "pending" },
      { $set: { subStatus: "processing" } },
    );

    const subOrder = await SubOrder.find({
      _id: { $in: order.subOrders },
    }).populate("shopId", "username email");

    const { username, email } = order.user;

    await sendBackgroundOrderEmail({
      orderId,
      username,
      clientEmail: email,
      vendorData: subOrder,
    });

    await Order.findByIdAndUpdate(orderId, { $set: { isPostProcessed: true } });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = { stripeEndpoint, qstashEndpoint };
