import Image from "next/image";
import { notFound } from "next/navigation";
import { getFriendCollection } from "@/lib/friends";
import { getProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

type Params = { params: Promise<{ friendId: string }> };

export default async function FriendCollectionPage({ params }: Params) {
  const { friendId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }

  const profile = await getProfile(user.id);
  if (!profile) {
    return null;
  }

  const data = await getFriendCollection(profile.id, friendId);
  if (!data) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">
        Coleção de {data.friend.displayName ?? "amigo"}
      </h1>
      <p className="text-sm text-zinc-400">
        Valor trend: €{data.totalEurTrend.toFixed(2)} (só leitura)
      </p>
      <ul className="space-y-2">
        {data.entries.map((row) => (
          <li
            key={`${row.printingId}-${row.finish}`}
            className="flex items-center gap-3 rounded-xl border border-zinc-800 p-3"
          >
            {row.imgUrl ? (
              <Image
                src={row.imgUrl}
                alt=""
                width={40}
                height={56}
                className="h-14 w-10 rounded object-cover"
                unoptimized
              />
            ) : null}
            <div>
              <p className="font-medium">{row.name}</p>
              <p className="text-xs text-zinc-400">
                {row.setCode} · {row.finish} × {row.quantity}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}