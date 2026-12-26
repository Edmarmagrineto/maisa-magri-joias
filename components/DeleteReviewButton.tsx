'use client';

import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function DeleteReviewButton({ reviewId }: { reviewId: string }) {
  const supabase = createClient();
  const router = useRouter();

  async function handleDelete() {
    if (!confirm('Apagar esta avaliação? Não dá para desfazer.')) return;
    await supabase.from('reviews').delete().eq('id', reviewId);
    router.refresh();
  }

  return (
    <button onClick={handleDelete} className="text-[11px] text-red-700 underline mt-1">
      Apagar avaliação
    </button>
  );
}
