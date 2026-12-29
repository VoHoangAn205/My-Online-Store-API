const { default: mongoose } = require("mongoose");
const request = require("supertest");
const {
  connectTestDb,
  clearTestDb,
  closeTestDb,
} = require("./dbHelper.test.js");

jest.mock("../middleware/createRateLimiter", () => () => (req, res, next) => {
  next();
});

jest.mock("../config/redisConfig", () => ({
  on: jest.fn(),
  connect: jest.fn(),
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
}));

const mockConstructEvent = jest.fn();
jest.mock("stripe", () => {
  const StripeMock = jest.fn(function () {
    return {
      webhooks: {
        constructEvent: mockConstructEvent, // why return webhook with constructureEvent
      },
    };
  });
  StripeMock.default = StripeMock;
  StripeMock.Stripe = StripeMock;
  return StripeMock;
});

const mockPublishJSON = jest.fn().mockResolvedValue({ messageId: "msg_001" });
jest.mock("@upstash/qstash", () => ({
  Client: jest.fn(function () {
    return { publishJSON: mockPublishJSON };
  }),
  Receiver: jest.fn(function () {
    return { verify: jest.fn().mockResolvedValue(true) };
  }),
}));

const app = require("../app");
const { Order } = require("../models/Order");

describe("State 2: Test Stripe webhook and dublication", () => {
  beforeAll(async () => await connectTestDb());
  afterAll(async () => await closeTestDb());

  beforeEach(async () => {
    await clearTestDb();
    jest.clearAllMocks();
  });

  it("update Order status to 'paid' and only push 1 qstash, even received 2 webhook", async () => {
    const order = await Order.create({
      user: new mongoose.Types.ObjectId(),
      totalPrice: 100,
      paymentStatus: "pending",
      idempotencyKey: "test-key-webhook-01",
    });

    mockConstructEvent.mockReturnValue({
      type: "checkout.session.completed",
      data: {
        object: {
          payment_status: "paid",
          payment_intent: "pi_test_8888",
          metadata: { orderId: order._id.toString() },
        },
      },
    });

    const res1 = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_1" })));

    const res2 = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_1" })));

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);

    const updatedStatus = await Order.findById(order._id.toString());
    expect(updatedStatus.paymentStatus).toBe("paid");

    expect(mockPublishJSON).toHaveBeenCalledTimes(1);
  });

  it("Stripe's signature invalid not set payment_status and not call Qstash", async () => {
    const order = await Order.create({
      user: new mongoose.Types.ObjectId(),
      totalPrice: 100,
      paymentStatus: "pending",
      idempotencyKey: "test-key-webhook-01",
    });

    mockConstructEvent.mockImplementationOnce(() => {
      throw new Error("No signatures found matching the expected signature");
    });

    const res = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "invalid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_1" })));

    expect(res.statusCode).toBe(400);

    const statusIsNotUpdate = await Order.findById(order._id.toString());

    expect(statusIsNotUpdate.paymentStatus).toBe("pending");
    expect(mockPublishJSON).not.toHaveBeenCalled();
  });

  it("Stripe's session expỉred and update Order's payment_status to 'cancelled'", async () => {
    const order = await Order.create({
      user: new mongoose.Types.ObjectId(),
      totalPrice: 100,
      paymentStatus: "pending",
      idempotencyKey: "test-key-webhook-01",
    });

    mockConstructEvent.mockReturnValueOnce({
      type: "checkout.session.expired",
      data: {
        object: {
          payment_status: "unpaid",
          payment_intent: "pi_test_8888",
          metadata: { orderId: order._id.toString() },
        },
      },
    });

    const res = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_1" })));

    expect(res.statusCode).toBe(200);

    const updatedStatus = await Order.findById(order._id.toString());

    expect(updatedStatus.paymentStatus).toBe("cancelled");
    expect(mockPublishJSON).not.toHaveBeenCalled();
  });

  it("rolls back qstashPublished on QStash failure (500) and publishes on Stripe retry", async () => {
    const order = await Order.create({
      user: new mongoose.Types.ObjectId(),
      totalPrice: 100,
      paymentStatus: "pending",
      idempotencyKey: "test-key-webhook-01",
    });

    const stripeEvent = {
      type: "checkout.session.completed",
      data: {
        object: {
          payment_status: "paid",
          payment_intent: "pi_test_rollback_01",
          metadata: { orderId: order._id.toString() },
        },
      },
    };

    mockConstructEvent
      .mockReturnValueOnce(stripeEvent)
      .mockReturnValueOnce(stripeEvent);

    mockPublishJSON
      .mockRejectedValueOnce(new Error("QStash temporary 503"))
      .mockResolvedValueOnce({ messageId: "msg_retry_ok" });

    // first try. Qstash failed -> rollback $unset QstashPublished -> return 500
    const res1 = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_1" })));

    expect(res1.statusCode).toBe(500);

    const afterFailed = await Order.findById(order._id.toString());
    expect(afterFailed.paymentStatus).toBe("paid");
    expect(afterFailed.qstashPublished).not.toBe(true);

    // second try. Qstash success -> claimed -> publish successful -> return 200
    const res2 = await request(app)
      .post("/webhook/stripe")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "valid_signature")
      .send(Buffer.from(JSON.stringify({ id: "evt_retry_1" })));

    expect(res2.statusCode).toBe(200);

    const afterSuccessed = await Order.findById(order._id);

    expect(afterSuccessed.paymentStatus).toBe("paid");
    expect(afterSuccessed.qstashPublished).toBe(true);
    expect(mockPublishJSON).toHaveBeenCalledTimes(2);
  });
});
