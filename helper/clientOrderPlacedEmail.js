const clientOrderPlacedEmail = (username) => {
  return `<div class="email-container" style="max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.05); border: 1px solid #e1e4e8;">
            
            <!-- Header -->
            <div class="header" style="background-color: #00875a; padding: 30px; text-align: center;">
                <h1 style="color: #ffffff; font-size: 24px; margin: 0; font-weight: 600;">Thank You for Your Purchase!</h1>
            </div>
    
            <!-- Content -->
            <div class="content" style="padding: 40px 30px; line-height: 1.6;">
                <p style="margin: 0 0 10px 0; font-size: 16px; color: #4a4a4a;">Hi ${username}</p>
                <p style="margin: 0 0 25px 0; font-size: 16px; color: #4a4a4a;">We've received your order and are getting it ready. You will receive another email with your tracking information as soon as your package ships.</p>
    
                <!-- Shipping Info Box -->
                <div class="info-box" style="background-color: #f4f5f7; padding: 20px; border-radius: 6px; margin-bottom: 25px;">
                    <h4 style="margin: 0 0 8px 0; font-size: 14px; color: #7a869a; text-transform: uppercase; letter-spacing: 0.5px;">Shipping Address</h4>
                    <p style="margin: 0 0 12px 0; font-size: 15px; color: #333333;">
                        ${username}<br>
                        123 Main Street, Apt 4B<br>
                        New York, NY 10001
                    </p>
                    <div style="border-top: 1px solid #e1e4e8; padding-top: 10px; font-size: 13px; color: #7a869a; line-height: 1.4;">
                        ℹ️ <em>Because this website is a personal project and no actual transactions take place, we will not collect your address.</em>
                    </div>
                </div>
    
                <p style="margin: 0 0 20px 0; font-size: 16px; color: #4a4a4a;">If you have any questions about your order, simply reply to this email. We're always here to help.</p>
                
                <p style="margin: 0; font-size: 16px; color: #4a4a4a;">Warm regards,<br>
                <strong style="font-weight: bold;">Hoang An</strong></p>
            </div>
    
            <!-- Footer -->
            <div class="footer" style="background-color: #f4f5f7; padding: 20px; text-align: center; font-size: 12px; color: #7a869a; border-top: 1px solid #e1e4e8;">
                <p style="margin: 0 0 10px 0;">You received this email because you made a purchase from our store.</p>
                <p style="margin: 0;">&copy; 2026 HoangAnWebsite Inc. All rights reserved.</p>
            </div>
        </div>`;
};

module.exports = clientOrderPlacedEmail;
