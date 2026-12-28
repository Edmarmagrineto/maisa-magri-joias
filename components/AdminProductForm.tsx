'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import type { Product } from '@/lib/types';
import { ADJUSTABLE, RING_CATEGORY, RING_SIZES } from '@/lib/sizes';

const CATEGORIES = ['Brincos', 'Colares', 'Pulseiras', 'Anéis'];

export default function AdminProductForm({ product }: { product?: Product }) {
  const supabase = createClient();
  const router = useRouter();
  const isEditing = Boolean(product);

  const [name, setName] = useState(product?.name ?? '');
  const [category, setCategory] = useState(product?.category ?? CATEGORIES[0]);
  const [price, setPrice] = useState(product?.price?.toString() ?? '');
  const [stock, setStock] = useState(product?.stock?.toString() ?? '10');
  const [sizes, setSizes] = useState<string[]>(product?.sizes ?? []);
  const [description, setDescription] = useState(product?.description ?? '');
  const [isActive, setIsActive] = useState(product?.is_active ?? true);
  const [imageUrl] = useState(product?.image_url ?? '');
  const [existingGallery, setExistingGallery] = useState<string[]>(product?.images ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>(
    [product?.image_url, ...(product?.images ?? [])].filter((url): url is string => Boolean(url))
  );
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(product?.video_url ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;
    setFiles(selected);
    setPreviews(selected.map((f) => URL.createObjectURL(f)));
    setExistingGallery([]);
  }

  function handleVideoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (category === RING_CATEGORY && sizes.length === 0) {
      setError(`Marque os aros que você tem desse anel (ou "${ADJUSTABLE}").`);
      return;
    }
    setSaving(true);
    setError('');

    let finalImageUrl = imageUrl;
    let finalGallery = existingGallery;

    if (files.length > 0) {
      const uploadedUrls: string[] = [];

      for (const file of files) {
        const path = `${Date.now()}-${Math.random().toString(36).slice(2)}-${file.name.replace(/\s+/g, '-')}`;
        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(path, file, { upsert: true });

        if (uploadError) {
          setError('Não foi possível enviar as fotos. Tente novamente.');
          setSaving(false);
          return;
        }

        const { data: publicUrl } = supabase.storage.from('product-images').getPublicUrl(path);
        uploadedUrls.push(publicUrl.publicUrl);
      }

      finalImageUrl = uploadedUrls[0];
      finalGallery = uploadedUrls.slice(1);
    }

    let finalVideoUrl = product?.video_url ?? null;

    if (videoFile) {
      const path = `videos/${Date.now()}-${Math.random().toString(36).slice(2)}-${videoFile.name.replace(/\s+/g, '-')}`;
      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(path, videoFile, { upsert: true });

      if (uploadError) {
        setError('Não foi possível enviar o vídeo. Tente novamente.');
        setSaving(false);
        return;
      }

      const { data: publicUrl } = supabase.storage.from('product-images').getPublicUrl(path);
      finalVideoUrl = publicUrl.publicUrl;
    }

    const payload = {
      name,
      category,
      price: Number(price),
      stock: Number(stock),
      sizes: category === RING_CATEGORY ? RING_SIZES.filter((s) => sizes.includes(s)) : [],
      description: description || null,
      image_url: finalImageUrl || null,
      images: finalGallery,
      video_url: finalVideoUrl,
      is_active: isActive,
    };

    const { error: saveError } = isEditing
      ? await supabase.from('products').update(payload).eq('id', product!.id)
      : await supabase.from('products').insert(payload);

    setSaving(false);

    if (saveError) {
      setError('Não foi possível salvar a peça. Verifique os campos e tente novamente.');
      return;
    }

    router.push('/admin');
    router.refresh();
  }

  async function handleDelete() {
    if (!product) return;
    if (!confirm(`Remover "${product.name}" do catálogo?`)) return;
    setSaving(true);
    await supabase.from('products').delete().eq('id', product.id);
    router.push('/admin');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-8 sm:grid-cols-[220px_1fr]">
      <div>
        <div className="relative aspect-[4/5] bg-sand mb-3">
          {previews[0] && <Image src={previews[0]} alt="Pré-visualização" fill className="object-cover" />}
        </div>
        {previews.length > 1 && (
          <div className="grid grid-cols-4 gap-2 mb-3">
            {previews.slice(1).map((src, i) => (
              <div key={src + i} className="relative aspect-square bg-sand">
                <Image src={src} alt={`Foto ${i + 2}`} fill className="object-cover" />
              </div>
            ))}
          </div>
        )}
        <input type="file" accept="image/*" multiple onChange={handleFileChange} className="text-xs" />
        <p className="text-[11px] text-ink/40 mt-2">
          Selecione uma ou várias fotos da mesma peça. A primeira vira a foto de capa; as demais
          formam a galeria que a cliente rola de lado na página do produto.
        </p>

        <div className="mt-5 pt-5 border-t border-ink/10">
          {videoPreview && (
            <video src={videoPreview} className="w-full aspect-[4/5] object-cover bg-sand mb-3" muted loop autoPlay playsInline />
          )}
          <input type="file" accept="video/*" onChange={handleVideoChange} className="text-xs" />
          <p className="text-[11px] text-ink/40 mt-2">
            Opcional: um vídeo curto da peça. Aparece como uma bolinha ao lado das fotos, que a
            cliente pode clicar para ver em tela cheia.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs uppercase tracking-widest2 text-ink/50">Nome da peça</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs uppercase tracking-widest2 text-ink/50">Categoria</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs uppercase tracking-widest2 text-ink/50">Estoque</label>
            <input
              type="number"
              min={0}
              required
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
            />
          </div>
        </div>

        {category === RING_CATEGORY && (
          <div>
            <p className="text-xs uppercase tracking-widest2 text-ink/50">Aros disponíveis</p>
            <div className="flex flex-wrap gap-2 mt-2">
              {RING_SIZES.map((s) => (
                <label
                  key={s}
                  className={`flex items-center gap-1 border px-2 py-1 text-sm cursor-pointer ${
                    sizes.includes(s) ? 'border-ink' : 'border-ink/20'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={sizes.includes(s)}
                    onChange={(e) =>
                      setSizes((prev) => (e.target.checked ? [...prev, s] : prev.filter((x) => x !== s)))
                    }
                  />
                  {s}
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="text-xs uppercase tracking-widest2 text-ink/50">Preço (R$)</label>
          <input
            type="number"
            min={0}
            step="0.01"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
          />
        </div>

        <div>
          <label className="text-xs uppercase tracking-widest2 text-ink/50">Descrição</label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full border border-ink/20 px-3 py-2 mt-1 text-sm bg-transparent outline-none focus:border-ink"
          />
        </div>

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Mostrar no site (desmarque para esconder sem apagar)
        </label>

        {error && <p className="text-xs text-red-700">{error}</p>}

        <div className="flex items-center gap-4 pt-2">
          <button
            disabled={saving}
            className="bg-ink text-cream px-6 py-3 text-xs uppercase tracking-widest2 hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Adicionar peça'}
          </button>
          {isEditing && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="text-xs uppercase tracking-widest2 text-red-700 hover:underline"
            >
              Remover peça
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
