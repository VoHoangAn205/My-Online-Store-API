const { default: mongoose } = require("mongoose");

const mockBuyerId = new mongoose.Types.ObjectId();

//mock auth
jest.mock("../middleware/verifyJWT", async (req, res, next) => {
  req.userId = mockBuyerId.toString();
  next();
});

const mockCreateSession = jest.fn().mockResolvedValue({});
