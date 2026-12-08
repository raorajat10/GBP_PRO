import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getOwnerContext } from "@/lib/owner/context";
import { earliestScheduleIstLocal } from "@/lib/posts/rules";
import { templateDefaults } from "@/lib/posts/service";
import { templatesFor } from "@/lib/posts/templates";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ListSkeleton } from "@/components/skeleton";
import { NoBusiness, NoProfile, PageHeader } from "@/components/owner/ui";
import { createOwnPostAction } from "../actions";
import { OwnPostForm } from "./own-post-form";

export const metadata: Metadata = { title: "New post" };

export default function NewOwnPostPage() {
  return (
    <>
      <Link href="/home/grow/posts" className="text-ink-muted hover:text-primary w-fit text-sm">
        ← Posts
      </Link>
      <PageHeader
        title="New post"
        description="Write an update for your Google profile. It goes live when you choose."
      />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <NewOwnPost />
      </Suspense>
    </>
  );
}

async function NewOwnPost() {
  const { business, location } = await getOwnerContext();
  if (!business) return <NoBusiness />;
  if (!location) return <NoProfile what="Posting" />;
  const { data: client } = await (
    await createSupabaseServerClient()
  )
    .from("clients")
    .select("industry, preferred_language")
    .eq("id", business.id)
    .single();
  const templates = templatesFor(client?.industry ?? null);
  const defaults = await templateDefaults(business.id);

  return (
    <OwnPostForm
      action={createOwnPostAction}
      templates={templates}
      defaultLanguage={client?.preferred_language ?? "en"}
      defaults={defaults}
      minTime={earliestScheduleIstLocal()}
    />
  );
}
