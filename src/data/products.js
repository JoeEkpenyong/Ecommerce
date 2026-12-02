export const products = [
  { id: "1", name: "Gradient Graphic T-shirt", category: "T-shirts", style: "Casual", price: 145, oldPrice: 180, rating: 4.5, reviews: 120, image: "/images/image%207.png", colors: ["#111111", "#ffffff", "#e7c9a9"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A comfortable everyday T-shirt with a modern graphic finish." },
  { id: "2", name: "Polo with Tipping Details", category: "Shirts", style: "Formal", price: 180, rating: 4.0, reviews: 85, image: "/images/image%2011.png", colors: ["#1c315e", "#ffffff", "#222222"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A smart, versatile top designed for a clean everyday look." },
  { id: "3", name: "Black Striped T-shirt", category: "T-shirts", style: "Casual", price: 120, oldPrice: 150, rating: 5, reviews: 210, image: "/images/image%2010.png", colors: ["#111111", "#d8d8d8"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "Soft cotton fabric with a bold striped design." },
  { id: "4", name: "Skinny Fit Jeans", category: "Jeans", style: "Casual", price: 240, oldPrice: 260, rating: 3.5, reviews: 95, image: "/images/image%208.png", colors: ["#243b63", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A slim, comfortable fit made for everyday styling." },
  { id: "5", name: "Checkered Shirt", category: "Shirts", style: "Formal", price: 180, rating: 4.5, reviews: 140, image: "/images/image%209.png", colors: ["#9b2929", "#263b30"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A classic check shirt that works from weekdays to weekends." },
  { id: "6", name: "Sleeve Striped T-shirt", category: "T-shirts", style: "Casual", price: 130, oldPrice: 160, rating: 4.5, reviews: 75, image: "/images/image%2010.png", colors: ["#ffffff", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A relaxed striped tee with a soft feel." },
  { id: "7", name: "Vertical Striped Shirt", category: "Shirts", style: "Formal", price: 212, oldPrice: 232, rating: 5, reviews: 180, image: "/images/image%207-1.png", colors: ["#ffffff", "#9fb4c8"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A crisp vertical stripe shirt for a polished outfit." },
  { id: "8", name: "Courage Graphic T-shirt", category: "T-shirts", style: "Casual", price: 145, rating: 4, reviews: 65, image: "/images/image%208-1.png", colors: ["#111111", "#e5e5e5"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A bold graphic tee for casual days." },
  { id: "9", name: "Loose Fit Bermuda Shorts", category: "Shorts", style: "Casual", price: 80, rating: 3, reviews: 42, image: "/images/image%209-1.png", colors: ["#111111", "#b6a58f"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "Easy-wearing shorts with a relaxed silhouette." },
  { id: "10", name: "Faded Skinny Jeans", category: "Jeans", style: "Casual", price: 210, rating: 4.5, reviews: 110, image: "/images/image%2010-1.png", colors: ["#52657c", "#111111"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A faded denim finish with a modern slim fit." },
  { id: "11", name: "Classic Fit Blazer", category: "Jackets", style: "Formal", price: 290, rating: 4.5, reviews: 55, image: "/images/image%2013.png", colors: ["#111111", "#263b50"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "A tailored blazer for smart occasions." },
  { id: "12", name: "Training Performance Tee", category: "T-shirts", style: "Gym", price: 95, rating: 4, reviews: 38, image: "/images/image%2014.png", colors: ["#111111", "#555555"], sizes: ["Small", "Medium", "Large", "X-Large"], description: "Lightweight comfort for workouts and active days." }
];

export const getProduct = (id) => products.find((product) => product.id === id) || products[0];

export const readCart = () => {
  try {
    return JSON.parse(localStorage.getItem("shopco-cart") || "[]");
  } catch {
    return [];
  }
};

export const saveCart = (cart) => localStorage.setItem("shopco-cart", JSON.stringify(cart));

export const addToCart = (product, size = "Large", color = "#111111", quantity = 1) => {
  const cart = readCart();
  const key = product.id + "-" + size + "-" + color;
  const found = cart.find((item) => item.key === key);
  if (found) {
    found.quantity += quantity;
  } else {
    cart.push({ key, id: product.id, size, color, quantity });
  }
  saveCart(cart);
};
