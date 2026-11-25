class CartError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const calculateOrderPrice = ({
  cartItems,
  foundProducts,
  user,
  parentOrder,
}) => {
  let groupProduct = {};
  let vendorEmailData = {};
  let totalPrice = 0;

  const productsById = new Map(foundProducts.map((p) => [p._id.toString(), p]));

  for (const item of cartItems) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new CartError(`invalid quantity for product '${item.productId}'`);
    }

    const product = productsById.get(item.productId);
    if (!product) {
      throw new CartError(`product '${item.productId}' not found`);
    }

    const shopId = product.user._id.toString();
    const shopName = product.user.username;
    const shopEmail = product.user.email;
    const totalItem = product.price * item.quantity;

    groupProduct[shopId] ??= {
      shopId,
      user,
      parentOrder,
      subTotalPrice: 0,
      orderItems: [],
    };

    vendorEmailData[shopId] ??= {
      shopEmail,
      shopName,
      orderItems: [],
      subTotalPrice: 0,
    };

    groupProduct[shopId].subTotalPrice += totalItem;
    groupProduct[shopId].orderItems.push({
      product: product._id,
      name: product.name,
      price: product.price,
      quantity: item.quantity,
    });

    vendorEmailData[shopId].subTotalPrice += totalItem;
    vendorEmailData[shopId].orderItems.push({
      name: product.name,
      price: product.price,
      quantity: item.quantity,
    });

    totalPrice += totalItem;
  }
  const finalOrderItem = Object.values(groupProduct);
  const vendorData = Object.values(vendorEmailData);
  return { finalOrderItem, vendorData };
};

export default calculateOrderPrice;
