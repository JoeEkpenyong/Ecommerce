import { products } from '../data/products.js';
import { readStorage, writeStorage } from '../utils/storage.js';

const read = (key, fallback = []) => readStorage(key, fallback);
const write = (key, value) => writeStorage(key, value);

export const getWishlist = (id) => read('shopco-wishlist-' + (id || 'guest'));
export const toggleWishlist = (id, owner) => {
  const current = getWishlist(owner);
  const next = current.includes(String(id))
    ? current.filter((item) => item !== String(id))
    : [...current, String(id)];
  write('shopco-wishlist-' + (owner || 'guest'), next);
  return next;
};
export const getAllOrders = () => read('shopco-orders');
export const getOrders = (id) => getAllOrders().filter((order) => order.userId === id);
export const createOrder = (order) => {
  const created = { ...order, id: 'SC-' + Date.now().toString().slice(-8), status: 'Pending', createdAt: new Date().toISOString() };
  write('shopco-orders', [created, ...getAllOrders()]);
  return created;
};
export const updateOrderStatus = (id, status) => {
  const next = getAllOrders().map((order) => order.id === id ? { ...order, status } : order);
  write('shopco-orders', next);
  return next;
};
export const getProfile = (id) => read('shopco-profile-' + id, {});
export const saveProfile = (id, value) => write('shopco-profile-' + id, value);
export const getAdminProducts = () => read('shopco-admin-products', products);
export const saveAdminProducts = (value) => write('shopco-admin-products', value);
export const money = (value) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(value || 0));
