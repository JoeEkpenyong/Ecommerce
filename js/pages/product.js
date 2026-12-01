/* Product detail page: product selection, gallery, wishlist, cart and reviews. */
import { getProductById } from "../api/products.js";

document.addEventListener("DOMContentLoaded", () => {
  const catalog = {
    "tape-tee": {
      id: "tape-tee",
      stock: 24,
      name: "T-shirt with Tape Details",
      price: 120,
      currency: "USD",
      image: "images/image%207.png",
      rating: 4.5,
      colour: "black",
      sizes: ["S", "M", "L", "XL"],
      description:
        "A versatile everyday T-shirt with clean tape detailing and a comfortable fit.",
    },
    "skinny-jeans": {
      id: "skinny-jeans",
      stock: 12,
      name: "Skinny Fit Jeans",
      price: 240,
      oldPrice: 260,
      currency: "USD",
      image: "images/image%208.png",
      rating: 3.5,
      colour: "blue",
      sizes: ["S", "M", "L", "XL"],
      description:
        "A modern pair of skinny-fit jeans designed for easy styling and everyday wear.",
    },
    "checkered-shirt": {
      id: "checkered-shirt",
      stock: 18,
      name: "Checkered Shirt",
      price: 180,
      currency: "USD",
      image: "images/image%209.png",
      rating: 4.5,
      colour: "red",
      sizes: ["S", "M", "L", "XL"],
      description:
        "A classic checkered shirt that adds a confident touch to casual outfits.",
    },
    "striped-tee": {
      id: "striped-tee",
      stock: 30,
      name: "Sleeve Striped T-shirt",
      price: 130,
      oldPrice: 160,
      currency: "USD",
      image: "images/image%2010%202.png",
      rating: 4.5,
      colour: "black",
      sizes: ["S", "M", "L"],
      description: "A striped T-shirt made for comfortable everyday outfits.",
    },
    "vertical-shirt": {
      id: "vertical-shirt",
      stock: 9,
      name: "Vertical Striped Shirt",
      price: 212,
      oldPrice: 232,
      currency: "USD",
      image: "images/image%207%203.png",
      rating: 5,
      colour: "green",
      sizes: ["M", "L", "XL"],
      description:
        "A smart vertical-striped shirt with a relaxed, easy-to-style look.",
    },
    "courage-tee": {
      id: "courage-tee",
      stock: 16,
      name: "Courage Graphic T-shirt",
      price: 145,
      currency: "USD",
      image: "images/image%208%205.png",
      rating: 4,
      colour: "orange",
      sizes: ["S", "M", "L", "XL"],
      description:
        "A graphic T-shirt that brings a bold detail to your everyday wardrobe.",
    },
    "bermuda-shorts": {
      id: "bermuda-shorts",
      stock: 21,
      name: "Loose Fit Bermuda Shorts",
      price: 80,
      currency: "USD",
      image: "images/image%209%205.png",
      rating: 3,
      colour: "blue",
      sizes: ["S", "M", "L", "XL"],
      description:
        "Comfortable loose-fit Bermuda shorts for relaxed everyday wear.",
    },
    "faded-jeans": {
      id: "faded-jeans",
      stock: 7,
      name: "Faded Skinny Jeans",
      price: 210,
      currency: "USD",
      image: "images/image%2010-1.png",
      rating: 4.5,
      colour: "black",
      sizes: ["S", "M", "L"],
      description:
        "Faded skinny jeans with a versatile finish for casual outfits.",
    },
  };

  const defaultProduct = {
    id: "one-life-graphic-tshirt",
    name: "One Life Graphic T-Shirt",
    price: 260000,
    oldPrice: 300000,
    currency: "NGN",
    stock: 6,
    image: "images/image%201.png",
    rating: 4.5,
    colour: "olive",
    sizes: ["S", "M", "L", "XL"],
    description:
      "This graphic T-shirt is perfect for any occasion. Crafted from a soft and breathable fabric, it offers comfort and style.",
  };

  const requestedID = new URLSearchParams(window.location.search).get(
    "product",
  );
  let product = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("shopco-products") || "[]");
      if (Array.isArray(saved)) {
        const match = saved.find((item) => item.id === requestedID && item.status !== "archived");
        if (match) return match;
      }
    } catch {}
    return catalog[requestedID] || defaultProduct;
  })();
  const title = document.querySelector("#product-title");
  const mainImage = document.querySelector("#main-product-image");
  const price = document.querySelector(".current-price");
  const oldPrice = document.querySelector(".original-price");
  const discount = document.querySelector(".product-price .discount");
  const description = document.querySelector(".product-description");
  const rating = document.querySelector(".product-rating-summary");
  const wishlistButton = document.querySelector("#product-wishlist-toggle");
  const quantityInput = document.querySelector("#product-quantity");
  const productForm = document.querySelector(".product-options");
  const thumbnails = [...document.querySelectorAll(".product-thumbnail")];

  const formatMoney = (amount, currency) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);

  title.textContent = product.name;
  document.title = product.name + " | SHOP.CO";
  description.textContent = product.description;
  mainImage.src = product.image;
  mainImage.alt = product.name;
  const stockStatus = document.querySelector(".product-stock-status");
  const stock = Math.max(0, Number(product.stock ?? 0));
  if (stockStatus) {
    stockStatus.textContent = stock > 0 ? stock + " in stock — ready to add to your cart." : "Currently out of stock.";
    stockStatus.style.color = stock > 0 ? "#32804b" : "#b42318";
  }
  if (quantityInput) {
    quantityInput.max = String(Math.max(1, stock));
    quantityInput.disabled = stock <= 0;
  }
  const purchaseButton = document.querySelector(".add-to-cart");
  if (purchaseButton && stock <= 0) {
    purchaseButton.disabled = true;
    purchaseButton.textContent = "Out of stock";
  }
  price.textContent = formatMoney(product.price, product.currency);

  if (product.oldPrice) {
    oldPrice.hidden = false;
    oldPrice.textContent = formatMoney(product.oldPrice, product.currency);
    const percentage = Math.round((1 - product.price / product.oldPrice) * 100);
    discount.hidden = false;
    discount.textContent = "-" + percentage + "%";
  } else {
    oldPrice.hidden = true;
    discount.hidden = true;
  }

  if (rating) {
    const stars = rating.querySelector(".rating-stars");
    const score = rating.querySelector(".rating-score");
    if (stars)
      stars.setAttribute("aria-label", product.rating + " out of 5 stars");
    if (score) score.textContent = product.rating.toFixed(1) + "/5";
  }

  if (requestedID && catalog[requestedID]) {
    thumbnails.forEach((thumbnail, index) => {
      if (index === 0) {
        const image = thumbnail.querySelector("img");
        image.src = product.image;
        image.alt = product.name;
        thumbnail.hidden = false;
        thumbnail.classList.add("is-active");
        thumbnail.setAttribute("aria-pressed", "true");
      } else {
        thumbnail.hidden = true;
      }
    });
  }

  function readWishlist() {
    try {
      const saved = JSON.parse(localStorage.getItem("shopco-wishlist") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function updateWishlistButton() {
    const saved = readWishlist().some((item) => item.id === product.id);
    wishlistButton.setAttribute("aria-pressed", String(saved));
    wishlistButton.textContent = saved ? "♥ Saved" : "♡ Save";
  }

  updateWishlistButton();

  wishlistButton.addEventListener("click", () => {
    const saved = readWishlist();
    const exists = saved.some((item) => item.id === product.id);
    const next = exists
      ? saved.filter((item) => item.id !== product.id)
      : [...saved, { ...product, image: product.image }];

    try {
      localStorage.setItem("shopco-wishlist", JSON.stringify(next));
      updateWishlistButton();
    } catch {
      wishlistButton.textContent = "Unable to save";
    }
  });

  thumbnails.forEach((thumbnail) => {
    thumbnail.addEventListener("click", () => {
      const image = thumbnail.querySelector("img");
      if (!image || !mainImage) return;
      mainImage.src = image.src;
      mainImage.alt =
        image.alt || thumbnail.getAttribute("aria-label") || product.name;
      thumbnails.forEach((item) => {
        item.classList.remove("is-active");
        item.setAttribute("aria-pressed", "false");
      });
      thumbnail.classList.add("is-active");
      thumbnail.setAttribute("aria-pressed", "true");
    });
  });

  document
    .querySelector(".quantity-decrease")
    ?.addEventListener("click", () => {
      quantityInput.value = Math.max(1, Number(quantityInput.value || 1) - 1);
    });
  document
    .querySelector(".quantity-increase")
    ?.addEventListener("click", () => {
      quantityInput.value = Math.min(99, Number(quantityInput.value || 1) + 1);
    });
  quantityInput?.addEventListener("change", () => {
    quantityInput.value = Math.min(
      99,
      Math.max(1, Number(quantityInput.value || 1)),
    );
  });

  const sizeInputs = [
    ...document.querySelectorAll('input[name="product-size"]'),
  ];
  const sizeMap = { small: "S", medium: "M", large: "L", "x-large": "XL" };
  sizeInputs.forEach((input) => {
    const size = sizeMap[input.value];
    const label = input.closest("label");
    const available = product.sizes.includes(size);
    if (label) label.hidden = !available;
    input.checked =
      available &&
      size === (product.sizes.includes("M") ? "M" : product.sizes[0]);
    input.disabled = !available;
  });

  const colourInputs = [
    ...document.querySelectorAll('input[name="product-colour"]'),
  ];
  colourInputs.forEach((input, index) => {
    const label = input.closest("label");
    if (index === 0) {
      input.value = product.colour;
      input.checked = true;
      input.setAttribute("aria-label", product.colour);
      const swatch = label?.querySelector(".colour-swatch");
      if (swatch) {
        const colourValues = {
          olive: "#78805a",
          "dark-green": "#244b38",
          navy: "#263b63",
          black: "#171717",
          blue: "#426b9a",
          red: "#a83c3c",
          green: "#47744f",
          orange: "#d87832",
        };
        swatch.style.backgroundColor = colourValues[product.colour] || "#777";
      }
      if (label) label.hidden = false;
    } else if (label) {
      label.hidden = true;
    }
  });

  const tabs = [...document.querySelectorAll(".product-tab")];
  const panels = [...document.querySelectorAll(".product-tab-panel")];

  function activateTab(tab) {
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", String(active));
      item.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.getAttribute("aria-controls");
    });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => activateTab(tab));
    tab.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const next = tabs[(index + direction + tabs.length) % tabs.length];
        activateTab(next);
        next.focus();
      }
    });
  });

  productForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const colour =
      document.querySelector('input[name="product-colour"]:checked')?.value ||
      product.colour;
    const selectedSize =
      document.querySelector('input[name="product-size"]:checked')?.value ||
      "large";
    const size = sizeMap[selectedSize] || selectedSize;
    const quantity = Math.max(
      1,
      Math.min(Math.max(1, stock), Number(quantityInput.value || 1)),
    );
    const item = {
      id: product.id,
      name: product.name,
      price: product.price,
      currency: product.currency,
      colour,
      size,
      quantity,
      image: product.image,
    };

    let cart = [];
    try {
      const stored = JSON.parse(localStorage.getItem("shopco-cart") || "[]");
      cart = Array.isArray(stored) ? stored : [];
    } catch {
      cart = [];
    }

    if (
      cart.some(
        (entry) => (entry.currency || product.currency) !== product.currency,
      )
    ) {
      document.querySelector(".add-to-cart").textContent =
        "Cart uses another currency";
      return;
    }

    const existing = cart.find(
      (entry) =>
        entry.id === item.id && entry.colour === colour && entry.size === size,
    );
    const alreadyInCart = Number(existing?.quantity || 0);
    if (stock <= 0 || alreadyInCart + quantity > stock) {
      document.querySelector(".add-to-cart").textContent = stock <= 0 ? "Out of stock" : "Only " + Math.max(0, stock - alreadyInCart) + " more available";
      return;
    }
    if (existing) existing.quantity = alreadyInCart + quantity;
    else cart.push(item);

    try {
      localStorage.setItem("shopco-cart", JSON.stringify(cart));
      window.dispatchEvent(new Event("cart:updated"));
      const button = document.querySelector(".add-to-cart");
      const originalText = button.textContent;
      button.textContent = "Added to Cart ✓";
      button.disabled = true;
      window.setTimeout(() => {
        button.textContent = originalText;
        button.disabled = false;
      }, 1200);
    } catch {
      document.querySelector(".add-to-cart").textContent = "Unable to add item";
    }
  });

  document
    .querySelector("#review-sort")
    ?.addEventListener("change", (event) => {
      const reviewGrid = document.querySelector(".review-grid");
      const cards = [...(reviewGrid?.querySelectorAll(".review-card") || [])];
      const getRating = (card) => {
        const stars = card.querySelector(".review-stars")?.textContent || "";
        return (
          (stars.match(/★/g) || []).length + (stars.includes("½") ? 0.5 : 0)
        );
      };
      if (event.target.value === "highest")
        cards.sort((a, b) => getRating(b) - getRating(a));
      if (event.target.value === "lowest")
        cards.sort((a, b) => getRating(a) - getRating(b));
      if (event.target.value === "latest") cards.reverse();
      cards.forEach((card) => reviewGrid.append(card));
    });

  document
    .querySelector(".load-more-reviews")
    ?.addEventListener("click", (event) => {
      event.currentTarget.textContent = "No more reviews to show";
      event.currentTarget.disabled = true;
    });

  const reviewGrid = document.querySelector(".review-grid");
  const storedReviews = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem("shopco-reviews") || "[]");
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  })();
  const approvedReviews = storedReviews.filter(
    (review) => review.productId === product.id && review.status === "Approved",
  );
  if (approvedReviews.length) {
    const average = approvedReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / approvedReviews.length;
    if (rating) {
      const score = rating.querySelector(".rating-score");
      const stars = rating.querySelector(".rating-stars");
      if (score) score.textContent = average.toFixed(1) + "/5";
      if (stars) stars.setAttribute("aria-label", average.toFixed(1) + " out of 5 stars");
    }
  }
  approvedReviews
    .forEach((review) => {
      const card = document.createElement("article");
      card.className = "review-card";
      const heading = document.createElement("div");
      heading.className = "review-card-heading";
      const stars = document.createElement("p");
      stars.className = "review-stars";
      stars.textContent = "★".repeat(Math.max(1, Math.min(5, Number(review.rating || 5))));
      heading.append(stars);
      const title = document.createElement("h3");
      title.textContent = (review.name || "Customer") + (review.verifiedPurchase ? " · Verified purchase" : "");
      const comment = document.createElement("p");
      comment.className = "review-text";
      comment.textContent = review.comment || "";
      const date = document.createElement("p");
      date.className = "review-date";
      date.textContent = review.createdAt ? new Date(review.createdAt).toLocaleDateString() : "Customer review";
      card.append(heading, title, comment, date);
      reviewGrid?.prepend(card);
    });

  document
    .querySelector(".write-review-button")
    ?.addEventListener("click", () => {
      const eligibleOrders = (() => {
        try {
          const saved = JSON.parse(localStorage.getItem("shopco-orders") || "[]");
          return Array.isArray(saved) ? saved.filter((order) =>
            ["Delivered", "Completed"].includes(order.status) &&
            (order.items || []).some((item) => (item.productId || item.id) === product.id)
          ) : [];
        } catch { return []; }
      })();
      if (!eligibleOrders.length) {
        window.alert("Only customers with a delivered or completed order containing this product can submit a verified-purchase review.");
        return;
      }
      const purchase = eligibleOrders.find((order) =>
        !storedReviews.some((review) => review.productId === product.id && review.orderId === order.id)
      );
      if (!purchase) {
        window.alert("A review has already been submitted for each eligible purchase.");
        return;
      }
      const name = window.prompt("What name should appear on your review?");
      if (!name || !name.trim()) return;
      const comment = window.prompt("Write your review:");
      if (!comment || !comment.trim()) return;
      const ratingValue = Number(window.prompt("Give this product a rating from 1 to 5:", "5"));
      if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) {
        window.alert("Please enter a rating from 1 to 5.");
        return;
      }
      const review = {
        id: "REV-" + Date.now(),
        productId: product.id,
        productName: product.name,
        orderId: purchase.id,
        verifiedPurchase: true,
        name: name.trim(),
        comment: comment.trim(),
        rating: ratingValue,
        status: "Pending",
        createdAt: new Date().toISOString(),
      };
      try {
        const saved = JSON.parse(localStorage.getItem("shopco-reviews") || "[]");
        const reviews = Array.isArray(saved) ? saved : [];
        localStorage.setItem("shopco-reviews", JSON.stringify([...reviews, review]));
        window.alert("Your review has been submitted for moderation. It will appear after approval.");
      } catch {
        window.alert("We could not save your review in this browser. Please try again.");
      }
    });

  document
    .querySelector(".review-filter-button")
    ?.addEventListener("click", () => {
      const cards = [...document.querySelectorAll(".review-card")];
      const query = window.prompt(
        "Show reviews with at least how many stars? Enter 1 to 5, or 0 for all.",
      );
      if (query === null) return;
      const minimum = Number(query);
      if (!Number.isInteger(minimum) || minimum < 0 || minimum > 5) {
        window.alert("Please enter a number from 0 to 5.");
        return;
      }
      cards.forEach((card) => {
        const starText = card.querySelector(".review-stars")?.textContent || "";
        const score =
          (starText.match(/★/g) || []).length +
          (starText.includes("½") ? 0.5 : 0);
        card.hidden = minimum > 0 && score < minimum;
      });
    });

  const newsletterForm = document.querySelector(".newsletter-form");
  newsletterForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const emailInput = newsletterForm.querySelector('input[type="email"]');
  const email = emailInput?.value.trim().toLowerCase();
  const message = newsletterForm.querySelector(".newsletter-message");
  try {
    const saved = JSON.parse(localStorage.getItem("shopco-newsletter-subscribers") || "[]");
    const subscribers = Array.isArray(saved) ? saved : [];
    if (subscribers.some((subscriber) => subscriber.email === email)) {
      if (message) message.textContent = "This email is already subscribed in this browser.";
    } else {
      subscribers.push({ email, createdAt: new Date().toISOString() });
      localStorage.setItem("shopco-newsletter-subscribers", JSON.stringify(subscribers));
      if (message) message.textContent = "Thanks for subscribing! Your email has been saved in this browser demo.";
    }
  } catch {
    if (message) message.textContent = "We could not save your subscription in this browser. Please try again.";
  }
  newsletterForm.reset();
  });

  if (requestedID) {
    getProductById(requestedID)
      .then((record) => {
        if (!record) return;
        product = {
          ...product,
          ...record,
          sizes: Array.isArray(record.sizes) ? record.sizes : product.sizes || ["S", "M", "L", "XL"],
          colour: record.colour || product.colour || "black",
          rating: Number(record.rating ?? product.rating ?? 0)
        };
        title.textContent = product.name;
        document.title = product.name + " | SHOP.CO";
        description.textContent = product.description || "";
        mainImage.src = product.image || mainImage.src;
        mainImage.alt = product.name;
        price.textContent = formatMoney(product.price, product.currency || "USD");
        if (product.oldPrice) {
          oldPrice.hidden = false;
          oldPrice.textContent = formatMoney(product.oldPrice, product.currency || "USD");
          discount.hidden = false;
          discount.textContent = "-" + Math.round((1 - Number(product.price) / Number(product.oldPrice)) * 100) + "%";
        } else {
          oldPrice.hidden = true;
          discount.hidden = true;
        }
        const liveStock = Math.max(0, Number(product.stock ?? 0));
        if (stockStatus) {
          stockStatus.textContent = liveStock > 0 ? liveStock + " in stock — ready to add to your cart." : "Currently out of stock.";
          stockStatus.style.color = liveStock > 0 ? "#32804b" : "#b42318";
        }
        if (quantityInput) {
          quantityInput.max = String(Math.max(1, liveStock));
          quantityInput.disabled = liveStock <= 0;
        }
        if (purchaseButton) {
          purchaseButton.disabled = liveStock <= 0;
          purchaseButton.textContent = liveStock <= 0 ? "Out of stock" : "Add to cart";
        }
        if (rating) {
          const stars = rating.querySelector(".rating-stars");
          const score = rating.querySelector(".rating-score");
          if (stars) stars.setAttribute("aria-label", Number(product.rating || 0) + " out of 5 stars");
          if (score) score.textContent = Number(product.rating || 0).toFixed(1) + "/5";
        }
        updateWishlistButton();
      })
      .catch((loadError) => console.warn("The product API could not refresh this product:", loadError));
  }

  document
    .querySelector(".announcement-close")
    ?.addEventListener("click", () => {
      document.querySelector(".announcement-bar")?.remove();
    });
});
