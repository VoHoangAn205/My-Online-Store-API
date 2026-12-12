const { sendEmail } = require("../helper/sendEmail");
const User = require("../models/User");
const vendorRequestEmail = require("../helper/vendorRequestEmail");
const stripe = require("../config/stripeConfig");

const getUserInfo = async (req, res) => {
  try {
    const user = req.userId;

    const result = await User.findById(user)
      .select("username email roles isPendingVendor")
      .exec();

    if (!result) {
      return res
        .status(404)
        .json({ message: "user information are not exist" });
    }

    res.status(200).json(result);
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .json({ message: "Cannot get user information: ", error: err.message });
  }
};

const upgradeToVendor = async (req, res) => {
  try {
    const user = req.userId;

    const foundUser = await User.findById(user).select(
      "username email roles isPendingVendor",
    );

    if (!foundUser) {
      return res
        .status(404)
        .json({ message: "user information are not exist" });
    }

    if (foundUser.roles?.includes(1984)) {
      return res.status(400).json({ message: "You are already a vendor." });
    }

    if (foundUser.isPendingVendor) {
      return res
        .status(400)
        .json({ message: "You already have a pending upgrade request." });
    }

    foundUser.isPendingVendor = true;
    await foundUser.save();

    const emailForm = vendorRequestEmail(foundUser);

    await sendEmail({
      replyTo: foundUser.email,
      to: process.env.ADMIN_EMAIL,
      subject: `New Vendor Upgrade Request: ${foundUser.username}`,
      html: emailForm,
    });

    res.status(200).json({ message: "Email send successfully" });
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .json({ message: "Cannot get user information: ", error: err.message });
  }
};

const connectStripeAccount = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    let accountId = user?.stripeAccountId;

    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: user.email,
        capabilities: { transfers: { requested: true } },
      });
      ((accountId = account.id), (user.stripeAccountId = accountId));
      await user.save();
    }

    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${process.env.CLIENT_URL}/account/stripe/refresh`,
      return_url: `${process.env.CLIENT_URL}/account/stripe/return`,
      type: "account_onboarding",
    });

    return res.status(200).json({ url: accountLink.url });
  } catch (err) {
    next(err);
  }
};

module.exports = { getUserInfo, upgradeToVendor, connectStripeAccount };
