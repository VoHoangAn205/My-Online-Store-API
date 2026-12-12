const renderHtmlForShop = require("./renderHtmlForShop");

const vendorNewOrderEmail = (data) => {
  return `<div class="email-container" style="max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05); border: 1px solid #e1e4e8;">
            
            <!-- Header -->
            <div class="header" style="background-color: #0052cc; padding: 25px 30px; display: table; width: 100%; box-sizing: border-box;">
                <div style="display: table-cell; vertical-align: middle;">
                    <h1 style="color: #ffffff; font-size: 22px; margin: 0; font-weight: 600;">🎉 New Order Received</h1>
                </div>
            </div>
    
            <!-- Content -->
            <div class="content" style="padding: 30px; line-height: 1.6;">
                <p style="margin: 0 0 20px 0; font-size: 16px; color: #333333;">You have a new order waiting to be fulfilled. Here is a breakdown of the transaction details:</p>
    
                <!-- Grid Layout for Customer and Order Metadata -->
                <table style="width: 100%; margin-bottom: 25px; font-size: 14px; border-collapse: collapse;">
                    <tr>
                        <td style="width: 50%; padding: 10px 10px 10px 0; vertical-align: top;">
                            <strong style="color: #7a869a; text-transform: uppercase; font-size: 12px; display: block; margin-bottom: 5px;">Customer Details</strong>
                            <span style="color: #333333; font-weight: 500;">${data.shopId.name}</span>
                            555-0199
                        </td>
                        <td style="width: 50%; padding: 10px 0 10px 10px; vertical-align: top; border-left: 1px solid #e1e4e8;">
                            <strong style="color: #7a869a; text-transform: uppercase; font-size: 12px; display: block; margin-bottom: 5px;">Shipping Method</strong>
                            <span style="color: #333333; font-weight: 500;">Standard Free Shipping</span><br>
                            <strong style="color: #7a869a; text-transform: uppercase; font-size: 12px; display: block; margin: 10px 0 5px 0;">Payment Method</strong>
                            <span style="color: #333333; font-weight: 500;">Stripe (Visa **** 4242)</span>
                        </td>
                    </tr>
                </table>
    
                <!-- Order Items -->
                <h3 style="margin: 20px 0 10px 0; font-size: 16px; color: #253858;">Items to Ship</h3>
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px; font-size: 14px;">
                    <thead>
                        <tr style="background-color: #f4f5f7; border-bottom: 1px solid #e1e4e8; text-align: left;">
                            <th style="padding: 10px; color: #253858; font-weight: 600;">Product</th>
                            <th style="padding: 10px; color: #253858; font-weight: 600; text-align: center; width: 60px;">Qty</th>
                            <th style="padding: 10px; color: #253858; font-weight: 600; text-align: right; width: 80px;">Price</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${renderHtmlForShop(data.orderItems)}
                    </tbody>
                </table>
    
                <!-- Call to Action Button -->
                <div style="text-align: center; margin-bottom: 10px;">
                    <a href="#" style="background-color: #0052cc; color: #ffffff; padding: 12px 30px; text-decoration: none; font-size: 15px; font-weight: 600; border-radius: 4px; display: inline-block;">Fulfill Order in Dashboard</a>
                </div>
            </div>
    
            <!-- Footer -->
            <div class="footer" style="background-color: #f4f5f7; padding: 20px; text-align: center; font-size: 12px; color: #7a869a; border-top: 1px solid #e1e4e8;">
                <p style="margin: 0;">This notification was automatically triggered by YourStore Platform.</p>
            </div>
        </div>`;
};

module.exports = vendorNewOrderEmail;
