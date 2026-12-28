process.env.STRIPE_SECRET_KEY = "sk_test_fake_key_for_testing";
process.env.RESEND_API_KEY = "rk_test_fake_key_for_testing";
process.env.QSTASH_TOKEN = "qk_test_fake_key_for_testing";
// process.env.REDIS_URL = "rediss://";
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

const mockBuyerId = new mongoose.Types.ObjectId();
jest.mock("../middleware/verifyJWT", () => (req, res, next) => {
  req.userId = mockBuyerId;
  next();
});

// create stripe mock
const mockCreateSession = jest.fn().mockResolvedValue({
  id: "cs_test_123",
  url: "https://stripe.com",
});

const mockCreateTransfer = jest.fn().mockResolvedValue({
  id: "tr_test_999999",
});

const mockGalleryId = new mongoose.Types.ObjectId();
const mockCategoryId = new mongoose.Types.ObjectId();

jest.mock("stripe", () => {
  const StripeMock = jest.fn(function () {
    return {
      checkout: {
        sessions: {
          create: mockCreateSession,
        },
      },
    };
  });
  StripeMock.default = StripeMock;
  StripeMock.Stripe = StripeMock;
  return StripeMock;
});

const app = require("../app");
const User = require("../models/User");
const Product = require("../models/Product");
const { Order } = require("../models/Order");

describe("Stage 1: Test API POST /order", () => {
  let product;

  beforeAll(async () => await connectTestDb());
  afterAll(async () => await closeTestDb());

  beforeEach(async () => {
    await clearTestDb();
    jest.clearAllMocks();

    //create fake data in mongo memory
    await User.create({
      _id: mockBuyerId,
      username: "buyer_01",
      email: "buyer01@gmail.com",
      password: "hashed_Password_123",
    });
    const vendor = await User.create({
      username: "vendor_01",
      email: "vendor01@gmail.com",
      password: "hashed_Password_123",
    });
    product = await Product.create({
      name: "Summer Shirt",
      price: 50.0,
      user: vendor._id,
      description: "test",
      stock: 34,
      gallery: mockGalleryId,
      category: [mockCategoryId],
      status: "Available",
    });
  });

  it("create order successfully, and convert dollars to cents", async () => {
    const cartItems = [{ productId: product._id.toString(), quantity: 2 }];
    const res = await request(app)
      .post("/order")
      .set("Idempotency-Key", "key-001")
      .send({ cartItems });

    console.log("500 error infomation:", res.body);

    expect(res.statusCode).toBe(200);
    expect(res.body.checkoutUrl).toBe("https://stripe.com");

    expect(await Order.countDocuments()).toBe(1);
    expect(
      mockCreateSession.mock.calls[0][0].line_items[0].price_data.unit_amount,
    ).toBe(5000);
  });
});
