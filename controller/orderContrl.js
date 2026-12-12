const { Order, SubOrder } = require("../models/Order");
const Product = require("../models/Product");
const getSortCriteria = require("../utils/getSortCriteria");
const ORDERSTATUS_LIST = require("../config/orderStatus_list");
const { default: toPositiveInt } = require("../helper/toPositiveInt");
const {
  default: calculateOrderPrice,
} = require("../utils/calculateOrderPrice");
const stripe = require("../config/stripeConfig");
const { default: mongoose } = require("mongoose");
const crypto = require("crypto");

const createOrder = async (req, res, next) => {
  const dbSession = await mongoose.startSession();
  dbSession.startTransaction();

  try {
    const cartItems = req.body.cartItems;
    const user = req.userId;

    if (!cartItems || cartItems.length === 0) {
      await dbSession.abortTransaction();
      return res.status(400).json({ message: "Cart is empty" });
    }

    const idempotencyKey =
      req.headers["idempotency-key"] || crypto.randomUUID();

    const existingOrder = await Order.findOne(idempotencKey);

    if (existingOrder && existingOrder.stripeSessionId) {
      await dbSession.abortTransaction();
      const existingSession = await stripe.checkout.sessions.retrieve(
        existingOrder.stripeSessionId,
      );
      return res.status(200).json({ checkoutUrl: existingSession });
    }

    const itemIds = cartItems.map((item) => item.productId);

    const foundProducts = await Product.find({
      _id: { $in: itemIds },
    })
      .select("name price user")
      .populate("user", "username email")
      .lean()
      .exec();

    if (foundProducts.length !== itemIds.length) {
      await dbSession.abortTransaction();
      return res
        .status(400)
        .json({ message: "Cannot find products or some product are missing" });
    }

    // create parent order
    const [parentOrder] = await Order.create([{ user, idempotencyKey }], {
      session: dbSession,
    });

    const { finalOrderItem, totalPrice } = calculateOrderPrice({
      cartItems,
      foundProducts,
      user,
      parentOrder,
    });

    // create subOrder
    const subOrders = await SubOrder.create(finalOrderItem, {
      session: dbSession,
    });
    const subOrderIds = subOrders.map((sub) => sub._id);

    const productMap = new Map(foundProducts.map((p) => [p._id.toString(), p]));
    const stripeLineItems = cartItems.map((item) => {
      const product = productMap.get(item.productId);

      return {
        price_data: {
          currency: "usd",
          product_data: { name: product.name },
          unit_amount: Math.round(product.price * 100),
        },
        quantity: item.quantity,
      };
    });

    const stripeSession = await stripe.checkout.sessions.create(
      {
        metadata: { orderId: parentOrder._id.toString() },
        mode: "payment",
        line_items: stripeLineItems,
        payment_intent_data: {
          transfer_group: parentOrder_id.toString(),
        },
        success_url: `${process.env.CLIENT_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.CLIENT_URL}/checkout/cancel`,
      },
      {
        idempotencyKey: `stripe-session-${idempotencyKey}`,
      },
    );

    // update parent order
    await Order.findByIdAndUpdate(
      parentOrder._id,
      {
        totalPrice,
        stripeSessionId: stripeSession.id,
        $push: { subOrders: { $each: subOrderIds } },
      },
      { session: dbSession },
    );

    await dbSession.commitTransaction();

    res
      .status(200)
      .json({ checkoutUrl: stripeSession.url, orderId: parentOrder._id });
  } catch (err) {
    await dbSession.abortTransaction();
    if (err instanceof CartError) {
      return res.status(err.status).json({ message: err.message });
    }
    next(err);
  } finally {
    dbSession.endSession();
  }
};

