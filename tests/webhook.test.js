process.env.STRIPE_SECRET_KEY = "sk_test_fake_key_for_testing";
process.env.RESEND_API_KEY = "rk_test_fake_key_for_testing";
process.env.QSTASH_TOKEN = "qk_test_fake_key_for_testing";
process.env.CLIENT_URL = "http://localhost:3000";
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
});
