const clientOrderPlacedEmail = require("./clientOrderPlacedEmail");
const renderHtmlEmailItem = require("./renderHtmlEmailItem");
const renderHtmlForShop = require("./renderHtmlForShop");
const { Resend } = require("resend");
const vendorNewOrderEmail = require("./vendorNewOrderEmail");

const resend = new Resend(process.env.RESEND_API_KEY);

const sendEmail = async ({ to, subject, text, html }) => {
  const mailOptions = {
    from: process.env.SENDER_EMAIL || "Hoang An Store <onboarding@resend.dev>",
    to: to,
    subject: subject,
    text: text,
    html: html,
  };
  try {
    const { data, error } = await resend.emails.send(mailOptions);

    if (error) {
      console.error("Resend error:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (err) {
    console.error("Failed to send email", err);
    return { success: false, error: err };
  }
};

const sendBackgroundOrderEmail = async ({
  orderId,
  username,
  clientEmail,
  vendorData,
}) => {
  const emailPromises = [
    sendEmail(
      {
        to: clientEmail,
        subject: "Order Placed!",
        html: clientOrderPlacedEmail(username),
      },
      {
        headers: {
          "Idempotency-Key": `client-order-${orderId}`,
        },
      },
    ),
    ...vendorData.forEach((data) =>
      sendEmail(
        {
          to: data.shopId.email,
          subject: "Your store has received a new order",
          html: vendorNewOrderEmail(data),
        },
        {
          headers: {
            "Idempotency-Key": `vendor-order-${data._id}`,
          },
        },
      ),
    ),
  ];

  const results = await Promise.allSettled(emailPromises);
  const allSent = true;

  results.forEach((result, index) => {
    const reciptientType = index === 0 ? "Buyer" : "shop vendor";
    const ok = result.status === "fulfilled" && result.value.success;

    if (ok) {
      console.log(`[EMAIL SUCCESS] sent to ${reciptientType}`);
    } else {
      console.error(
        `[EMAIL FAILURE] Failed sending to ${reciptientType}. Reason:`,
        result.reason ?? result.value?.error,
      );
    }
  });
  return allSent;
};

module.exports = { sendEmail, sendBackgroundOrderEmail };
