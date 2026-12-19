describe("Kiểm tra môi trường Jest", () => {
  it("Phép tính chia hoa hồng 10% hoạt động chính xác", () => {
    const priceUSD = 19.99;
    const totalCents = Math.round(priceUSD * 100); // 1999 cents
    const vendorAmountCents = Math.round(totalCents * 0.9); // 1799 cents

    expect(totalCents).toBe(1999);
    expect(vendorAmountCents).toBe(1799);
  });
});
