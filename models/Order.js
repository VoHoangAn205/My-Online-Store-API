const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const orderSchema = new Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subOrders: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "SubOrder",
      },
    ],
    totalPrice: Number,
    qstashPublished: { type: Boolean },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled"],
      default: "pending",
    },
    idempotencyKey: { type: String, required: true, unique: true },
    stripeSessionId: { type: String, index: true },
    stripePaymentIntentId: { type: String },
    paidAt: { type: Date },
    postProcessedAt: { type: Date },
  },
  { timestamps: true },
);

const subOrderSchema = new Schema(
  {
    shopId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    parentOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    orderItems: [
      {
        name: { type: String, required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
      },
    ],
    subStatus: {
      type: String,
      required: true,
      default: "pending",
      enum: ["pending", "processing", "shipped", "delivered", "cancelled"],
    },
    payoutStatus: {
      type: String,
      default: "held",
      enum: ["held", "processing", "released", "refunded", "disputed"],
    },
    stripeTransferId: { type: String },
    deliveredAt: { type: Date },
    releasedAt: { type: Date },
    subTotalPrice: { type: Number, required: true },
  },
  { timestamps: true },
);

subOrderSchema.index({ shopId: 1, subStatus: 1 });
orderSchema.index({ paymentStatus: 1, createAt: 1 });
const Order = mongoose.model("Order", orderSchema);
const SubOrder = mongoose.model("SubOrder", subOrderSchema);

module.exports = { Order, SubOrder };
