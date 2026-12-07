import { supabase } from '../config/supabase.js';

const BUCKETS = {
  products: 'product-images',
  categories: 'category-images',
  homepage: 'homepage-media',
  disputes: 'customer-evidence',
  returns: 'return-attachments',
  media: 'application-media',
};

function client() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function safeName(file) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const base = file.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'upload';
  return base + '-' + crypto.randomUUID() + '.' + extension;
}

export async function uploadStoreImage(file, type = 'products') {
  if (!['products', 'categories', 'homepage'].includes(type)) throw new Error('Invalid storefront image type.');
  if (!file || !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP or AVIF image.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Store images must be 10 MB or smaller.');
  const bucket = BUCKETS[type];
  const path = safeName(file);
  const { data, error } = await client().storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  const { data: publicData } = client().storage.from(bucket).getPublicUrl(data.path);
  return { path: data.path, url: publicData.publicUrl };
}

export async function uploadCustomerAttachment(file, type, recordId) {
  if (!['disputes', 'returns', 'media'].includes(type)) throw new Error('Invalid attachment type.');
  if (!file || !/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) throw new Error('Choose a JPG, PNG, WebP image or PDF.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Attachments must be 15 MB or smaller.');
  const { data: { user }, error: userError } = await client().auth.getUser();
  if (userError || !user) throw new Error('Sign in before uploading an attachment.');
  const bucket = BUCKETS[type];
  const path = user.id + '/' + (recordId ? String(recordId).replace(/[^a-zA-Z0-9-]/g, '') + '/' : '') + safeName(file);
  const { data, error } = await client().storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  return { bucket, path: data.path };
}

export async function createAttachmentSignedUrl(bucket, path, expiresIn = 300) {
  if (!Object.values(BUCKETS).includes(bucket)) throw new Error('Invalid storage bucket.');
  const { data, error } = await client().storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function deleteCustomerAttachment(bucket, path) {
  if (!['customer-evidence', 'return-attachments', 'application-media'].includes(bucket)) throw new Error('Invalid private bucket.');
  const { error } = await client().storage.from(bucket).remove([path]);
  if (error) throw error;
}
