import { useEffect, useState } from 'react';
import { adminUpsertCategory, adminUpsertProduct, fetchCategories } from '../../services/databaseService.js';
import { uploadStoreImage } from '../../services/storageService.js';
import '../../styles/admin.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const slugify = (value) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function MediaManager() {
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState({ name: '', description: '' });
  const [product, setProduct] = useState({ name: '', price: '', category_id: '', description: '' });
  const [categoryFile, setCategoryFile] = useState(null);
  const [productFile, setProductFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const refresh = async () => setCategories(await fetchCategories());
  useEffect(() => { refresh().catch((error) => setNotice(error.message)).finally(() => setLoading(false)); }, []);

  const saveCategory = async (event) => {
    event.preventDefault();
    setBusy(true); setNotice('');
    try {
      let imageUrl = null;
      if (categoryFile) imageUrl = (await uploadStoreImage(categoryFile, 'categories')).url;
      await adminUpsertCategory({
        name: category.name.trim(),
        slug: slugify(category.name),
        description: category.description.trim(),
        ...(imageUrl ? { image_url: imageUrl } : {}),
        active: true,
      });
      setCategory({ name: '', description: '' }); setCategoryFile(null);
      await refresh(); setNotice('Category and its image were saved to Supabase.');
    } catch (error) { setNotice(error.message || 'Could not save category.'); }
    finally { setBusy(false); }
  };

  const saveProduct = async (event) => {
    event.preventDefault();
    setBusy(true); setNotice('');
    try {
      if (!product.category_id) throw new Error('Choose a category for this product.');
      let imageUrl = null;
      if (productFile) imageUrl = (await uploadStoreImage(productFile, 'products')).url;
      if (!imageUrl) throw new Error('Choose a product image before saving.');
      await adminUpsertProduct({
        name: product.name.trim(),
        slug: slugify(product.name),
        description: product.description.trim(),
        category_id: product.category_id,
        price: Number(product.price),
        currency: 'NGN',
        image_url: imageUrl,
        active: true,
      });
      setProduct({ name: '', price: '', category_id: '', description: '' }); setProductFile(null);
      setNotice('Product and its image were saved to Supabase.');
    } catch (error) { setNotice(error.message || 'Could not save product.'); }
    finally { setBusy(false); }
  };

  if (loading) return <main className="admin-page"><SkeletonLoader variant="admin" label="Loading media library" count={4} /></main>;

  return <main className="admin-page"><header><span>SHOP.CO MEDIA LIBRARY</span><h1>Product and category images</h1><p>Images are uploaded to their dedicated Supabase Storage buckets.</p></header>
    {notice && <p role="status">{notice}</p>}
    <div className="admin-layout"><section>
      <form className="admin-form" onSubmit={saveProduct}>
        <h2>Add a product with an image</h2>
        <label>Product name<input value={product.name} onChange={e=>setProduct(v=>({...v,name:e.target.value}))} required /></label>
        <label>Price (NGN)<input type="number" min="0" step="0.01" value={product.price} onChange={e=>setProduct(v=>({...v,price:e.target.value}))} required /></label>
        <label>Category<select value={product.category_id} onChange={e=>setProduct(v=>({...v,category_id:e.target.value}))} required><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Description<textarea value={product.description} onChange={e=>setProduct(v=>({...v,description:e.target.value}))} /></label>
        <label>Product image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setProductFile(e.target.files?.[0]||null)} required /></label>
        <button className="admin-primary" disabled={busy || !categories.length}>{busy?'Saving...':'Upload image and save product'}</button>
      </form>
      <form className="admin-form" onSubmit={saveCategory}>
        <h2>Add a category with an image</h2>
        <label>Category name<input value={category.name} onChange={e=>setCategory(v=>({...v,name:e.target.value}))} required /></label>
        <label>Description<textarea value={category.description} onChange={e=>setCategory(v=>({...v,description:e.target.value}))} /></label>
        <label>Category image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setCategoryFile(e.target.files?.[0]||null)} required /></label>
        <button className="admin-primary" disabled={busy}>{busy?'Saving...':'Upload image and save category'}</button>
      </form>
    </section></div>
  </main>;
}