const getAllParentOrder = async (req, res) => {
  try {
    const user = req.userId;

    const result = await Order.find({ user })
      .populate({
        path: "subOrders",
        populate: {
          path: "shopId user",
          select: "username",
        },
      })
      .exec();

    if (!result) {
      return res.status(200).json([]);
    }

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

const getSubOrder = async (req, res) => {
  try {
    const shopId = req.userId;
    const limit = toPositiveInt(req.query.limit, 10, 20);
    const page = toPositiveInt(req.query.page, 1);
    const status = req.query.status || "all";
    const configSort = getSortCriteria(req.query.sort);
    const skip = (page - 1) * limit;

    const filter = { shopId };
    if (status !== "all") filter.subStatus = status;

    const results = await SubOrder.find(filter)
      .limit(limit)
      .skip(skip)
      .sort(configSort)
      .populate("user shopId", "username")
      .exec();

    const totalProducts = await SubOrder.countDocuments(filter);

    if (!results) {
      return res.status(200).json([]);
    }

    res.status(200).json({
      count: totalProducts,
      totalPage: Math.ceil(totalProducts / limit),
      currentPage: page,
      data: results,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

const updateOrderStatusForShop = async (req, res) => {
  try {
    const shopId = req.userId;
    const subOrderId = req.params.id;

    const foundOrder = await SubOrder.findById(subOrderId).exec();

    if (!foundOrder)
      return res.status(404).json({ message: "This order is not exist" });
    // Authorization check
    if (foundOrder.shopId.toString() !== shopId) {
      return res
        .status(403)
        .json({ message: "You have not authorize to perform this action" });
    }

    const currentStatusIndex = ORDERSTATUS_LIST.indexOf(foundOrder.subStatus);
    const shippedIndex = ORDERSTATUS_LIST.indexOf("shipped");

    if (currentStatusIndex >= shippedIndex) {
      return res
        .status(400)
        .json({ message: "Unable to update to the next status" });
    }

    foundOrder.subStatus = ORDERSTATUS_LIST[currentStatusIndex + 1];

    const result = await foundOrder.save();

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

const updateOrderStatusForUser = async (req, res) => {
  try {
    const userId = req.userId;
    const subOrderId = req.params.id;

    const foundOrder = await SubOrder.findById(subOrderId).exec();

    if (!foundOrder)
      return res.status(404).json({ message: "This order is not exist" });
    // Authorization check
    if (foundOrder.user.toString() !== userId)
      return res
        .status(403)
        .json({ message: "You have not authorize to perform this action" });

    const currentStatusIndex = ORDERSTATUS_LIST.indexOf(foundOrder.subStatus);
    const shippedIndex = ORDERSTATUS_LIST.indexOf("shipped");

    if (currentStatusIndex !== shippedIndex)
      return res
        .status(400)
        .json({ message: "Unable to update to the next status" });

    foundOrder.subStatus = ORDERSTATUS_LIST[currentStatusIndex + 1];

    const result = await foundOrder.save();

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

const shopCancelOrder = async (req, res) => {
  try {
    const shopId = req.userId;
    const orderId = req.params.id;

    const foundOrder = await SubOrder.findById(orderId).exec();

    if (!foundOrder) {
      return res.status(404).json({ message: "This order is not exist" });
    }

    if (foundOrder.shopId.toString() !== shopId) {
      return res
        .status(403)
        .json({ message: "You have not authorize to perform this action" });
    }

    const currentStatusIndex = ORDERSTATUS_LIST.indexOf(foundOrder.subStatus);
    const shippedIndex = ORDERSTATUS_LIST.indexOf("shipped");
    const cancelledIndex = ORDERSTATUS_LIST.indexOf("cancelled");

    if (currentStatusIndex >= shippedIndex) {
      return res.status(400).json({
        message: "Cannot update status of shipped or cancelled order",
      });
    }

    foundOrder.subStatus = ORDERSTATUS_LIST[cancelledIndex];

    const result = await foundOrder.save();

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

const userCancelOrder = async (req, res) => {
  try {
    const user = req.userId;
    const orderId = req.params.id;

    const foundOrder = await SubOrder.findById(orderId).exec();

    if (!foundOrder)
      return res.status(404).json({ message: "This order is not exist" });

    if (foundOrder.user.toString() !== user) {
      return res
        .status(403)
        .json({ message: "You have not authorize to perform this action" });
    }

    const currentStatusIndex = ORDERSTATUS_LIST.indexOf(foundOrder.subStatus);
    const pendingIndex = ORDERSTATUS_LIST.indexOf("pending");
    const cancelledIndex = ORDERSTATUS_LIST.indexOf("cancelled");

    if (currentStatusIndex > pendingIndex) {
      return res
        .status(400)
        .json({ message: "This order has been handed over to the carrier" });
    }

    foundOrder.subStatus = ORDERSTATUS_LIST[cancelledIndex];

    const result = await foundOrder.save();

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Get orders failed", error: err.message });
  }
};

module.exports = {
  createOrder,
  getAllParentOrder,
  getSubOrder,
  updateOrderStatusForShop,
  updateOrderStatusForUser,
  shopCancelOrder,
  userCancelOrder,
};
