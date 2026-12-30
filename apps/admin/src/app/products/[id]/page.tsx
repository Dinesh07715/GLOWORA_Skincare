'use client';
import { useParams } from 'next/navigation';
import { ProductForm } from '@/components/product-form';
import { Load } from '@/components/ui';
export default function EditProduct() { const { id } = useParams<{ id: string }>(); return <Load path={`/products/${id}`}>{(p, reload) => <ProductForm key={p._id} product={p} reload={reload} />}</Load>; }
