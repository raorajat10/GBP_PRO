import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { aiWritingEnabled } from "@/lib/audit/service";
import { requireUser } from "@/lib/auth/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ListSkeleton } from "@/components/skeleton";
import { templateDefaults } from "@/lib/posts/service";
import { templatesFor } from "@/lib/posts/templates";
import { createPostAction, createPostFromTemplateAction } from "../../../post-actions";
import { NewPostForm } from "./new-post-form";
import { TemplatePostForm } from "./template-post-form";

export const metadata: Metadata = { title: "New post" };

export default function NewPostPage({ params }: PageProps<"/clients/[id]/posts/new">) {
  return (
    <Suspense fallback={<ListSkeleton rows={3} />}>
      {params.then(({ id }) => (
        <NewPost clientId={id} />
      ))}
    </Suspense>
  );
}

async function NewPost({ clientId }: { clientId: string }) {
  await requireUser(["admin", "manager"]);
  if (!z.uuid().safeParse(clientId).success) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase
    .from("clients")
    .select("id, business_name, preferred_language, industry, locations(id)")
    .eq("id", clientId)
    .maybeSingle();
  if (!client) notFound();
  const templates = templatesFor(client.industry);
  const defaults = templates.length ? await templateDefaults(clientId) : null;

  return (
    <>
      <Link
        href={`/clients/${clientId}/posts`}
        className="text-ink-muted hover:text-primary w-fit text-sm"
      >
        ← Posts
      </Link>
      <h1 className="text-2xl font-bold">New post for {client.business_name}</h1>
      {client.locations.length === 0 && (
        <p className="bg-accent-soft rounded-lg px-3 py-2 text-sm">
          This client&apos;s Google profile isn&apos;t linked yet. You can write drafts now, but
          they can&apos;t be published until the profile is linked.
        </p>
      )}
      {templates.length > 0 && defaults && (
        <>
          <TemplatePostForm
            action={createPostFromTemplateAction.bind(null, clientId)}
            templates={templates}
            defaultLanguage={client.preferred_language ?? "en"}
            defaults={defaults}
          />
          <h2 className="text-lg font-bold">Or describe the post in your own words</h2>
        </>
      )}
      {!aiWritingEnabled() && (
        <p className="bg-accent-soft rounded-lg px-3 py-2 text-sm">
          No Anthropic API key is set, so drafts are simple samples made from your note.
          {templates.length > 0 && " The templates above usually give a better start."}
        </p>
      )}
      <NewPostForm
        action={createPostAction.bind(null, clientId)}
        defaultLanguage={client.preferred_language ?? "en"}
      />
    </>
  );
}
